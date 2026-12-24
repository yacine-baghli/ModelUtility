/* Model Utility: one field of particles behind the page.
   The Mμ logo disperses into the background and the μ reappears by the pilot form.
   Plain WebGL, no library, nothing extra to download.
   Everything it draws is an illustration of the idea, not output from Model Utility's software. */
(() => {
  'use strict';
  const canvas = document.querySelector('.mu-field');
  if (!canvas) return;

  /* ───────────── settings ─────────────
     Change them here, with window.MU_FIELD = { density: .6, ... } set before this script,
     or with data-density, data-intensity and data-motion on the canvas. */
  const CFG = Object.assign({
    density: 1,                        // how many particles, as a multiple of `count`
    intensity: 1,                      // how visible they are
    motion: 1,                         // how far they drift and how hard the cursor pushes them
    count: { large: 9000, small: 3200 },
    maxDpr: 2,                         // never drawn sharper than this, to spare the graphics card
    colors: {
      ink: '#2b2a25', orange: '#e5480e',              // on paper
      inkOnDark: '#f3efe7', orangeOnDark: '#f0531a',  // on the dark closing section
    },
  }, window.MU_FIELD || {});
  for (const k of ['density', 'intensity', 'motion']) if (canvas.dataset[k]) CFG[k] = +canvas.dataset[k];

  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const logoSrc = canvas.dataset.logo || 'media/mu-logo.png';

  /* ───────────── small tools ───────────── */
  let seed = 20261128;
  const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * rnd()); };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

  let saveData = false;
  try { saveData = !!(navigator.connection && navigator.connection.saveData); } catch (e) { /* not available */ }
  const cores = navigator.hardwareConcurrency || 8;
  const N = Math.max(600, Math.round((small ? CFG.count.small : CFG.count.large) * CFG.density * (saveData ? .5 : 1) * (cores <= 4 ? .75 : 1)));

  /* ───────────── the page, measured ───────────── */
  let W = 1, H = 1, asp = 1, unit = 1, dpr = 1;
  const D = 3.732;                     // camera distance: a 30 degree view, one unit is half the viewport height
  const X = px => (px - W / 2) / unit, Y = py => (H / 2 - py) / unit;
  const rects = {};
  const ONE = {
    hero: '.hero', intro0: '.hero-intro', brandText: '.brand span', h1: '.hero h1', cta: '.hero .cta', trust: '.trust',
    close: '.close', intro: '.pilot-intro', pilot: '.pilot',
  };
  /* the particles fade behind these, so that text stays easy to read */
  const MASKED = '.brand, .hero h1, .hero .cta, .band h2, .backers li, .intro p, .close h2, .pilot-intro, .pilot-form, .foot';
  let lines = new Float32Array(0), nLines = 0;
  const pageRect = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
  function measure() {
    for (const k in ONE) { const el = $(ONE[k]); rects[k] = el ? pageRect(el) : null; }
    const list = [], range = document.createRange();
    for (const el of $$(MASKED)) {
      range.selectNodeContents(el);
      for (const r of range.getClientRects()) if (r.width > 2 && r.height > 2) list.push([r.left - 6, r.top + scrollY - 4, r.right + 6, r.bottom + scrollY + 4]);
    }
    list.sort((a, b) => a[1] - b[1]);
    lines = new Float32Array(list.flat()); nLines = list.length;
  }
  const vis = new Float32Array(4 * 320); let nVis = 0;
  function visibleLines() {
    nVis = 0;
    const top = scrollY - 40, bot = scrollY + H + 40;
    for (let k = 0; k < nLines && nVis < 320; k++) {
      const y0 = lines[4 * k + 1], y1 = lines[4 * k + 3];
      if (y0 > bot) break;
      if (y1 < top) continue;
      vis[4 * nVis] = lines[4 * k]; vis[4 * nVis + 1] = y0 - scrollY; vis[4 * nVis + 2] = lines[4 * k + 2]; vis[4 * nVis + 3] = y1 - scrollY; nVis++;
    }
  }
  const FEATHER = 18, MASK = .18;
  function maskAt(sx, sy) {
    let m = 1;
    for (let k = 0; k < nVis; k++) {
      const k4 = 4 * k, t0 = vis[k4 + 1];
      if (t0 - FEATHER > sy) break;
      const d = Math.max(vis[k4] - sx, sx - vis[k4 + 2], t0 - sy, sy - vis[k4 + 3]);
      if (d < FEATHER) { const f = d <= 0 ? MASK : MASK + (1 - MASK) * d / FEATHER; if (f < m) m = f; }
    }
    return m;
  }

  /* ───────────── formations: local shapes placed, turned and scaled in the view ───────────── */
  const frame = () => ({ x: 0, y: 0, s: 1, cy: 1, sy: 0, cp: 1, sp: 0 });
  function setFrame(f, x, y, s, yaw, pitch) { f.x = x; f.y = y; f.s = s; f.cy = Math.cos(yaw); f.sy = Math.sin(yaw); f.cp = Math.cos(pitch); f.sp = Math.sin(pitch); }
  function place(o, lx, ly, lz, f) {   // x right, y up, z towards the viewer
    const x1 = lx * f.cy + lz * f.sy, z1 = lz * f.cy - lx * f.sy;
    const y1 = ly * f.cp - z1 * f.sp, z2 = z1 * f.cp + ly * f.sp;
    o[0] = f.x + x1 * f.s; o[1] = f.y + y1 * f.s; o[2] = z2 * f.s;
  }
  /* o: x, y, z, opacity, orange, size (CSS pixels) */

  const RANK = new Int32Array(N), DUST = new Float32Array(3 * N), GAU = new Float32Array(3 * N), RN = new Float32Array(2 * N);
  let T = 0, mx = -1e4, my = -1e4, mIn = false, PX = 0, PY = 0;

  function fillTables() {
    for (let j = 0; j < N; j++) {
      RN[2 * j] = rnd(); RN[2 * j + 1] = rnd();
      DUST[3 * j] = rnd() * 2.3 - 1.15; DUST[3 * j + 1] = rnd() * 2.3 - 1.15; DUST[3 * j + 2] = rnd() * 1.4 - 1;
      GAU[3 * j] = gauss(); GAU[3 * j + 1] = gauss(); GAU[3 * j + 2] = gauss();
    }
  }
  function dust(i, o, a) {
    const i3 = 3 * i, x = DUST[i3], y = DUST[i3 + 1];
    o[0] = x * asp + .035 * Math.sin(T * .13 + y * 4 + i);
    o[1] = y + .035 * Math.sin(T * .11 + x * 3 + i * .7);
    o[2] = DUST[i3 + 2];
    o[3] = a * (.55 + .45 * RN[2 * i]); o[4] = 0; o[5] = 1.4;
  }

  /* ───────────── the logo, sampled from the logo file itself: all of it (Mμ) for the opening, the μ alone for the end ─────────────
     each: { pts (height 1, centred), aspect (width over height), fill (share of the box that is inked) } */
  let LOGO_ALL = { pts: null, aspect: 1.6, fill: .3 }, LOGO_MU = { pts: null, aspect: .55, fill: .3 };
  function loadLogo(done) {
    const img = new Image();
    img.onload = () => done(img);
    img.src = logoSrc;
  }
  function logoPoints(img, n, muOnly) {
    const w = 320, h = Math.round(w * img.naturalHeight / img.naturalWidth);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, col = new Uint16Array(w);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) col[x]++;
    // the file reads "Mμ": the μ is what lies right of the widest empty gap in the middle
    let split = Math.round(w * .6), best = 0;
    for (let x = Math.round(w * .3), run = 0; x < Math.round(w * .8); x++) { run = col[x] ? 0 : run + 1; if (run > best) { best = run; split = x; } }
    if (!muOnly) split = -1;
    const px = []; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = split + 1; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) {
      px.push(x, y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, m = px.length / 2;
    const pts = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = 2 * Math.floor(rnd() * m);
      pts[3 * i] = (px[p] + rnd() - cx) / bh;
      pts[3 * i + 1] = (cy - px[p + 1] - rnd()) / bh;
      pts[3 * i + 2] = (rnd() - .5) * .06;
    }
    return { pts, aspect: bw / bh, fill: m / (bw * bh) };
  }
  /* The Mμ sits below the headline. On wide screens the μ also fits under the pilot text. */
  function heroSpot(o) {
    const h1 = rects.h1, cta = rects.cta;
    if (!h1 || !cta) { o.h = H * .4; o.cx = W * .75; o.cy = H * .45; return; }
    // centre the logo in the space below the headline, clear of the button
    const intro = rects.intro0, bottom = intro ? intro.y + intro.h : cta.y + cta.h + 200;
    if (W > 900) {
      const w = clamp(W * .3, 280, 500), right = cta.x + cta.w + Math.min(W * .035, 60);
      o.h = Math.min(w / LOGO_ALL.aspect, (bottom - h1.y - h1.h) * .8); o.cx = right - o.h * LOGO_ALL.aspect / 2;
      o.cy = (h1.y + h1.h + bottom) / 2;
    } else {
      // The hero uses svh, so its height stays stable as the browser bars hide on phones.
      const ar = LOGO_ALL.aspect, want = Math.min(W * .62, 320) / ar, b = rects.brandText;
      const room = bottom - (cta.y + cta.h) - 24;
      if (room >= Math.min(want, 110)) {
        o.h = Math.min(room, want); o.cx = W / 2; o.cy = cta.y + cta.h + 12 + room / 2;
      } else {
        // On short screens, fit the logo beside the name.
        const top = rects.hero.y + 12, limit = h1.y - 12;
        const right = cta.x + cta.w + 12, w = Math.min(right - (b.x + b.w) - 16, W * .45);
        o.h = Math.min(w / ar, limit - top); o.cx = right - o.h * ar / 2;
        o.cy = clamp(b.y + b.h / 2, top + o.h / 2, limit - o.h / 2);
      }
    }
  }
  function contactSpot(o) {
    const intro = rects.intro, pilot = rects.pilot;
    o.h = clamp(intro.w * .5, 150, 250);
    const free = pilot.y + pilot.h - (intro.y + intro.h);
    o.cx = intro.x + intro.w * .4; o.cy = intro.y + intro.h + clamp(free * .5, o.h * .6, 230);
  }
  function logoStage(spotFn, L, push, radius) {
    const f = frame(), spot = { cx: 0, cy: 0, h: 1 }, spark = new Uint8Array(N);
    // as many particles as the μ's inked area needs to look as dense everywhere; the rest drift around it
    spotFn(spot);
    const nLogo = Math.round(clamp(L.fill * L.aspect * spot.h * spot.h / 5, N * .3, N * .88)), P3 = L.pts;
    for (let i = 0; i < nLogo; i++) spark[i] = rnd() < .045 ? 1 : 0;
    return {
      push, radius,
      prep() {
        spotFn(spot); setFrame(f, X(spot.cx), Y(spot.cy - scrollY), spot.h / unit, PX * .32, -PY * .22);
        this.radius = Math.min(radius, Math.max(60, spot.h * .8));    // the cursor's (or finger's) reach follows the logo's size
      },
      at(i, o) {
        if (i >= nLogo) return dust(i, o, .12);
        const i3 = 3 * i, b = .004 * Math.sin(T * 1.1 + i * .37);
        place(o, P3[i3] + b, P3[i3 + 1] + b * .7, P3[i3 + 2], f);
        const s = spark[i];
        o[3] = s ? .45 + .3 * Math.sin(T * 2 + i) : .6; o[4] = s ? .95 : 0; o[5] = s ? 2.3 : 2;
      },
    };
  }

  /* ───────────── a quiet field behind the text ───────────── */
  const ambient = { push: .35, prep() {}, at(i, o) { dust(i, o, .15); o[5] = 1.5; } };

  /* ───────────── fallback: no WebGL, or the visitor asked for less motion → a still, dotted logo ───────────── */
  function still() {
    canvas.remove();
    const hero = $('.hero');
    if (!hero) return;
    const c = document.createElement('canvas');
    c.className = 'mu-field-still'; c.setAttribute('aria-hidden', 'true');
    hero.prepend(c);
    loadLogo(img => {
      let L;
      try { L = logoPoints(img, small ? 1200 : 2400, false); LOGO_ALL = L; } catch (e) { c.remove(); return; }   // a page opened from disk cannot read the logo's pixels
      const draw = () => {
        W = innerWidth; H = innerHeight; unit = H / 2; measure();
        const s = {}; heroSpot(s);
        const hr = rects.hero, pad = 8, h = s.h, w = h * L.aspect, d = Math.min(devicePixelRatio || 1, 2);
        Object.assign(c.style, { left: (s.cx - w / 2 - pad - hr.x) + 'px', top: (s.cy - h / 2 - pad - hr.y) + 'px', width: (w + 2 * pad) + 'px', height: (h + 2 * pad) + 'px' });
        c.width = Math.round((w + 2 * pad) * d); c.height = Math.round((h + 2 * pad) * d);
        const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
        g.fillStyle = CFG.colors.ink; g.globalAlpha = .5 * CFG.intensity;
        for (let i = 0; i < L.pts.length; i += 3) { g.beginPath(); g.arc(pad + w / 2 + L.pts[i] * h, pad + h / 2 - L.pts[i + 1] * h, .95, 0, 6.2832); g.fill(); }
      };
      draw();
      if (document.fonts) document.fonts.ready.then(draw);
      let tm = 0; addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(draw, 150); });
    });
  }

  if (reduce) return still();

  /* ───────────── WebGL ───────────── */
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'default' });
  if (!gl) return still();
  const prog3 = (() => {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec3 l;varying vec2 v;void main(){gl_Position=vec4(p,0.,1.);gl_PointSize=l.x;v=l.yz;}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision mediump float;varying vec2 v;uniform float dark;uniform vec3 ink,org,inkD,orgD;
      void main(){vec2 d=gl_PointCoord-.5;float a=v.x*(1.-smoothstep(.15,.25,dot(d,d)));if(a<.004)discard;
      bool k=gl_FragCoord.y<dark;vec3 c=mix(k?inkD:ink,k?orgD:org,v.y);gl_FragColor=vec4(c*a,a);}`));
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  })();
  if (!prog3) return still();
  gl.useProgram(prog3);
  const rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255);
  const U = n => gl.getUniformLocation(prog3, n);
  const COL = CFG.colors;
  [['ink', COL.ink], ['org', COL.orange], ['inkD', COL.inkOnDark], ['orgD', COL.orangeOnDark]].forEach(([n, c]) => gl.uniform3fv(U(n), rgb(c)));
  const uDark = U('dark');
  const OUT = new Float32Array(5 * N);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, OUT.byteLength, gl.DYNAMIC_DRAW);
  const aP = gl.getAttribLocation(prog3, 'p'), aL = gl.getAttribLocation(prog3, 'l');
  gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(aL); gl.vertexAttribPointer(aL, 3, gl.FLOAT, false, 20, 8);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    W = w; H = h; asp = W / H; unit = H / 2;
    dpr = Math.min(devicePixelRatio || 1, CFG.maxDpr);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    measure();
  }

  /* ───────────── particles ───────────── */
  const P = new Float32Array(3 * N), V = new Float32Array(3 * N), S = new Float32Array(2 * N), DEL = new Float32Array(N);
  const PT = new Float32Array(3 * N);   // each particle's target on the previous frame
  let fed = false, lag = 0;
  let ST = [], M = N;

  function build(img) {
    resize();
    LOGO_ALL = logoPoints(img, N, false); LOGO_MU = logoPoints(img, N, true);
    const order = Array.from({ length: N }, (_, i) => i).sort(() => rnd() - .5);
    fillTables();
    for (let j = 0; j < N; j++) {
      RANK[j] = order[j]; DEL[j] = .1 + rnd() * .9;
      P[3 * j] = (rnd() * 2 - 1) * asp * 1.5; P[3 * j + 1] = (rnd() * 2 - 1) * 1.5; P[3 * j + 2] = rnd() * 1.6 - 1.2;
    }
    ST = [logoStage(heroSpot, LOGO_ALL, 1.5, 165), ambient, logoStage(contactSpot, LOGO_MU, 1.2, 135)];
    // each formation hands out its points from left to right, so particles travel to nearby places between sections
    const o = new Float32Array(6), xs = new Float32Array(N), idx = new Int32Array(N);
    for (const st of ST) {
      st.prep();
      for (let i = 0; i < N; i++) { st.at(i, o); xs[i] = o[0] + o[1] * .15; idx[i] = i; }
      idx.sort((a, b) => xs[a] - xs[b]);
      st.map = new Int32Array(N);
      for (let j = 0; j < N; j++) st.map[j] = idx[RANK[j]];
    }
  }

  /* 0 = opening logo, 1 = background, 2 = closing logo.
     Blend as each section boundary scrolls from 90% to 40% of the viewport. */
  function stageCoord() {
    const blend = r => clamp((scrollY + H * .9 - r.y) / (H * .5), 0, 1);
    return blend(rects.trust) + (W > 900 ? blend(rects.close) : 0);
  }

  const oA = new Float32Array(6), oB = new Float32Array(6);
  let raf = 0, last = 0, frames = 0, slowFrames = 0, cutBack = 0, ms = 0;
  function step(now) {
    raf = requestAnimationFrame(step);
    const t0 = performance.now(), gap = now - last, dt = Math.min(gap / 1000, 1 / 24) || 1 / 60;
    last = now; T += dt; frames++;
    // fewer particles if the machine cannot keep up
    if (frames > 30 && cutBack < 3) {
      if (gap > 26) slowFrames++;
      if (frames % 120 === 0) { if (slowFrames > 60) { M = Math.max(Math.round(N * .35), Math.round(M * .7)); cutBack++; } slowFrames = 0; }
    }
    const ke = ease(2.5, dt), tx = mIn ? mx / W * 2 - 1 : 0, ty = mIn ? my / H * 2 - 1 : 0;
    PX += (tx - PX) * ke; PY += (ty - PY) * ke;
    visibleLines();

    const q = stageCoord(), last1 = ST.length - 1;
    const a = Math.floor(q), w = smooth(q - a);
    const A = ST[a], B = ST[Math.min(a + 1, last1)];
    A.prep(); if (w > .001) B.prep();
    const push = lerp(A.push, B.push, w) * 7 * CFG.motion, bulge = Math.sin(Math.PI * w) * .1, intro = smooth(T / .9);
    const R = lerp(A.radius || 115, B.radius || 115, w) * (small ? .85 : 1), R2 = R * R, hw = W / 2, hh = H / 2, ndx = 2 / W, ndy = 2 / H, ink = CFG.intensity * intro;

    let lagSum = 0;
    for (let j = 0; j < M; j++) {
      A.at(A.map[j], oA);
      if (w > .001) {
        B.at(B.map[j], oB);
        for (let c = 0; c < 6; c++) oA[c] += (oB[c] - oA[c]) * w;
        const g3 = 3 * j; oA[0] += GAU[g3] * bulge; oA[1] += GAU[g3 + 1] * bulge; oA[2] += GAU[g3 + 2] * bulge * .5;
      }
      const j3 = 3 * j, j2 = 2 * j;
      let px = P[j3], py = P[j3 + 1], pz = P[j3 + 2], vx = V[j3], vy = V[j3 + 1], vz = V[j3 + 2];
      // a particle moves with its target (scrolling, hand-overs, paths), so it is never late;
      // the springs only bring it back after the cursor, and gather the logo at the start
      if (fed) { px += oA[0] - PT[j3]; py += oA[1] - PT[j3 + 1]; pz += oA[2] - PT[j3 + 2]; }
      PT[j3] = oA[0]; PT[j3 + 1] = oA[1]; PT[j3 + 2] = oA[2];
      const ramp = smooth((T - DEL[j]) / 1.1), K = 28 * (1 + .35 * RN[j2]) * ramp, Cd = 2 * Math.sqrt(K) * .78;
      let ax = (oA[0] - px) * K - vx * Cd, ay = (oA[1] - py) * K - vy * Cd, az = (oA[2] - pz) * K - vz * Cd;
      if (mIn && R) {
        const dx = S[j2] - mx, dy = S[j2 + 1] - my, d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          const d = Math.sqrt(d2) + .5, g = push * (1 - d / R) * (1 - d / R), f = g / d;
          ax += (dx - dy * .35) * f; ay -= (dy + dx * .35) * f; az += g * .4;
        }
      }
      vx += ax * dt; vy += ay * dt; vz += az * dt; px += vx * dt; py += vy * dt; pz += vz * dt;
      P[j3] = px; P[j3 + 1] = py; P[j3 + 2] = pz; V[j3] = vx; V[j3 + 1] = vy; V[j3 + 2] = vz;
      lagSum += Math.abs(oA[0] - px) + Math.abs(oA[1] - py);
      const sc = D / Math.max(D - pz, .5), sx = hw + px * sc * unit, sy = hh - py * sc * unit;
      S[j2] = sx; S[j2 + 1] = sy;
      let al = oA[3] * ink;
      if (al > .002) {
        if (sx > -10 && sx < W + 10 && sy > -10 && sy < H + 10) al *= maskAt(sx, sy); else al = 0;
      }
      const offset = 5 * j;
      OUT[offset] = sx * ndx - 1; OUT[offset + 1] = 1 - sy * ndy;
      OUT[offset + 2] = oA[5] * (.9 + .2 * RN[j2 + 1]) * sc * dpr;
      OUT[offset + 3] = al; OUT[offset + 4] = oA[4];
    }

    const close = rects.close;
    gl.uniform1f(uDark, close ? (H - (close.y - scrollY)) * dpr : -1);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, OUT.subarray(0, 5 * M));
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, M);
    fed = true; lag = lagSum / M;
    ms += (performance.now() - t0 - ms) * .05;
  }

  function start() {
    if (raf || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(step);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  let pending = 0;
  const remeasure = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; if (ST.length) resize(); }); };

  loadLogo(img => {
    try { build(img); } catch (e) { canvas.remove(); return; }   // e.g. a page opened from disk, which cannot read the logo's pixels
    addEventListener('resize', remeasure);
    addEventListener('load', remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(document.body);
    addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; mx = e.clientX; my = e.clientY; mIn = true; }, { passive: true });
    // on a phone the finger is the cursor while it touches the screen (scrolling is left alone)
    const touch = e => { const t = e.touches[0]; if (t) { mx = t.clientX; my = t.clientY; mIn = true; } };
    addEventListener('touchstart', touch, { passive: true });
    addEventListener('touchmove', touch, { passive: true });
    addEventListener('touchend', e => { if (!e.touches.length) mIn = false; }, { passive: true });
    addEventListener('touchcancel', () => { mIn = false; }, { passive: true });
    document.addEventListener('mouseout', e => { if (!e.relatedTarget) mIn = false; });
    addEventListener('blur', () => { mIn = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); canvas.style.display = 'none'; });
    window.__muField = { stats: () => ({ particles: N, drawn: M, msPerFrame: +ms.toFixed(2), stage: +stageCoord().toFixed(2), frames, lagPx: +(lag * unit).toFixed(1) }) };
    start();
  });
})();

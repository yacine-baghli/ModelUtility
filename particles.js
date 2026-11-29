/* Model Utility: one field of particles behind the page.
   It opens as the Mμ logo, turns into the training environments each section talks about while the
   page is read, and closes on the μ again. Plain WebGL, no library, nothing extra to download.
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
      ink: '#2b2a25', orange: '#e5480e', green: '#3a8a5c',                    // on paper
      inkOnDark: '#f3efe7', orangeOnDark: '#f0531a', greenOnDark: '#79c79a',  // on the dark closing section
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
  const frac = x => x - Math.floor(x);
  const hash = (a, b) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

  let saveData = false;
  try { saveData = !!(navigator.connection && navigator.connection.saveData); } catch (e) { /* not available */ }
  const cores = navigator.hardwareConcurrency || 8;
  const N = Math.max(600, Math.round((small ? CFG.count.small : CFG.count.large) * CFG.density * (saveData ? .5 : 1) * (cores <= 4 ? .75 : 1)));

  /* ───────────── the page, measured ───────────── */
  let W = 1, H = 1, asp = 1, unit = 1, dpr = 1;
  const D = 3.732;                     // camera distance: a 30 degree view, one unit is half the viewport height
  const X = px => (px - W / 2) / unit, Y = py => (H / 2 - py) / unit;
  const rects = {}, groups = {};
  const ONE = {
    hero: '.hero', intro0: '.hero-intro', brandText: '.brand span', h1: '.hero h1', cta: '.hero .cta', trust: '.trust', vision: '#vision', problem: '#problem',
    how: '#how', pipe: '.pipe', worlds: '#worlds', worldsH: '#worlds h2', who: '#who', duo: '.duo',
    close: '.close', closeH: '.close h2', intro: '.pilot-intro', pilot: '.pilot',
    sceneVision: '[data-scene="vision"]', sceneHow: '[data-scene="how"]', sceneWho: '[data-scene="who"]',
  };
  /* the particles fade behind these, so that text stays easy to read */
  const MASKED = '.brand, .hero h1, .lede, .hero .cta, .trust h2, .backers li, .band h2, .sub, .vs, .take, .note, .trio li, .pipe li, .panel figcaption, .tag-note, .who, .close h2, .pilot-intro, .pilot-form, .foot';
  let lines = new Float32Array(0), nLines = 0;
  const pageRect = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
  function measure() {
    for (const k in ONE) { const el = $(ONE[k]); rects[k] = el ? pageRect(el) : null; }
    groups.trio = $$('.trio li').map(li => pageRect(li.querySelector('h3') || li));
    groups.who = $$('.who').map(pageRect);
    groups.figs = $$('.fig').map(pageRect);
    groups.cards = $$('.scene--card').map(pageRect);
    const list = [], range = document.createRange();
    for (const el of $$(MASKED)) {
      range.selectNodeContents(el);
      for (const r of range.getClientRects()) if (r.width > 2 && r.height > 2) list.push([r.left - 6, r.top + scrollY - 4, r.right + 6, r.bottom + scrollY + 4]);
    }
    list.sort((a, b) => a[1] - b[1]);
    lines = new Float32Array(list.flat()); nLines = list.length;
  }
  const prog = r => r ? clamp((scrollY + H / 2 - r.y) / r.h, 0, 1) : 0;
  const box0 = r => r || { x: W * .1, y: scrollY + H * .3, w: W * .8, h: H * .4 };   // a frame, or the middle of the view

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
  /* o: x, y, z, opacity, orange, green, size (CSS pixels), flowing (0 or 1) */

  const RANK = new Int32Array(N), DUST = new Float32Array(3 * N), GAU = new Float32Array(3 * N), RN = new Float32Array(2 * N);
  let T = 0, DT = 0, mx = -1e4, my = -1e4, mIn = false, PX = 0, PY = 0;
  const hover = { problem: -1, how: -1, worlds: -1, who: -1 };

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
    o[3] = a * (.55 + .45 * RN[2 * i]); o[4] = 0; o[5] = 0; o[6] = 1.4; o[7] = 0;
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
  /* where the logo sits: Mμ beside the headline in the opening, μ under the pilot text at the end (page pixels; h is its height) */
  const heroPlace = { w: 0, mode: '' };
  function heroSpot(o) {
    const h1 = rects.h1, cta = rects.cta;
    if (!h1 || !cta) { o.h = H * .4; o.cx = W * .75; o.cy = H * .45; return; }
    // at the right end of the row of buttons, in the empty part of the first screen
    const intro = rects.intro0, bottom = intro ? intro.y + intro.h : cta.y + cta.h + 200;
    if (W >= 900) {
      const w = clamp(W * .3, 280, 500), right = cta.x + cta.w + Math.min(W * .035, 60);
      o.h = Math.min(w / LOGO_ALL.aspect, (bottom - h1.y - h1.h) * .8); o.cx = right - o.h * LOGO_ALL.aspect / 2;
      o.cy = Math.min(cta.y + cta.h / 2 + 30, bottom - o.h / 2 - 12);
    } else {
      // phones: under the buttons if that is still on the first screen, otherwise beside the name, so it shows on load.
      // Chosen once per width, so it does not jump when the browser's bars hide while scrolling.
      const ar = LOGO_ALL.aspect, want = Math.min(W * .62, 320) / ar, b = rects.brandText, top = (rects.hero ? rects.hero.y : 64) + 10;
      const room = Math.min(bottom, innerHeight) - (cta.y + cta.h) - 24;
      if (heroPlace.w !== W) { heroPlace.w = W; heroPlace.mode = room >= Math.min(want, 110) ? 'below' : b ? 'name' : 'behind'; }
      if (heroPlace.mode === 'below') { o.h = Math.min(Math.max(room, 110), want); o.cx = W / 2; o.cy = cta.y + cta.h + 12 + o.h / 2; }
      else if (heroPlace.mode === 'name') {
        const right = cta.x + cta.w + 12, w = Math.min(right - (b.x + b.w) - 16, W * .45);
        o.h = Math.min(w / ar, h1.y - 8 - top); o.cx = right - o.h * ar / 2; o.cy = Math.max(b.y + b.h / 2, top + o.h / 2);
      } else { o.h = Math.min(W * .84, 520) / ar; o.cx = W / 2; o.cy = h1.y + h1.h * .5; }
    }
  }
  function contactSpot(o) {
    const intro = rects.intro, pilot = rects.pilot, h2 = rects.closeH;
    if (W >= 900 && intro && pilot) {
      o.h = clamp(intro.w * .5, 150, 250);
      const free = pilot.y + pilot.h - (intro.y + intro.h);
      o.cx = intro.x + intro.w * .4; o.cy = intro.y + intro.h + clamp(free * .5, o.h * .6, 230);
    } else if (h2) {
      o.h = Math.min(W * .7, 320); o.cx = W / 2; o.cy = h2.y + h2.h * .5;
    } else { o.h = H * .4; o.cx = W / 2; o.cy = document.documentElement.scrollHeight - H / 2; }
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
        o[3] = s ? .45 + .3 * Math.sin(T * 2 + i) : .6; o[4] = s ? .95 : 0; o[5] = 0; o[6] = s ? 2.3 : 2; o[7] = 0;
      },
    };
  }

  /* ───────────── backers: a quiet field ───────────── */
  const ambient = { push: .35, prep() {}, at(i, o) { dust(i, o, .15); o[6] = 1.5; } };

  /* ───────────── vision: tries that wander towards one goal; the ones that reach it turn green ───────────── */
  function visionStage() {
    const K = small ? 16 : 30;
    const nT = Math.round(N * .05), nS = Math.round(N * .03), nD = Math.round(N * .08), nP = N - nT - nS - nD;
    const path = new Uint16Array(N), ph = new Float32Array(N);
    const c1 = new Float32Array(K), c2 = new Float32Array(K), fq = new Float32Array(K), wp = new Float32Array(K);
    const zk = new Float32Array(K), sp = new Float32Array(K), th = new Float32Array(K), ex = new Float32Array(K), ey = new Float32Array(K), succ = new Float32Array(K);
    const order = Array.from({ length: K }, (_, k) => k).sort(() => rnd() - .5);
    for (let k = 0; k < K; k++) {
      c1[k] = (rnd() * 2 - 1) * 1.15; c2[k] = (rnd() * 2 - 1) * .85; fq[k] = 5 + rnd() * 7; wp[k] = rnd() * 6.28;
      zk[k] = (rnd() * 2 - 1) * .35; sp[k] = .07 + rnd() * .05; th[order[k]] = .02 + .96 * k / K;
      const a = rnd() * 6.28, r = .14 + rnd() * .22; ex[k] = Math.cos(a) * r - .05; ey[k] = Math.sin(a) * r;
    }
    for (let i = 0; i < nP; i++) { path[i] = i % K; ph[i] = rnd(); }
    let sx = 0, sy = 0, tx = 0, ty = 0, amp = 1, hw = 1, mean = 0;
    const fv = frame();
    const st = {
      push: .7, learn: -1, still: { slot: i => i < nP + nT + nS ? 0 : -1, frame: () => fv },
      prep() {
        const learn = st.learn >= 0 ? st.learn : clamp((prog(rects.vision) - .08) / .62, 0, 1);
        mean = 0;
        for (let k = 0; k < K; k++) { succ[k] = smooth((learn - th[k]) / .14 + .5); mean += succ[k] / K; }
        const r = box0(rects.sceneVision), top = r.y - scrollY;
        hw = r.h / unit; amp = .75 * hw;
        sx = X(r.x + r.w * .05); sy = Y(top + r.h * .52); tx = X(r.x + r.w * .93); ty = Y(top + r.h * .48);
        setFrame(fv, X(r.x + r.w / 2), Y(top + r.h / 2), 1, 0, 0);
      },
      at(i, o) {
        if (i < nP) {
          const k = path[i], s = succ[k], u = frac(ph[i] + T * sp[k]), e = 1 - .8 * s;
          const x3 = tx + (1 - s) * ex[k] * hw, y3 = ty + (1 - s) * ey[k] * hw, dx = x3 - sx, dy = y3 - sy;
          const len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, v = 1 - u;
          const bend = (3 * v * v * u * c1[k] + 3 * v * u * u * c2[k]) * e * amp
            + Math.sin(u * fq[k] + wp[k] + T * .5) * .06 * hw * e * Math.sin(Math.PI * u);
          o[0] = sx + dx * u + nx * bend; o[1] = sy + dy * u + ny * bend; o[2] = zk[k] * .25 * hw * Math.sin(Math.PI * u);
          o[3] = (.34 + .18 * s) * smooth(u / .05) * (s > .5 ? smooth((1 - u) / .04) : smooth((1 - u) / .3));
          o[4] = 0; o[5] = s * smooth((u - .4) / .6) * .9; o[6] = 1.9; o[7] = 1;
        } else if (i < nP + nT) {
          const a = (i - nP) / nT * 6.2832 + T * .3, r = .085 * hw * (1 + .08 * Math.sin(T * 2.4));
          o[0] = tx + Math.cos(a) * r; o[1] = ty + Math.sin(a) * r; o[2] = 0;
          o[3] = .55; o[4] = 0; o[5] = .25 + .65 * mean; o[6] = 1.8; o[7] = 0;
        } else if (i < nP + nT + nS) {
          const i3 = 3 * i;
          o[0] = sx + GAU[i3] * .03 * hw; o[1] = sy + GAU[i3 + 1] * .03 * hw; o[2] = GAU[i3 + 2] * .02 * hw;
          o[3] = .45; o[4] = 0; o[5] = 0; o[6] = 1.7; o[7] = 0;
        } else dust(i, o, .05);
      },
    };
    return st;
  }

  /* ───────────── the problem: three separate clusters, one per costly way ───────────── */
  function problemStage() {
    const per = Math.floor(N * .3), cl = new Uint8Array(N), q = new Float32Array(3 * N);
    const L = [-.7, -.233, .233, .7];
    for (let i = 0; i < N; i++) {
      const c = i < 3 * per ? Math.floor(i / per) : 3, i3 = 3 * i; cl[i] = c;
      if (c === 0) {                       // recorded data: a loose cloud that fills in slowly
        const r = Math.min(1.1, Math.hypot(GAU[i3], GAU[i3 + 1], GAU[i3 + 2]) * .42) / (Math.hypot(GAU[i3], GAU[i3 + 1], GAU[i3 + 2]) || 1);
        q[i3] = GAU[i3] * r; q[i3 + 1] = GAU[i3 + 1] * r; q[i3 + 2] = GAU[i3 + 2] * r;
      } else if (c === 1) {                // trials: loops that never quite repeat
        q[i3] = i % 9; q[i3 + 1] = rnd() * 6.2832; q[i3 + 2] = (rnd() - .5) * .04;
      } else if (c === 2) {                // hand-built: a rigid lattice
        const ax = Math.floor(rnd() * 3), a = L[Math.floor(rnd() * 4)], b = L[Math.floor(rnd() * 4)], u = rnd() * 1.4 - .7;
        q[i3] = ax === 0 ? u : a; q[i3 + 1] = ax === 1 ? u : ax === 0 ? a : b; q[i3 + 2] = ax === 2 ? u : b;
      }
    }
    const fc = [frame(), frame(), frame()], foc = new Float32Array(3), spin = [.05, .09, .12];
    let maxF = 0;
    return {
      push: .7, still: { slot: i => cl[i] < 3 ? cl[i] : -1, frame: i => fc[cl[i]] },
      prep() {
        maxF = 0;
        for (let c = 0; c < 3; c++) {
          foc[c] += ((hover.problem === c ? 1 : 0) - foc[c]) * ease(4, DT); maxF = Math.max(maxF, foc[c]);
          const r = (groups.cards || [])[c] || { x: W * (c + 1) / 4 - 80, y: scrollY + H * .4, w: 160, h: 110 };
          const R = Math.min(r.w, r.h) * .42 / unit;
          setFrame(fc[c], X(r.x + r.w / 2), Y(r.y + r.h / 2 - scrollY), R * (1 + .1 * foc[c]), T * spin[c] * (1 + foc[c]) + c + PX * .3, .4 - PY * .2);
        }
      },
      at(i, o) {
        const c = cl[i];
        if (c === 3) return dust(i, o, .05);
        const i3 = 3 * i;
        if (c === 0) { const w = 1 + .05 * Math.sin(T * .7 + i); place(o, q[i3] * w, q[i3 + 1] * w, q[i3 + 2] * w, fc[0]); }
        else if (c === 1) {
          const ring = q[i3], a = q[i3 + 1] + T * (.35 + ring * .03), r = .78 + .035 * Math.sin(a * 3 + ring * 2.1 + T * .4), tilt = ring * .35;
          place(o, Math.cos(a) * r, Math.sin(a) * r * Math.cos(tilt), Math.sin(a) * r * Math.sin(tilt) + q[i3 + 2], fc[1]);
        } else place(o, q[i3], q[i3 + 1], q[i3 + 2], fc[2]);
        const f = foc[c];
        let a = .5 * (1 - .5 * Math.max(0, maxF - f)) * (1 + .6 * f);
        if (c === 0) a *= .35 + .65 * smooth(.5 + .5 * Math.sin(T * .8 + i * 1.7));
        o[3] = a; o[4] = .75 * f; o[5] = 0; o[6] = 1.8 + .4 * f; o[7] = 0;
      },
    };
  }

  /* ───────────── the workspace: the packing line of the site's figures (tools/scene.mjs) ─────────────
     x runs along the belt, y across it, z up. A conveyor with packs, two crates, and a robot arm that
     moves a pack from the belt into the open crate. */
  const LINE = { x0: -0.7, x1: 2.3, y0: 0.06, y1: 0.40, top: 0.40, th: 0.05, leg: 0.045 };
  const PACK = { l: 0.10, w: 0.07, h: 0.028 };
  const CRATE = { x0: 1.16, y0: 0.46, x1: 1.50, y1: 0.70, h: 0.20 };
  const BELT = [[-0.12, 0.10], [-0.10, 0.21], [0.02, 0.095], [0.03, 0.30], [0.16, 0.12], [0.17, 0.24], [0.36, 0.10], [0.38, 0.20], [0.49, 0.095], [0.48, 0.29],
    [0.92, 0.11], [0.95, 0.27], [1.07, 0.10], [1.08, 0.20], [1.30, 0.12], [1.33, 0.25], [1.45, 0.10], [1.60, 0.21], [1.62, 0.30]];
  const CX = .8, CY = .36, CZ = .2;
  const PICK = [.77, .335, LINE.top + PACK.h + .004], PLACE = [1.33, .58, 2 * CRATE.h + .035], SHOULDER = [.95, .64, .6];
  const ARM_A = { s: SHOULDER, pick: PICK, place: PLACE };
  const ARM_B = { s: [1.78, .62, .6], pick: [1.67, .335, PICK[2]], place: [1.40, .58, PLACE[2]] };   // the second arm, for the simulated figure
  const KS = 0, KB = 1, KH = 2, KO = 3, KG = 4, KA = 5, KX = 6;
  let SC = null;

  function buildScene(n) {
    const kind = new Uint8Array(n), b = new Float32Array(3 * n), e = new Float32Array(3 * n), ox = new Float32Array(n), rim = new Uint8Array(n);
    const vf = new Int8Array(n), vu = new Float32Array(n), vv = new Float32Array(n);
    const parts = [], L = LINE, C = CRATE;
    const box = (k, x0, y0, z0, x1, y1, z1, w, open = false) => parts.push({ k, bx: [x0, y0, z0, x1, y1, z1], w, open });
    box(KS, L.x0, L.y0, L.top - L.th, L.x1, L.y1, L.top, 20);
    for (let lx = L.x0 + .1; lx < L.x1; lx += .6) for (const ly of [L.y0 + .03, L.y1 - .03 - L.leg]) box(KS, lx, ly, 0, lx + L.leg, ly + L.leg, L.top - L.th, .55);
    for (const [x, y] of BELT) box(KB, x, y, L.top, x + PACK.l, y + PACK.w, L.top + PACK.h, .62);
    box(KH, 0, 0, 0, PACK.l, PACK.w, PACK.h, 2.4);
    box(KS, C.x0, C.y0, 0, C.x1, C.y1, C.h, 7);
    box(KS, C.x0, C.y0, C.h, C.x1, C.y1, 2 * C.h, 8, true);
    for (let m = 0; m < 5; m++) {
      const x = C.x0 + .02 + (m % 3) * .103, y = C.y0 + .02 + Math.floor(m / 3) * .072, z = 2 * C.h - .085;
      box(KO, x, y, z, x + PACK.l, y + PACK.w, z + PACK.h, .45);
    }
    parts.push({ k: KG, w: 12 }, { k: KA, w: 11 }, { k: KX, w: 8 });
    const tot = parts.reduce((s, p) => s + p.w, 0);
    const ARMW = [.3, .26, .22, .1, .06, .06];
    let i = 0;
    parts.forEach((p, pi) => {
      const cnt = pi === parts.length - 1 ? n - i : Math.round(n * p.w / tot);
      for (let c = 0; c < cnt && i < n; c++, i++) {
        const i3 = 3 * i; kind[i] = p.k;
        if (p.bx) {
          const [x0, y0, z0, x1, y1, z1] = p.bx, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
          const areas = [dy * dz, dy * dz, dx * dz, dx * dz, dx * dy];
          let r = rnd() * (areas[0] + areas[1] + areas[2] + areas[3] + areas[4]), f = 0;
          while (f < 4 && r > areas[f]) r -= areas[f++];
          const P = [x0 + rnd() * dx, y0 + rnd() * dy, z0 + rnd() * dz], lo = [x0, y0, z0], hi = [x1, y1, z1];
          const ax = f < 2 ? 0 : f < 4 ? 1 : 2;
          P[ax] = f === 4 ? (p.open ? z0 + .014 : z1) : f % 2 ? hi[ax] : lo[ax];
          b[i3] = P[0]; b[i3 + 1] = P[1]; b[i3 + 2] = P[2];
          // the nearest edge of that face: the box drawn as a wireframe
          const fr = [0, 1, 2].filter(a => a !== ax);
          const dA = Math.min(P[fr[0]] - lo[fr[0]], hi[fr[0]] - P[fr[0]]), dB = Math.min(P[fr[1]] - lo[fr[1]], hi[fr[1]] - P[fr[1]]);
          const a = dA < dB ? fr[0] : fr[1], E = P.slice();
          E[a] = P[a] - lo[a] < hi[a] - P[a] ? lo[a] : hi[a];
          e[i3] = E[0]; e[i3 + 1] = E[1]; e[i3 + 2] = E[2];
          if (p.open && Math.abs(E[2] - z1) < 1e-6) rim[i] = 1;
          if (p.k === KB) ox[i] = x0;
        } else if (p.k === KG) {
          const along = rnd() < .5, v = Math.round(rnd() * (along ? 8 : 23)) * .15;
          const x = along ? -.9 + rnd() * 3.45 : -.9 + v, y = along ? -.25 + v : -.25 + rnd() * 1.25;
          b[i3] = e[i3] = x; b[i3 + 1] = e[i3 + 1] = y; b[i3 + 2] = e[i3 + 2] = 0;
        } else if (p.k === KA) {
          let r = rnd(), s = 0; while (s < 5 && r > ARMW[s]) r -= ARMW[s++];
          const th = rnd() * 6.2832;
          b[i3] = s; b[i3 + 1] = rnd(); e[i3] = Math.cos(th); e[i3 + 1] = Math.sin(th);
        } else { b[i3] = rnd(); b[i3 + 1] = rnd(); b[i3 + 2] = rnd(); }
      }
    });
    return { kind, b, e, ox, rim, vf, vu, vv };
  }

  /* the arm's cycle: pick on the belt, carry, release over the crate (or beside it, when it misses), come back */
  function gripAt(ph, dx, dy, o, A = ARM_A) {
    let u, bump, a, b;
    const PK = A.pick, px = A.place[0] + dx, py = A.place[1] + dy, pz = A.place[2];
    if (ph < .12) { o[0] = PK[0]; o[1] = PK[1]; o[2] = PK[2]; return; }
    if (ph >= .5 && ph < .6) { o[0] = px; o[1] = py; o[2] = pz; return; }
    if (ph < .5) { u = smooth((ph - .12) / .38); a = PK; b = [px, py, pz]; bump = .26; }
    else { u = smooth((ph - .6) / .4); a = [px, py, pz]; b = PK; bump = .17; }
    o[0] = lerp(a[0], b[0], u); o[1] = lerp(a[1], b[1], u); o[2] = lerp(a[2], b[2], u) + bump * Math.sin(Math.PI * u);
  }
  const makePose = () => ({ seg: new Float32Array(78), held: new Float32Array(4), dx: 0, dy: 0, ph: 0 });
  const G3 = new Float32Array(3);
  function seg(P, k, ax, ay, az, bx, by, bz, r) {
    const o = 13 * k;
    P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz;
    let dx = bx - ax, dy = by - ay, dz = bz - az; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    let n1x = dy, n1y = -dx; const nl = Math.hypot(n1x, n1y);
    if (nl < 1e-3) { n1x = 1; n1y = 0; } else { n1x /= nl; n1y /= nl; }
    P[o + 6] = n1x; P[o + 7] = n1y; P[o + 8] = 0;
    P[o + 9] = -dz * n1y; P[o + 10] = dz * n1x; P[o + 11] = dx * n1y - dy * n1x; P[o + 12] = r;
  }
  function setPose(p, ph, dx, dy, A = ARM_A) {
    p.ph = ph; p.dx = dx; p.dy = dy;
    gripAt(ph, dx, dy, G3, A);
    const gx = G3[0], gy = G3[1], gz = G3[2], wz = gz + .15, hz = gz + .06, s = A.s;
    const vx = gx - s[0], vy = gy - s[1], vz = wz - s[2], d = Math.hypot(vx, vy, vz) || 1, l1 = .38, l2 = .36;
    const dd = Math.min(d, l1 + l2 - .01), a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const ux = vx / d, uy = vy / d, uz = vz / d, qx = -uz * ux, qy = -uz * uy, qz = 1 - uz * uz, ql = Math.hypot(qx, qy, qz) || 1;
    const ex = s[0] + ux * a + qx / ql * h, ey = s[1] + uy * a + qy / ql * h, ez = s[2] + uz * a + qz / ql * h;
    const P = p.seg, gr = ph > .1 && ph < .52 ? .024 : .04;
    seg(P, 0, s[0], s[1], 0, s[0], s[1], s[2], .045);
    seg(P, 1, s[0], s[1], s[2], ex, ey, ez, .034);
    seg(P, 2, ex, ey, ez, gx, gy, wz, .027);
    seg(P, 3, gx, gy, wz, gx, gy, hz, .022);
    seg(P, 4, gx - gr, gy, hz, gx - gr, gy, gz, .01);
    seg(P, 5, gx + gr, gy, hz, gx + gr, gy, gz, .01);
    // the pack it carries
    const H4 = p.held; let al = 1;
    if (ph < .55) { H4[0] = gx; H4[1] = gy; H4[2] = gz; }
    else { H4[0] = A.place[0] + dx; H4[1] = A.place[1] + dy; H4[2] = A.place[2] - (dx || dy ? .1 : .03); al = 1 - smooth((ph - .6) / .14); }
    if (ph > .86) { H4[0] = A.pick[0]; H4[1] = A.pick[1]; H4[2] = A.pick[2]; al = smooth((ph - .86) / .12); }
    H4[0] -= PACK.l / 2; H4[1] -= PACK.w / 2; H4[2] -= PACK.h + .004; H4[3] = al;
  }
  const BELT_SPAN = (LINE.x1 - PACK.l) - LINE.x0;
  const wrapBelt = x => LINE.x0 + ((x - LINE.x0) % BELT_SPAN + BELT_SPAN) % BELT_SPAN;
  /* one particle of the workspace, in scene units; returns how visible it is (the carried pack comes and goes) */
  function sceneAt(i, edge, shift, pose, o) {
    const k = SC.kind[i], i3 = 3 * i, src = edge ? SC.e : SC.b;
    if (k === KB) { const x0 = SC.ox[i]; o[0] = src[i3] - x0 + wrapBelt(x0 + shift); o[1] = src[i3 + 1]; o[2] = src[i3 + 2]; return 1; }
    if (k === KH) { const h = pose.held; o[0] = h[0] + src[i3]; o[1] = h[1] + src[i3 + 1]; o[2] = h[2] + src[i3 + 2]; return h[3]; }
    if (k === KA) {
      const P = pose.seg, s = 13 * SC.b[i3], t = SC.b[i3 + 1], c = SC.e[i3] * P[s + 12], sn = SC.e[i3 + 1] * P[s + 12];
      o[0] = P[s] + (P[s + 3] - P[s]) * t + P[s + 6] * c + P[s + 9] * sn;
      o[1] = P[s + 1] + (P[s + 4] - P[s + 1]) * t + P[s + 7] * c + P[s + 10] * sn;
      o[2] = P[s + 2] + (P[s + 5] - P[s + 2]) * t + P[s + 8] * c + P[s + 11] * sn;
      return 1;
    }
    if (k === KX) { o[0] = -.9 + SC.b[i3 + 1] * 3.45; o[1] = -.25 + SC.b[i3 + 2] * 1.25; o[2] = 0; return 0; }
    o[0] = src[i3]; o[1] = src[i3 + 1]; o[2] = src[i3 + 2]; return 1;
  }
  const isObject = k => k === KB || k === KH || k === KO;
  function arcAt(u, dx, dy, o, A = ARM_A) {      // the path the pack takes, from the belt to the crate
    o[0] = lerp(A.pick[0], A.place[0] + dx, u); o[1] = lerp(A.pick[1], A.place[1] + dy, u); o[2] = lerp(A.pick[2], A.place[2], u) + .26 * Math.sin(Math.PI * u);
  }
  function boxEdge(u, x0, y0, z0, x1, y1, z1, o) {     // a point on one of a box's twelve edges
    const e = Math.floor(u * 12) % 12, v = frac(u * 12), a = e >> 2, s1 = e & 1, s2 = (e >> 1) & 1;
    const X0 = [x0, y0, z0], X1 = [x1, y1, z1], A = (a + 1) % 3, B = (a + 2) % 3;
    o[a] = lerp(X0[a], X1[a], v); o[A] = s1 ? X1[A] : X0[A]; o[B] = s2 ? X1[B] : X0[B];
  }

  /* video frames: three pictures of the scene, taken from where a worker's eyes would be */
  const FW = 1.3, FH = .8, FC = [[-1.2, .28, -.35], [0, .04, 0], [1.2, -.2, .35]];
  function projectVideo() {
    const cams = [[[.2, -.9, 1.0], [.6, .3, .35]], [[.9, -.85, .95], [.95, .4, .3]], [[1.7, -.75, 1.05], [1.2, .5, .25]]].map(([eye, at]) => {
      let fx = at[0] - eye[0], fy = at[1] - eye[1], fz = at[2] - eye[2]; const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
      let rx = fy, ry = -fx; const rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;
      return { eye, f: [fx, fy, fz], r: [rx, ry, 0], u: [ry * fz, -rx * fz, rx * fy - ry * fx] };
    });
    const rest = makePose(); setPose(rest, .05, 0, 0);
    const q = new Float32Array(3);
    for (let i = 0; i < N; i++) {
      const fi = i % 3; SC.vf[i] = -1; SC.vu[i] = rnd() * 2 - 1; SC.vv[i] = (rnd() * 2 - 1) * FH / FW;
      if (SC.kind[i] === KX) continue;
      sceneAt(i, false, 0, rest, q);
      const c = cams[fi], vx = q[0] - c.eye[0], vy = q[1] - c.eye[1], vz = q[2] - c.eye[2];
      const z = vx * c.f[0] + vy * c.f[1] + vz * c.f[2];
      if (z < .1) continue;
      const u = (vx * c.r[0] + vy * c.r[1]) / z * 1.5, v = (vx * c.u[0] + vy * c.u[1] + vz * c.u[2]) / z * 1.5;
      if (Math.abs(u) < 1 && Math.abs(v) < FH / FW && rnd() < .8) { SC.vf[i] = fi; SC.vu[i] = u; SC.vv[i] = v; }
    }
  }

  /* ───────────── how it works: video, 3D, physics, rewards, RL ───────────── */
  function howStage() {
    const f = frame(), fv = frame(), wm = new Float32Array(5), acc = new Float32Array(8), tmp = new Float32Array(8), q = new Float32Array(3);
    wm[0] = 1;
    const C = small ? 4 : 9, cols = small ? 2 : 3, rows = Math.ceil(C / cols);
    const main = makePose(), copies = Array.from({ length: C }, makePose), cOk = new Uint8Array(C);
    const lis = $$('.pipe li');
    let shift = 0, ph = 0, rlTime = 0, shown = -1, mode = 0;
    const local = (o, x, y, z, fr, k = 1, ox = 0, oz = 0) => place(o, (x - CX) * k + ox, (z - CZ) * k, (y - CY) * k + oz, fr);
    const look = (o, a, or, gr, s, fl = 0) => { o[3] = a; o[4] = or; o[5] = gr; o[6] = s; o[7] = fl; };

    const MODES = [
      (i, o) => {                                       // video: flat pictures of the scene, sparse
        if (SC.kind[i] === KX) {
          const fi = i % 3, u = SC.b[3 * i] * 4, sd = Math.floor(u), v = u - sd;
          const x = sd === 0 ? (v - .5) * FW : sd === 1 ? FW / 2 : sd === 2 ? (.5 - v) * FW : -FW / 2;
          const y = sd === 0 ? FH / 2 : sd === 1 ? (.5 - v) * FH : sd === 2 ? -FH / 2 : (v - .5) * FH;
          place(o, FC[fi][0] + x, FC[fi][1] + y, FC[fi][2], fv); return look(o, .5, 0, 0, 1.7);
        }
        const fi = SC.vf[i] < 0 ? i % 3 : SC.vf[i];
        place(o, FC[fi][0] + SC.vu[i] * FW / 2, FC[fi][1] + SC.vv[i] * FW / 2, FC[fi][2], fv);
        look(o, SC.vf[i] < 0 ? 0 : .52, 0, 0, 1.8);
      },
      (i, o) => {                                       // 3D: a point cloud of the scene
        const a = sceneAt(i, false, shift, main, q), i3 = 3 * i;
        local(o, q[0] + GAU[i3] * .007, q[1] + GAU[i3 + 1] * .007, q[2] + GAU[i3 + 2] * .005, f);
        look(o, (SC.kind[i] === KX ? .18 : .5) * (SC.kind[i] === KX ? 1 : a), 0, 0, 1.9);
      },
      (i, o) => {                                       // physics: collision shapes; the objects in orange
        const k = SC.kind[i];
        if (k === KX) {
          const h = main.held, g = .022;
          boxEdge(SC.b[3 * i], h[0] - g, h[1] - g, h[2] - g, h[0] + PACK.l + g, h[1] + PACK.w + g, h[2] + PACK.h + g, q);
          local(o, q[0], q[1], q[2], f); return look(o, .5 * h[3], .9, 0, 1.8);
        }
        const a = sceneAt(i, true, shift, main, q);
        local(o, q[0], q[1], q[2], f);
        look(o, .58 * a, isObject(k) ? .8 : 0, 0, 1.9);
      },
      (i, o) => {                                       // rewards: the goal, the path to it, a success mark
        const k = SC.kind[i], i3 = 3 * i;
        if (k === KX) {
          if (SC.b[i3 + 2] < .72) {
            const u = frac(SC.b[i3] + T * .22); arcAt(u, 0, 0, q); local(o, q[0], q[1], q[2], f);
            return look(o, .55 * smooth(u / .05) * smooth((1 - u) / .05), .5 * (1 - u), .9 * smooth((u - .3) / .7), 1.7, 1);
          }
          const a = SC.b[i3] * 6.2832 + T * .4, r = .075 * (1 + .1 * Math.sin(T * 3));
          local(o, PLACE[0] + Math.cos(a) * r, PLACE[1] + Math.sin(a) * r, PLACE[2] + .2, f);
          return look(o, .5 * (.6 + .4 * Math.sin(T * 3)), 0, .9, 1.8);
        }
        if (SC.rim[i]) { sceneAt(i, true, shift, main, q); local(o, q[0], q[1], q[2], f); return look(o, .62, 0, .9, 1.9); }
        const a = sceneAt(i, false, shift, main, q);
        local(o, q[0], q[1], q[2], f);
        if (k === KH) return look(o, .55 * a, .8, 0, 1.8);
        look(o, .24, 0, 0, 1.6);
      },
      (i, o) => {                                       // RL: many copies, each trying; the successes in green
        const c = i % C, col = c % cols, row = Math.floor(c / cols), p = copies[c], k = SC.kind[i];
        const ox = (col - (cols - 1) / 2) * 1.12, oz = (row - (rows - 1) / 2) * .66, ok = cOk[c];   // fits the frame
        if (k === KX) {
          const u = frac(SC.b[3 * i] + T * .3); arcAt(u, p.dx, p.dy, q); local(o, q[0], q[1], q[2], f, .3, ox, oz);
          return look(o, .5 * smooth(u / .06) * smooth((1 - u) / .06), ok ? 0 : .55, ok ? .9 * smooth((u - .3) / .7) : 0, 1.5, 1);
        }
        const a = sceneAt(i, false, shift + c * .73, p, q);
        local(o, q[0], q[1], q[2], f, .3, ox, oz);
        if (SC.rim[i] && ok && p.ph > .45 && p.ph < .8) return look(o, .6, 0, .9, 1.6);
        look(o, (k === KH ? .6 : .45) * a, k === KH ? .8 : 0, 0, 1.6);
      },
    ];

    return {
      push: .7, still: { slot: () => 0, frame: () => f },
      setMode(m) { wm.fill(0); wm[m] = 1; mode = m; },
      highlight(on) {
        const s = on ? mode : -1;
        if (s !== shown) { lis.forEach((li, k) => li.classList.toggle('is-shown', k === s)); shown = s; }
      },
      prep() {
        const p = prog(rects.how);
        if (DT > 0) mode = hover.how >= 0 ? hover.how : clamp(Math.floor((p - .06) / .74 * 5), 0, 4);
        const ke = ease(5, DT);
        for (let m = 0; m < 5; m++) wm[m] += ((m === mode ? 1 : 0) - wm[m]) * ke;
        const run = wm[2] + wm[3] + wm[4];
        shift += DT * .1 * run; ph = frac(ph + DT * .2 * (.25 + run));
        setPose(main, ph, 0, 0);
        if (wm[4] > .003) {
          rlTime += DT * wm[4];
          const rate = .3 + .6 * (1 - Math.exp(-rlTime / 10));
          for (let c = 0; c < C; c++) {
            const cyc = T * .26 + c * .37, ep = Math.floor(cyc), ok = hash(c + 1, ep) < rate, a = hash(ep, c + 1) * 6.2832;
            cOk[c] = ok ? 1 : 0; setPose(copies[c], frac(cyc), ok ? 0 : Math.cos(a) * .16, ok ? 0 : Math.sin(a) * .12 + .14);
          }
        }
        const r = box0(rects.sceneHow), x = X(r.x + r.w / 2), y = Y(r.y + r.h * .5 - scrollY), s = Math.min(r.w / 4.0, r.h / 1.75) / unit;
        setFrame(f, x, y, s, -.62 + .1 * Math.sin(T * .12) + PX * .25, .58 - PY * .15);
        setFrame(fv, x, y, s, PX * .2, -PY * .12);
      },
      at(i, o) {
        acc.fill(0); let sw = 0;
        for (let m = 0; m < 5; m++) {
          const w = wm[m]; if (w < .004) continue;
          MODES[m](i, tmp); sw += w;
          for (let c = 0; c < 8; c++) acc[c] += tmp[c] * w;
        }
        for (let c = 0; c < 8; c++) o[c] = acc[c] / sw;
      },
    };
  }

  /* ───────────── same task, two worlds: the three figures, drawn as point clouds in their frames ─────────────
     Real: the raw cloud, cropped like a frame of video; the cursor (or hovering "Rebuilt") reveals the geometry rebuilt from it.
     Rebuilt: clean outlines, the packs as physical objects in orange, some with their collision boxes.
     Simulated: the belt runs and two arms take turns placing packs; each path lights green. */
  let SXv = 0, SYv = 0;
  // where a point lands on screen; with a formation given, the perspective is taken around that formation's centre,
  // so a figure looks the same wherever it is on the page (used for the still drawing and the video crop)
  function toScreen(o, f) {
    const sc = D / (D - o[2]);
    if (f) { SXv = W / 2 + (f.x + (o[0] - f.x) * sc) * unit; SYv = H / 2 - (f.y + (o[1] - f.y) * sc) * unit; }
    else { SXv = W / 2 + o[0] * sc * unit; SYv = H / 2 - o[1] * sc * unit; }
  }
  const BOXED = [3, 8, 12];                          // belt packs drawn with their collision boxes in "Rebuilt"
  function worldsStage() {
    const fr = [frame(), frame(), frame()], foc = new Float32Array(3), tmp = new Float32Array(8), q = new Float32Array(3);
    const still = makePose(), pA = makePose(), pB = makePose(); setPose(still, .3, 0, 0);
    const box = [0, 1, 2].map(() => ({ x: 0, y: 0, w: 1, h: 1 }));
    const nD = Math.round(N * .03);
    let shift = 0, ph = 0, lx = -1e4, ly = -1e4, lr = 0;
    const local = (o, x, y, z, f) => place(o, x - CX, z - CZ, y - CY, f);
    const look = (o, a, or, gr, sz, fl = 0) => { o[3] = a; o[4] = or; o[5] = gr; o[6] = sz; o[7] = fl; };
    return {
      push: .55, nD, frames: fr,
      prep() {
        for (let c = 0; c < 3; c++) foc[c] += ((hover.worlds === c ? 1 : 0) - foc[c]) * ease(4, DT);
        shift += DT * .12 * (1 + foc[2]); ph = frac(ph + DT * .2 * (1 + .5 * foc[2]));
        setPose(pA, ph, 0, 0, ARM_A); setPose(pB, frac(ph + .5), 0, 0, ARM_B);
        const g = groups.figs || [], yaw = PX * .2, pitch = -PY * .12;
        for (let c = 0; c < 3; c++) {
          const r = g[c] || { x: W * (.2 + .3 * c) - 100, y: scrollY + H * .4, w: 200, h: 157 }, bx = box[c];
          bx.x = r.x; bx.y = r.y - scrollY; bx.w = r.w; bx.h = r.h;
          if (c === 0) setFrame(fr[0], X(r.x + r.w * .46), Y(r.y + r.h * .5 - scrollY), r.w / unit / 2.4, -.3 + yaw, .45 + pitch);   // closer, like a camera
          else setFrame(fr[c], X(r.x + r.w * .5), Y(r.y + r.h * .5 - scrollY), r.w / unit / 2.95, -.58 + yaw, .62 + pitch);
        }
        lx = mIn ? mx : -1e4; ly = my; lr = clamp(box[0].w * .28, 60, 120);
      },
      at(i, o) {
        if (i >= N - nD) return dust(i, o, .1);
        const c = i % 3, k = SC.kind[i], i3 = 3 * i, bx = box[c], lift = 1 + .45 * foc[c];
        if (c === 0) {
          if (k === KX) {                               // the edge of the picture, dotted
            const u = SC.b[i3] * 4, sd = Math.floor(u), v = u - sd;
            const px = sd === 0 ? bx.x + v * bx.w : sd === 1 ? bx.x + bx.w - 2 : sd === 2 ? bx.x + (1 - v) * bx.w : bx.x + 2;
            const py = sd === 0 ? bx.y + 2 : sd === 1 ? bx.y + v * bx.h : sd === 2 ? bx.y + bx.h - 2 : bx.y + (1 - v) * bx.h;
            o[0] = X(px); o[1] = Y(py); o[2] = 0; return look(o, .45 * lift, 0, 0, 1.5);
          }
          sceneAt(i, false, 0, still, q);
          local(o, q[0] + GAU[i3] * .02, q[1] + GAU[i3 + 1] * .02, q[2] + GAU[i3 + 2] * .013, fr[0]);
          toScreen(o, fr[0]);
          const inside = SXv > bx.x + 4 && SXv < bx.x + bx.w - 4 && SYv > bx.y + 4 && SYv < bx.y + bx.h - 4;
          let r = foc[1];
          if (mIn) r = Math.max(r, 1 - smooth((Math.hypot(SXv - lx, SYv - ly) - lr * .55) / (lr * .45)));
          if (r > .002) {
            sceneAt(i, true, 0, still, q); local(tmp, q[0], q[1], q[2], fr[0]);
            o[0] = lerp(o[0], tmp[0], r); o[1] = lerp(o[1], tmp[1], r); o[2] = lerp(o[2], tmp[2], r);
          }
          return look(o, inside ? lerp(GAU[i3 + 2] > .4 ? .16 : .5, .65, r) * lift : 0, r * (isObject(k) ? .75 : 0), 0, 1.8);
        }
        if (c === 1) {
          if (k === KX) {                               // collision boxes around a few packs and the carried one
            const n = Math.floor(SC.b[i3 + 1] * 4), gp = .016;
            let x0, y0, z0;
            if (n < 3) { x0 = BELT[BOXED[n]][0]; y0 = BELT[BOXED[n]][1]; z0 = LINE.top; } else { x0 = still.held[0]; y0 = still.held[1]; z0 = still.held[2]; }
            boxEdge(SC.b[i3], x0 - gp, y0 - gp, z0 - gp, x0 + PACK.l + gp, y0 + PACK.w + gp, z0 + PACK.h + gp, q);
            local(o, q[0], q[1], q[2], fr[1]); return look(o, .45 * lift, .9, 0, 1.4);
          }
          const a = sceneAt(i, true, 0, still, q);
          local(o, q[0], q[1], q[2], fr[1]);
          return look(o, .58 * a * lift, isObject(k) ? .78 : 0, 0, 1.8);
        }
        const second = ((i / 3) | 0) & 1, pose = second ? pB : pA, A = second ? ARM_B : ARM_A;
        if (k === KX) {                                 // each arm's path to the crate, green as the pack arrives
          const u = frac(SC.b[i3] + T * .3); arcAt(u, 0, 0, q, A); local(o, q[0], q[1], q[2], fr[2]);
          return look(o, .65 * smooth(u / .06) * smooth((1 - u) / .06) * lift, .3 * (1 - u), .95 * smooth((u - .25) / .6), 1.9, 1);
        }
        const a = sceneAt(i, true, shift, pose, q);
        local(o, q[0], q[1], q[2], fr[2]);
        look(o, (k === KA ? .7 : .55) * a * lift, isObject(k) ? .78 : 0, 0, k === KA ? 2.1 : 1.8);   // the arms stand out
      },
    };
  }

  /* ───────────── who it is for: many environments; one made to measure, or many different ones ───────────── */
  function whoStage() {
    const fG = frame(), fS = frame(), fM = frame(), wl = new Float32Array([1, 0, 0]), acc = new Float32Array(8), tmp = new Float32Array(8), q = new Float32Array(3);
    const EG = small ? 4 : 8, cg = small ? 2 : 4, EM = small ? 9 : 24, cm = small ? 3 : 6;
    const poses = Array.from({ length: EM }, makePose), ok = new Uint8Array(EM);
    const mirX = new Int8Array(EM), mirY = new Int8Array(EM), scl = new Float32Array(EM), off = new Float32Array(EM);
    for (let e = 0; e < EM; e++) { mirX[e] = rnd() < .5 ? -1 : 1; mirY[e] = rnd() < .3 ? -1 : 1; scl[e] = .85 + rnd() * .3; off[e] = rnd(); }
    mirX[0] = 1; mirY[0] = 1; scl[0] = 1;
    const env = (i, e, fr, k, ox, oz, o) => {
      const p = poses[e], kd = SC.kind[i];
      if (kd === KX) {
        const u = frac(SC.b[3 * i] + T * .3); arcAt(u, p.dx, p.dy, q);
        place(o, (q[0] - CX) * k * mirX[e] + ox, (q[2] - CZ) * k, (q[1] - CY) * k * mirY[e] + oz, fr);
        o[3] = .45 * smooth(u / .06) * smooth((1 - u) / .06); o[4] = ok[e] ? 0 : .5; o[5] = ok[e] ? .85 * smooth((u - .3) / .7) : 0; o[6] = 1.5; o[7] = 1;
        return;
      }
      const a = sceneAt(i, false, e * .9 + T * .08, p, q), kk = k * scl[e];
      place(o, (q[0] - CX) * kk * mirX[e] + ox, (q[2] - CZ) * kk, (q[1] - CY) * kk * mirY[e] + oz, fr);
      const win = ok[e] && SC.rim[i] && p.ph > .45 && p.ph < .8;
      o[3] = (win ? .62 : kd === KH ? .6 : .46) * a; o[4] = kd === KH ? .8 : 0; o[5] = win ? .9 : 0; o[6] = 1.6; o[7] = 0;
    };
    const LAYOUTS = [
      (i, o) => { const e = i % EG; env(i, e, fG, .32, (e % cg - (cg - 1) / 2) * 1.5, (Math.floor(e / cg) - (EG / cg - 1) / 2) * .9, o); },   // gaps between them
      (i, o) => { if (i % 5 === 4) return dust(i, o, .1); env(i, 0, fS, 1, 0, 0, o); o[3] = Math.min(.75, o[3] * 1.3); o[6] = 1.9; },
      (i, o) => { const e = i % EM; env(i, e, fM, .21, (e % cm - (cm - 1) / 2) * .98, (Math.floor(e / cm) - (EM / cm - 1) / 2) * .6, o); },
    ];
    return {
      push: .6, still: { slot: i => SC.kind[i] === KX ? -1 : 0, frame: () => fG },
      prep() {
        const ke = ease(4, DT), tgt = hover.who === 0 ? 1 : hover.who === 1 ? 2 : 0;
        for (let l = 0; l < 3; l++) wl[l] += ((l === tgt ? 1 : 0) - wl[l]) * ke;
        for (let e = 0; e < EM; e++) {
          const cyc = T * .24 + off[e] * 3, ep = Math.floor(cyc), good = hash(e + 3, ep) < .72, a = hash(ep, e + 3) * 6.2832;
          ok[e] = good ? 1 : 0; setPose(poses[e], frac(cyc), good ? 0 : Math.cos(a) * .16, good ? 0 : Math.sin(a) * .12 + .14);
        }
        const r = box0(rects.sceneWho), cx = X(r.x + r.w / 2), cy = Y(r.y + r.h * .52 - scrollY), wW = r.w / unit, hW = r.h / unit;
        const yaw = -.5 + .08 * Math.sin(T * .1) + PX * .22, pitch = .62 - PY * .14;
        setFrame(fG, cx, cy, Math.min(wW / (cg * 1.5 + .4), hW / (EG / cg * .9 * .6 + .55)), yaw, pitch);
        setFrame(fS, cx, cy, Math.min(wW / 3.9, hW / 1.8), yaw, pitch + .08);
        setFrame(fM, cx, cy, Math.min(wW / (cm * .98 + .4), hW / (EM / cm * .6 * .6 + .45)), yaw, pitch);
      },
      at(i, o) {
        acc.fill(0); let sw = 0;
        for (let l = 0; l < 3; l++) {
          const w = wl[l]; if (w < .004) continue;
          LAYOUTS[l](i, tmp); sw += w;
          for (let c = 0; c < 8; c++) acc[c] += tmp[c] * w;
        }
        for (let c = 0; c < 8; c++) o[c] = acc[c] / sw;
      },
    };
  }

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
      let tm = 0; addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => { draw(); drawFigs(); }, 150); });
    });
    // every illustration in its frame (the three figures, the vision, the problem, how it works, who it is for), drawn once
    const jobs = [], o = new Float32Array(8);
    const cols = [CFG.colors.ink, CFG.colors.orange, CFG.colors.green].map(h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)));
    const drawFigs = () => {
      if (!jobs.length) return;
      W = innerWidth; H = innerHeight; asp = W / H; unit = H / 2; measure();
      const d = Math.min(devicePixelRatio || 1, 2);
      for (const { els, st } of jobs) {
        st.prep();
        const pads = els.map(el => {
          let cv = el.querySelector('canvas.mu-scene-still');
          if (!cv) { cv = document.createElement('canvas'); cv.className = 'mu-scene-still'; cv.setAttribute('aria-hidden', 'true'); el.appendChild(cv); }
          const r = el.getBoundingClientRect(); cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
          const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return { g, r };
        });
        for (let i = 0; i < N; i++) {
          const k = st.still.slot(i); if (k < 0 || k >= pads.length) continue;
          st.at(i, o); if (o[3] < .01) continue;
          const pad = pads[k], r = pad.r; toScreen(o, st.still.frame(i));
          const x = SXv - r.left, y = SYv - r.top; if (x < 0 || y < 0 || x > r.width || y > r.height) continue;
          const c = [0, 1, 2].map(n => Math.round(lerp(lerp(cols[0][n], cols[1][n], o[4]), cols[2][n], o[5])));
          pad.g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${Math.min(1, o[3] * 1.3 * CFG.intensity)})`;
          pad.g.beginPath(); pad.g.arc(x, y, .9, 0, 6.2832); pad.g.fill();
        }
      }
    };
    if (!$('.fig--cloud, .scene')) return;
    fillTables(); SC = buildScene(N);
    const add = (sel, st) => { const els = $$(sel); if (els.length) jobs.push({ els, st }); };
    const ws = worldsStage(); ws.still = { slot: i => i < N - ws.nD ? i % 3 : -1, frame: i => ws.frames[i % 3] };
    const vs = visionStage(); vs.learn = .65;                    // a picture of learning under way: some paths already green
    const hs = howStage(); hs.setMode(2);                        // the physics view
    add('.fig--cloud', ws); add('[data-scene="vision"]', vs); add('.scene--card', problemStage()); add('[data-scene="how"]', hs); add('[data-scene="who"]', whoStage());
    drawFigs();
  }

  if (reduce) return still();

  /* ───────────── WebGL ───────────── */
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'default' });
  if (!gl) return still();
  const prog3 = (() => {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec4 l;varying vec3 v;void main(){gl_Position=vec4(p,0.,1.);gl_PointSize=l.x;v=l.yzw;}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision mediump float;varying vec3 v;uniform float dark;uniform vec3 ink,org,grn,inkD,orgD,grnD;
      void main(){vec2 d=gl_PointCoord-.5;float a=v.x*(1.-smoothstep(.15,.25,dot(d,d)));if(a<.004)discard;
      bool k=gl_FragCoord.y<dark;vec3 c=mix(k?inkD:ink,k?orgD:org,v.y);c=mix(c,k?grnD:grn,v.z);gl_FragColor=vec4(c*a,a);}`));
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  })();
  if (!prog3) return still();
  gl.useProgram(prog3);
  const rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255);
  const U = n => gl.getUniformLocation(prog3, n);
  const COL = CFG.colors;
  [['ink', COL.ink], ['org', COL.orange], ['grn', COL.green], ['inkD', COL.inkOnDark], ['orgD', COL.orangeOnDark], ['grnD', COL.greenOnDark]].forEach(([n, c]) => gl.uniform3fv(U(n), rgb(c)));
  const uDark = U('dark');
  const OUT = new Float32Array(6 * N);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, OUT.byteLength, gl.DYNAMIC_DRAW);
  const aP = gl.getAttribLocation(prog3, 'p'), aL = gl.getAttribLocation(prog3, 'l');
  gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(aL); gl.vertexAttribPointer(aL, 4, gl.FLOAT, false, 24, 8);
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
  let ST = [], how = null, M = N;

  function build(img) {
    resize();
    LOGO_ALL = logoPoints(img, N, false); LOGO_MU = logoPoints(img, N, true);
    const order = Array.from({ length: N }, (_, i) => i).sort(() => rnd() - .5);
    fillTables();
    for (let j = 0; j < N; j++) {
      RANK[j] = order[j]; DEL[j] = .1 + rnd() * .9;
      P[3 * j] = (rnd() * 2 - 1) * asp * 1.5; P[3 * j + 1] = (rnd() * 2 - 1) * 1.5; P[3 * j + 2] = rnd() * 1.6 - 1.2;
    }
    SC = buildScene(N); projectVideo();
    how = howStage();
    ST = [logoStage(heroSpot, LOGO_ALL, 1.5, 165), ambient, visionStage(), problemStage(), how, worldsStage(), whoStage(), logoStage(contactSpot, LOGO_MU, 1.2, 135)];
    // each formation hands out its points from left to right, so particles travel to nearby places between sections
    const o = new Float32Array(8), xs = new Float32Array(N), idx = new Int32Array(N);
    for (const st of ST) {
      st.prep();
      for (let i = 0; i < N; i++) { st.at(i, o); xs[i] = o[0] + o[1] * .15; idx[i] = i; }
      idx.sort((a, b) => xs[a] - xs[b]);
      st.map = new Int32Array(N);
      for (let j = 0; j < N; j++) st.map[j] = idx[RANK[j]];
    }
  }

  /* where the reading is: 0 = opening, 1 = backers, ... 7 = contact; fractions are hand-overs */
  function stageCoord() {
    // a hand-over starts as a section comes up from the bottom and ends before its heading reaches the middle
    const m = scrollY + H * .5, h = H * .25;
    const B = [rects.trust, rects.vision, rects.problem, rects.how, rects.worlds, rects.who, rects.close].map(r => r ? r.y - H * .15 : 1e9);
    B[0] = Math.max(B[0], H * .5 + h + 1);           // never handed over on arrival
    let q = 0;
    for (let s = 0; s < B.length; s++) {
      if (m >= B[s] + h) q = s + 1;
      else { if (m > B[s] - h) q = s + (m - B[s] + h) / (2 * h); break; }
    }
    return q;
  }

  const oA = new Float32Array(8), oB = new Float32Array(8);
  let raf = 0, last = 0, frames = 0, slowFrames = 0, cutBack = 0, ms = 0;
  function step(now) {
    raf = requestAnimationFrame(step);
    const t0 = performance.now(), gap = now - last, dt = Math.min(gap / 1000, 1 / 24) || 1 / 60;
    last = now; DT = dt; T += dt; frames++;
    // fewer particles if the machine cannot keep up
    if (frames > 30 && cutBack < 3) {
      if (gap > 26) slowFrames++;
      if (frames % 120 === 0) { if (slowFrames > 60) { M = Math.max(Math.round(N * .35), Math.round(M * .7)); cutBack++; } slowFrames = 0; }
    }
    const ke = ease(2.5, dt), tx = mIn ? mx / W * 2 - 1 : 0, ty = mIn ? my / H * 2 - 1 : 0;
    PX += (tx - PX) * ke; PY += (ty - PY) * ke;
    visibleLines();

    const q = stageCoord(), last1 = ST.length - 1;
    let a = Math.min(Math.floor(q), last1); const w = a >= last1 ? 0 : smooth(q - a);
    const A = ST[a], B = ST[Math.min(a + 1, last1)];
    A.prep(); if (w > .001) B.prep();
    how.highlight((w < .5 ? A : B) === how);
    const push = lerp(A.push, B.push, w) * 7 * CFG.motion, bulge = Math.sin(Math.PI * w) * .1, intro = smooth(T / .9);
    const R = lerp(A.radius || 115, B.radius || 115, w) * (small ? .85 : 1), R2 = R * R, hw = W / 2, hh = H / 2, ndx = 2 / W, ndy = 2 / H, ink = CFG.intensity * intro;

    let lagSum = 0;
    for (let j = 0; j < M; j++) {
      A.at(A.map[j], oA);
      if (w > .001) {
        B.at(B.map[j], oB);
        for (let c = 0; c < 8; c++) oA[c] += (oB[c] - oA[c]) * w;
        const g3 = 3 * j; oA[0] += GAU[g3] * bulge; oA[1] += GAU[g3 + 1] * bulge; oA[2] += GAU[g3 + 2] * bulge * .5;
      }
      const j3 = 3 * j, j2 = 2 * j, fl = oA[7];
      let px = P[j3], py = P[j3 + 1], pz = P[j3 + 2], vx = V[j3], vy = V[j3 + 1], vz = V[j3 + 2];
      // a particle moves with its target (scrolling, hand-overs, paths), so it is never late;
      // the springs only bring it back after the cursor, and gather the logo at the start
      if (fed) { px += oA[0] - PT[j3]; py += oA[1] - PT[j3 + 1]; pz += oA[2] - PT[j3 + 2]; }
      PT[j3] = oA[0]; PT[j3 + 1] = oA[1]; PT[j3 + 2] = oA[2];
      const ramp = smooth((T - DEL[j]) / 1.1), K = 28 * (1 + .35 * RN[j2]) * (1 + 2.2 * fl) * ramp, Cd = 2 * Math.sqrt(K) * .78;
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
        if (fl > .01) { const dd = Math.hypot(oA[0] - px, oA[1] - py); al *= 1 - fl * smooth((dd - .03) / .12); }
        if (sx > -10 && sx < W + 10 && sy > -10 && sy < H + 10) al *= maskAt(sx, sy); else al = 0;
      }
      const o6 = 6 * j;
      OUT[o6] = sx * ndx - 1; OUT[o6 + 1] = 1 - sy * ndy; OUT[o6 + 2] = oA[6] * (.9 + .2 * RN[j2 + 1]) * sc * dpr;
      OUT[o6 + 3] = al; OUT[o6 + 4] = oA[4]; OUT[o6 + 5] = oA[5];
    }

    const close = rects.close;
    gl.uniform1f(uDark, close ? (H - (close.y - scrollY)) * dpr : -1);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, OUT.subarray(0, 6 * M));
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
    const bind = (sel, key) => $$(sel).forEach((el, k) => {
      el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') hover[key] = k; });
      el.addEventListener('pointerleave', () => { if (hover[key] === k) hover[key] = -1; });
    });
    bind('.trio li', 'problem'); bind('.pipe li', 'how'); bind('.panel', 'worlds'); bind('.who', 'who');
    window.__muField = { stats: () => ({ particles: N, drawn: M, msPerFrame: +ms.toFixed(2), stage: +stageCoord().toFixed(2), frames, lagPx: +(lag * unit).toFixed(1) }) };
    start();
  });
})();

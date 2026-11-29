/* Model Utility: section outline and quiet entrances. No dependencies. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* the film: a play button over the poster, until it starts */
  const film = document.querySelector('.film video'), play = document.querySelector('.film-play');
  if (film && play) {
    film.controls = false;
    play.hidden = false;
    play.addEventListener('click', () => film.play());
    film.addEventListener('play', () => { play.hidden = true; film.controls = true; });
  }

  /* request a pilot: the form's data-endpoint emails each request to contact@modelutility.com
     (FormSubmit's relay; tools/pilot-form.gs is a Gmail alternative). The visitor's email app is never opened. */
  const form = document.querySelector('.pilot-form');
  if (form) {
    const status = form.querySelector('.pilot-status'), button = form.querySelector('button[type="submit"]');
    const to = 'contact@modelutility.com';
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      if (d._honey) return;                                // the hidden field: only robots fill it in
      const endpoint = form.dataset.endpoint;
      if (!endpoint) { status.textContent = `Please write to ${to}.`; return; }
      status.textContent = 'Sending…';
      button.disabled = true;
      try {
        let r;
        if (endpoint.includes('script.google.com')) {      // the Gmail script reads a plain form post
          r = await fetch(endpoint, { method: 'POST', body: new URLSearchParams(new FormData(form)) });
        } else {
          r = await fetch(endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              Name: d.name, Company: d.company, 'Work email': d.email, 'Tell us more': d.more || '-',
              _replyto: d.email, _subject: `Pilot request: ${d.company}`, _template: 'table', _captcha: 'false',
            }),
          });
        }
        const answer = await r.json().catch(() => ({}));
        if (!r.ok || !(answer.ok === true || answer.success === true || answer.success === 'true')) throw new Error(answer.message || answer.error || String(r.status));
        form.reset();
        status.textContent = 'Thank you. Your request has reached us and we will be in touch soon.';
      } catch (err) {
        status.textContent = `That did not go through. Please try again in a moment, or write to ${to}.`;
      } finally {
        button.disabled = false;
      }
    });
  }
  if (!('IntersectionObserver' in window)) return;

  /* highlight the section being read */
  const links = $$('.outline a[href^="#"]');
  const byId = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
  const spy = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      links.forEach(a => a.classList.remove('on'));
      const a = byId.get(e.target.id);
      if (a) a.classList.add('on');
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id], .close').forEach(s => spy.observe(s));

  /* let things arrive as they are reached */
  if (reduce) return;
  const items = $$('.brand, .hero h1, .lede, .hero .cta, .film, .trust h2, .backers, .band h2, .sub, .vs, .take, .note, .trio li, .pipe li, .panel, .tag-note, .who, .close h2, .pilot');
  const show = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); show.unobserve(e.target); }
  }, { rootMargin: '0px 0px -6% 0px' });
  items.forEach(el => {
    el.classList.add('rv');
    const sib = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
    if (el.matches('.trio li, .pipe li, .panel, .who')) el.style.transitionDelay = (sib * 90) + 'ms';
    show.observe(el);
  });
})();

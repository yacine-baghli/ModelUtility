/* Model Utility: section outline and quiet entrances. No dependencies. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* request a pilot: the form's data-endpoint emails each request to contact@modelutility.com
     (FormSubmit's relay; tools/pilot-form.gs is a Gmail alternative). The visitor's email app is never opened. */
  const form = document.querySelector('.pilot-form');
  if (form) {
    const status = form.querySelector('.pilot-status'), button = form.querySelector('button[type="submit"]');
    const to = 'contact@modelutility.com';
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (button.disabled) return;
      const d = Object.fromEntries(new FormData(form));
      if (d._honey) return;                                // the hidden field: only robots fill it in
      const endpoint = form.dataset.endpoint;
      if (!endpoint) { status.textContent = `Please write to ${to}.`; return; }
      const controller = new AbortController();
      const { signal } = controller;
      const timeout = setTimeout(() => controller.abort(), 20_000);
      status.textContent = 'Sending…';
      button.disabled = true;
      try {
        let r;
        if (endpoint.includes('script.google.com')) {      // the Gmail script reads a plain form post
          r = await fetch(endpoint, { method: 'POST', signal, body: new URLSearchParams(new FormData(form)) });
        } else {
          r = await fetch(endpoint, {
            method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              Name: d.name, Company: d.company, 'Work email': d.email, 'Tell us more': d.more || '-',
              _replyto: d.email, _subject: `Pilot request: ${d.company}`, _template: 'table', _captcha: 'false',
            }),
          });
        }
        const answer = await r.json().catch(() => ({}));
        if (!r.ok || !(answer.ok === true || answer.success === true || answer.success === 'true')) throw new Error(answer.message || answer.error || String(r.status));
        form.reset();
        status.textContent = 'Request sent. Thank you.';
      } catch {
        status.textContent = signal.aborted ? 'No response. Try again.' : 'Couldn’t send. Try again.';
      } finally {
        clearTimeout(timeout);
        button.disabled = false;
      }
    });
  }
  if (!('IntersectionObserver' in window)) return;

  /* highlight Contact while its section is in view */
  const contact = document.querySelector('.outline a[href="#contact"]');
  const spy = new IntersectionObserver(([entry]) => {
    contact.classList.toggle('on', entry.isIntersecting);
  }, { rootMargin: '-45% 0px -50% 0px' });
  spy.observe(document.querySelector('#contact'));

  /* let things arrive as they are reached */
  if (reduce) return;
  const items = $$('.brand, .hero h1, .hero .cta, .intro h2, .intro p, .close h2, .pilot-intro, .pilot-form');
  const show = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); show.unobserve(e.target); }
  }, { rootMargin: '0px 0px -6% 0px' });
  items.forEach(el => {
    el.classList.add('rv');
    show.observe(el);
  });
})();

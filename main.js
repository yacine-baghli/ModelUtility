/* Model Utility: section outline and quiet entrances. No dependencies. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const form = document.querySelector('.pilot-form');
  if (form) {
    const status = document.querySelector('.pilot-status');
    const submit = form.querySelector('[type="submit"]');
    const copy = form.querySelector('.pilot-copy');
    const address = new URL(form.action).pathname;
    let endpoint = form.dataset.endpoint;
    const draftLabel = submit.textContent;
    if (endpoint) submit.textContent = 'Request a pilot';
    copy.hidden = Boolean(endpoint);

    function request() {
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      if (data.get('_honey')) return;
      const { name, company, email, more } = Object.fromEntries(data);
      const subject = 'Pilot request — ' + company.trim();
      const body = [
        'Name: ' + name.trim(), 'Lab or company: ' + company.trim(),
        'Work email: ' + email.trim(), '', more.trim(),
      ].join('\n').trim().replace(/\r?\n/g, '\r\n');
      return { data, subject, body };
    }

    function showText(body) {
      const text = document.createElement('textarea');
      text.readOnly = true;
      text.value = body;
      text.setAttribute('aria-label', 'Pilot request to copy');
      status.replaceChildren('Copy this into an email to ' + address + '.', text);
      text.focus();
      text.select();
    }

    copy.addEventListener('click', async () => {
      const draft = request();
      if (!draft) return;
      try {
        await navigator.clipboard.writeText(draft.body);
        status.textContent = 'Copied. Paste into your email.';
      } catch {
        showText(draft.body);
      }
    });

    form.addEventListener('input', () => { status.textContent = ''; });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (submit.disabled) return;
      const draft = request();
      if (!draft) return;

      // A draft still requires the visitor to press Send in their email app.
      if (!endpoint) {
        const link = document.createElement('a');
        link.href = 'mailto:' + address + '?subject=' + encodeURIComponent(draft.subject)
          + '&body=' + encodeURIComponent(draft.body);
        if (link.href.length > 2000) return showText(draft.body);
        status.textContent = 'Send the draft in your email app.';
        document.body.append(link);
        link.click();
        link.remove();
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      status.textContent = 'Sending…';
      submit.disabled = true;
      try {
        const response = await fetch(endpoint, {
          method: 'POST', signal: controller.signal, body: new URLSearchParams(draft.data),
        });
        if (!response.ok || (await response.json()).ok !== true) throw new Error('Delivery not confirmed');
        form.reset();
        status.textContent = 'Request sent. Thank you.';
      } catch {
        endpoint = null;
        submit.textContent = draftLabel;
        copy.hidden = false;
        status.textContent = 'No confirmation. Send by email.';
      } finally {
        clearTimeout(timeout);
        submit.disabled = false;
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

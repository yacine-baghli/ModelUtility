# Model Utility

The Model Utility website: a static page, no build step.

- `index.html`, `styles.css`, `main.js`: the page.
- `media/`: the logo (`mu-logo.png`, `mu-logo-on-dark.png`), the browser-tab icon and the share card.
  `ef-logo.svg` is the Entrepreneurs First logo, their own file, recoloured purple (`#7c3aed`).
  The archived film and poster stay in the repository. `.vercelignore` excludes both from deployment.
- `tools/make-logo.py`: makes the logo files in `media/` from the source drawing (black on white).
  `python tools/make-logo.py path/to/Mu.png` (needs Pillow).
- `tools/og-card.html` is the link preview. To refresh `media/og.png`, serve the site locally and capture
  that page at 1200 × 630 pixels after the fonts load.

`particles.js` draws the Mμ logo in the hero and, on wide screens, the μ beside the pilot form.
The particles scatter behind the text between them and react to the pointer or a finger.
Settings are at the top of the file (`density`, `intensity`, `motion`, colours), or set `data-density`,
`data-intensity` or `data-motion` on the canvas. With reduced motion or without WebGL the hero shows
a still dotted logo. There are fewer particles on phones and slower machines, and they stop when
the tab is hidden.

The "Request a pilot" form emails each request to contact@modelutility.com through FormSubmit
(formsubmit.co), a free relay: `main.js` posts the form to its `data-endpoint`, and the reply-to is the
visitor's address, so "Reply" answers them. The visitor's email app is never opened. FormSubmit needs a
one-time "Activate Form" click in the first email it sends to contact@modelutility.com, and one per site
address it is used from. A hidden field catches robots. `tools/pilot-form.gs` is an alternative that sends
through your own Gmail instead (setup steps at the top of the file): to switch, put its web app URL in
`data-endpoint`.

To preview, serve the folder (`python -m http.server`) and open http://localhost:8000; opened straight from
disk the page works but shows no particles, because the browser will not let the script read the logo file. The site is deployed on Vercel from this repository.

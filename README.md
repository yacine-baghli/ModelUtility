# Model Utility

The Model Utility website is a static page with two screens and no build step.
The first pairs the headline with the introduction. The second contains the pilot form,
email address and footnote. The sections grow as needed for zoom and larger text.

- `index.html`, `styles.css`, `main.js`: the page.
- `media/`: the logo (`mu-logo.png`, `mu-logo-on-dark.png`), the browser-tab icon and the share card.
  The archived film and poster stay in the repository. `.vercelignore` excludes both from deployment.
- `tools/make-logo.py`: makes the logo files in `media/` from the source drawing (black on white).
  `python tools/make-logo.py path/to/Mu.png` (needs Pillow).
- `tools/og-card.html` is the link preview. To refresh `media/og.png`, serve the site locally and capture
  that page at 1200 × 630 pixels after the fonts load.

`particles.js` draws the Mμ logo in the hero and, when there is room, the μ beside the pilot form.
The particles scatter behind the text between them and react to the pointer or a finger.
Settings are at the top of the file (`density`, `intensity`, `motion`, colours), or set `data-density`,
`data-intensity` or `data-motion` on the canvas. With reduced motion or without WebGL the hero shows
a still dotted logo. There are fewer particles on phones and slower machines, and they stop when
the tab is hidden.

The "Request a pilot" form emails each request to contact@modelutility.com through FormSubmit
(formsubmit.co), a free relay: `main.js` posts the form to its `data-endpoint`, and the reply-to is the
visitor's address, so "Reply" answers them. A failed request keeps the entered values and the
send button becomes available again after a 20-second timeout. FormSubmit needs a
one-time "Activate Form" click in the first email it sends to contact@modelutility.com, and one per site
address it is used from. A hidden field catches robots. `tools/pilot-form.gs` is an alternative that sends
through your own Gmail instead (setup steps at the top of the file): to switch, put its web app URL in
`data-endpoint`.

## Preview and check

Run `python3 -m http.server 8000 --bind 127.0.0.1` and open http://127.0.0.1:8000/.
Opening the page from disk can prevent the browser from reading the logo pixels. In that case,
or when JavaScript is disabled, a static logo fills the same space.

With Playwright and its Chromium and WebKit browsers installed, run `node tools/check.cjs`.
It checks both sections at 42 viewport sizes, follows the navigation links and simulates
an unsuccessful submission followed by a successful retry. It intercepts form submissions
locally. No email is sent. The site deploys to Vercel from this repository.

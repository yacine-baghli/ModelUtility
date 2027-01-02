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

The pilot form prepares an email to contact@modelutility.com. Visitors press Send in their email app,
or use **Copy request** to paste their details into webmail. The form keeps the original text and
offers a selectable copy if clipboard access is unavailable or the draft is too long for a mail link.

For automatic delivery, authorize and deploy `tools/pilot-form.gs` in the Model Utility Google Workspace.
Follow the steps at the top of that file and add the resulting web app URL as the form's `data-endpoint`.
Keep the `mailto:` action for browsers with JavaScript turned off. The form clears only after the sender
confirms acceptance. A failed request or a 20-second timeout makes the draft and copy options available.

## Preview and check

Run `python3 -m http.server 8000 --bind 127.0.0.1` and open http://127.0.0.1:8000/.
Opening the page from disk can prevent the browser from reading the logo pixels. In that case,
or when JavaScript is disabled, a static logo fills the same space.

With Playwright and its Chromium and WebKit browsers installed, run `node tools/check.cjs`.
It checks both sections at 42 viewport sizes, follows the navigation links, inspects the prepared
email and tests copying and manual selection. It simulates both a failed and a successful sender
response. Tests run locally without opening an email app, sending email or writing to the system
clipboard. The site deploys to Vercel from this repository.

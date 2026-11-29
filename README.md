# Model Utility

The Model Utility website: a static page, no build step.

- `index.html`, `styles.css`, `main.js`: the page.
- `media/`: the logo (`mu-logo.png`, `mu-logo-on-dark.png`), the browser-tab icon and the share card.
  `ef-logo.svg` is the Entrepreneurs First logo, their own file, recoloured purple (`#7c3aed`).
  `model-utility-film.mp4` and `film-poster.jpg` are the two-minute film, no longer shown on the page (removed
  2026-11-29); they are kept here in case it comes back.
- `tools/make-logo.py`: makes the logo files in `media/` from the source drawing (black on white).
  `python tools/make-logo.py path/to/Mu.png` (needs Pillow).
- `tools/scene.mjs`: the drawing kit and the scene the figures show (a packing line), as functions that
  return SVG.
- `tools/build-art.mjs`: draws the packing-line figures from that scene and writes the share card's page
  (`tools/og-card.html`). To refresh `media/og.png`, take a 1200 x 630 screenshot of that page (the command is in
  the script). The page itself no longer shows the drawings: its three figures are point clouds (below).

`particles.js` draws the moving particles behind the page on one fixed canvas (plain WebGL, no library).
They start as the Mμ logo, sampled from `media/mu-logo.png`, and become an illustration for each section,
drawn inside an empty frame on the page (`.scene`): paths to a goal for the vision, three clusters above the
problem cards, the packing line of `tools/scene.mjs` for how it works (one view per step), many environments
for who it is for, and the μ again under the pilot form. They also draw the three
figures of "Same task, two worlds" as point clouds in their frames: the raw cloud cropped like video (the
cursor reveals the rebuilt geometry), the rebuilt scene with its collision boxes, and the simulation with two
arms. Hovering the problem cards, the five steps, the figures or the two customer cards changes the
formation; on phones a finger acts as the cursor. The particles fade behind text so it stays readable.
Settings are at the top of the file (`density`, `intensity`, `motion`, colours), or set `data-density`,
`data-intensity` or `data-motion` on the canvas. With "reduce motion" turned on, or without WebGL, the page
shows a still dotted logo and every illustration drawn once, still. There are fewer particles on phones
and slower machines, and they stop when the tab is hidden. Everything they draw is an illustration (the
footer says so), not output from our software.

The "Request a pilot" form emails each request to contact@modelutility.com through FormSubmit
(formsubmit.co), a free relay: `main.js` posts the form to its `data-endpoint`, and the reply-to is the
visitor's address, so "Reply" answers them. The visitor's email app is never opened. FormSubmit needs a
one-time "Activate Form" click in the first email it sends to contact@modelutility.com, and one per site
address it is used from. A hidden field catches robots. `tools/pilot-form.gs` is an alternative that sends
through your own Gmail instead (setup steps at the top of the file): to switch, put its web app URL in
`data-endpoint`.

To preview, serve the folder (`python -m http.server`) and open http://localhost:8000; opened straight from
disk the page works but shows no particles, because the browser will not let the script read the logo file. The site is deployed on Vercel from this repository.

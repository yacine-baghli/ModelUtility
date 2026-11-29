# Model Utility

The Model Utility website: a static page, no build step.

- `index.html`, `styles.css`, `main.js`: the page.
- `media/`: the logo (`mu-logo.png`, `mu-logo-on-dark.png`), the browser-tab icon and the share card.
  `ef-logo.svg` is the Entrepreneurs First logo, their own file, recoloured purple (`#7c3aed`).
  `model-utility-film.mp4` and `film-poster.jpg` are the film at the top of the page and the picture
  shown before it plays. The film is made outside this repository, with the drawing kit in `tools/scene.mjs`.
- `tools/make-logo.py`: makes the logo files in `media/` from the source drawing (black on white).
  `python tools/make-logo.py path/to/Mu.png` (needs Pillow).
- `tools/scene.mjs`: the drawing kit and the scene the figures show (a packing line), as functions that
  return SVG.
- `tools/build-art.mjs`: draws the three hero figures from that scene and writes them into `index.html`,
  and writes the share card's page. After changing a drawing, run `node tools/build-art.mjs`. To refresh
  `media/og.png`, take a 1200 x 630 screenshot of `tools/og-card.html` (the command is in the script).

`particles.js` draws the moving particles behind the page on one fixed canvas (plain WebGL, no library).
They start as the Mu logo, sampled from `media/mu-logo.png`, become a formation for each section (paths to
a goal for the vision, three clusters for the problem, the packing line of `tools/scene.mjs` for how it
works, the raw scan beside the simulation, many environments for who it is for) and end as the logo again
under the pilot form. Hovering the problem cards, the five steps, the figures or the two customer cards
changes the formation. The particles fade behind text so it stays readable. Settings are at the top of the
file (`density`, `intensity`, `motion`, colours), or set `data-density`, `data-intensity` or `data-motion`
on the canvas. With "reduce motion" turned on, or without WebGL, the page shows a still, dotted logo
instead. There are fewer particles on phones and slower machines, and stop when the tab is hidden. Everything
they draw is an illustration (the footer says so), not output from our software.

The "Request a pilot" form sends each request through Gmail to contact@modelutility.com, using the small
Google Apps Script in `tools/pilot-form.gs` (setup steps at the top of that file). The script's web app URL
goes in the form's `data-endpoint` in `index.html`. The person's address is set as the reply-to, so "Reply"
answers them. Without that URL, or if sending fails, `main.js` opens the visitor's email app with the
request written out instead. A hidden field catches robots, and the script sends at most 40 requests an hour.

To preview, serve the folder (`python -m http.server`) and open http://localhost:8000; opened straight from
disk the page works but shows no particles, because the browser will not let the script read the logo file. The site is deployed on Vercel from this repository.

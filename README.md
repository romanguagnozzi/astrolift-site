# AstroLift website

Sponsors for student aerospace teams. Plain HTML, CSS and JavaScript. No framework and no build step: open `index.html` in a browser and everything except the waitlist form works.

## Add a team

Edit one file: `data/teams.js`. Instructions are at the top of it. The board, cards, search, filters and homepage preview update by themselves. Only add a team after it has agreed to be listed.

## Pages

| File | What it is |
|---|---|
| `index.html` | Homepage |
| `teams.html` | Launch board: search, filters, board and cards |
| `team-sample.html` | Sample team page. Add `?competition=rocketry` (or `sae-aero`, `cubesat`) for the other versions |
| `sponsors.html` | For sponsors |
| `sponsor-sample.html` | Sample sponsor page |
| `join.html` | Waitlist form. Add `?as=team`, `?as=company` or `?as=student` to start on those questions |
| `about.html` | About, questions, contact |
| `privacy.html` | Privacy |
| `terms.html` | Terms for the waitlist website. A draft: replace it before accounts or pledges open |
| `404.html` | Page not found |

## Parts

| Folder | What is in it |
|---|---|
| `css/site.css` | All styles. Colors and fonts are at the top |
| `js/site.js` | Top bar, phone menu, loads the moving drawings |
| `js/home.js` | Homepage strips, flight path, climbing line |
| `js/board.js`, `js/teams.js` | Launch board and its filters |
| `js/join.js` | Waitlist form: shows the right questions, checks them and sends them |
| `worker/index.js` | Runs on Cloudflare at `/api/join`. Checks a signup and passes it to the AstroLift Google Form, which fills the Google Sheet |
| `js/sample.js` | Words for the four sample team pages |
| `js/scene-models.js`, `js/scene-engine.js` | The aircraft, rocket and satellite, and how they are drawn |
| `media/scenes` | Still versions of the drawings, used on phones, with reduced motion and without WebGL |
| `tools/export-scenes.js` | Remakes those stills if the shapes change: `node tools/export-scenes.js` |

The top bar and footer are repeated in every page, so a change to a menu link has to be made in all ten files.

## Security

- `_headers` tells browsers what the site may load: only its own files, plus Cloudflare's visitor counter. If you add a font, script, video or image from another website, it will be blocked until it is listed there.
- If the one-line script in the page head changes, its `sha256` code in `_headers` has to change too.
- `.assetsignore` lists project files that are not put online. `wrangler.jsonc` holds the Cloudflare settings.
- This repository is public. Never put passwords, keys or people's details in it.

## Colors

Navy does most of the work, the drawings are bare grey wire, and orange is kept small so it always means something:

| Color | Where it goes |
|---|---|
| Orange `#F08A5D` | Used sparingly: the main button on navy, open spots on the board, the flight path, and the wings of the drawing someone points at |
| Wire `#BCC5CE` | The line drawings and the thin line above the footer. Grey `#E2E6EA` is the teams side of the homepage |
| Blue `#1F4E79` | Companies and structure: sponsor pages, the background of the drawings, the main button on light ground |
| Ink `#0E2036` | The homepage heading, text, the launch board, the footer |
| Sky `#CFE0EE`, paper `#F6F9FC` | Quiet sections and reading backgrounds |

Every section has one ground class: `g-orange`, `g-blue`, `g-ink`, `g-sky`, `g-grey` or `g-paper`. Buttons, small text and focus rings take the right color from it. Text on orange is always ink, never white.

## Good to know

- Waitlist signups still go through the Google Form, so do not delete it or close it. If you change a question, change it in the Google Form, `worker/index.js` and `join.html`.
- The waitlist form only sends from the live site. Opened as a file on a computer, it will say it could not save.
- The moving drawings load only on screens 768px and wider, and never when a visitor asks for reduced motion.
- Nothing loads from other websites. Fonts and Three.js are in this repository.
- Pushing to `main` updates the live site.

Third-party files: Three.js (MIT), B612 and B612 Mono (SIL Open Font License), coastline from Natural Earth (public domain). See `media/fonts/LICENSES.txt`.

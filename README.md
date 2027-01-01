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
| `js/home.js` | Homepage: the rocket and its loose plates, the airplane, the competitions |
| `js/climb.js` | The line that climbs along three boxes, on the homepage and the sponsors page |
| `js/sponsors.js` | Sponsors page: the list of needs (from `data/teams.js`) and the airplane that comes together |
| `js/board.js`, `js/teams.js` | Launch board and its filters |
| `media/launch` | The rendered pictures. The rocket on the homepage is a stack: `space`, `rocket`, `light`, `pieces`, `flame`, and `whole` (the same rocket with its hole closed). All of them were drawn on one 1440 wide sheet, so they line up at any size |
| `media/sponsors` | Pictures for the sponsors page. The airplane is twelve `kit-` pictures, one per piece, drawn on one 1100 wide sheet, and `kit-whole`, the same airplane finished |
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

## Look

The homepage starts in space and comes down to the ground. The rocket at the top is missing plates and light gets out where they belong. Sponsors supply what is missing: scroll, or point at "Join the waitlist", and the plates fly home. At the foot of the page the same rocket stands finished on its pad.

The sponsors page makes the same trip from the other side: a wing in moving air, what teams need, what a company can give, an airplane that comes together from the parts it paid for, and the finished rocket with a plate that reads "Your company".

| Color | Where it goes |
|---|---|
| Graphite `#2C3531` | Text on light ground, the metal of the rocket. At night it becomes `#0B1615`, the ground of the first section and the footer |
| Teal `#116466` | How it works, the main button on light ground |
| Mint `#D1E8E2` | Thin lines and small text on dark ground, quiet light sections |
| Peach `#FFCB9A` | Anything that burns or asks for a click: the engines, the main button on dark ground, open spots on the board, the companies section |
| Tan `#D9B08C` | Shaded peach: plates and wing skins |

Every section has one ground class: `g-space`, `g-deep`, `g-teal`, `g-mint`, `g-mist`, `g-peach` or `g-paper`. Buttons, small text, thin lines and focus rings take the right color from it.

Words that open a page sit in `.say`: two thin boxes that overlap behind the paragraph, with a point of light at each corner. Titles are Mona Sans, wide and light.

## Good to know

- Waitlist signups still go through the Google Form, so do not delete it or close it. If you change a question, change it in the Google Form, `worker/index.js` and `join.html`.
- The waitlist form only sends from the live site. Opened as a file on a computer, it will say it could not save.
- The moving drawings load only on screens 768px and wider, and never when a visitor asks for reduced motion.
- Nothing loads from other websites. Fonts and Three.js are in this repository.
- Pushing to `main` updates the live site.

Third-party files: Three.js (MIT), Mona Sans (SIL Open Font License), coastline from Natural Earth (public domain). See `media/fonts/LICENSE-mona-sans.txt`.

# AstroLift website

Sponsors for student aerospace teams. Plain HTML, CSS and JavaScript. No framework and no build step: open `index.html` in a browser and it works.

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
| `about.html` | About, questions, contact |
| `privacy.html` | Privacy |
| `404.html` | Page not found |

## Parts

| Folder | What is in it |
|---|---|
| `css/site.css` | All styles. Colors and fonts are at the top |
| `js/site.js` | Top bar, phone menu, loads the moving drawings |
| `js/home.js` | Homepage strips, flight path, climbing line |
| `js/board.js`, `js/teams.js` | Launch board and its filters |
| `js/sample.js` | Words for the four sample team pages |
| `js/scene-models.js`, `js/scene-engine.js` | The aircraft, rocket and satellite, and how they are drawn |
| `media/scenes` | Still versions of the drawings, used on phones, with reduced motion and without WebGL |
| `tools/export-scenes.js` | Remakes those stills if the shapes change: `node tools/export-scenes.js` |

The top bar and footer are repeated in every page, so a change to a menu link has to be made in all eight files.

## Good to know

- The waitlist link appears on every page. To change it, replace the Google Form address in all `.html` files.
- The moving drawings load only on screens 768px and wider, and never when a visitor asks for reduced motion.
- Nothing loads from other websites. Fonts and Three.js are in this repository.
- Pushing to `main` updates the live site.

Third-party files: Three.js (MIT), Manrope, Inter and IBM Plex Mono (SIL Open Font License), coastline from Natural Earth (public domain). See `media/fonts/LICENSES.txt`.

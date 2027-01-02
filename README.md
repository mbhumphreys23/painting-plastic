# Painting Plastic

A miniature paint collection app you can install on your phone from GitHub Pages. Track the paints and models you own, follow guides with the paints you have, and keep a palette for every model: a photo of the finished thing next to the exact paints you used on each part.

## What's in it

- **Palettes**: photos, parts (armour, cloth, skin…), numbered steps with technique and notes, a photo per step, share as a picture or a link.
- **My inventory, paints**: owned, running low and wishlist, with bottle counts, the date opened, a coverage rating and your own painted swatch. As a list, a paint rack or a dense grid of colors.
- **My inventory, models**: single models or whole units, with how many are not built, built, primed, painting and finished.
- **My inventory, boxes**: miniatures still in the shrink-wrap, by game. Type what's on the box and the app finds its picture; open one and its models move to your inventory.
- **Painting time and 360° views** on palettes and models. The turntable is made on the device from a short video or a set of photos.
- **Scan bottles**: barcodes from the camera, a photo or typed in. The app remembers any it had to ask about.
- **Boxed sets**: add a whole box at once.
- **Recipe book**: starter recipes, and ones people send in through a form, no account needed.
- **Buy my wishlist** fills a hobby shop's cart. **Export** saves a spreadsheet that can be imported again.
- **Paint guides**: save a guide from any website, paste its text to pick out the paints, and see which you own and the closest stand-in from your inventory for the rest.
- **Color schemes**: put paints on a photo of an unpainted model, area by area, before opening a pot.
- **Test models**: six 3D figures you turn, tap and paint with your own paints, shade and highlight included. Add a base (grass, snow, lava…), chips, mud or rust, move the light, and send one as a link. Roll a random scheme, see a squad of them, or turn one into a palette or an army's look.
- **Painting mode**: a palette or guide one step at a time, full screen, with a drying timer, read aloud, and voice commands for full hands.
- **Armies**: a badge maker that takes your own emblems, points, a roster, and a date to be ready by set against your real pace.
- **Service record and journal**: ribbons, rank, goals, a calendar of painting days, a diary that mostly writes itself, and a review of the year.
- **Battle log**: games won, drawn and lost by army. **Supplies**: brushes, primer and glue, and what's wearing out. A new **challenge** every week.
- **Palette from a picture**: tap the colors you want in any image, or let the app find the main ones, matched to paints you own. **Films**: a test model turning, or a model's photos from start to finish. **How long have you got?**, a sitting planned from your pile. **Things to try**, a list of the big features that ticks itself off. **Train your eye**, a quiz on your own paints. **Printing**: lid labels for your pots, and recipe cards.
- **Rack map**: which pot is in which slot, and a palette lights up the ones to grab.
- **Roll for it**, a loaded d20 for what to paint next. **Display cabinet**, **before and after**, and a **contrast check** for photos.
- **Search everything** from any screen (`/` or Ctrl K on a computer). Settings has an accent color, text size and what Home shows.
- **Catalog**: Citadel, Army Painter, Vallejo, Pro Acryl, Two Thin Coats, AK Interactive and P3. Ten more brands can be turned on under More brands.
- **Import**: bring in a collection from another app (paintRack and similar) as a CSV file.
- **Tools** also has: match a color (or tap one in a photo), try a mix, color wheel with schemes, stats, a check on old pots, near twins, and what you're missing.

Everything you add is saved on the device, so it works with no signal. Settings > Sync between devices keeps a phone and a computer the same through a private GitHub repo named `painting-plastic-data`. Settings > Save a backup makes a file of your own.

### Sync

`js/sync.js` keeps the collection in `collection.json` and each photo in `photos/` in that repo, using a fine-grained GitHub key limited to it (Contents: Read and write). The key is stored on the device and is never part of a backup or the synced file. `js/merge.js` combines changes made on two devices: each device remembers the last copy it synced, so it can tell an addition from a deletion. The first sync keeps everything from both sides. Older versions are in the repo's history.

## How it's built

Plain HTML, CSS and JavaScript modules, no build step. Serve the folder with `python3 -m http.server` and open it.

- `js/` screens and logic, `css/app.css` and `css/more.css` styling, `sw.js` offline support (raise `VERSION` when app files are added or removed)
- `js/photo.js` opens photos the browser can't: HEIC through `vendor/libheif` (loaded only when needed), camera RAW through its built-in preview
- `js/schemes.js` the scheme tester's screens and selection tools. `js/brush.js` is the brushes for painting by hand. `js/regions.js` finds a model's parts in a photo, with `js/partfinder.js` running two small networks on the device to trace the borders and read a tap while the larger one isn't ready (trained in `pipeline/partfinder/`). `js/segment.js` runs that larger one, EfficientSAM, in background workers (`js/segment-worker.js`, packed by `pipeline/segment/`): it answers taps, boxes and loops, and comes down once (10 MB, `vendor/efficientsam`). `js/shade.js` reads its light and relief and lays the paint, `js/pigment.js` mixes see-through paint (Kubelka-Munk, 12 bands of light). `js/shape-worker.js` runs the slow part off the screen. Areas are saved as PNG masks beside the photos
- `js/forge-gl.js` the 3D test models: distance fields drawn in WebGL2, no 3D library or model files. The shader measures where the surface folds in (shade) and juts out (highlight). `js/forge.js` is their screens
- `js/record.js` works out ribbons, rank, streaks and the journal from the logs each time, so there's nothing extra to keep in step. `js/year.js` does the same for the year
- `js/badge.js` draws army badges as SVG, `js/card.js` the pictures to share, `js/pickpaint.js` is the one way to choose a paint. `css/more.css` styles these newer screens
- `js/match.js` what each range is known for: finish and coverage, used to break near ties between colors
- `js/scan.js` uses the browser's barcode reader, or `vendor/zxing` where there is none (iPhone, most computers)
- `js/boxes.js` the unopened boxes. `js/boxfind.js` searches hobby shops for their pictures straight from the browser: Shopify shops answer without a key (Storefront API), and the picture picked is copied into the app. Add a shop to `SHOPS` there; it has to run on Shopify
- `js/share.js` packs a recipe into its link. `js/spin.js` keeps a turntable as one sheet of frames
- `catalog/barcodes.json`, `sets.json` and `carts.json` come from hobby shops' public pages through `pipeline/shops.py`, weekly. `catalog/recipes.json` is written by `pipeline/recipes.py`, the extra brands by `pipeline/more_brands.py`
- `pipeline/inbox.mjs` checks recipes from the form's answer sheet and adds the good ones to `catalog/community.json`. `pipeline/inbox.json` remembers which row comes next
- `catalog/swatch/` paint samples made by the makers
- `catalog/*.json` paint lists, `catalog/img/` pot photos
- `pipeline/backdrops.py` notes how wide the bottle is in each photo (`w`) and what its backdrop is like (`l` light grey, `e` dark or colored). The app uses that to melt the photo into the paint's own color (`.glow` in `css/app.css`), with a sheen for metallics. Photos are never cut out. It runs after the weekly refresh
- The look: one layout in three settings (Sci-fi, Fantasy, Historical), picked in Settings and set as `data-look` on the page. Their colors and headline fonts are at the top of `css/app.css`; `look/` holds the brush strokes and map lines, `fonts/` the typefaces
- `catalog/charts/` the Warhammer Colour chart. `pipeline/warhammer_chart.py` reads each paint's color from it into `catalog/citadel.json` (`g` the paint page's background, `gs` the chart's fade, kept for later)
- `pipeline/seed.py` builds the starting lists from the open data in `pipeline/sources`; `pipeline/refresh.py` adds shop photos and new paints; `pipeline/extra_photos.py` adds photos from other shops for the paints it can't find, listed in `pipeline/extra_photos.json`. A GitHub Action (`.github/workflows/refresh.yml`) runs it every Monday
- The app always opens on Home, which features the project you were last on (`lastProject` in `js/store.js`). On a phone, coming back after a minute away counts as opening it, unless you left in the middle of a form, a photo or painting mode
- `node --test tests/*.test.mjs` runs the tests

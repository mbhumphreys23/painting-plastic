# Painting Plastic

A miniature paint collection app you can install on your phone from GitHub Pages. Track the paints and models you own, follow guides with the paints you have, and keep a palette for every model: a photo of the finished thing next to the exact paints you used on each part.

## What's in it

- **Palettes**: photos, parts (armour, cloth, skin…), numbered steps with technique and notes, share as a picture.
- **My inventory, paints**: owned, running low and wishlist, as an A to Z list or a paint rack.
- **My inventory, models**: single models or whole units, with how many are not built, built, primed, painting and finished.
- **Paint guides**: save a guide from any website, paste its text to pick out the paints, and see which you own and the closest stand-in from your inventory for the rest.
- **Color schemes**: put paints on a photo of an unpainted model, area by area, before opening a pot.
- **Catalog**: Citadel, Army Painter, Vallejo, Pro Acryl, Two Thin Coats, AK Interactive and P3.
- **Import**: bring in a collection from another app (paintRack and similar) as a CSV file.
- **Tools** also has: match a color (or tap one in a photo), try a mix, color wheel, near twins, and what you're missing.

Everything you add is saved on the device, so it works with no signal. Settings > Sync between devices keeps a phone and a computer the same through a private GitHub repo named `painting-plastic-data`. Settings > Save a backup makes a file of your own.

### Sync

`js/sync.js` keeps the collection in `collection.json` and each photo in `photos/` in that repo, using a fine-grained GitHub key limited to it (Contents: Read and write). The key is stored on the device and is never part of a backup or the synced file. `js/merge.js` combines changes made on two devices: each device remembers the last copy it synced, so it can tell an addition from a deletion. The first sync keeps everything from both sides. Older versions are in the repo's history.

## How it's built

Plain HTML, CSS and JavaScript modules, no build step. Serve the folder with `python3 -m http.server` and open it.

- `js/` screens and logic, `css/app.css` all styling, `sw.js` offline support (raise `VERSION` when app files are added or removed)
- `js/photo.js` opens photos the browser can't: HEIC through `vendor/libheif` (loaded only when needed), camera RAW through its built-in preview
- `js/schemes.js` the scheme tester's screens and selection tools. `js/brush.js` is the brushes for painting by hand. `js/regions.js` finds a model's parts in a photo, `js/shade.js` reads its light and relief and lays the paint, `js/pigment.js` mixes see-through paint (Kubelka-Munk, 12 bands of light). `js/shape-worker.js` runs the slow part off the screen. Areas are saved as PNG masks beside the photos
- `catalog/*.json` paint lists, `catalog/img/` pot photos
- `catalog/charts/` the Warhammer Colour chart. `pipeline/warhammer_chart.py` reads each paint's color from it into `catalog/citadel.json` (`g` the paint page's background, `gs` the chart's fade, kept for later)
- `pipeline/seed.py` builds the starting lists from the open data in `pipeline/sources`; `pipeline/refresh.py` adds shop photos and new paints; `pipeline/extra_photos.py` adds photos from other shops for the paints it can't find, listed in `pipeline/extra_photos.json`. A GitHub Action (`.github/workflows/refresh.yml`) runs it every Monday
- `node --test tests/*.test.mjs` runs the tests

# Painting Plastic

A miniature paint collection app you can install on your phone from GitHub Pages. Track the paints and models you own, follow guides with the paints you have, and keep a palette for every model: a photo of the finished thing next to the exact paints you used on each part.

## What's in it

- **Palettes**: photos, parts (armour, cloth, skin…), numbered steps with technique and notes, share as a picture.
- **My inventory, paints**: owned, running low and wishlist, as an A to Z list or a paint rack.
- **My inventory, models**: single models or whole units, with how many are not built, built, primed, painting and finished.
- **Paint guides**: save a guide from any website, paste its text to pick out the paints, and see which you own and the closest stand-in from your inventory for the rest.
- **Catalog**: Citadel, Army Painter, Vallejo, Pro Acryl, Two Thin Coats, AK Interactive and P3.
- **Import**: bring in a collection from another app (paintRack and similar) as a CSV file.
- **Tools**: match a color (or tap one in a photo), try a mix, color wheel, near twins, and what you're missing.

Everything you add stays on the phone. Use Settings > Save a backup to keep a copy or move to a new phone.

## How it's built

Plain HTML, CSS and JavaScript modules, no build step. Serve the folder with `python3 -m http.server` and open it.

- `js/` screens and logic, `css/app.css` all styling, `sw.js` offline support (raise `VERSION` when app files are added or removed)
- `catalog/*.json` paint lists, `catalog/img/` pot photos
- `pipeline/seed.py` builds the starting lists from the open data in `pipeline/sources`; `pipeline/refresh.py` adds shop photos and new paints; `pipeline/extra_photos.py` adds photos from other shops for the paints it can't find, listed in `pipeline/extra_photos.json`. A GitHub Action (`.github/workflows/refresh.yml`) runs it every Monday
- `node --test tests/*.test.mjs` runs the tests

# Go big: design

**Why.** The app already covers what painters ask for: what do I own, what did I use. This round makes it the place the hobby happens: planning an army, painting at the desk, and looking back on it.

**Keep.** The datasheet look and its three settings, the five-tab menu, everything on the device, no build step, no server, plain words.

**Not doing.** Accounts, public sharing, app stores. Nothing that nags. No game rules or artwork from any maker.

## What gets built
1. **Test model** (`js/forge.js`, `js/forge-gl.js`). A 3D miniature drawn by the graphics chip, five original figures. Tap a part, pick a paint you own, turn it round. Shade settles in recesses, highlights catch edges, metals shine. Turns into a palette, or an army's colors.
2. **Painting mode** (`js/bench.js`). Full screen, one step at a time. Screen stays on, drying timer, reads steps aloud, listens for "next" and "back".
3. **Armies** (`js/armies.js`, `js/badge.js`). A page per army with a badge you design from your paints, points painted, roster, and a deadline worked out from your own pace.
4. **Service record** (`js/record.js`). Rank, medal ribbons, goals, a painting calendar, and a journal that mostly writes itself.
5. **Year in paint** (`js/year.js`). Full-screen look back with a picture to share.
6. **Rack map** (`js/racks.js`). Which slot each pot sits in. A palette lights up the pots to grab.
7. **Photos** (`js/gallery.js`). Display cabinet, before and after slider, contrast check.
8. **Roll for it** (`js/roll.js`). Picks what to paint next from the pile, by the time you have.
9. **Find anything** (`js/find.js`). One search over paints, models, armies, palettes, guides, boxes and screens, from every page. Ctrl K or / on a keyboard.
10. **Make it yours.** Accent from any of your paints, text size, what Home shows and in what order.

## Approaches weighed
- 3D: a library with model files, or shapes described in a shader. Chose the shader: no download, works offline, and recesses and edges can be measured, which is exactly where shade and highlight go.
- New screens: more tabs, or grouped Tools plus search everywhere. Chose the second; Matt set the tabs.
- Ribbons and calendar: stored, or worked out from what's already logged. Worked out, so past work counts and sync can't disagree.

## Data
New top-level lists in the saved state, all keyed by id so the existing merge handles them: `tests`, `armies`, `racks`, `journal`, `goals`. Text size is kept per device.

# Selection network

`vendor/efficientsam/segment-1.bin` is EfficientSAM-Ti (Apache 2.0), unchanged apart from rounding its numbers to 8 bits, together with the small program that runs it. Nothing was trained here. Fine-tuning it on our made-up models was tried and picked worse on real photos.

1. Get `weights/efficient_sam_vitt.pt` from github.com/yformer/EfficientSAM (commit d525f622).
2. Build the program twice, once for browsers with relaxed SIMD and once for the rest:
   `clang --target=wasm32 -O3 -ffast-math -fno-builtin -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=65536 -msimd128 -mbulk-memory -o seg.wasm seg.c`, then again with `-mrelaxed-simd` and `-o segr.wasm`.
3. `python3 pack.py efficient_sam_vitt.pt seg.wasm segr.wasm ../../vendor/efficientsam/segment-1.bin` (needs torch and numpy).

Phones keep this file for good, so a changed one needs a new name: `segment-2.bin`, here and in `js/segment.js`.

How it's used, in `js/segment.js`: the photo's grays are evened out, then it's read as a whole and as up to four closer views that overlap. A tap gets three answers from the whole view and three from the closest closer view. `ranked` picks one, by how sure the network is, how well the two views agree, how crisp the answer is, how much of its outline lies on borders that `js/partfinder.js` traced, and how many borders run through it. Its numbers were fitted on one set of hand-traced photos and checked on another. Keep those two apart.

First taps that were right (at least 65% overlap with the hand-traced part), before and after the switch:

| photos | own networks | this |
|---|---|---|
| seven unseen shop photos | 97 of 144 | 120 of 144 |
| older photos, used for fitting | 72 of 96 | 86 of 96 |
| a chain's links, used for fitting | 68 of 72 | 65 of 72 |
| an unseen render with many thin limbs | 29 of 39 | 28 of 39 |

The right answer is among the six far more often than it's picked (134 of 144 on the unseen photos), so better picking is the next thing to gain from.

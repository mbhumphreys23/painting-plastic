# Part finder

Trains the two small networks in `js/partfinder.bin`. They learn only from models made up by `gen.py`, so no photo of anyone's model or product was used.

1. `python3 make.py 0 240` makes about 24,000 training pictures in `data/` (0.35 s each per core).
2. `python3 train_edges.py edges.pt 20` learns where parts meet. The number is minutes.
3. `python3 train_taps.py taps.pt 150 edges.pt` learns which part a tap means. Both take an earlier `.pt` as a last argument to carry on from it.
4. `clang --target=wasm32 -O3 -msimd128 -ffast-math -fno-builtin -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=65536 -o run.wasm run.c`
5. `python3 pack.py edges.pt taps.pt run.wasm ../../js/partfinder.bin`

Needs torch, numpy, scipy and Pillow. `js/partfinder.js` prepares the picture the same way `prep` and `windows` do here, so change them together. Bump `VERSION` in `sw.js` after a new file.


What the made-up models taught us, if you change `gen.py`: real-looking figures (robes, pleats, blades, jointed arms, gravel bases) help more than longer training, and the network copies how finely the models are divided. Cloth, banners and wings are never split by a line sculpted on them. When too many parts were split, taps came back with half a part.

The rule in `js/regions.js` that picks one of the eight looks was fitted on one set of hand-traced photos and checked on another. Keep those two apart.

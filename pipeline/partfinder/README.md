# Part finder

Trains the two small networks in `js/partfinder.bin`. They learn only from models made up by `gen.py`, so no photo of anyone's model or product was used.

1. `python3 make.py 0 240` makes about 24,000 training pictures in `data/` (0.2 s each per core).
2. `python3 train_edges.py edges.pt 15` learns where parts meet. The number is minutes.
3. `python3 train_taps.py taps.pt 50 edges.pt` learns which part a tap means. Both take an earlier `.pt` as a last argument to carry on from it.
4. `clang --target=wasm32 -O3 -msimd128 -ffast-math -fno-builtin -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=65536 -o run.wasm run.c`
5. `python3 pack.py edges.pt taps.pt run.wasm ../../js/partfinder.bin`

Needs torch, numpy, scipy and Pillow. `js/partfinder.js` prepares the picture the same way `prep` and `windows` do here, so change them together. Bump `VERSION` in `sw.js` after a new file.

# Makes training photos: python3 make.py <first> <last>. Each batch is 100 made-up models, saved in data/.
import os, sys
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np
from multiprocessing import Pool
from scipy.ndimage import find_objects, label
from gen import make
def batch(j):
    X, Y, C = [], [], []
    for seed in range(j * 100, j * 100 + 100):
        try: rgb, y, ids = make(seed + 200000)
        except Exception as e: print(seed, repr(e), flush=True); continue
        c = np.zeros(ids.shape, np.uint16); k = 0; names, inv = np.unique(ids, return_inverse=True); inv = inv.reshape(ids.shape)
        for q, box in enumerate(find_objects(inv + 1)): # one number per unbroken piece of a part that can be seen
            if names[q] in (0, 60000): continue
            l, m = label(inv[box] == q); size = np.bincount(l.ravel(), minlength=m + 1)
            for t in range(1, m + 1):
                if size[t] >= 50: k += 1; c[box][l == t] = k
        c[ids == 60000] = 65535 # rivets, holes and emblems: neither right nor wrong
        X.append(np.round(rgb @ np.array([.299, .587, .114])).astype(np.uint8)); Y.append(y); C.append(c)
    np.savez_compressed(f"data/{j}.npz", x=np.stack(X), y=np.stack(Y), c=np.stack(C))
if __name__ == "__main__":
    os.makedirs("data", exist_ok=True)
    with Pool() as p:
        for _ in p.imap_unordered(batch, range(int(sys.argv[1]), int(sys.argv[2]))): pass

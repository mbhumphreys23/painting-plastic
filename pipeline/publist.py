"""List the artifact files that changed since the last refresh (by hash) and remember the new hashes.
Usage: publist.py <hashfile> <pubdir> <outlist>"""
import hashlib, json, os, sys
hf, pub, out = sys.argv[1:4]
old = json.load(open(hf)) if os.path.exists(hf) else {}
new = {}
for f in sorted(os.listdir(pub)):
    new['catalog/' + f] = hashlib.sha1(open(os.path.join(pub, f), 'rb').read()).hexdigest()
ch = [k for k, v in new.items() if old.get(k) != v]
json.dump(new, open(hf, 'w'), indent=0, sort_keys=True)
open(out, 'w').write('\n'.join(ch) + ('\n' if ch else ''))
print(len(ch), 'artifact files changed')

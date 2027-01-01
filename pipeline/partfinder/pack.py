# Packs the trained networks for the app: python3 pack.py edges.pt tap.pt eye.wasm out.bin
import torch,numpy as np,json,sys,struct
from net import *;from tapnet import Tap
def flat(n):
    L=[];sd=[]
    def conv(k,b): L.append((k.reshape(k.shape[0],-1),b))
    def sep(m):
        bn=m.n;s=bn.weight/torch.sqrt(bn.running_var+bn.eps);k=m.b.weight[:,:,0,0];sd.append(m.a.dilation[0]);L.append((m.a.weight[:,0].reshape(k.shape[0],-1),None));b=k@m.a.bias+m.b.bias;conv(k*s[:,None],(b-bn.running_mean)*s+bn.bias)
    def block(q):
        for m in q:sep(m)
        sd.append(0)
    conv(n.stem.weight,n.stem.bias);block(n.e1);conv(n.d1.weight,n.d1.bias);block(n.e2);conv(n.d2.weight,n.d2.bias);block(n.e3);conv(n.d3.weight,n.d3.bias);block(n.e4)
    for u,f in((n.u3,n.f3),(n.u2,n.f2),(n.u1,n.f1)):conv(u.weight,u.bias);block(f)
    conv(n.out.weight,n.out.bias)
    if hasattr(n,'q'):conv(n.q[0].weight,n.q[0].bias);conv(n.q[2].weight,n.q[2].bias)
    return L,[n.stem.out_channels,n.d1.out_channels,n.d2.out_channels,n.d3.out_channels]+sd
nets=[];body=b''
with torch.no_grad():
    for cls,f,ci,co in((Net,sys.argv[1],2,2),(Tap,sys.argv[2],5,1)):
        n=cls();n.load_state_dict(torch.load(f));n.eval();L,c=flat(n);rows=[]
        for k,b in L:
            k=k.numpy();s=np.abs(k).max(1)/127+1e-12;q=np.round(k/s[:,None]).astype(np.int8);rows.append([k.shape[0],k.shape[1],int(b is not None)]);body+=s.astype('<f4').tobytes()+(b.numpy().astype('<f4').tobytes() if b is not None else b'')+q.tobytes()+b'\0'*(-q.size%4)
        nets.append({'c':c,'in':ci,'out':co,'rows':rows})
w=open(sys.argv[3],'rb').read();r=-len(w)%4;r+=4*(0<r<3);w+=bytes([0,r-2]+[0]*(r-2)) if r else b'';h=json.dumps({'wasm':len(w),'nets':nets},separators=(',',':')).encode();h+=b' '*(-len(h)%4)
open(sys.argv[4],'wb').write(struct.pack('<I',len(h))+h+w+body);print(len(h)+len(w)+len(body)+4)

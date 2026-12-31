import torch,numpy as np,glob,time,sys,threading,queue,torch.nn.functional as F
from net import *;from tapnet import *
torch.manual_seed(0);torch.set_num_threads(4);out,mins,ew=sys.argv[1],float(sys.argv[2]),sys.argv[3];ini=sys.argv[4] if len(sys.argv)>4 else None
Z=[np.load(f) for f in sorted(glob.glob('data/*.npz'))];X=torch.from_numpy(np.concatenate([z['x'] for z in Z]));C=np.concatenate([z['c'] for z in Z]);del Z;pr=np.random.default_rng(5).permutation(len(X));X=X[pr];C=C[pr]
en=Net();en.load_state_dict(torch.load(ew));en.eval();t=time.time();E=torch.empty_like(X)
with torch.autocast('cpu',torch.bfloat16), torch.no_grad():
    for k in range(0,len(X),32):E[k:k+32]=(torch.sigmoid(en(prep(X[k:k+32,None].float()/255))[:,0].float())*255).round().byte()
print('edges',time.time()-t,X.shape,flush=True)
def draw(rng,lo,hi,B):
    js=[];cx=[];cy=[];W=[];cs=[]
    while len(js)<B:
        j=rng.integers(lo,hi);c=C[j];sz=np.bincount(np.where(c==65535,0,c).ravel());m=len(sz)
        if m<2:continue
        p=sz.astype(float)**.4;p[0]=0;k=rng.choice(m,p=p/p.sum());ys,xs=np.nonzero(c==k)
        for _ in range(4): # people tap inside a part, not on its rim
            q=rng.integers(len(ys));y,x=ys[q],xs[q]
            if 1<x<254 and 1<y<254 and (c[y-2:y+3,x-2:x+3]==k).mean()>.9:break
        js.append(j);cx.append(x);cy.append(y);cs.append(k);W.append(np.clip(np.sqrt(sz[k])*np.exp(rng.uniform(np.log(1.4),np.log(6))),28,256))
    js=np.array(js);T=lambda a:torch.tensor(np.array(a),dtype=torch.float32)
    M=torch.from_numpy((C[js]==np.array(cs)[:,None,None]).astype(np.float32))[:,None];O=torch.from_numpy((C[js]==65535).astype(np.float32))[:,None];src=torch.cat([X[js][:,None].float()/255,E[js][:,None].float()/255,M,O],1);v=windows(src,T(cx),T(cy),T(W))
    return v[:,:1],v[:,1:2],torch.cat([(v[:,2:3]>.5).float(),(v[:,3:]<.3).float()],1)
nv=500;vr=np.random.default_rng(1);V=draw(vr,0,nv,256);Q=queue.Queue(8)
def feed(s):
    r=np.random.default_rng(s)
    while 1:
        g,e,m=draw(r,nv,len(X),32)
        if r.random()<.5:g,e,m=g.flip(3),e.flip(3),m.flip(3)
        if r.random()<.3:g,e,m=g.transpose(2,3),e.transpose(2,3),m.transpose(2,3)
        n=len(g);z=lambda a:torch.randn(n,1,1,1)*a
        g=(g.clamp_min(1e-4)**torch.exp(z(.25))*(1+z(.12))+z(.03)).clamp(0,1);Q.put((g,e,m))
for s in(11,12):threading.Thread(target=feed,args=(s,),daemon=True).start()
net=Tap();print(sum(p.numel() for p in net.parameters()),flush=True)
if ini:net.load_state_dict(torch.load(ini))
opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-4);iou=lambda o,m:((o>0)*m[:,:1]*m[:,1:]).sum((1,2,3))/((((o>0)+m[:,:1])>0)*m[:,1:]).sum((1,2,3)).clamp_min(1)
def val():
    net.eval()
    with torch.no_grad():o=torch.cat([net(V[0][k:k+64],V[1][k:k+64])[0] for k in range(0,256,64)])
    net.train();r=iou(o,V[2]);return f'{r.mean():.3f} >.8 {(r>.8).float().mean():.3f}'
T=mins*60;t0=time.time();i=0;run=0;nx=60
while time.time()-t0<T:
    el=(time.time()-t0)/T
    for g in opt.param_groups:g['lr']=3e-3*min(1,i/100+.05)*(.5+.5*np.cos(np.pi*el))+1e-5
    g,e,M=Q.get()
    with torch.autocast('cpu',torch.bfloat16):o,q=net(g,e)
    o,q=o.float(),q.float();m,ok=M[:,:1],M[:,1:];p=torch.sigmoid(o)*ok;m=m*ok;dice=1-(2*(p*m).sum((1,2,3))+10)/((p*p).sum((1,2,3))+(m*m).sum((1,2,3))+10)
    l=(F.binary_cross_entropy_with_logits(o,m,reduction='none')*ok).mean()+dice.mean()+.3*F.mse_loss(torch.sigmoid(q),iou(o.detach(),M));opt.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(net.parameters(),1.);opt.step();i+=1;run=run*.98+.02*l.item()
    if time.time()-t0>nx:nx+=120;print(int(time.time()-t0),i,round(run,4),val(),flush=True);torch.save(net.state_dict(),out)
torch.save(net.state_dict(),out);print('end',i,round(run,4),val())

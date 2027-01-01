import torch,numpy as np,glob,time,sys,os,threading,queue,torch.nn.functional as F
from net import *;from tapnet import *
torch.manual_seed(0);torch.set_num_threads(4);out,mins,ew=sys.argv[1],float(sys.argv[2]),sys.argv[3];ini=sys.argv[4] if len(sys.argv)>4 else None
FL=sorted(glob.glob('data/*.npz'))
N=100*len(FL);X=np.empty((N,256,256),np.uint8);C=np.empty((N,256,256),np.uint16);m=0
for f in FL:z=np.load(f);x=z['x'];k=len(x);X[m:m+k]=x;C[m:m+k]=z['c'];m+=k
X=torch.from_numpy(X[:m]);C=C[:m];pr=np.random.default_rng(5).permutation(len(X));ec=ew+f'.{len(X)}.npy'
if os.path.exists(ec):E=torch.from_numpy(np.load(ec))
else:
    en=Net();en.load_state_dict(torch.load(ew));en.eval().to(memory_format=torch.channels_last);t=time.time();E=torch.empty_like(X)
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
        for k in range(0,len(X),32):E[k:k+32]=(torch.sigmoid(en(prep(X[k:k+32,None].float()/255).to(memory_format=torch.channels_last))[:,0].float())*255).round().byte()
    np.save(ec,E.numpy());print('edges',int(time.time()-t),flush=True)
def draw(rng,lo,hi,B):
    js=[];cx=[];cy=[];W=[];cs=[];A=[]
    while len(js)<B:
        j=pr[rng.integers(lo,hi)];c=C[j];sz=np.bincount(c.ravel());sz=sz[:60000];m=len(sz)
        if m<2:continue
        p=sz.astype(float)**.6;p[0]=0
        if p.sum()<=0:continue
        k=rng.choice(m,p=p/p.sum());fl=np.flatnonzero(c==k);ys,xs=fl//256,fl%256
        for _ in range(4): # people tap inside a part, not on its rim
            q=rng.integers(len(ys));y,x=ys[q],xs[q]
            if 1<x<254 and 1<y<254 and (c[y-2:y+3,x-2:x+3]==k).mean()>.9:break
        js.append(j);cx.append(x);cy.append(y);cs.append(k);A.append(sz[k]);W.append(np.clip(np.sqrt(sz[k])*np.exp(rng.uniform(np.log(.9),np.log(8))),28,330))
    js=np.array(js);T=lambda a:torch.tensor(np.array(a),dtype=torch.float32)
    c=C[js];M=torch.from_numpy((c==np.array(cs)[:,None,None]).astype(np.float32))[:,None];O=torch.from_numpy((c==65535).astype(np.float32))[:,None];v=windows(torch.cat([X[js][:,None].float()/255,E[js][:,None].float()/255,M,O],1),T(cx),T(cy),T(W))
    px=(torch.arange(S)+.5)/S-.5;ix=T(cx)[:,None]+px[None]*T(W)[:,None];iy=T(cy)[:,None]+px[None]*T(W)[:,None];inn=(((ix>=0)&(ix<256))[:,None,:]&((iy>=0)&(iy<256))[:,:,None]).float()[:,None]
    m=(v[:,2:3]>.5).float()*inn;seen=(m.sum((1,2,3))*(T(W)/S)**2/T(A)).clamp(0,1) # how much of the part this window shows
    return v[:,:1],v[:,1:2],torch.cat([m,(v[:,3:]<.3).float()*inn],1),seen
nv=500;V=draw(np.random.default_rng(1),0,nv,384);Q=queue.Queue(12)
def feed(s):
    r=np.random.default_rng(s)
    while 1:
        g,e,m,a=draw(r,nv,len(X),32)
        if r.random()<.5:g,e,m=g.flip(3),e.flip(3),m.flip(3)
        if r.random()<.3:g,e,m=g.flip(2),e.flip(2),m.flip(2)
        if r.random()<.3:g,e,m=g.transpose(2,3),e.transpose(2,3),m.transpose(2,3)
        z=lambda a:torch.randn(len(g),1,1,1)*a
        g=(g.clamp_min(1e-4)**torch.exp(z(.3))*(1+z(.15))+z(.03)).clamp(0,1);Q.put((g,e,m,a))
for s in range(21,24):threading.Thread(target=feed,args=(s,),daemon=True).start()
net=Tap();print(len(X),sum(p.numel() for p in net.parameters()),flush=True)
if ini:old=torch.load(ini);net.load_state_dict({k:v for k,v in old.items() if k in net.state_dict() and v.shape==net.state_dict()[k].shape},strict=False)
net=net.to(memory_format=torch.channels_last);opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-4);avg={k:v.clone().float() for k,v in net.state_dict().items()};iou=lambda o,m:((o>0)*m[:,:1]*m[:,1:]).sum((1,2,3))/((((o>0)+m[:,:1])>0)*m[:,1:]).sum((1,2,3)).clamp_min(1)
def val():
    keep={k:v.clone() for k,v in net.state_dict().items()};net.load_state_dict({k:v.to(keep[k].dtype) for k,v in avg.items()});net.eval()
    with torch.no_grad():o=[net(V[0][k:k+64],V[1][k:k+64]) for k in range(0,384,64)]
    torch.save(net.state_dict(),out);net.load_state_dict(keep);net.train();r=iou(torch.cat([a for a,_ in o]),V[2]);q=torch.sigmoid(torch.cat([b for _,b in o]));return f'{r.mean():.3f} >.8 {(r>.8).float().mean():.3f} sure {np.corrcoef(q.numpy(),(r*V[3]).numpy())[0,1]:.3f}'
T=mins*60;t0=time.time();i=0;run=0;nx=60
while time.time()-t0<T:
    el=(time.time()-t0)/T
    for g in opt.param_groups:g['lr']=(2.2e-3 if ini else 3e-3)*min(1,i/200+.02)*(.5+.5*np.cos(np.pi*el))+1e-5
    g,e,M,a=Q.get()
    with torch.autocast('cpu',torch.bfloat16):o,q=net(g,e)
    o,q=o.float(),q.float();m,ok=M[:,:1],M[:,1:];p=torch.sigmoid(o)*ok;m=m*ok;dice=1-(2*(p*m).sum((1,2,3))+10)/((p*p).sum((1,2,3))+(m*m).sum((1,2,3))+10)
    l=(F.binary_cross_entropy_with_logits(o,m,reduction='none')*ok).mean()+dice.mean()+1.*F.mse_loss(torch.sigmoid(q),iou(o.detach(),M)*a);opt.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(net.parameters(),1.);opt.step();i+=1;b=min(.999,(i+1)/(i+20))
    with torch.no_grad():
        for k,v in net.state_dict().items():avg[k].lerp_(v.float(),1-b)
    run=run*.98+.02*l.item()
    if time.time()-t0>nx:nx+=180;print(int(time.time()-t0),i,round(run,4),val(),'queue',Q.qsize(),flush=True)
print('end',i,round(run,4),val())

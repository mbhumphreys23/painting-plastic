import torch,numpy as np,glob,time,sys,torch.nn.functional as F
from net import *
torch.manual_seed(0);torch.set_num_threads(4)
out,mins=sys.argv[1],float(sys.argv[2]);ini=sys.argv[3] if len(sys.argv)>3 else None
fs=sorted(glob.glob('data/*.npz'));Z=[np.load(f) for f in fs];X=torch.from_numpy(np.concatenate([z['x'] for z in Z]));Y=torch.from_numpy(np.concatenate([z['y'] for z in Z]))
pr=torch.from_numpy(np.random.default_rng(5).permutation(len(X)));X=X[pr];Y=Y[pr];nv=200;Xv,Yv,X,Y=X[:nv],Y[:nv],X[nv:],Y[nv:]
net=Net();print(len(X),sum(p.numel() for p in net.parameters()),flush=True)
if ini: net.load_state_dict(torch.load(ini))
net=net.to(memory_format=torch.channels_last);opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-4);t0=time.time();i=0;ema=None
def loss(o,y):
    ok=(y!=3).float();e=(y==1).float();d=(y==2).float()
    near=F.max_pool2d(e,3,1,1)-e # one pixel off is nearly right
    wb=ok*torch.where(e>0,2.5,torch.where(near>0,.4,1.));l=(F.binary_cross_entropy_with_logits(o[:,:1],e,reduction='none')*wb).mean()
    p=torch.sigmoid(o[:,:1])*ok;dice=1-(2*(p*e).sum((1,2,3))+20)/((p*p).sum((1,2,3))+(e*e).sum((1,2,3))+20)
    return l+.3*dice.mean()+.5*(F.binary_cross_entropy_with_logits(o[:,1:],d,reduction='none')*torch.where(d>0,3.,1.)*ok).mean()
def val():
    net.eval();P=[]
    with torch.no_grad():
        for k in range(0,nv,20):P.append(torch.sigmoid(net(prep(Xv[k:k+20,None].float()/255))[:,:1]))
    net.train();p=torch.cat(P);e=(Yv[:,None]==1).float();ig=Yv[:,None]==3;b=0
    for t in(.3,.4,.5,.6,.7):
        q=(p>t).float()*(~ig);pr=(q*F.max_pool2d(e,5,1,2)).sum()/(q.sum()+1);rc=(e*F.max_pool2d(q,5,1,2)).sum()/e.sum();b=max(b,float(2*pr*rc/(pr+rc)))
    return b
T=mins*60;run=0;nx=60
while time.time()-t0<T:
    el=(time.time()-t0)/T
    for g in opt.param_groups:g['lr']=3e-3*min(1,i/100+.05)*(.5+.5*np.cos(np.pi*el))+1e-5
    j=torch.randint(len(X),(16,));x=X[j].float()[:,None]/255;y=Y[j][:,None]
    if np.random.rand()<.5:x,y=x.flip(3),y.flip(3)
    if np.random.rand()<.15:x,y=x.flip(2),y.flip(2)
    r=torch.rand(16,1,1,1);x=(x.clamp_min(1e-4)**torch.exp(torch.randn(16,1,1,1)*.25)*(1+torch.randn(16,1,1,1)*.12)+torch.randn(16,1,1,1)*.03).clamp(0,1)
    a,b=np.random.randint(0,33)*2,np.random.randint(0,33)*2;x,y=x[...,a:a+192,b:b+192],y[...,a:a+192,b:b+192]
    with torch.autocast('cpu',torch.bfloat16):o=net(prep(x).to(memory_format=torch.channels_last))
    l=loss(o.float(),y);opt.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(net.parameters(),1.);opt.step();i+=1;run=run*.98+.02*l.item()
    if time.time()-t0>nx:nx+=120;print(int(time.time()-t0),i,round(run,4),'F',round(val(),4),flush=True);torch.save(net.state_dict(),out)
torch.save(net.state_dict(),out);print('end',i,round(run,4),'F',round(val(),4))

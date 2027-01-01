import torch,torch.nn as nn,torch.nn.functional as F
from net import Sep,prep
S=128
yy,xx=torch.meshgrid(torch.arange(S)-S/2+.5,torch.arange(S)-S/2+.5,indexing='ij');R=torch.sqrt(xx**2+yy**2);POS=torch.stack([torch.exp(-(R/4)**2),R/64-.7])[None]
class Tap(nn.Module):
    def __init__(s,c=(48,72,112,160)):
        super().__init__();a,b,d,e=c;s.stem=nn.Conv2d(20,a,3,padding=1)
        s.e1=nn.Sequential(Sep(a),Sep(a));s.d1=nn.Conv2d(a,b,2,2);s.e2=nn.Sequential(Sep(b),Sep(b),Sep(b));s.d2=nn.Conv2d(b,d,2,2);s.e3=nn.Sequential(Sep(d),Sep(d),Sep(d));s.d3=nn.Conv2d(d,e,2,2);s.e4=nn.Sequential(Sep(e),Sep(e,2),Sep(e,3),Sep(e),Sep(e,2),Sep(e))
        s.u3=nn.Conv2d(e,d,1);s.f3=nn.Sequential(Sep(d),Sep(d),Sep(d));s.u2=nn.Conv2d(d,b,1);s.f2=nn.Sequential(Sep(b),Sep(b),Sep(b));s.u1=nn.Conv2d(b,a,1);s.f1=nn.Sequential(Sep(a),Sep(a));s.out=nn.Conv2d(a,4,3,padding=1);s.q=nn.Sequential(nn.Linear(e+2*a+3,a),nn.ReLU(),nn.Linear(a,1))
    def forward(s,g,e): # tone and edges of a window with the tap in its middle
        up=lambda v:F.interpolate(v,scale_factor=2,mode='bilinear',align_corners=False)
        x=torch.cat([prep(g),e*2-1,POS.expand(len(g),-1,-1,-1)],1)
        a=s.e1(F.relu(s.stem(F.pixel_unshuffle(x,2))));b=s.e2(s.d1(a));c=s.e3(s.d2(b));d=s.e4(s.d3(c))
        c=s.f3(c+up(s.u3(d)));b=s.f2(b+up(s.u2(c)));a=s.f1(a+up(s.u1(b)));o=s.out(a)
        # the judge: how good is the mask just drawn? It sees the widest view, what lies inside and outside the mask, and how crisp the mask is
        m=(o.detach()*.25+.5).clamp(0,1);w=m.mean(1,keepdim=True);n=w[0,0].numel();t=w.sum((1,2,3));rim=(t-w[:,:,1:-1,1:-1].sum((1,2,3)))/(2*sum(w.shape[2:])-4)
        f=torch.cat([d.mean((2,3)),(a*w).sum((2,3))/(t[:,None]+1),(a*(1-w)).sum((2,3))/(n-t[:,None]+1),t[:,None]/n,(m*(1-m)).sum((1,2,3))[:,None]/n,rim[:,None]],1)
        return F.pixel_shuffle(o,2),s.q(f)[:,0]
def windows(src,cx,cy,W): # src N,C,H,W ; one window each, averaged down to S
    H,Wd=src.shape[-2:];n=S*2;t=(torch.arange(n)+.5)/n-.5
    gx=(cx[:,None]+.5+t[None]*W[:,None])/Wd*2-1;gy=(cy[:,None]+.5+t[None]*W[:,None])/H*2-1
    G=torch.stack([gx[:,None].expand(-1,n,-1),gy[:,:,None].expand(-1,-1,n)],-1).float();return F.avg_pool2d(F.grid_sample(src,G,mode='bilinear',padding_mode='border',align_corners=False),2)

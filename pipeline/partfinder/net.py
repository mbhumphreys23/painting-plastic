import torch,torch.nn as nn,torch.nn.functional as F
class Sep(nn.Module): # depthwise 3x3 (dilated) + pointwise, residual
    def __init__(s,c,d=1): super().__init__();s.a=nn.Conv2d(c,c,3,padding=d,dilation=d,groups=c);s.b=nn.Conv2d(c,c,1);s.n=nn.BatchNorm2d(c)
    def forward(s,x): return x+F.relu(s.n(s.b(s.a(x))))
class Net(nn.Module):
    def __init__(s,c=(16,32,48,64)):
        super().__init__();a,b,d,e=c;s.stem=nn.Conv2d(8,a,3,padding=1)
        s.e1=nn.Sequential(Sep(a),Sep(a));s.d1=nn.Conv2d(a,b,2,2);s.e2=nn.Sequential(Sep(b),Sep(b));s.d2=nn.Conv2d(b,d,2,2);s.e3=nn.Sequential(Sep(d),Sep(d),Sep(d));s.d3=nn.Conv2d(d,e,2,2);s.e4=nn.Sequential(Sep(e),Sep(e,2),Sep(e,4),Sep(e))
        s.u3=nn.Conv2d(e,d,1);s.f3=nn.Sequential(Sep(d),Sep(d));s.u2=nn.Conv2d(d,b,1);s.f2=nn.Sequential(Sep(b),Sep(b));s.u1=nn.Conv2d(b,a,1);s.f1=nn.Sequential(Sep(a),Sep(a));s.out=nn.Conv2d(a,8,3,padding=1)
    def forward(s,x):
        up=lambda v:F.interpolate(v,scale_factor=2,mode='bilinear',align_corners=False)
        a=s.e1(F.relu(s.stem(F.pixel_unshuffle(x,2))));b=s.e2(s.d1(a));c=s.e3(s.d2(b));d=s.e4(s.d3(c))
        c=s.f3(c+up(s.u3(d)));b=s.f2(b+up(s.u2(c)));a=s.f1(a+up(s.u1(b)));return F.pixel_shuffle(s.out(a),2)
def prep(g): # g: B,1,H,W in 0..1 -> plain and evened-out brightness
    k=33;m=F.avg_pool2d(F.pad(g,(16,)*4,mode='reflect'),k,1);v=F.avg_pool2d(F.pad((g*g),(16,)*4,mode='reflect'),k,1)-m*m
    return torch.cat([g*2-1,(g-m)/(v.clamp_min(0).sqrt()+.03)*.7],1)

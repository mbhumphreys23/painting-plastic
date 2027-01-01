# Made-up miniatures: parts as distance fields, seen straight on, lit and shot like a hobby photo. Truth comes with them.
import numpy as np, io, sys, os
from PIL import Image
from scipy.ndimage import gaussian_filter as G, zoom, uniform_filter, map_coordinates
F=np.float32
def rotm(rng,tilt=1.0):
    a=rng.normal(size=3)*tilt; th=np.linalg.norm(a)+1e-6; k=a/th; K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); return (np.eye(3)+np.sin(th)*K+(1-np.cos(th))*K@K).astype(F)
def ln(v): return np.sqrt((v*v).sum(-1))
def sd_box(p,b,r): q=np.abs(p)-(b-r); return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def sd_ell(p,b): k0=ln(p/b);k1=ln(p/(b*b))+1e-6; return np.where(k0<.05,-b.min(),k0*(k0-1)/k1)
def sd_cap(p,h,r1,r2): y=np.clip(p[...,1]/h,-1,1);r=r1+(r2-r1)*(y+1)/2;q=p.copy();q[...,1]-=y*h;return (ln(q)-r)*.92
def sd_cyl(p,h,r1,r2,rd): y=np.clip(p[...,1]/h,-1,1);r=r1+(r2-r1)*(y+1)/2;a=np.sqrt(p[...,0]**2+p[...,2]**2)-r+rd;b=np.abs(p[...,1])-h+rd;return (np.minimum(np.maximum(a,b),0)+np.sqrt(np.maximum(a,0)**2+np.maximum(b,0)**2)-rd)*.92
def sd_link(p,le,r1,r2): q=p.copy();q[...,1]=np.maximum(np.abs(p[...,1])-le,0)*np.sign(p[...,1]);return np.sqrt((np.sqrt(q[...,0]**2+q[...,1]**2)-r1)**2+q[...,2]**2)-r2
def sd_linkf(p,le,r1,w,t): # flat-section link
    q=p.copy();q[...,1]=np.maximum(np.abs(p[...,1])-le,0)*np.sign(p[...,1]);a=np.abs(np.sqrt(q[...,0]**2+q[...,1]**2)-r1)-w+1;b=np.abs(q[...,2])-t+1;return np.minimum(np.maximum(a,b),0)+np.sqrt(np.maximum(a,0)**2+np.maximum(b,0)**2)-1
def sd_poly(p,pts,h,r):
    x,y=p[...,0],p[...,1];d=np.full(x.shape,1e9,F);s=np.ones(x.shape,F);n=len(pts);j=n-1
    for i in range(n):
        e=pts[j]-pts[i];wx,wy=x-pts[i][0],y-pts[i][1];c=np.clip((wx*e[0]+wy*e[1])/(e@e),0,1);d=np.minimum(d,(wx-e[0]*c)**2+(wy-e[1]*c)**2)
        c1=y>=pts[i][1];c2=y<pts[j][1];c3=e[0]*wy>e[1]*wx;f=(c1&c2&c3)|(~c1&~c2&~c3);s=np.where(f,-s,s);j=i
    a=s*np.sqrt(d)+r;b=np.abs(p[...,2])-h+r;return np.minimum(np.maximum(a,b),0)+np.sqrt(np.maximum(a,0)**2+np.maximum(b,0)**2)-r
def shape(rng,s,kind=None):
    k=kind or rng.choice(['ell','ell','box','cap','cyl','pad','pad','shield','plate','link','cone','slab','cloth','hose','ring','banner','banner','wing','ribbon','blade','skirt','cape'])
    u=rng.uniform;shape.last=(k,None)
    if k=='ell': b=(s*u(.45,1,3)).astype(F);return lambda p:sd_ell(p,b)*.9,b.max()
    if k=='box': b=(s*u(.35,.8,3)).astype(F);r=F(u(.03,.3)*b.min());tw=u(-.35,.35)/s;return (lambda p:sd_box(np.stack([p[...,0]*(1+tw*p[...,1]),p[...,1],p[...,2]],-1),b,r)*.8),np.linalg.norm(b)*1.15
    if k=='cap': r1,r2=s*u(.18,.5,2);h=s*u(.4,.9);return lambda p:sd_cap(p,h,r1,r2),h+max(r1,r2)
    if k in('cyl','cone'): r1=s*u(.2,.7);r2=r1*(u(.75,1.25) if k=='cyl' else u(.3,.7));h=s*u(.15,.9);rd=u(.5,.25*min(r1,r2,h)+.6);return lambda p:sd_cyl(p,h,r1,r2,rd),np.hypot(h,max(r1,r2))*1.05
    if k=='ring': return (lambda le,r1,r2:(lambda p:sd_link(p,le,r1,r2),le+r1+r2))(0,s*u(.55,.8),s*u(.08,.22))
    if k=='link':
        le,r1=s*u(.2,.5),s*u(.3,.45)
        if rng.random()<.5: w,t=s*u(.1,.2),s*u(.08,.2);return lambda p:sd_linkf(p,le,r1,w,t),le+r1+w
        r2=s*u(.1,.2);return lambda p:sd_link(p,le,r1,r2),le+r1+r2
    if k=='pad': # part of a dome, like a shoulder pad or knee plate
        b=(s*u(.7,1,3)).astype(F);t=s*u(.08,.2);c1=s*u(-.5,.3);c2=s*u(-.7,.2);n=rng.normal(size=3);n/=np.linalg.norm(n)
        def f(p):
            e=sd_ell(p,b)*.85;e=np.maximum(e,-(e+t));e=np.maximum(e,c1-p[...,2]);return np.maximum(e,p@n.astype(F)-abs(c2)-s*.25)
        return f,b.max()
    if k in('shield','plate','slab'):
        n=rng.integers(4,9);a=np.sort(rng.uniform(0,2*np.pi,n)) if rng.random()<.4 else np.arange(n)*2*np.pi/n+rng.uniform(-.25,.25,n);pts=np.stack([np.cos(a)*s*u(.6,.95,n),np.sin(a)*s*u(.6,.95,n)],-1).astype(F);h=s*(u(.04,.16) if k!='slab' else u(.2,.5));r=min(h*.9,u(.4,3.5));bend=u(-.5,.5)/s
        return (lambda p:sd_poly(np.concatenate([p[...,:2],p[...,2:]+bend*(p[...,:1]**2)],-1),pts,h,r)*.75),s*1.1+h
    if k=='cloth':
        b=np.array([s*u(.3,.7),s*u(.6,1),s*u(.04,.09)],F);w=u(2,6)/b[0];am=s*u(.03,.12);ph=u(0,6);cv=u(-.3,.3)/s
        return (lambda p:sd_box(p+np.stack([0*p[...,0],0*p[...,0],am*np.sin(p[...,0]*w*(1+.3*p[...,1]/s)+ph)*(.35+.65*(p[...,1]+b[1])/(2*b[1]))+cv*p[...,1]**2],-1),b,F(b[2]*.6))*.6),np.linalg.norm(b[:2])+am*2+abs(cv)*s*s
    if k=='banner': # a big sheet with waves running across it at any angle
        b=np.array([s*u(.55,1),s*u(.6,1.1),s*u(.03,.07)],F);t=u(0,3.1);w=u(1.5,7)/s;am=s*u(.02,.16);ph=u(0,6);cv,cw=u(-.45,.45,2)/s;tp=u(-.3,.3)/s;t2=u(0,3.1);am2=am*u(0,.5)
        def f(p):
            x,y=p[...,0],p[...,1];z=p[...,2]+am*np.sin((x*np.cos(t)+y*np.sin(t))*w+ph+.8*np.sin(y*1.3/s))+am2*np.sin((x*np.cos(t2)+y*np.sin(t2))*w*2.1)+cv*y*y+cw*x*x;return sd_box(np.stack([x*(1+tp*y),y,z],-1),b,F(b[2]*.5))*.55
        return f,np.linalg.norm(b[:2])*1.2+am*2+max(abs(cv),abs(cw))*s*s
    if k=='wing': # a fan with a scalloped edge
        n=rng.integers(3,7);a=np.linspace(0,u(1,2.6),n);R=s*u(1.1,1.7)*u(.75,1,n);pts=[(0,0)]
        for i in range(n):
            pts.append((R[i]*np.cos(a[i]),R[i]*np.sin(a[i])))
            if i<n-1: m=(a[i]+a[i+1])/2;q=min(R[i],R[i+1])*u(.6,.92);pts.append((q*np.cos(m),q*np.sin(m)))
        pts=np.array(pts,F);shape.last=(k,-pts.mean(0));pts=pts-pts.mean(0);h=s*u(.03,.07);cv=u(-.35,.35,2)/s;rad=np.abs(pts).max()*1.45+h
        return (lambda p:sd_poly(np.concatenate([p[...,:2],p[...,2:]+cv[0]*p[...,:1]**2+cv[1]*p[...,1:2]**2],-1),pts,h,min(h*.8,2))*.6),rad+max(abs(cv))*rad*rad*.5
    if k=='ribbon': # a strip that curls
        L=s*u(.9,1.5);b=s*u(.12,.3);h=s*u(.03,.06);am=s*u(.1,.35);w=u(1.5,4.5)/s;ph=u(0,6);am2=s*u(0,.25);w2=u(1,2.5)/s
        return (lambda p:sd_box(np.stack([p[...,0]+am2*np.sin(p[...,1]*w2),p[...,1],p[...,2]+am*np.sin(p[...,1]*w+ph)],-1),np.array([b,L,h],F),F(h*.5))*.5),np.hypot(L,b)+am+am2
    if k=='blade': # a curved blade or claw with a ridge down the middle
        h=s*u(.8,1.3);w=h*u(.07,.28);t=w*u(.2,.5);cv=u(-.45,.45)/h;pw=u(.35,1);hook=u(0,.3);flat=rng.random()<.4
        def f(p):
            y=np.clip((p[...,1]+h)/(2*h),0,1);ww=w*(1-y**2.2)**pw+.6;x=p[...,0]+cv*(p[...,1]+h)**2*.5-hook*w*np.sin(y*3.14);a=np.abs(x)/ww;b=np.abs(p[...,2])/(t*(1-.6*y)+.4);return np.maximum((np.maximum(a,b*.9+a*.35) if flat else a+b)-1,0*a-1)*min(w,t)*.55+np.maximum(np.abs(p[...,1])-h,0)*.6
        return f,h*1.15+abs(cv)*h*h*2+w
    if k in('skirt','cape'): # cloth hanging in pleats around a body, open on one side or not
        h=s*u(.7,1.1);r0=s*u(.12,.4);r1=r0+s*u(.15,.85);op=u(.9,3.3) if k=='skirt' else u(.6,1.5);n1=rng.integers(3,12);am=s*u(.03,.15);ph=u(0,6.3);tw=u(-1.2,1.2)/h;t=s*u(.02,.045);sw=u(-.5,.5,2)/h;hm=s*u(0,.12);e=u(.7,1.7);sh=u(0,.8);an=u(0,6.3);n2=rng.integers(1,4)
        def f(p):
            y=np.clip((p[...,1]+h)/(2*h),0,1);x=p[...,0]-sw[0]*(p[...,1]+h)**2*.5;z=p[...,2]-sw[1]*(p[...,1]+h)**2*.3;th=np.arctan2(x,z);q=th*n1+ph+tw*p[...,1];fold=np.sin(q+sh*np.sin(q))*.75+.35*np.sin(th*n2+an+y*2)
            r=r0+(r1-r0)*y**e+am*fold*(.15+.85*y);d=np.abs(np.sqrt(x*x+z*z)-r)-t;side=(np.abs(th)-op)*np.sqrt(x*x+z*z);hem=np.abs(p[...,1]+hm*np.sin(th*2+an)*y)-h;return np.maximum(np.maximum(d,side),hem)*.5
        return f,np.hypot(h,r1+am)*1.05+(abs(sw[0])+abs(sw[1]))*h*h*.9+hm
    if k=='hose':
        R=s*u(.6,1.1);r=s*u(.12,.24);fr=2*np.pi*R/(r*u(.45,.9));am=r*u(.06,.16);lim=u(.6,2.6)
        def f(p):
            a=np.arctan2(p[...,1],p[...,0]);a2=np.clip(a,-lim,lim);c=np.stack([R*np.cos(a2),R*np.sin(a2),0*a],-1);return (ln(p-c)-r-am*np.sin(a2*np.round(fr)))*.7
        return f,R+r*1.3
def rough(rng,n,scale):
    m=max(3,int(n/scale)+3);z=zoom(rng.normal(size=(m,m)).astype(F),(n+scale*2)/m if False else (n/m+1e-3)+.02,order=3);z=z[:n,:n]
    if z.shape!=(n,n): z=np.pad(z,((0,n-z.shape[0]),(0,n-z.shape[1])),mode='edge')
    return z
class Scene:
    def __init__(s,rng,n): s.rng=rng;s.n=n;s.Z=np.full((n,n),-1e4,F);s.N=np.zeros((n,n,3),F);s.N[...,2]=1;s.I=np.zeros((n,n),np.int32);s.D=np.zeros((n,n),np.int32);s.A=np.ones((n,n),F);s.M=np.zeros((n,n),bool);s.k=1;s.dk=1
    def add(s,c,R,f,rad,rim=True,extra=True,tone=1.):
        rng,n=s.rng,s.n;x0,x1=max(0,int(c[0]-rad-1)),min(n,int(c[0]+rad+2));y0,y1=max(0,int(c[1]-rad-1)),min(n,int(c[1]+rad+2))
        hint,root=getattr(shape,'last',None) or (None,None);shape.last=None
        if x1-x0<4 or y1-y0<4:return
        yy,xx=np.mgrid[y0:y1,x0:x1].astype(F);z=np.full(xx.shape,rad,F);live=np.ones(xx.shape,bool);hit=np.zeros_like(live);base=np.stack([xx-c[0],yy-c[1]],-1).astype(F)
        ii=np.flatnonzero(live.ravel());b2=base.reshape(-1,2);zz=z.ravel();hh=hit.ravel()
        for _ in range(34):
            p=np.concatenate([b2[ii],zz[ii,None]],-1)@R;d=f(p);g=d<.18;hh[ii[g]]=True;zz[ii]-=np.where(g,0,np.maximum(d,.12));ii=ii[~g&(zz[ii]>-rad)]
            if not len(ii):break
        hh&=(zz+c[2])>s.Z[y0:y1,x0:x1].ravel();h=np.flatnonzero(hh)
        if len(h)<12:return
        P=np.concatenate([b2[h],zz[h,None]],-1);e=.7;g=np.stack([f((P+o)@R)-f((P-o)@R) for o in np.eye(3,dtype=F)*e],-1);g/=ln(g)[:,None]+1e-6
        L=P@R;zv=zz[h]+c[2];ids=np.full(len(h),s.k);s.k+=1
        lines=np.zeros(len(h),bool)
        if extra: # panel lines, raised rims, sculpted detail
            sheet=hint in('cloth','banner','cape','skirt','wing','ribbon','blade') # never split, whatever is sculpted on it
            for _ in range(rng.choice([0,0,1,1,2,3] if sheet else [0,0,0,0,0,0,1,1,2])):
                nrm=rng.normal(size=3).astype(F) if rng.random()<.4 else np.eye(3,dtype=F)[rng.integers(3)];nrm/=np.linalg.norm(nrm);ring=rng.random()<.3;cx=rng.integers(3);q=L@nrm if not ring else ln(np.delete(L,cx,1));a=np.quantile(q,rng.uniform(.12,.88));t=q-a;side=t>0;dirv=(nrm@R.T)[None] if not ring else None
                if ring: rv=L.copy();rv[:,cx]=0;rv/=ln(rv)[:,None]+1e-6;dirv=rv@R.T
                if min(side.sum(),(~side).sum())<40:continue
                m=rng.random();faint=sheet or(m<.55 and rng.random()<.6);new=np.where(side,s.k,0);s.k+=1;ids=ids if faint else np.where(side,ids*0+new,ids);fk=rng.uniform(.3,1) if sheet else rng.uniform(.15,.45) if faint else 1;lines=lines|(faint&(np.abs(t)<2.5))
                if m<.55: w=rng.uniform(.5,1.8);gr=np.exp(-(t/w)**2);zv=zv-gr*rng.uniform(1.2,4)*fk;ns=dirv*(np.tanh(t/w)*gr)[:,None]*rng.uniform(.8,2)*fk;g=g+ns
                else: st=rng.uniform(1.,4);zv=zv+np.where(side,st,0);g=g-dirv*np.exp(-(t/1.1)**2)[:,None]*rng.uniform(.4,1.6)
            tread=hint=='cyl' and rng.random()<.35;web=hint=='wing' and rng.random()<.8
            if (tread or web or rng.random()<.33) and len(h)>300: # folds, ribs or feathers: strong shading that is still one part
                ax=1 if tread else 2 if web else rng.integers(3);uv=np.delete(L,ax,1);c0=np.zeros(2) if tread else root if web else uv[rng.integers(len(h))]*rng.uniform(0,2);fan=tread or web or rng.random()<.4
                v=np.arctan2(uv[:,1]-c0[1],uv[:,0]-c0[0])*rad*.8 if fan else uv[:,0]*np.cos(th:=rng.uniform(0,3.1))+uv[:,1]*np.sin(th)
                per=rad*(rng.uniform(.12,.35) if tread else rng.uniform(.2,.6) if web else rng.uniform(.12,.6));v=v+(0 if tread else per*(.15 if web else .5))*np.sin((uv@rng.normal(size=2))*rng.uniform(.5,3)/rad)+rng.uniform(0,9);sh=5 if tread else 3 if web else rng.choice([1,2,5]);ph=v/per*6.283;wv=np.sin(ph+ .5*np.sin(ph)*(sh==2));wv=np.sign(wv)*np.abs(wv)**(1/sh) if sh==5 else 1-2*np.abs(np.sin(ph/2))**rng.uniform(.4,.9) if sh==3 else wv
                im=np.zeros(xx.shape,F).ravel();im[h]=wv;im=im.reshape(xx.shape);ok=np.zeros(xx.shape,bool).ravel();ok[h]=True;ok=ok.reshape(xx.shape);gy,gx=np.gradient(im);edge=uniform_filter(ok.astype(F),3)>.999;am=per*rng.uniform(.06,.3);n0=g/(ln(g)[:,None]+1e-6)
                g=n0.copy();g[:,0]-=np.clip((gx*edge).ravel()[h]*am,-2,2);g[:,1]-=np.clip((gy*edge).ravel()[h]*am,-2,2);zv=zv+wv*am*.6
            if rng.random()<(.4 if sheet else .22): # emblem or sculpted texture, not a part border
                ce=L[rng.integers(len(L))];rr=rad*rng.uniform(.25,.6);wt=np.exp(-(ln(L-ce)/rr)**6);fr=rng.uniform(.25,.8,3);ph=rng.uniform(0,6,3);am=rng.uniform(.3,1.2)
                bump=np.stack([np.sin(L[:,(j+1)%3]*fr[j]*2+3*np.sin(L[:,j]*fr[j]+ph[j])) for j in range(3)],-1);g=g+bump@R.T*(wt*am)[:,None];zv=zv+wt*bump[:,0]*am
        dd=np.zeros(len(h),np.int32);fold=lines
        if extra and len(h)>500 and rng.random()<(.65 if hint in('banner','shield','plate','cloth','ribbon') else .42): # holes in rows, bolts in rows, or a raised emblem on the face that looks at us
            nl=(g/(ln(g)[:,None]+1e-6))@R;ax=int(np.argmax(np.abs(nl).mean(0)));uv=np.delete(L,ax,1);face=np.abs(nl[:,ax])>.45;c0=np.median(uv[face],0) if face.sum()>50 else uv.mean(0);uv=uv-c0;ext=np.quantile(np.abs(uv),.85,axis=0)+2;H=np.zeros(len(h),F);k=rng.random()
            if k<.5: # a pattern
                st=rng.uniform(5,20)*(1 if rng.random()<.6 else 1.4);r=st*rng.uniform(.16,.38);r=max(r,1.4);sq=rng.random()<.25;off=(np.round(uv[:,1]/st)%2)*st/2 if rng.random()<.5 else 0
                a=uv[:,0]+off;qx=a-np.round(a/st)*st;qy=uv[:,1]-np.round(uv[:,1]/st)*st;rr=np.maximum(abs(qx),abs(qy)*rng.uniform(.5,1.5)) if sq else np.sqrt(qx**2+qy**2);cxx=np.round(a/st)*st;cyy=np.round(uv[:,1]/st)*st
                fr=rng.uniform(.35,1,2);inn=(abs(cxx)<ext[0]*fr[0])&(abs(cyy)<ext[1]*fr[1])
                if rng.random()<.3: inn&=(abs(cxx)>ext[0]*fr[0]-st)|(abs(cyy)>ext[1]*fr[1]-st) # only around the rim
                H=np.clip((r-rr)/1.2+.5,0,1)*inn;dep=rng.uniform(1.5,8)*(-1 if rng.random()<.7 else .5)
            else: # an emblem: mirrored blobs and bars
                e=min(ext)*rng.uniform(.35,1.4 if hint in('banner','shield','cloth') else .9);sym=rng.random()<.7;a=np.abs(uv[:,0]) if sym else uv[:,0];b=uv[:,1];d0=np.full(len(h),1e3,F)
                for _ in range(rng.integers(1,9)):
                    q=rng.uniform(-e,e,2)*.7;w=e*rng.uniform(.08,.35,2)
                    if rng.random()<.5:d=(np.sqrt(((a-q[0])/w[0])**2+((b-q[1])/w[1])**2)-1)*w.min()
                    else:t=rng.uniform(0,3.1);X=(a-q[0])*np.cos(t)+(b-q[1])*np.sin(t);Y=-(a-q[0])*np.sin(t)+(b-q[1])*np.cos(t);d=np.maximum(abs(X)-w[0]*2,abs(Y)-w[1]*.5)
                    d0=np.minimum(d0,d) if rng.random()<.8 else np.maximum(d0,-d)
                H=np.clip(.5-d0/rng.uniform(1.2,3),0,1);dep=rng.uniform(1,5)*(1 if rng.random()<.85 else -1)
            H=H*face;im=np.zeros(xx.shape,F).ravel();im[h]=H*dep;im=im.reshape(xx.shape);gy,gx=np.gradient(im);n0=g/(ln(g)[:,None]+1e-6);g=n0.copy();g[:,0]-=gx.ravel()[h];g[:,1]-=gy.ravel()[h];zv=zv+H*dep;dd=np.where(H>.5,s.dk,0);s.dk+=1
        g/=ln(g)[:,None]+1e-6
        yh,xh=np.unravel_index(h,xx.shape);yh+=y0;xh+=x0;s.Z[yh,xh]=zv;s.N[yh,xh]=g;s.I[yh,xh]=ids;s.D[yh,xh]=dd;s.A[yh,xh]=tone;s.M[yh,xh]=fold
        if extra and rng.random()<.3 and len(h)>300: # rivets or holes in a row or scattered
            m=rng.integers(1,9);hole=rng.random()<.4;r=rng.uniform(1.8,6);a=h[rng.integers(len(h),size=2)];line=rng.random()<.6
            pa=np.stack(np.unravel_index(a,xx.shape),-1)
            for q in range(m):
                pt=pa[0]+(pa[1]-pa[0])*(q/max(1,m-1)) if line else np.array(np.unravel_index(h[rng.integers(len(h))],xx.shape));s.dot(pt[1]+x0,pt[0]+y0,r,hole)
    def dot(s,cx,cy,r,hole):
        n=s.n;x0,x1,y0,y1=max(0,int(cx-r-2)),min(n,int(cx+r+3)),max(0,int(cy-r-2)),min(n,int(cy+r+3));cxi,cyi=int(cx),int(cy)
        if not(0<=cxi<n and 0<=cyi<n) or not s.I[cyi,cxi] or x1<=x0 or y1<=y0:return
        yy,xx=np.mgrid[y0:y1,x0:x1];nn=s.N[cyi,cxi];sq=max(.35,abs(nn[2]));dx,dy=xx-cx,yy-cy;tx=nn[:2]/(np.linalg.norm(nn[:2])+1e-6);a=dx*tx[0]+dy*tx[1];b=-dx*tx[1]+dy*tx[0];d=np.sqrt((a/sq)**2+b**2)/r;m=(d<1)&(s.I[y0:y1,x0:x1]==s.I[cyi,cxi])
        h=np.sqrt(np.maximum(0,1-d**2));sg=-1 if hole else 1;s.Z[y0:y1,x0:x1]+=np.where(m,sg*h*r*(.9 if hole else .6),0)
        nb=np.stack([dx/r,dy/r,h*0+.6],-1);nb[...,:2]*=sg;s.N[y0:y1,x0:x1]=np.where(m[...,None],nb/ln(nb)[...,None]*.7+s.N[y0:y1,x0:x1]*.5,s.N[y0:y1,x0:x1]);s.D[y0:y1,x0:x1]=np.where(m,s.dk,s.D[y0:y1,x0:x1]);s.dk+=1
def shift(a,dx,dy):
    n=a.shape[0];xs=np.clip(np.arange(n)+dx,0,n-1);ys=np.clip(np.arange(n)+dy,0,n-1);return a[ys][:,xs]
def figure(s,rng,at,H,tones=False): # a made-up fighter about H tall: parts in the places a real one has them
    u=rng.uniform;R=rotm(rng,.25)@np.array([[np.cos(a:=u(-1.3,1.3)),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]],F);fat=u(.8,1.5);o=np.array(at,float)
    def put(kind,size,pos,turn=None,loose=.15,extra=True,tone=1.):
        f,r=shape(rng,size,kind);Q=R@(np.eye(3,dtype=F) if turn is None else turn.astype(F))@rotm(rng,loose);s.add(o+R@(np.array(pos)*H),Q,f,r,extra=extra,tone=tone if not tones else u(.4,1.4))
    def along(d): # turn a shape's long side (y) onto d
        y=np.array(d,float);y/=np.linalg.norm(y)+1e-6;x=np.cross(y,[0,0,1.]);x/=np.linalg.norm(x)+1e-6;return np.stack([x,y,np.cross(x,y)],-1)
    def limb(a,b,w,kind):
        a,b=np.array(a),np.array(b);L=np.linalg.norm(b-a);Q=R@along(b-a).astype(F)@rotm(rng,.05);h=L*H*.5;w=w*H
        if kind=='cap':r1,r2=w*u(.8,1.3,2);f=lambda p:sd_cap(p,h,r1,r2);rad=h+max(r1,r2)
        elif kind=='cyl':r1,r2=w*u(.7,1.2,2);f=lambda p:sd_cyl(p,h,r1,r2,max(.6,w*.2));rad=np.hypot(h,max(r1,r2))*1.05
        else:bx=np.array([w*u(.6,1.2),h,w*u(.4,1)],F);f=lambda p:sd_box(p,bx,F(w*u(.1,.3) if 0 else w*.2));rad=np.linalg.norm(bx)
        s.add(o+R@((a+b)/2*H),Q,f,rad,extra=rng.random()<.5,tone=u(.4,1.4) if tones else 1.)
    mech=rng.random()<.3;robe=rng.random()
    for sx in(-1,1): # legs, unless a long skirt hides them
        if robe>.3 or rng.random()<.5:
            hip=(sx*.07*fat,.02,0);kn=(sx*u(.06,.16),.23,u(0,.12));ft=(sx*u(.06,.2),.46,u(-.06,.06));limb(hip,kn,.055*fat,'cap');limb(kn,ft,.05*fat,rng.choice(['cap','cyl','box']));put('ell',.07*fat*H,(ft[0],.49,ft[2]+.04))
            if rng.random()<.6:put(rng.choice(['pad','ell','plate']),.06*fat*H,(kn[0],kn[1],kn[2]+.05*fat))
    if robe<.55:put('skirt',H*u(.24,.32),(0,.24,0),loose=.12,extra=rng.random()<.6)
    elif robe<.8:
        for _ in range(rng.integers(1,4)):put(rng.choice(['cloth','banner','shield','ribbon']),H*u(.1,.2),(u(-.12,.12),.15,.09*fat))
    put(rng.choice(['ell','box','cap','cone']),.17*fat*H,(0,-.15,0),extra=True)
    if rng.random()<.7:put(rng.choice(['shield','pad','plate']),.13*fat*H,(0,-.17,.1*fat))
    if rng.random()<.7:
        w=.11*fat*H;f=lambda p:sd_cyl(p,w*.16,w,w,1.);s.add(o+R@(np.array([0,.0,0])*H),R@rotm(rng,.12),f,w*1.1,extra=rng.random()<.5)
    hd=(u(-.02,.02),-.36*u(.9,1.1),.03);hr=.07*u(.8,1.8)*H # head: helmet, and a face, visor or hood on it
    put(rng.choice(['ell','ell','cyl','box']),hr,hd)
    for _ in range(rng.integers(0,4)):put(rng.choice(['ell','plate','pad','box','cyl','ring']),hr*u(.25,.7),(hd[0]+u(-.4,.4)*hr/H,hd[1]+u(-.3,.6)*hr/H,hd[2]+hr*.75/H))
    if rng.random()<.25:put('cape',hr*u(1.2,1.7),(hd[0],hd[1],-.01),np.diag([-1,1,-1]),extra=False)
    if rng.random()<.45:put('cape',H*u(.25,.42),(0,-.02,-.08),np.diag([-1,1,-1]),loose=.2,extra=rng.random()<.6)
    if rng.random()<.5:
        for _ in range(rng.integers(1,4)):put(rng.choice(['box','cyl','ell','hose','wing','banner']),H*u(.06,.22),(u(-.15,.15),u(-.4,-.05),-.15*fat))
    for sx in(-1,1):
        sh=np.array([sx*.15*fat,-.24,0]);el=sh+np.array([sx*u(.02,.18),u(.02,.17),u(-.05,.14)]);ha=el+np.array([sx*u(-.08,.16),u(-.16,.14),u(.02,.18)]);limb(sh,el,.045*fat,'cap');limb(el,ha,.042*fat,rng.choice(['cap','cyl','box']));put(rng.choice(['ell','box']),.04*fat*H,ha,extra=False)
        if rng.random()<.75:put(rng.choice(['pad','pad','ell','shield','slab']),H*fat*u(.07,.13),sh+[sx*.02,-.02,.01])
        if rng.random()<.75:
            d=rng.normal(size=3)*[1,1,.4];d/=np.linalg.norm(d)+1e-6;k=rng.choice(['blade','blade','pole','gun','shield'])
            if k=='blade':put('blade',H*u(.12,.34),ha+d*.2,along(d),loose=.3)
            elif k=='shield':put(rng.choice(['shield','pad','ell']),H*u(.12,.22),ha+[0,0,.06])
            elif k=='gun':
                for z in range(rng.integers(2,6)):put(rng.choice(['box','cyl','cap']),H*u(.04,.1),ha+d*u(-.05,.2),along(d))
            else:limb(ha-d*u(.1,.35),ha+d*u(.15,.4),.012,'cyl');put(rng.choice(['blade','slab','ell','box','plate']),H*u(.06,.16),ha+d*.38,along(d))
    if mech: # jointed arms that end in claws
        for _ in range(rng.integers(2,7)):
            q=np.array([u(-.12,.12),u(-.35,0),-.1]);a=u(0,6.3);w=u(.018,.04);big=u(.1,.22)
            for z in range(rng.integers(2,5)):
                e=q+np.array([np.cos(a),np.sin(a),u(-.3,.4)])*big;limb(q,e,w,rng.choice(['cap','cyl','box']));f,r=shape(rng,w*1.25*H,rng.choice(['ell','cyl']));s.add(o+R@(e*H),R@rotm(rng,1),f,r,extra=False);q=e;a+=u(-1.5,1.5)
            d=np.array([np.cos(a),np.sin(a),0]);put('blade',H*big*u(.3,1),q+d*big*.5,along(d))
def make(seed,n=256):
    rng=np.random.default_rng(seed);u=rng.uniform;s=Scene(rng,n);sc=np.exp(u(np.log(13),np.log(85)));big=130 if rng.random()<.35 else 95
    cen=np.array([u(.2,.8)*n,u(.2,.8)*n,0]);cnt=int(np.clip(rng.normal(1.1,.4)*(n/sc)**1.5*.8+4,5,60)*(1.7 if rng.random()<.5 else 1));spread=n*u(.25,.6);pts=[]
    two=rng.random()<.25
    if rng.random()<.45: # the base it stands on: a wide, flat disc seen from above at a slant, often black
        R0=n*u(.25,.6);hh=R0*u(.06,.16);tl=u(.35,1.25);cz=np.array([cen[0]+u(-.1,.1)*n,min(n*1.05,cen[1]+spread*u(.5,1)),-R0*.6]);ca,sa=np.cos(tl),np.sin(tl);RB=np.array([[1,0,0],[0,ca,-sa],[0,sa,ca]],F)@rotm(rng,.08);b1=R0*u(.85,1);st=u(.55,1) if rng.random()<.4 else 1
        s.add(cz,RB,lambda p:sd_cyl(p*np.array([1,1,1/st],F),hh,R0,b1,min(3,hh*.4))*st,R0*1.15,extra=rng.random()<.25,tone=u(.06,.5) if rng.random()<.7 else 1.)
        top=s.I>0;yr,xr=np.nonzero(top)
        if len(yr)>200 and rng.random()<.7: # the top and the rim are painted apart
            lp=s.N@RB[:,1]
            if rng.random()<.5: # sand, gravel or cracked earth
                q=rough(rng,n,u(1.5,5))*u(.3,1);q=np.where(np.abs(lp)>.6,q,0)*top;gy,gx=np.gradient(q*u(1,3.5));s.N=s.N.copy();s.N[...,0]-=gx;s.N[...,1]-=gy;s.Z=s.Z+q*u(0,3)*top
            k0=s.k;s.k+=1;s.I[top&(np.abs(lp)<.6)]=k0
    if (people:=rng.random()<.55):
        for _ in range(rng.choice([1,1,1,2,4])):
            H=n*np.exp(u(np.log(.45),np.log(2.6)));m=max(0,H/n-.8)*.45;at=(n*u(.35-m,.65+m),n*u(.4-m,.6+m),u(-20,20));figure(s,rng,at,H,two and rng.random()<.5)
        cnt=int(rng.integers(0,6))
    for i in range(cnt):
        if pts and rng.random()<.7: p,r0=pts[rng.integers(len(pts))];d=rng.normal(size=3);d/=np.linalg.norm(d);sz=np.clip(r0*np.exp(rng.normal(-.05,.45)),7,big);c=p+d*(r0*.6+sz*.45)*[1,1,.7]
        else: sz=np.clip(sc*np.exp(rng.normal(0,.4)),7,big);c=cen+np.array([rng.normal()*spread*.6,rng.normal()*spread*.6,rng.normal()*sc*.6])
        if not(-20<c[0]<n+20 and -20<c[1]<n+20):continue
        pts.append((c,sz));f,r=shape(rng,sz);s.add(c,rotm(rng,u(.2,1.6)),f,r,tone=u(.3,1.5) if two and rng.random()<.25 else 1.)
    for _ in range(rng.choice([0,0,1,1,2])): # a chain
        le=u(9,30);f,r=shape(rng,le,'link');m=rng.integers(4,12);a=u(0,6.3);c=np.array([u(0,n),u(0,n),(max(p[0][2] for p in pts) if pts else 0)+u(-10,30)]);cu=u(-.25,.25);tw=u(0,1.6)
        for q in range(m):
            dr=np.array([np.cos(a),np.sin(a),0]);zt=tw+(q%2)*np.pi/2;Y=dr;X=np.array([-dr[1]*np.cos(zt),dr[0]*np.cos(zt),np.sin(zt)]);W=np.cross(X,Y);s.add(c,np.stack([X,Y,W],-1).astype(F)@rotm(rng,.12),f,r,extra=False);c=c+dr*r*u(1.15,1.35);a+=cu+rng.normal()*.08
    fg=s.I>0;Z=s.Z.copy();back=rng.random();Zb=(Z[fg].min() if fg.any() else 0)-u(5,60);Z[~fg]=Zb if back<.5 else Zb-300
    N=s.N;t=rough(rng,n,3)*u(0,.05)+rough(rng,n,12)*u(0,.1);N=N+np.stack([t,np.roll(t,3,0),0*t],-1);N/=ln(N)[...,None]
    # occlusion: how much of the sky each spot sees
    occ=np.zeros((n,n),F);nd=10
    for a in np.arange(nd)*2*np.pi/nd+u(0,1):
        m=np.zeros((n,n),F)
        for r in(1.5,3,6,12,24,44): dx,dy=int(round(np.cos(a)*r)),int(round(np.sin(a)*r));h=(shift(Z,dx,dy)-Z)/r;m=np.maximum(m,h*np.exp(-r/40))
        occ+=m/np.sqrt(1+m*m)
    ao=np.clip(1-occ/nd*u(1.,1.35),.02,1)**u(.8,2.2)
    img=np.zeros((n,n,3),F);tint=np.array([1,1,1])*1.0;V=np.array([0,0,1.]);gl=np.exp(u(np.log(4),np.log(80)));sp=u(0,.5)**1.5
    hemi=.5+.5*(-N[...,1]);amb=u(.12,.7) if rng.random()<.6 else u(.02,.2);img+=((amb*(.5+.5*hemi*u(.3,1)))*ao)[...,None]*(1+rng.normal(size=3)*.06)
    for q in range(rng.integers(1,4)):
        l=np.array([rng.normal()*.8,-abs(rng.normal())*.9+.15,u(.25,1.3)]);l/=np.linalg.norm(l);col=(1+rng.normal(size=3)*(.05 if q==0 or rng.random()<.6 else .45)).clip(.1,2);pw=u(.4,1.1)*(1 if q==0 else u(.15,.7))
        sh=np.ones((n,n),F);
        if rng.random()<.8:
            lx=np.hypot(l[0],l[1])+1e-3
            for st in(2,3,4.5,6,8,10,13,16,20,25,31,38,47,58): dx,dy=int(round(l[0]/lx*st)),int(round(l[1]/lx*st));over=shift(Z,dx,dy)-(Z+st*l[2]/lx+.7);sh=np.minimum(sh,1-np.clip(over/(1+st*.12),0,1)*u(.85,1))
            sh=G(sh,u(.3,1.6))
        d=np.clip((N@l+.12)/1.12,0,None);hv=l+V;hv/=np.linalg.norm(hv);img+=(pw*sh*(.75+.25*ao))[...,None]*(d[...,None]*col+(sp*np.clip(N@hv,0,1)**gl)[...,None]/max(.1,1))
    img=img*s.A[...,None]
    if rng.random()<.3: img=img*np.exp(rough(rng,n,u(20,90))*u(.05,.4))[...,None] # uneven primer or airbrushed fades
    if rng.random()<.35: img=img*np.exp(rough(rng,n,u(1.2,2.5))*u(.02,.12))[...,None] # grain
    if rng.random()<.1: img=img*(ao[...,None]**(np.array([1.2,.9,.4])*u(.5,2))) # a wash
    alb=np.exp(u(np.log(.03),np.log(.9)));img=img*alb*(1+rng.normal(size=3)*.05)+(.01*sp*ao)[...,None]
    if rng.random()<.12: # parts already painted
        cl=rng.uniform(.2,1.4,(s.k+1,3)).astype(F);img*=cl[s.I]
    # exposure judged on the model, sometimes far too bright
    ref=np.quantile(img[fg],.9) if fg.sum()>50 else 1;ex=np.exp(rng.normal(-.35,.5))*(1 if rng.random()<.85 else 2.2);target=ex*(alb**.35 if rng.random()<.7 else 1);img=img/max(ref,1e-4)*target
    bg=rng.random();yy,xx=np.mgrid[:n,:n]/n
    if bg<.45: b=np.full((n,n,3),u(.85,1.3),F)*(1-.35*u(0,1)*yy[...,None]);
    elif bg<.7: b=np.full((n,n,3),u(0,.03),F)+(u(0,.06)*yy)[...,None]
    else: b=(u(.02,.8)*(1+.6*(yy-.5)*u(-1,1)+.6*(xx-.5)*u(-1,1)+G(rng.normal(size=(n,n)),u(10,30))*u(0,12)))[...,None]*(1+rng.normal(size=3)*.12)
    img=np.where(fg[...,None],img,b).clip(0,None)
    if rng.random()<.35 and back<.5: img=np.where(fg[...,None],img,img*np.clip(ao,0,1)[...,None]**.6)
    # the camera
    bl=abs(rng.normal())*.8+.35;img=np.stack([G(img[...,c],bl) for c in range(3)],-1);
    if rng.random()<.7: img=np.where(img>.7,.7+.3*(1-np.exp(-(img-.7)/.3)),img)
    img=np.clip(img,0,1);g=np.where(img<=.0031308,img*12.92,1.055*img**(1/2.4)-.055);g=g+rng.normal(size=g.shape)*u(0,.02)
    k=1 if rng.random()<.4 else u(1,2.6)
    im=Image.fromarray((g.clip(0,1)*255).astype(np.uint8))
    if k>1: im=im.resize((int(n/k),)*2,Image.BICUBIC)
    if rng.random()<.8: bio=io.BytesIO();im.save(bio,'JPEG',quality=int(u(35,95)));im=Image.open(bio).convert('RGB')
    if k>1: im=im.resize((n,n),Image.BICUBIC)
    g=np.asarray(im,F)/255
    if rng.random()<.35: g=(g+(g-np.stack([G(g[...,c],1.5) for c in range(3)],-1))*u(.3,1.2)).clip(0,1)
    # truth: 1 where parts meet, 2 where a small detail meets its part, 3 where the same part folds over itself (don't care)
    I=s.I;y=np.zeros((n,n),np.uint8)
    for ax in(0,1):
        a=np.take(I,range(n-1),ax);b=np.take(I,range(1,n),ax);zd=np.abs(np.diff(np.where(fg,Z,Zb),axis=ax));dd=np.diff(s.D,axis=ax)!=0;e=a!=b;fold=(~e)&(zd>5)&(a>0)&~dd
        for off in(0,1):
            sl=[slice(None)]*2;sl[ax]=slice(off,n-1+off);v=y[tuple(sl)];v[fold&(v==0)]=3;v[dd&~e&(v!=1)]=2;v[e]=1
    y[s.M&(y==0)]=3
    return (g*255).astype(np.uint8),y,np.where(s.D>0,60000,I).astype(np.uint16)
if __name__=='__main__':
    import time;t=time.time();W=Image.new('RGB',(8*200,6*200))
    for i in range(24):
        g,y,I=make(1000+i);x,r=i%8,i//8*2;W.paste(Image.fromarray(g).resize((200,200)),(x*200,r*200));c=np.array([[255]*3,[0]*3,[230,80,40],[170,170,220]],np.uint8);W.paste(Image.fromarray(c[y]).resize((200,200)),(x*200,r*200+200))
    print((time.time()-t)/24,'s each');W.save('sheet.png')

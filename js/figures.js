// The six test models, sculpted as distance fields in GLSL. map() fills r with (distance, part number).
// p is the point, q is p mirrored left to right. Front is +z, feet at y = 0. FINE is only true when a surface is being shaded,
// so rivets, stitching, scales and weave cost nothing while the ray is still looking for the model.
// near(r, bound) skips a whole group of shapes when the ray is nowhere close: the bound must hold everything inside its braces.

// What can be painted on each figure: [key, name, the color it starts in, metal].
export const FIGURES = {
  trooper: { name: "Trooper", parts: [["armour", "Armour"], ["helmet", "Helmet"], ["trim", "Trim"], ["suit", "Undersuit"], ["visor", "Visor"], ["cloth", "Tabard"], ["leather", "Pouches and gloves"], ["weapon", "Rifle"], ["metal", "Bare metal"], ["base", "Base"]] },
  knight: { name: "Knight", parts: [["armour", "Plate armour"], ["helmet", "Helm"], ["trim", "Trim"], ["cloth", "Surcoat"], ["cloak", "Cloak"], ["leather", "Leather"], ["shield", "Shield"], ["crest", "Shield cross and plume"], ["metal", "Sword"], ["base", "Base"]] },
  brute: { name: "Brute", parts: [["skin", "Skin"], ["armour", "Armour plates"], ["cloth", "Loincloth"], ["leather", "Straps and boots"], ["trim", "Spikes"], ["teeth", "Tusks and nails"], ["visor", "Eyes"], ["weapon", "Handle"], ["metal", "Blade"], ["base", "Base"]] },
  machine: { name: "War machine", parts: [["armour", "Hull"], ["shoulder", "Shoulder plates"], ["trim", "Trim"], ["suit", "Frame"], ["pipes", "Pipes and boiler"], ["visor", "Eyes and furnace"], ["fist", "Fist"], ["weapon", "Axe haft"], ["metal", "Axe head"], ["base", "Base"]] },
  dragon: { name: "Dragon", parts: [["skin", "Scales"], ["belly", "Belly"], ["wings", "Wing skin"], ["arms", "Wing bones"], ["horns", "Horns"], ["claws", "Claws"], ["spines", "Spines"], ["teeth", "Teeth"], ["visor", "Eyes"], ["base", "Base"]] },
  tank: { name: "Tank", parts: [["armour", "Hull"], ["turret", "Turret"], ["skirt", "Side skirts"], ["tracks", "Tracks"], ["wheels", "Wheels"], ["weapon", "Gun"], ["trim", "Hatches"], ["leather", "Stowage"], ["metal", "Exhausts and tools"], ["base", "Base"]] },
};

export const LIB = `
float sph(vec3 p,float r){return length(p)-r;}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r1,r2,h);}
float cyl(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.xz)-r+e,abs(p.y)-h+e);return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float tor(vec3 p,float R,float r){return length(vec2(length(p.xz)-R,p.y))-r;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
void U(inout vec2 r,float d,float id){if(d<r.x)r=vec2(d,id);}
bool FINE=false;
bool near(inout vec2 r,float b){if(b>=r.x)return false;if(b>.28){r.x=b;return false;}return true;}
float bx2(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float ln(float x,float w){return smoothstep(w,w*.35,abs(x));}
float dome(vec2 u,float s){return s*.75*sqrt(max(0.,1.-dot(u,u)/(s*s)));}
float rep(float x,float s){return x-s*floor(x/s+.5);}
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float mail(vec2 u){u*=30.;u.x+=.5*mod(floor(u.y),2.);vec2 f=fract(u)-.5;return .0045*smoothstep(.2,.04,abs(length(f*vec2(1.,.85))-.34));}
float scl(vec2 u){float m=0.;for(int i=0;i<2;i++){float y=u.y+.5*float(i);vec2 c=vec2(fract(u.x+.5*float(i))-.5,fract(y)-.5);float d=length(c*vec2(1.,.9)-vec2(0.,.12));m=max(m,smoothstep(.56,.46,d)*(.55-.75*c.y));}return m;}
float weave(vec2 u){return .5+.25*sin(u.x*6.283)*sin(u.y*3.1416)+.25*cos(u.y*6.283);}
float n3(vec3 p){return (noise(p.xy)+noise(p.yz+7.3)+noise(p.zx+13.7))/3.;}
void ground(inout vec2 r,vec3 p,float R){
  float d=cyl(p-vec3(0,-.07,0),R,.07,.02),l=length(p.xz);if(FINE)d+=.006*ln(p.y+.035,.005);
  if(p.y<.2&&d<.2){float g=.03*noise(p.xz*8.)+.016*noise(p.xz*21.);if(FINE)g+=.007*noise(p.xz*55.)+.006*noise(p.xz*110.);
    d=min(d,smax(cyl(p-vec3(0,-.01,0),R-.045,.035,.02),p.y+.004-g,.02)*.8);
    for(int i=0;i<4;i++){float a=float(i)*1.7+.55,s=.05+.035*fract(float(i)*.618+.3);vec3 k=p-vec3(sin(a)*R*.76,.012,cos(a)*R*.76);k.xz=rot(k.xz,a*2.3);k.xy=rot(k.xy,.3);
      float b=box(k,vec3(s,s*.62,s*.8),s*.25);b=smax(b,dot(k,normalize(vec3(.6,.75,.35)))-s*.55,s*.12);b=smax(b,dot(k,normalize(vec3(-.7,.5,-.5)))-s*.62,s*.1);if(FINE)b+=.006*(noise(k.xy*40.+k.z*30.)-.5);d=min(d,b*.9);}
    if(p.y<.07){vec2 c=floor(p.xz*9.),o=(vec2(hash(c),hash(c+7.))-.5)*.05;float s=.006+.018*hash(c+3.);vec2 w=(c+.5)/9.+o;if(length(w)<R-.09)d=min(d,max(length(vec3(p.x-w.x,(p.y-.02)*1.3,p.z-w.y))-s,-.02)*.7);}}
  U(r,d,9.);
}`;

// Every map() fills r with (distance, part). q is mirrored left to right, p is not. Front is +z, feet at y = 0.
export const MAPS = {
  trooper: `
  vec3 q=vec3(abs(p.x),p.yz);float sg=p.x<0.?-1.:1.,d,e;
  if(near(r,box(p-vec3(0,.45,.03),vec3(.47,.55,.42),.1))){ // legs, one a little ahead of the other
    vec3 l=vec3(q.xy,p.z-.05*sg),f=l-vec3(.24,0,0);f.xz=rot(f.xz,.2);
    d=box(f-vec3(0,.032,.07),vec3(.118,.032,.222),.02);if(FINE)d+=.006*step(.3,fract(f.z*17.))*step(f.y,.045);
    e=box(f-vec3(0,.1,.06),vec3(.1,.085,.185),.05);e=smax(e,dot(f-vec3(0,.165,.09),vec3(0,.86,.51)),.03);float shoe=e;
    d=min(d,e);d=min(d,smax(e-.013,-(f.z-.13-.25*f.x*f.x*4.),.008));d=min(d,smax(e-.012,f.z+.05,.008));
    d=min(d,box(f-vec3(0,.165,.085),vec3(.045,.016,.05),.01));
    U(r,d,0.);
    U(r,length(vec2(length(f.xz-vec2(0,-.01))-.082,rep(f.y-.2,.026)))-.0125+step(.05,abs(f.y-.2))*.05,3.);
    vec3 g=f-vec3(0,.385,-.008);float k=1.+.42*smoothstep(-.03,-.19,g.y)+.14*smoothstep(-.02,.13,g.y);
    vec2 gx=g.xz/k;d=smax(bx2(gx,vec2(.092,.1),.06),abs(g.y+.02*smoothstep(0.,.12,g.z))-.175,.02);float sh=d;
    d=smax(d,-smax(abs(gx.x)-.05,abs(g.y-.02)-.1,.01)-step(g.z,0.)*0.-max(0.,-(-g.z-.05))*4.,.008); // vented calf
    if(FINE){d+=.007*step(g.z,0.)*step(abs(gx.x),.045)*step(.45,fract(g.y*26.))*step(abs(g.y-.02),.1);d+=.005*ln(abs(gx.x)-.058,.006)*step(0.,g.z);d-=dome(vec2(rep(g.y,.1),abs(g.z)-.0),.011)*step(.05,abs(g.x))*step(abs(g.y),.16);}
    d=min(d,smax(box(vec3(gx.x,g.y+.01,gx.y-.098),vec3(.026,.13,.014),.01),0.*g.y,.001));
    d=min(d,smax(sh-.012,abs(g.y+.155)-.02,.006));U(r,d*.75,0.);
    vec3 n=l-vec3(.235,.6,.095);n.yz=rot(n.yz,.12);float hx=max(abs(n.x)*.9+abs(n.y)*.45,abs(n.y))-.088;
    d=smax(hx,abs(n.z+n.x*n.x*3.)-.032,.02);e=smax(abs(hx+.012)-.013,abs(n.z+n.x*n.x*3.-.008)-.034,.008);
    U(r,d,0.);U(r,e,2.);U(r,box(vec3(rot(n.xy,.785),n.z-.034),vec3(.021,.021,.012),.006),2.);
    d=cap(l,vec3(.235,.54,0),vec3(.17,.94,0),.098,.12);if(FINE)d-=.004*sin(l.y*150.);U(r,d,3.);
    vec3 t=l-vec3(.225,.785,.02);t.xy=rot(t.xy,-.16);k=1.+.5*t.y;d=smax(bx2(t.xz/k,vec2(.112,.125),.07),abs(t.y-.02*cos(t.x*14.))-.125,.018);sh=d;
    d=max(d,-t.x-.085);if(FINE){d+=.006*ln(bx2(vec2(t.x-.01,t.y-.0),vec2(.055,.07),.02),.007)*step(0.,t.z);d+=.006*ln(t.y,.006)*step(.09,t.x)*step(abs(t.z),.06);}
    d=min(d,smax(sh-.011,abs(abs(t.y-.02*cos(t.x*14.))-.108)-.013,.005));U(r,d*.8,0.);
    vec3 ho=p-vec3(-.365,.78,.0);ho.xy=rot(ho.xy,.14);d=box(ho,vec3(.028,.105,.06),.015);U(r,d,6.);U(r,min(box(ho-vec3(0,.125,-.005),vec3(.02,.04,.03),.01),box(ho-vec3(0,.155,.03),vec3(.018,.018,.055),.007)),7.);
  }
  if(near(r,box(p-vec3(0,.96,.04),vec3(.38,.38,.34),.1))){ // waist, belt and tabard
    d=ell(p-vec3(0,1.0,0),vec3(.225,.13,.16));e=cyl(p-vec3(0,1.17,0),.18,.13,.04);if(FINE)e-=.007*abs(sin(p.y*58.));U(r,min(d,e),3.);
    vec2 bz=p.xz*vec2(.86,1.12);d=smax(abs(length(bz)-.205)-.018,abs(p.y-1.055)-.036,.012);if(FINE){d-=.004*step(abs(abs(p.y-1.055)-.028),.004);}U(r,d*.85,6.);
    float an=atan(q.x,p.z);for(int i=0;i<2;i++){float a=.72+.62*float(i);vec3 u=q-vec3(sin(a)*.245,1.0,cos(a)*.2);u.xz=rot(u.xz,a);
      d=box(u,vec3(.046,.062,.034),.014);d=min(d,box(u-vec3(0,.034,.006),vec3(.05,.03,.036),.012));if(FINE)d+=.003*ln(box(u,vec3(.036,.05,.05),.01)+.0,.004);U(r,d,6.);U(r,box(u-vec3(0,.012,.042),vec3(.011,.015,.006),.004),8.);}
    vec3 gr=p-vec3(-.29,1.0,-.09);d=ell(gr,vec3(.042,.05,.042));if(FINE)d+=.006*max(ln(rep(gr.y,.026),.005),ln(rep(atan(gr.x,gr.z),.785)*.04,.005));U(r,min(d,cyl(gr-vec3(0,.055,0),.016,.018,.004)),8.);
    vec3 bk=p-vec3(0,1.055,.2);d=box(bk,vec3(.062,.048,.016),.01);if(FINE)d+=.01*smoothstep(.004,-.004,bx2(bk.xy,vec2(.045,.032),.006));U(r,d,2.);U(r,min(box(vec3(rot(bk.xy,.785),bk.z-.012),vec3(.02,.02,.01),.005),1.),8.);
    float fy=1.02-p.y,wv=.013*sin(p.x*44.+p.y*3.)*clamp(fy*4.,0.,1.);vec3 c=p-vec3(0,.8,.185+wv+.07*fy);float cw=.07+.09*fy;
    d=max(box(c,vec3(cw,.225,.009),.006),-(p.y-.6-.025*abs(sin(p.x*26.+1.))-.02*noise(p.xy*40.)));if(FINE)d-=.0014*weave(p.xy*vec2(60.,90.));U(r,d*.7,5.);
    e=smax(d-.004,min(cw-.022-abs(p.x),p.y-.665),.003);if(FINE)e-=.002*sin(p.y*120.);U(r,smax(e,p.y-1.02,.002)*.7,2.);
    vec3 em=vec3(abs(p.x),p.y-.83,c.z-.01);d=min(length(em.xy-vec2(0,.015))-.03,bx2(em.xy-vec2(0,-.028),vec2(.017,.018),.005));d=max(d,-(length(em.xy-vec2(.012,.012))-.008));U(r,smax(d,abs(em.z)-.007,.003)*.7,2.);
  }
  if(near(r,box(p-vec3(0,1.42,-.06),vec3(.37,.32,.48),.1))){ // chest and power pack
    vec3 c=p-vec3(0,1.41,.0);float tp=1.-.28*smoothstep(-.02,-.22,c.y);d=box(vec3(c.x/tp,c.y,c.z*1.02),vec3(.295,.19,.18),.1)*.85;
    d=smin(d,ell(vec3(q.x-.125,c.y-.03,c.z-.1),vec3(.155,.125,.125)),.04);float ch=d;d=smax(d,-(length(p-vec3(0,1.68,.03))-.175),.02);
    if(FINE){d+=.012*ln(c.x,.008)*step(0.,c.z)*step(c.y,.07);d+=.007*ln(c.y+.085+.12*q.x*0.+.25*max(q.x-.12,0.),.006)*step(0.,c.z);d+=.006*ln(abs(c.z+.01),.006)*step(.2,q.x);d-=dome(vec2(q.x-.235,c.y-.105),.013)*step(0.,c.z);d-=dome(vec2(q.x-.205,c.y+.125),.011)*step(0.,c.z);
      d+=.009*step(abs(c.y+.13),.028)*step(abs(q.x-.11),.05)*step(.5,fract(c.y*62.))*step(0.,c.z);}U(r,d,0.);
    vec3 w=vec3(q.x,p.y-1.455,p.z-.235+.55*q.x*q.x);float fe=0.;d=1.;for(int i=0;i<4;i++){float fi=float(i);vec2 a=w.xy-vec2(.03,.012-.017*fi);a=rot(a,-.42+.1*fi);d=min(d,bx2(a-vec2(.062-.011*fi,0),vec2(.066-.011*fi,.0085),.006));}d=min(d,bx2(w.xy-vec2(0,-.005),vec2(.02,.05),.012));U(r,smax(d,abs(w.z)-.014,.005)*.8,2.);U(r,ell(w-vec3(0,.005,.012),vec3(.016,.026,.012)),4.);
    U(r,length(vec2(length((p-vec3(0,1.595,.02)).xz*vec2(1.,1.08))-.155,(p.y-1.595)*.8))-.034+(FINE?.004*ln(rep(atan(p.x,p.z),.4)*.15,.008):0.),2.);
    vec3 b=p-vec3(0,1.46,-.27);vec3 bq=vec3(abs(b.x),b.yz);d=box(b,vec3(.215,.19,.095),.045);d=min(d,box(b-vec3(0,.02,-.09),vec3(.085,.15,.04),.02));if(FINE){d+=.012*step(.5,fract(b.y*24.))*step(abs(bq.x-.0),.055)*step(abs(b.y-.02),.11)*step(b.z,-.1);d+=.006*ln(bx2(bq.xy-vec2(.15,-.04),vec2(.035,.09),.01),.006)*step(b.z,0.);d-=dome(bq.xy-vec2(.15,.1),.014)*step(b.z,0.);}U(r,d,0.);
    vec3 v=bq-vec3(.225,.165,-.03);v.xy=rot(v.xy,-.5);d=smin(sph(v,.082),cyl(v-vec3(0,.075,0),.062,.05,.012),.02);d=max(d,-cyl(v-vec3(0,.13,0),.043,.05,.0));if(FINE)d+=.006*ln(rep(atan(v.x,v.z),.628)*.07,.008)*step(v.y,.03);U(r,d,8.);U(r,tor(v-vec3(0,.03,0),.066,.011),2.);
    d=cap(bq,vec3(.13,-.15,-.05),vec3(.19,-.23,.12),.028,.028);if(FINE)d-=.004*sin((bq.z-bq.y)*130.);U(r,d,3.);
  }
  if(near(r,box(p-vec3(0,1.79,.02),vec3(.23,.29,.26),.1))){ // helmet
    vec3 h=q-vec3(0,1.77,.02);d=cyl(p-vec3(0,1.64,.0),.105,.06,.02);if(FINE)d-=.005*sin(p.y*170.);U(r,d,3.);
    d=ell(h,vec3(.145,.165,.165));d=smax(d,-(h.y+.13),.02);float sk=d;
    d=smax(d,-smax(-(h.z-.075),abs(h.y+.035)-.075,.01),.012); // the face is set back under the brow
    d=min(d,smax(sk-.012,-min(h.y-.03+.12*h.x,h.z*1.+.5),.008));
    e=cap(h,vec3(0,.052,.165),vec3(.115,.022,.1),.017,.02);d=smin(d,e,.012);
    vec3 cp=h-vec3(.095,-.075,.07);cp.xz=rot(cp.xz,-.35);d=min(d,box(cp,vec3(.032,.062,.075),.02));
    if(FINE){d+=.006*ln(h.x-.062-.1*h.y,.005)*step(.04,h.y);d-=dome(vec2(h.y-.045,h.z+.05),.012)*step(.1,h.x);}U(r,d,1.);
    vec3 ey=h-vec3(.052,.008,.128);ey.xy=rot(ey.xy,-.2);ey.xz=rot(ey.xz,-.38);U(r,box(ey,vec3(.036,.018,.018),.009),4.);
    vec3 m=h-vec3(0,-.075,.14);d=box(m,vec3(.05-.02*m.y,.045,.042),.018);if(FINE)d+=.011*step(.5,fract(m.x*52.+.25))*step(abs(m.y),.028)*step(.02,m.z);U(r,d,8.);
    d=cyl((h-vec3(.068,-.088,.135)).xzy,.024,.034,.006);d=max(d,-cyl((h-vec3(.068,-.088,.175)).xzy,.015,.02,0.));U(r,d,8.);
    d=cap(h,vec3(.085,-.1,.12),vec3(.125,-.13,.0),.017,.017);d=min(d,cap(h,vec3(.125,-.13,.0),vec3(.1,-.16,-.14),.017,.017));if(FINE)d-=.004*sin(h.z*190.);U(r,d,3.);
    d=cyl((h-vec3(.148,-.01,-.015)).yxz,.044,.022,.008);d=max(d,-(length((h-vec3(.175,-.01,-.015)).yz)-.024)-max(0.,.162-h.x)*9.);U(r,d,2.);
    vec3 an=p-vec3(-.163,1.83,-.03);U(r,min(cap(an,vec3(0,-.06,0),vec3(-.012,.2,-.04),.008,.004),sph(an-vec3(-.012,.2,-.04),.009)),8.);
    vec2 cr=vec2(p.y-1.77,p.z);float ca=length(cr-vec2(.0,.0));d=smax(abs(p.x)-.011-.012*smoothstep(.2,.165,ca),smax(ca-.222+.02*step(.5,fract(atan(cr.y,cr.x)*5.5))*0.,-(cr.x-.03),.01),.008);if(FINE)d+=.006*ln(rep(atan(cr.y,cr.x),.17)*.2,.007)*step(.178,ca);U(r,d,2.);
  }
  if(near(r,box(q-vec3(.47,1.32,.06),vec3(.25,.42,.32),.1))){ // shoulders and arms
    vec3 s=q-vec3(.445,1.5,0);s.xy=rot(s.xy,.3);d=ell(s,vec3(.2,.215,.215));float cut=-s.y-.1,sd=d;e=smax(abs(d+.01)-.012,cut,.01);
    if(FINE){e+=.006*ln(d+.012,.0);e+=.006*ln(s.y-.125,.005);}
    U(r,e,0.);e=smax(abs(d+.002)-.02,abs(cut-.0+.012)-.022,.01);e=min(e,smax(abs(d+.002)-.017,abs(length(s.yz*vec2(1.,1.))-.19)-.0-.4,.01)+1.);
    if(FINE)e-=dome(vec2(rep(atan(s.z,s.x),.42)*.21,cut+.012),.011);U(r,e,2.);
    // left pad: a raised arrow. right pad: a plain disc with a skull-white stud
    vec2 i2=s.zy-vec2(0,.02);if(sg>0.)d=max(max(abs(i2.x)*.72+i2.y*.7-.055,-(abs(i2.x)*.72+i2.y*.7-.018)),abs(i2.x)-.075);else d=min(max(length(i2)-.062,.044-length(i2)),bx2(i2,vec2(.013,.052),.004));
    U(r,smax(d,abs(sd)-.011,.004)+step(s.x,.0),2.);
    d=ell(s-vec3(.0,-.02,0),vec3(.165,.17,.175));U(r,d,3.);
    d=cap(q,vec3(.43,1.4,0),vec3(.475,1.17,.05),.092,.08);if(FINE)d-=.006*sin(q.y*95.);U(r,d,3.);
    vec3 a=q-vec3(.48,1.27,.045);a.xy=rot(a.xy,-.18);d=smax(bx2(a.xz,vec2(.098,.1),.06),abs(a.y)-.05,.012);if(FINE)d+=.005*ln(a.y,.005);U(r,d,0.);
    vec3 el=q-vec3(.515,1.135,.02);d=sph(el,.075);U(r,d,3.);d=cyl((el-vec3(.055,0,-.01)).yxz,.056,.022,.01);U(r,d,2.);
  }
  if(near(r,box(p-vec3(0,1.08,.24),vec3(.66,.24,.36),.05))){ // forearms, hands, rifle
    float m=sg;vec3 A=m>0.?vec3(.49,1.13,.07):vec3(-.49,1.13,.07),B=m>0.?vec3(.235,1.12,.32):vec3(-.29,1.0,.29),u=normalize(B-A),a=p-A;float al=dot(a,u);vec3 rd2=a-u*al;float L=length(B-A);
    d=smax(length(rd2)-.078-.022*smoothstep(L,.02,al),abs(al-L*.44)-L*.42,.02);if(FINE){d+=.006*ln(al-L*.28,.005);d-=dome(vec2(al-L*.5,rd2.y),.013)*step(0.,rd2.z)*0.;}U(r,d,0.);
    e=smax(length(rd2)-.095,abs(al-L*.84)-.016,.008);U(r,e,2.);
    vec3 g=p-vec3(0,1.08,.37);g.xy=rot(g.xy,-.33);
    // rifle
    d=box(g-vec3(.03,.03,0),vec3(.2,.058,.042),.014);if(FINE){d+=.007*ln(bx2(g.xy-vec2(-.03,.035),vec2(.08,.034),.008),.005);d+=.012*step(abs(g.x-.0),.045)*step(abs(g.y-.05),.012)*step(0.,g.z);d-=dome(g.xy-vec2(-.13,.06),.01);d-=dome(g.xy-vec2(.085,.0),.01);}
    e=box(g-vec3(.29,.035,0),vec3(.085,.05,.036),.02);if(FINE)e+=.01*step(.5,fract(g.x*30.))*step(abs(g.y-.04),.025);d=min(d,e);
    d=min(d,box(g-vec3(-.19,.03,0),vec3(.05,.035,.026),.012));e=box(g-vec3(-.29,-.002,0),vec3(.062,.07-.12*(g.x+.29),.03),.016);if(FINE)e+=.006*ln(g.x+.335,.006);d=min(d,e);
    vec3 gp=g-vec3(-.135,-.07,0);gp.xy=rot(gp.xy,.35);d=min(d,box(gp,vec3(.026,.06,.022),.01));
    vec3 mg=g-vec3(.1,-.1,0);mg.xy=rot(mg.xy,.16+.9*mg.y);e=box(mg,vec3(.042,.1,.027),.009);if(FINE)e+=.006*step(.5,fract(mg.y*30.))*step(abs(mg.x),.026);d=min(d,e);
    d=min(d,abs(length(g.xy-vec2(-.05,-.055))-.034)<.0?1.:smax(abs(length(g.xy-vec2(-.045,-.05))-.034)-.006,abs(g.z)-.008,.003));U(r,d,7.);
    vec3 br=(g-vec3(0,.045,0)).yxz;d=cyl(br-vec3(0,.43,0),.021,.12,.004);e=cyl(br-vec3(0,.545,0),.036,.055,.01);if(FINE)e+=.014*step(abs(rep(br.y-.545,.034)),.009)*step(abs(br.y-.545),.04)*step(abs(br.x),.024);d=min(d,max(e,-(length(br.xz)-.017)));
    d=min(d,cap(g,vec3(.33,-.012,0),vec3(.47,-.012,0),.014,.014));e=box(g-vec3(.04,.1,0),vec3(.15,.012,.016),.004);if(FINE)e+=.007*step(.5,fract(g.x*36.));d=min(d,e);U(r,d,8.);
    vec3 sc=(g-vec3(.0,.145,0)).yxz;d=cyl(sc,.026,.085,.006);d=min(d,cyl(sc-vec3(0,.085,0),.034,.026,.006));d=min(d,cyl(sc+vec3(0,.085,0),.031,.018,.006));d=max(d,-cyl(sc-vec3(0,.115,0),.025,.012,0.));U(r,d,7.);U(r,cyl(sc-vec3(0,.098,0),.025,.004,.001),4.);
    // hands: palm, four fingers wrapped round, thumb
    vec3 H=m>0.?g-vec3(.265,.005,0):g-vec3(-.128,-.075,0);if(m<0.)H.xy=rot(H.xy,.35);
    if(m>0.){d=box(H-vec3(0,-.045,.0),vec3(.062,.024,.05),.018);for(int i=0;i<4;i++){float x=-.047+.031*float(i);d=min(d,cap(H,vec3(x,-.045,.045),vec3(x,.0,.062),.0165,.016));d=min(d,cap(H,vec3(x,.0,.062),vec3(x+.003,.03,.048),.0155,.013));}d=min(d,cap(H,vec3(-.05,-.03,-.05),vec3(-.02,.03,-.05),.018,.015));}
    else{d=box(H-vec3(-.012,.0,-.03),vec3(.036,.055,.022),.016);for(int i=0;i<4;i++){float y=.036-.027*float(i);d=min(d,cap(H,vec3(-.03,y,-.02),vec3(-.024,y,.038),.015,.0145));d=min(d,cap(H,vec3(-.024,y,.038),vec3(.026,y,.04),.0145,.0125));}}
    U(r,d,6.);
    d=cap(p,B-u*.05,B+u*.01,.06,.052);U(r,d,6.);
  }
  ground(r,p,.66);`,
  knight: `
  vec3 q=vec3(abs(p.x),p.yz);float sg=p.x<0.?-1.:1.,d,e;
  if(near(r,box(p-vec3(0,.38,.05),vec3(.4,.46,.4),.1))){ // legs: laced plates over mail
    vec3 l=vec3(q.xy,p.z-.06*sg),f=l-vec3(.2,0,0);f.xz=rot(f.xz,.22);
    // sabaton: overlapping plates down to a point
    d=1.;for(int i=0;i<5;i++){float fi=float(i);vec3 s=f-vec3(0,.075-.009*fi,-.02+.058*fi);d=min(d,smax(ell(s,vec3(.078-.007*fi,.075-.006*fi,.075)),-s.z-.035,.008));}
    d=smin(d,cap(f,vec3(0,.034,.2),vec3(0,.026,.275),.036,.013),.02);d=smax(d,-f.y+.002,.006);U(r,d*.9,0.);
    // greave with a ridge down the shin
    vec3 g=f-vec3(0,.31,-.01);float k=1.+.3*smoothstep(-.02,.1,-abs(g.y-.05)+.1)-.12*smoothstep(-.1,-.2,g.y);d=smax((length(g.xz/k)-.072)*k-.018*smoothstep(.03,.0,abs(g.x))*step(0.,g.z),abs(g.y)-.185,.012)*.85;
    d=min(d,smax(length(g.xz)-.094,abs(g.y+.172)-.016,.008));if(FINE){d+=.005*ln(abs(g.z),.005)*step(.02,abs(g.x));d-=dome(vec2(g.y-.07,g.z+.03),.011);d-=dome(vec2(g.y+.09,g.z+.03),.011);}U(r,d,0.);
    // straps
    d=smax(length(g.xz/k)*k-.082,abs(abs(g.y)-.1)-.012,.005);U(r,max(d,g.z+.01),5.);
    // knee cop with a side fan
    vec3 n=l-vec3(.205,.555,.05);d=ell(n,vec3(.085,.088,.08));d-=.016*smoothstep(.02,.0,abs(n.x));d=smax(d,-n.z-.02,.01);
    e=smax(length(vec3(n.x-.075,n.y,n.z+.005)*vec3(2.6,1.,1.))-.075,-.0,.01)*.5;d=min(d,e);U(r,d,0.);U(r,smax(abs(ell(n,vec3(.09,.093,.085)))-.008,abs(abs(n.y)-.06)-.01,.005),2.);
    // cuisse over the thigh
    d=cap(l,vec3(.205,.6,.03),vec3(.17,.92,0),.088,.115);float th=d;d=smax(d,-l.z-.02,.01);if(FINE)d+=.006*ln(rep(l.y-.66,.1),.006);U(r,d,0.);d=th+.012;if(FINE)d-=mail(vec2(atan(l.x-.19,l.z)*.11,l.y));U(r,d,8.);
  }
  if(near(r,box(p-vec3(0,.84,0),vec3(.46,.38,.36),.1))){ // surcoat skirt, belt, scabbard
    float f=1.1-p.y,an=atan(p.x,p.z),fo=(.02*sin(an*11.+sin(an*3.)*1.4)+.008*sin(an*23.))*smoothstep(.04,.3,f),rd=length(p.xz*vec2(1.,1.18));
    float sk=rd-(.205+.2*f+.12*f*f+fo);d=smax(abs(sk)-.009,abs(p.y-.83+.02*sin(an*5.))-.27,.008);d=smax(d,-(abs(p.x)-.012-.13*max(0.,.98-p.y))*1.*step(0.,p.z)-step(p.z,0.),.01);
    if(FINE)d-=.0013*weave(vec2(an*24.,p.y*80.));U(r,d*.6,3.);
    e=smax(abs(sk)-.0135,abs(p.y-.83+.02*sin(an*5.)+.245)-.018,.004);e=smax(e,-(abs(p.x)-.012-.13*max(0.,.98-p.y))*step(0.,p.z)-step(p.z,0.),.01);if(FINE)e-=.004*step(.5,fract(an*14.));U(r,e*.6,2.);
    d=smax(abs(length(p.xz*vec2(1.,1.2))-.232)-.013,abs(p.y-1.09-.02*p.x)-.03,.008);if(FINE){d+=.004*ln(abs(p.y-1.09-.02*p.x)-.021,.004);d-=dome(vec2(rep(an,.35)*.22,p.y-1.09-.02*p.x),.009);}U(r,d,5.);
    vec3 b=p-vec3(.0,1.09,.205);d=smax(abs(bx2(b.xy,vec2(.042,.042),.012))-.009,abs(b.z)-.013,.004);d=min(d,cap(b,vec3(-.04,0,.006),vec3(.02,0,.012),.007,.006));U(r,d,2.);
    d=box(p-vec3(.085,.96,.232),vec3(.017,.12,.007),.005);if(FINE)d+=.006*step(length(vec2(p.x-.085,rep(p.y-.95,.045))),.006);U(r,d,5.);
    // pouch and scabbard at the hip
    vec3 u=p-vec3(-.19,.98,.16);u.xz=rot(u.xz,-.8);d=box(u,vec3(.052,.06,.03),.022);d=min(d,smax(box(u-vec3(0,.02,.004),vec3(.056,.045,.034),.02),-(u.y+.02-abs(u.x)*.4),.004));U(r,d,5.);U(r,sph(u-vec3(0,-.01,.038),.01),2.);
    vec3 c=p-vec3(.29,.98,-.06);c.yz=rot(c.yz,-.27);c.xy=rot(c.xy,.1);d=box(c-vec3(0,-.3,0),vec3(.017,.36,.04-.01*(-c.y)),.014);if(FINE)d+=.004*ln(rep(c.y,.11),.005);U(r,d,5.);d=box(c-vec3(0,-.64,0),vec3(.022,.04,.036),.014);d=min(d,box(c-vec3(0,.04,0),vec3(.022,.03,.044),.012));U(r,d,2.);
  }
  if(near(r,box(p-vec3(0,1.36,.02),vec3(.36,.36,.3),.08))){ // chest: surcoat over mail
    vec3 c=p-vec3(0,1.33,.01);float tp=1.+.22*c.y;d=box(vec3(c.x/tp,c.y,c.z),vec3(.225,.24,.155),.12);d=smin(d,ell(vec3(q.x-.09,c.y-.06,c.z-.07),vec3(.13,.13,.105)),.05);float bo=d;
    if(FINE){d-=.0013*weave(p.xy*80.);d-=.006*sin(p.x*20.+sin(p.y*9.)*2.)*smoothstep(.05,-.2,c.y);}U(r,d,3.);
    vec2 z=p.xy-vec2(0,1.38);e=min(bx2(z,vec2(.024,.13),.003),bx2(z,vec2(.12,.024),.003));e=min(e,min(length(vec2(z.x,abs(z.y)-.13))-.034,length(vec2(abs(z.x)-.12,z.y))-.034));U(r,smax(e,max(bo-.006,-p.z),.004)*.8,7.);
    d=smax(abs(bo)-.007,length(vec2(length(p.xz*vec2(1.,1.1))-.16,p.y-1.545))-.02,.004);U(r,d,2.);
    d=ell(p-vec3(0,1.55,.0),vec3(.205,.1,.17));d=min(d,cyl(p-vec3(0,1.62,.0),.115,.08,.03));if(FINE)d-=mail(vec2(atan(p.x,p.z)*.17,p.y+length(p.xz)*.4));U(r,d,8.);
  }
  if(near(r,box(p-vec3(0,1.89,-.03),vec3(.2,.34,.4),.08))){ // great helm
    vec3 h=q-vec3(0,1.77,.02);float hx=length(h.xz*vec2(1.,.93));d=smax(hx-.148+.015*smoothstep(.0,.16,abs(h.y)),abs(h.y+.005)-.135,.02);d=smin(d,smax(ell(h-vec3(0,.12,0),vec3(.142,.075,.15)),-h.y+.1,.01),.012);d-=.014*smoothstep(.035,.0,h.x)*smoothstep(0.,.1,h.z)*smoothstep(-.16,-.02,h.y);
    d=smax(d,-box(h-vec3(.068,.022,.15),vec3(.046,.0085,.06),.004),.004);
    if(FINE){vec2 b=h.xy-vec2(.06,-.065);vec2 g=vec2(rep(b.x,.03),rep(b.y,.03));d+=.016*smoothstep(.009,.005,length(g))*step(abs(b.x),.045)*step(abs(b.y),.046)*step(0.,h.z);d+=.005*ln(h.y-.09,.005);d-=dome(vec2(rep(atan(h.x,h.z),.3)*.145,h.y-.108),.009);d-=dome(vec2(rep(atan(h.x,h.z),.3)*.14,h.y+.12),.009);}U(r,d,1.);
    float sh=hx-.156;e=min(max(abs(h.x)-.014,abs(h.y+.01)-.125),max(abs(h.y-.022)-.026,h.x-.125));e=max(e,-max(max(abs(h.y-.022)-.0105,h.x-.114),-(h.x-.022)));U(r,smax(max(e,-h.z),abs(sh)-.0135,.004)*.8,2.);
    U(r,smax(length(vec2(hx-.139,h.y+.137))-.013,-1.,.001),2.);U(r,cyl(h-vec3(0,.2,-.01),.024,.035,.006),2.);
    // plume: curling feathers
    d=1.;for(int i=0;i<6;i++){float a=float(i)*.36;vec3 c=vec3(0,2.0+.1*sin(a*1.5+.4),-.02-.062*float(i)-.02*a);vec3 u=p-c;u.yz=rot(u.yz,.55+a*.45);float w=.045+.012*sin(a*2.);e=ell(u,vec3(w,.095-.007*float(i),.05));if(FINE)e+=.007*sin(abs(u.x)*95.-u.y*70.)-.0*u.x;d=smin(d,e,.018);}U(r,d*.85,7.);
  }
  if(near(r,box(p-vec3(0,.84,-.36),vec3(.62,.82,.34),.08))){ // cloak
    float f=clamp(1.56-p.y,0.,1.5),x=p.x,fo=(.036*sin(x*15.+f*.8)+.014*sin(x*31.-f*2.))*smoothstep(0.,.7,f),cz=-.19-.2*f-.03*f*f+fo+.38*x*x*(1.-.35*f);
    d=box(vec3(x,p.y-.84,p.z-cz),vec3(.255+.2*f,.72,.009),.008);d=smax(d,-(p.y-.13-.02*sin(x*15.+1.)-.012*noise(vec2(x*50.,1.))),.006);if(FINE)d-=.0012*weave(p.xy*70.);U(r,d*.62,4.);
    e=smax(d-.004,min(p.y-.185-.02*sin(x*15.+1.),.235+.2*f-abs(x)),.003);if(FINE)e-=.004*step(.5,fract((p.y+x)*17.));U(r,e*.62,2.);
  }
  if(near(r,box(p-vec3(0,1.52,-.03),vec3(.36,.12,.22),.06))){d=cap(q,vec3(.27,1.53,-.12),vec3(.09,1.575,-.13),.05,.055);if(FINE)d-=.006*sin(q.x*60.+q.y*40.);U(r,d,4.);vec3 c=q-vec3(.15,1.51,.135);U(r,smax(length(c.xy)-.032,abs(c.z)-.012,.006),2.);d=length(vec2(length(p.xy-vec2(0,1.6))-.16,p.z-.15));U(r,max(d-.0085+(FINE?.004*sin(atan(p.x,p.y-1.6)*50.):0.),p.y-1.53),2.);}
  if(near(r,box(q-vec3(.41,1.36,.1),vec3(.24,.34,.4),.08))){ // arms
    vec3 s=q-vec3(.34,1.5,0);s.xy=rot(s.xy,.5);d=1.;for(int i=0;i<4;i++){float fi=float(i);vec3 u=s-vec3(.012*fi,-.05*fi,0);e=ell(u,vec3(.17-.012*fi,.13-.006*fi,.165-.012*fi));d=min(d,smax(abs(e)-.008,-u.y-.012,.006));}
    if(FINE)d+=.005*ln(abs(s.z),.006)*step(.02,s.y);U(r,d,0.);U(r,smax(abs(ell(s,vec3(.174,.134,.169)))-.012,abs(s.y+.004)-.014,.006),2.);U(r,ell(s-vec3(.02,-.06,0),vec3(.13,.12,.13)),8.);
    vec3 A=vec3(.4,1.42,0),B=sg<0.?vec3(.47,1.15,.09):vec3(.46,1.15,.08),C=sg<0.?vec3(.42,1.14,.34):vec3(.36,1.1,.26);d=cap(q,A,B,.082,.074);if(FINE)d-=mail(vec2(atan(q.x-.43,q.z)*.09,q.y));U(r,d,8.);
    vec3 u=normalize(B-A),a=q-A;float al=dot(a,u);d=smax(length(a-u*al)-.088,abs(al-.13)-.055,.01);U(r,d,0.);
    vec3 el=q-B;d=ell(el,vec3(.09,.09,.09));d-=.014*smoothstep(.016,0.,abs(el.y));d=min(d,.5*(length(vec3(el.x-.08,el.y,el.z)*vec3(2.4,1.,1.))-.078));U(r,d,0.);
    u=normalize(C-B);a=q-B;al=dot(a,u);float L=length(C-B),rr=length(a-u*al);d=smax(rr-.066-.022*smoothstep(L*.55,L,al)-.012*smoothstep(.12,.05,al),abs(al-L*.54)-L*.42,.01);if(FINE){d+=.005*ln(al-L*.35,.005);d+=.005*ln(al-L*.8,.005);}U(r,d,0.);
  }
  if(near(r,box(p-vec3(-.46,1.5,.42),vec3(.28,.68,.26),.05))){ // sword and gauntlet
    vec3 g=p-vec3(-.42,1.15,.41);g.yz=rot(g.yz,-.12);g.xy=rot(g.xy,-.1);
    d=cyl(g,.0205,.115,.008);if(FINE)d-=.004*sin(g.y*150.+atan(g.x,g.z));U(r,d,5.);
    d=smax(length(vec3(g.x,g.y+.15,g.z)*vec3(1.,1.,1.5))-.043,0.*g.x-.05,.001)*.75;if(FINE)d+=.005*ln(length(g.xy+vec2(0,.15))-.022,.005);float cg=abs(g.x);d=min(d,box(vec3(g.x,g.y-.12-.55*g.x*g.x,g.z),vec3(.145,.0145,.017),.008));d=min(d,sph(vec3(cg-.15,g.y-.133,g.z),.021));d=min(d,box(g-vec3(0,.125,0),vec3(.036,.028,.026),.01));U(r,d,2.);
    float bw=.05*smoothstep(1.03,.84,g.y)*(1.-.18*smoothstep(.1,.9,g.y)),fu=.007*smoothstep(.013,.004,cg)*smoothstep(.72,.66,g.y);d=(cg*.3+abs(g.z)-bw*.33)*.93+fu;d=smax(d,cg-bw,.003);d=max(d,abs(g.y-.58)-.45);U(r,d*.85,8.);
    vec3 H=g;d=box(H-vec3(-.03,0,-.03),vec3(.035,.055,.028),.018);for(int i=0;i<4;i++){float y=.041-.027*float(i);d=min(d,cap(H,vec3(-.042,y,-.0),vec3(-.022,y,.04),.0165,.0155));d=min(d,cap(H,vec3(-.022,y,.04),vec3(.026,y-.002,.032),.0155,.0135));}d=min(d,cap(H,vec3(.02,.035,-.035),vec3(.034,.045,.02),.0165,.014));U(r,d,0.);
    U(r,cap(p,vec3(-.42,1.14,.31),vec3(-.425,1.145,.38),.062,.045),5.);
  }
  if(near(r,box(p-vec3(.42,1.0,.33),vec3(.34,.46,.24),.05))){ // shield
    vec3 h=p-vec3(.42,1.0,.37);h.xz=rot(h.xz,.35);h.z+=h.x*h.x*.9;float hw=sqrt(max(.0001,.057*clamp((h.y+.41)*2.6,0.,1.))),si=max(abs(h.x)-hw,max(h.y-.36,-h.y-.4))*.8;
    d=smax(si,abs(h.z)-.014,.008);if(FINE){d-=.002*noise(vec2(h.x*70.,h.y*6.))*step(h.z,0.);d+=.003*ln(rep(h.x,.08),.005)*step(h.z,0.);d-=.0015*noise(h.xy*50.);}U(r,d*.8,6.);
    float fl=abs(h.x)*.5;e=min(bx2(h.xy,vec2(.026+.05*smoothstep(.12,.33,abs(h.y-.06)),.5),.002),bx2(h.xy-vec2(0,.1),vec2(.4,.026+.05*smoothstep(.09,.24,abs(h.x))),.002));e=smax(e,si+.03,.004);U(r,smax(e,abs(h.z-.012)-.0095,.004)*.7,7.);
    d=smax(abs(si+.012)-.015,abs(h.z)-.024,.007);if(FINE)d-=dome(vec2(rep(h.x*1.0+h.y,.085),(si+.012)),.0095);U(r,d*.75,2.);
    vec3 bo=h-vec3(0,.1,.02);d=smax(sph(bo+vec3(0,0,.03),.072),-bo.z,.006);d=min(d,smax(length(bo.xy)-.072,abs(bo.z)-.009,.004));if(FINE)d-=dome(vec2(rep(atan(bo.x,bo.y),1.047)*.058,length(bo.xy)-.06),.008);U(r,d*.85,2.);
  }
  ground(r,p,.66);`,
  brute: `
  vec3 q=vec3(abs(p.x),p.yz);float sg=p.x<0.?-1.:1.,d,e,b=1.;
  if(near(r,box(p-vec3(0,.94,.06),vec3(.9,1.02,.56),.2))){ // the body, one piece of muscle
    vec3 l=vec3(q.xy,p.z-.04*sg);
    float k0=p.y-1.12;if(k0>.28)d=k0;else{d=cap(l,vec3(.31,.2,.02),vec3(.33,.55,.08),.115,.135);d=smin(d,ell(l-vec3(.33,.38,-.02),vec3(.13,.17,.14)),.06);d=smin(d,cap(l,vec3(.33,.57,.08),vec3(.19,.9,-.02),.15,.2),.07);d=smin(d,ell(l-vec3(.29,.72,.13),vec3(.12,.17,.12)),.05);d=smin(d,ell(l-vec3(.34,.56,.2),vec3(.075,.07,.045)),.03);}
    b=ell(p-vec3(0,1.0,.06),vec3(.36,.32,.315));b=smin(b,ell(p-vec3(0,1.37,-.03),vec3(.46,.31,.3)),.13);
    b=smin(b,ell(p-vec3(0,1.52,-.13),vec3(.36,.2,.22)),.08); // hump
    vec3 pc=q-vec3(.17,1.37,.2);pc.xy=rot(pc.xy,.25);b=smin(b,ell(pc,vec3(.2,.13,.13)),.028);
    b=smax(b,-(length(vec2(p.x,p.y-.97))-.018)-max(0.,-p.z)*9.-max(0.,.345-p.z)*3.,.025);
    if(FINE){float bz=smoothstep(.1,.25,p.z);b+=.013*smoothstep(.045,.0,abs(p.x))*smoothstep(1.0,1.12,p.y)*bz*smoothstep(1.5,1.4,p.y);b+=.008*(smoothstep(.03,0.,abs(p.y-1.13-.05*cos(p.x*9.)))+smoothstep(.03,0.,abs(p.y-.88-.05*cos(p.x*9.))))*bz*smoothstep(.27,.2,q.x);
      b+=.01*smoothstep(.04,0.,abs(rep(p.y+q.x*.8,.11)))*smoothstep(.2,.32,q.x)*smoothstep(1.32,1.2,p.y)*smoothstep(.98,1.08,p.y);b+=.014*smoothstep(.05,0.,abs(p.x))*step(p.z,-.1)*smoothstep(1.7,1.5,p.y);}
    d=smin(d,b,.07);
    float ar=box(q-vec3(.58,1.18,.13),vec3(.3,.52,.36),.1);if(ar>.28)d=min(d,ar);else{ // arms: deltoid, biceps, triceps, forearm
    vec3 E=sg>0.?vec3(.7,1.1,.02):vec3(.7,1.1,.03),W=sg>0.?vec3(.65,.8,.3):vec3(.61,.98,.37);
    float a=ell(q-vec3(.55,1.46,-.02),vec3(.2,.2,.19));a=smin(a,cap(q,vec3(.6,1.38,-.02),E,.13,.1),.05);a=smin(a,ell(q-vec3(.625,1.25,.07),vec3(.1,.14,.09)),.035);a=smin(a,ell(q-vec3(.69,1.27,-.1),vec3(.09,.15,.085)),.035);d=smin(d,a,.06);
    vec3 F=mix(E,W,.33);a=cap(q,E,W,.105,.082);a=smin(a,ell(q-F-vec3(.035,.02,0),vec3(.105,.12,.12)),.04);a=smin(a,ell(q-F+vec3(.05,.0,-.02),vec3(.08,.1,.1)),.04);
    if(FINE)a+=.007*smoothstep(.02,.0,abs(q.x-F.x-.015))*smoothstep(.3,.1,length(q-F));d=smin(d,a,.045);}
    if(FINE){float k=n3(p*26.);d+=.004*(n3(p*60.)-.5);d-=.011*smoothstep(.74,.8,k)*step(.6,p.y);d+=.012*smoothstep(.007,0.,abs(p.x-.24+.4*(p.y-1.2)+.006*sin(p.y*90.)))*step(abs(p.y-1.17),.075)*step(0.,p.z);}
    // head
    vec3 h=p-vec3(0,1.6,.27),hq=vec3(abs(h.x),h.yz);
    float he=box(h-vec3(0,0,.03),vec3(.34,.22,.23),.06);if(he>.28)d=min(d,he);else{e=ell(h-vec3(0,.03,-.02),vec3(.155,.165,.175));e=smin(e,box(h-vec3(0,-.085,.075),vec3(.15,.062,.11),.055),.045);e=smin(e,ell(hq-vec3(.085,-.0,.12),vec3(.065,.045,.05)),.03);
    e=smin(e,cap(hq,vec3(.012,.066,.165),vec3(.125,.09,.1),.032,.038),.022);e=smax(e,-ell(hq-vec3(.064,.036,.175),vec3(.036,.026,.035)),.018);
    float no=ell(h-vec3(0,.012,.178),vec3(.036,.045,.05));no=smin(no,ell(hq-vec3(.034,-.004,.17),vec3(.026,.023,.03)),.014);no=smax(no,-sph(hq-vec3(.021,-.012,.208),.012),.006);e=smin(e,no,.016);
    e=smax(e,-(abs(h.y+.068+.35*h.x*h.x)-.0095)-max(0.,.09-h.z)*4.,.008);e=smin(e,cap(hq,vec3(0,-.104,.172),vec3(.085,-.09,.145),.02,.016),.016);
    vec3 er=hq-vec3(.145,.03,-.03);er.xy=rot(er.xy,-.22);er.xz=rot(er.xz,.45);float ea=ell(er-vec3(.09,.0,0),vec3(.13,.05-.02*er.x,.022));ea=smax(ea,-ell(er-vec3(.075,-.0,.026),vec3(.085,.026,.02)),.01);ea=smax(ea,-(length(er.xy-vec2(.13,.045))-.02),.006);e=smin(e,ea,.02);
    if(FINE){e+=.007*(ln(rep(h.y-.11,.03)+.01*cos(h.x*30.),.008))*step(.09,h.y)*step(h.y,.15)*step(.05,h.z)*step(hq.x,.09);e+=.003*(n3(p*70.)-.5);e+=.006*ln(rep(hq.x-.05-(h.y+.0)*.3,.03),.005)*step(abs(h.y+.02),.022)*step(.12,h.z)*step(hq.x,.1);}
    d=smin(d,e,.045);}
    // the empty hand hangs half open
    float a,hb=box(p-(sg>0.?vec3(.62,.62,.38):vec3(-.6,.95,.46)),vec3(.15,.23,.17),.05);if(hb>.28)d=min(d,hb);else if(sg>0.){vec3 H=p-vec3(.64,.715,.35);a=box(H,vec3(.05,.085,.075),.04);d=smin(d,a,.04);for(int i=0;i<4;i++){float z=.07-.045*float(i),fl=i==0||i==3?.85:1.;vec3 k0=vec3(.0,-.06,z),k1=vec3(.022,-.15*fl,z+.012),k2=vec3(-.028,-.2*fl,z+.016);d=smin(d,cap(H,k0,k1,.031,.027),.012);d=smin(d,cap(H,k1,k2,.027,.021),.008);}d=smin(d,cap(H,vec3(-.03,.02,.075),vec3(-.062,-.06,.105),.03,.026),.02);d=smin(d,cap(H,vec3(-.062,-.06,.105),vec3(-.055,-.115,.1),.026,.02),.008);}
    else{vec3 H=p-vec3(-.58,.95,.46);H.yz=rot(H.yz,-.25);H.xy=rot(H.xy,.16);a=box(H-vec3(-.045,0,-.035),vec3(.045,.085,.05),.035);d=smin(d,a,.045);for(int i=0;i<4;i++){float y=.066-.044*float(i);d=smin(d,cap(H,vec3(-.066,y,-.01),vec3(-.044,y,.062),.028,.026),.008);d=smin(d,cap(H,vec3(-.044,y,.062),vec3(.034,y-.004,.055),.0255,.021),.006);}d=smin(d,cap(H,vec3(.02,.04,-.055),vec3(.056,.062,.03),.028,.022),.012);}
    U(r,d*.9,0.);
    if(min(he,hb)<.28){vec3 H=p-vec3(.64,.715,.35);d=1.;for(int i=0;i<4;i++){float z=.07-.045*float(i),fl=i==0||i==3?.85:1.;d=min(d,ell(H-vec3(-.028,-.214*fl,z+.026),vec3(.014,.022,.012)));}
    d=min(d,cap(hq,vec3(.066,-.09,.166),vec3(.088,.0,.2),.0225,.006));d=min(d,cap(hq,vec3(.088,-.0,.2),vec3(.084,.03,.196),.007,.002));float tx=rep(h.x,.022);d=min(d,max(cap(vec3(tx,h.y,h.z),vec3(0,-.09,.176-.6*h.x*h.x),vec3(0,-.05,.18-.6*h.x*h.x),.0095,.004),hq.x-.05));U(r,d*.9,5.);
    U(r,sph(hq-vec3(.062,.034,.152),.0205),6.);
    d=length(vec2(length((hq-vec3(.232,.03,.04)).xy)-.022,(hq-vec3(.232,.03,.04)).z))-.0055;U(r,sg>0.?d:1.,8.);}
  }
  if(near(r,box(p-vec3(0,.86,.03),vec3(.52,.3,.48),.1))){ // belt, skull buckle, loincloth, trophies
    float by=p.y-.9+.05*p.z,bd=ell(p-vec3(0,1.0,.06),vec3(.36,.32,.315));d=smax(abs(bd)-.026,abs(by)-.05,.012);if(FINE){d+=.004*ln(abs(by)-.036,.005);d-=dome(vec2(rep(atan(p.x,p.z),.28)*.34,by),.014);d-=.003*noise(p.xy*60.);}U(r,d*.85,3.);
    vec3 u=p-vec3(0,.905,.385);vec3 uq=vec3(abs(u.x),u.yz);d=ell(u-vec3(0,.018,0),vec3(.075,.068,.05));d=smin(d,box(u-vec3(0,-.045,.006),vec3(.042,.034,.032),.014),.02);d=smax(d,-sph(uq-vec3(.031,.008,.048),.022),.008);d=smax(d,-(length(vec2(uq.x*1.6,u.y+.028))-.01)-step(u.z,0.),.004);if(FINE)d+=.008*ln(rep(u.x,.017),.004)*step(u.y,-.047);U(r,d,1.);
    float f=.9-p.y,w=(.02*sin(p.x*32.+f*3.)+.008*sin(p.x*71.))*smoothstep(0.,.15,f),zf=.36+w-.05*f,zb=-.29-w-.06*f,ra=.03*noise(vec2(p.x*34.,1.))+.03*abs(sin(p.x*21.));
    d=max(box(vec3(p.x,p.y-.68,p.z-zf),vec3(.13+.03*f,.24,.01),.008),.47+ra-p.y);e=max(box(vec3(p.x,p.y-.68,p.z-zb),vec3(.17+.03*f,.24,.01),.008),.47+ra-p.y);d=min(d,e);if(FINE){d-=.002*weave(p.xy*vec2(45.,60.));d+=.01*step(abs(abs(p.x-.03)+abs(p.y-.62)-.05),.0045)*step(length(vec2(rep(p.x+p.y,.018),0.)),.006);}U(r,d*.6,2.);
    vec3 c=p-vec3(-.29,.79,.27);d=ell(c,vec3(.04,.045,.035));d=smax(d,-min(sph(vec3(abs(c.x)-.015,c.y+.0,c.z-.034),.012),1.),.004);d=min(d,box(c-vec3(0,-.042,.004),vec3(.02,.018,.018),.008));U(r,d,5.);U(r,cap(p,vec3(-.29,.83,.27),vec3(-.285,.9,.27),.006,.006),3.);
    c=p-vec3(.32,.8,.2);c.xz=rot(c.xz,.7);d=box(c,vec3(.055,.07,.035),.028);d=min(d,smax(box(c-vec3(0,.02,.005),vec3(.06,.055,.04),.026),-(c.y+.03-abs(c.x)*.5),.005));if(FINE)d+=.004*(noise(p.xy*50.)-.5);U(r,d,3.);
  }
  if(near(r,box(p-vec3(0,1.3,.0),vec3(.56,.5,.42),.1))){ // the strap, with a buckle and studs
    vec2 sd=normalize(vec2(1.,-1.05));float s1=dot(p.xy-vec2(0.,1.3),sd),al=dot(p.xy-vec2(0.,1.3),vec2(sd.y,-sd.x));d=smax(b-.022,abs(s1)-.043,.01);if(FINE){d+=.004*ln(abs(s1)-.031,.005);d-=dome(vec2(rep(al,.1),s1),.012);}U(r,d*.85,3.);
    d=max(b-.036,abs(bx2(vec2(s1,al-.02),vec2(.058,.042),.012))-.009);U(r,(p.z>0.?d:1.)*.8,1.);
  }
  if(near(r,box(q-vec3(.31,.15,.08),vec3(.21,.2,.28),.05))){ // fur-topped boots
    vec3 f=vec3(q.xy,p.z-.04*sg)-vec3(.31,0,0);f.xz=rot(f.xz,.22);d=box(f-vec3(0,.035,.09),vec3(.135,.032,.215),.025);if(FINE)d+=.008*step(.6,fract(f.z*14.))*step(f.y,.04);
    e=box(f-vec3(0,.1,.09),vec3(.118,.085,.19),.07);e=smin(e,cyl(f-vec3(0,.2,.0),.125,.1,.03),.05);if(FINE){e+=.006*ln(f.z-.17-.8*f.x*f.x,.006);e+=.005*(noise(f.xz*30.+f.y*20.)-.5);e+=.006*ln(abs(f.x)-.03,.005)*step(.12,f.y)*step(.05,f.z);e-=.012*step(length(vec2(rep(f.y+f.x*.0,.035),abs(f.x))),.0)*1.;}
    d=min(d,e);d=min(d,cap(vec3(abs(f.x),f.y,f.z),vec3(0,.17,.13),vec3(.035,.2,.11),.01,.01));U(r,d,3.);
    float fa=atan(f.x,f.z),fr=length(f.xz)-.135-.03*smoothstep(.36,.24,f.y);d=smax(fr,abs(f.y-.285-.012*sin(fa*13.))-.045,.03);if(FINE)d-=.018*noise(vec2(fa*11.,f.y*13.))+.008*noise(vec2(fa*26.,f.y*20.));else d-=.012;U(r,d*.7,2.);
    vec3 tc=f-vec3(0,.09,.2);d=smax(ell(tc,vec3(.115,.085,.1)),-tc.z+.01,.006);if(FINE)d-=dome(vec2(rep(tc.x,.06),tc.y-.0),.012)*step(.0,tc.z);U(r,d,1.);
  }
  if(near(r,box(p-vec3(.6,1.62,0),vec3(.38,.36,.36),.05))){ // beaten shoulder plates
    vec3 s=p-vec3(.55,1.55,-.02);s.xy=rot(s.xy,.55);d=1.;for(int i=0;i<3;i++){float fi=float(i);vec3 u=s-vec3(.03*fi,-.065*fi,0);e=smax(abs(ell(u,vec3(.25-.012*fi,.21-.01*fi,.25-.012*fi)))-.013,-u.y-.01+.012*noise(vec2(atan(u.x,u.z)*7.,fi)),.01);d=min(d,e);}
    if(FINE){d+=.007*(noise(s.xz*17.)-.5);d+=.012*smoothstep(.006,0.,abs(s.x-.06+.5*s.z+.008*sin(s.z*60.)))*step(abs(s.z),.07)*step(.1,s.y);d-=dome(vec2(rep(atan(s.x,s.z),.45)*.23,s.y-.03),.015);}U(r,d*.85,1.);
    d=cap(s,vec3(0,.17,0),vec3(.01,.36,.02),.045,.003);d=min(d,cap(s,vec3(.13,.12,.1),vec3(.2,.27,.16),.036,.003));d=min(d,cap(s,vec3(-.11,.13,.11),vec3(-.17,.27,.18),.034,.003));d=min(d,cap(s,vec3(.12,.12,-.11),vec3(.19,.26,-.18),.036,.003));if(FINE)d+=.004*sin(s.y*110.);U(r,d*.9,4.);
    d=tor(s-vec3(0,.2,0),.05,.012);U(r,d,1.);
  }
  if(near(r,box(q-vec3(.66,.98,.24),vec3(.24,.24,.26),.05))){ // bracers
    vec3 E=vec3(.7,1.1,.02),W=sg>0.?vec3(.65,.8,.3):vec3(.61,.98,.37);vec3 u=normalize(W-E),a=q-E;float al=dot(a,u),L=length(W-E),rr=length(a-u*al);d=smax(rr-.115,abs(al-L*.72)-.075,.012);if(FINE){d-=.007*step(abs(abs(al-L*.72)-.062),.011);d+=.004*(noise(p.xy*40.)-.5);}U(r,d,3.);
    vec3 c=normalize(cross(u,vec3(0,1,0))),v=cross(c,u);float an=atan(dot(a,c),dot(a,v));an=rep(an,1.2566);d=length(vec3(rr-.118,an*.12,al-L*.72))-.026;d=smin(d,length(vec2(length(vec2(an*.12,al-L*.72)),max(0.,rr-.118)*.5))-.02+max(0.,rr-.118)*.42,.006);U(r,d*.7,4.);
  }
  if(near(r,box(p-vec3(-.68,1.38,.36),vec3(.3,.92,.6),.05))){ // cleaver
    vec3 g=p-vec3(-.58,.95,.46);g.yz=rot(g.yz,-.25);g.xy=rot(g.xy,.16);
    d=cyl(g-vec3(0,.12,0),.031+.004*sin(g.y*23.),.5,.01);if(FINE){d+=.005*noise(vec2(atan(g.x,g.z)*4.,g.y*5.))+.003*noise(vec2(atan(g.x,g.z)*9.,g.y*16.));}U(r,d*.9,7.);
    d=smax(length(g.xz)-.039,abs(abs(g.y-.05)-.235)-.055,.008);if(FINE)d-=.005*abs(sin(g.y*85.+atan(g.x,g.z)));U(r,min(d,tor(g-vec3(0,-.4,0),.0,.0)+.05),3.);U(r,sph(g-vec3(0,-.395,0),.05),1.);
    vec3 k=g-vec3(0,.84,.07);float ch=.018*noise(vec2(k.y*17.,3.))+.022*smoothstep(.03,.0,abs(k.y-.12))+.018*smoothstep(.025,.0,abs(k.y+.17)),ed=k.z-.115*cos(k.y*3.)-.1+ch;d=box(k,vec3(.021+.02*clamp(-k.z*4.+.2,0.,1.),.34,.27),.006);d=smax(d,ed,.002);d=smax(d,(abs(k.x)*2.6+ed)*.36,.002);d=smax(d,-(length(k.yz-vec2(.2,-.1))-.042),.006);d=smax(d,dot(k.yz-vec2(.3,.05),normalize(vec2(.8,.6))),.006);
    d=min(d,box(k-vec3(0,-.05,-.2),vec3(.046,.13,.045),.01));if(FINE){d+=.004*(noise(k.yz*26.)-.5)+.002*noise(vec2(k.y*140.,k.z*9.));d-=dome(vec2(rep(k.y+.05,.075),k.z+.2),.016)*step(abs(k.y+.05),.12);d+=.006*ln(ed+.085,.005);}U(r,d*.8,8.);
  }
  ground(r,p,.8);`,
  machine: `
  vec3 q=vec3(abs(p.x),p.yz);float sg=p.x<0.?-1.:1.,d,e;
  if(near(r,box(p-vec3(0,.42,.06),vec3(.6,.5,.44),.1))){ // legs: armored shins on a bare frame
    vec3 f=q-vec3(.34,0,0);f.xz=rot(f.xz,.12);
    d=box(f-vec3(0,.045,.07),vec3(.165,.045,.26),.025);if(FINE)d+=.01*step(.35,fract(f.z*11.))*step(f.y,.045);
    e=box(f-vec3(0,.12,.05),vec3(.145,.075,.22),.05);e=smax(e,dot(f-vec3(0,.165,.14),normalize(vec3(0,.85,.5))),.02);d=min(d,e);
    if(FINE){d+=.007*ln(f.z-.02,.006)*step(.06,f.y);d-=dome(vec2(rep(f.z,.09),f.y-.105),.013)*step(.12,abs(f.x));}U(r,d,0.);
    // toe cap with rivets, ankle pistons
    d=smax(e-.014,-(f.z-.16),.008);if(FINE)d-=dome(vec2(rep(f.x,.075),f.y-.09),.013)*step(.2,f.z);U(r,d,2.);
    d=min(cap(vec3(abs(f.x),f.yz),vec3(.075,.18,.13),vec3(.06,.36,.05),.017,.017),cap(vec3(abs(f.x),f.yz),vec3(.075,.18,-.12),vec3(.06,.4,-.03),.019,.019));U(r,d,8.);
    d=cap(q,vec3(.34,.16,.0),vec3(.31,.48,.08),.075,.08);if(FINE)d-=.007*abs(sin(q.y*70.));
    // knee drum and thigh
    vec3 k=q-vec3(.31,.51,.09);e=cyl(k.yxz,.105,.125,.02);if(FINE){float R=length(k.yz);e+=.007*ln(R-.075,.006)-dome(vec2(rep(atan(k.y,k.z),1.047)*.09,R-.09),.012);}d=min(d,e);
    d=min(d,cap(q,vec3(.31,.51,.09),vec3(.24,.78,-.02),.085,.1));d=min(d,box(p-vec3(0,.79,0),vec3(.29,.085,.17),.035));if(FINE)d+=.006*ln(rep(p.x,.14),.006)*step(.7,p.y);U(r,d*.9,3.);
    U(r,cyl(k.yxz,.045,.142,.012),2.);
    // shin: a flared plate with a raised panel
    vec3 g=q-vec3(.335,.335,.1);g.yz=rot(g.yz,.16);float w=.115+.05*smoothstep(.08,-.16,g.y);d=smax(bx2(vec2(g.x,g.z+.5*g.x*g.x*2.),vec2(w,.055),.03),abs(g.y+.02*cos(g.x*12.))-.155,.02);float sh=d;
    if(FINE){d+=.007*ln(bx2(vec2(g.x,g.y+.005),vec2(.07,.09),.015),.007)*step(0.,g.z);d-=dome(vec2(abs(g.x)-.092,rep(g.y,.09)),.013)*step(0.,g.z);d+=.006*step(.5,fract(g.y*36.))*step(abs(g.x),.045)*step(abs(g.y+.02),.05)*step(0.,g.z);}U(r,d*.85,0.);
    U(r,smax(sh-.012,abs(g.y+.02*cos(g.x*12.)-.135)-.017,.006),2.);
    vec3 n=q-vec3(.31,.555,.2);d=smax(ell(n,vec3(.105,.105,.07)),-n.z-.015,.012);if(FINE)d-=dome(n.xy,.028);U(r,d,0.);U(r,smax(abs(ell(n,vec3(.107,.107,.073)))-.012,abs(n.z+.0)-.012,.006),2.);
    d=cap(q,vec3(.43,.26,-.1),vec3(.4,.52,-.07),.03,.03);U(r,d,4.);d=cap(q,vec3(.4,.5,-.07),vec3(.36,.72,-.05),.017,.017);U(r,d,8.);
  }
  if(near(r,box(p-vec3(0,1.18,-.04),vec3(.56,.5,.54),.12))){ // hull: a riveted boiler with a furnace in its belly
    vec3 c=p-vec3(0,1.2,-.04);float hu=ell(c,vec3(.5,.42,.44));d=smax(hu,-(p.y-.86),.05);d=smax(d,p.y-1.52,.05);d=smax(d,-box(p-vec3(0,1.32,.42),vec3(.2,.145,.2),.045),.025);
    float an=atan(c.x,c.z),A=abs(an);
    if(FINE){d+=.008*ln(p.y-1.12,.006)*step(.75,A);d+=.008*ln(rep(an-.2618*3.,.5236*2.)*.46,.006)*step(.6,A);
      d-=dome(vec2(rep(an,.1309)*.47,p.y-1.155),.013)*step(.8,A);d-=dome(vec2(rep(an-.7854,1.0472)*.46-.03*sign(rep(an-.7854,1.0472)),rep(p.y,.075)),.012)*step(.7,A)*step(p.y,1.46);
      vec2 v=vec2(q.x-.33,p.y-1.31);d+=.0*v.x;d-=.0015*noise(vec2(an*20.,p.y*30.));}
    U(r,d*.9,0.);
    // framed cheek plates and the ring round the hood
    float ho=box(p-vec3(0,1.32,.42),vec3(.2,.145,.2),.045);d=smax(abs(ho)-.016,abs(hu+.0)-.018,.008);if(FINE)d-=dome(vec2(rep(p.x,.09),abs(p.y-1.32)-.147),.011)+dome(vec2(rep(p.y-1.32,.09),q.x-.202),.011);U(r,d*.85,2.);
    e=smax(abs(ell(c,vec3(.505,.425,.445)))-.017,abs(p.y-.925)-.034,.01);if(FINE)e-=dome(vec2(rep(an,.1963)*.4,p.y-.925),.015);U(r,e*.9,2.);
    d=smax(abs(ell(c,vec3(.503,.423,.443)))-.012,abs(p.y-1.475)-.016,.006);U(r,d,2.);
    // side vents
    vec3 v=q-vec3(.462,1.02,.02);d=box(v,vec3(.03,.06,.12),.012);if(FINE)d+=.012*step(.5,fract(v.y*34.))*step(abs(v.y),.045)*step(abs(v.z),.1);U(r,d,3.);
    // the head: a brutal mask with a jutting jaw
    vec3 h=p-vec3(0,1.33,.27),hq=vec3(abs(h.x),h.yz);d=box(h-vec3(0,.015,0),vec3(.128,.115,.13),.055);d=smin(d,box(hq-vec3(.045,.055,.105),vec3(.075,.025,.045),.014),.02);
    d=min(d,box(h-vec3(0,-.055,.12),vec3(.03+.03*clamp(.05-h.y,0.,.1)*5.,.045,.04),.012));d=smin(d,box(h-vec3(0,-.095,.09),vec3(.108,.036,.085),.018),.01);d=smax(d,-box(hq-vec3(.058,.018,.14),vec3(.038,.017,.045),.006),.006);
    if(FINE){d+=.012*step(.45,fract(h.x*32.+.25))*step(abs(h.y+.098),.019)*step(hq.x,.09)*step(.1,h.z);d-=dome(vec2(hq.x-.108,h.y+.05),.012);d+=.006*ln(h.x,.005)*step(.03,h.y);d-=dome(vec2(rep(h.x-.03,.06),h.y-.1),.01);}U(r,d*.9,0.);
    d=box(vec3(h.x,h.y-.115,h.z+.0),vec3(.016,.045,.12),.008);U(r,d,2.);
    U(r,box(hq-vec3(.058,.018,.118),vec3(.036,.015,.012),.005),5.);
    // furnace door, hinged and barred
    vec3 g=p-vec3(0,1.045,.375);g.yz=rot(g.yz,-.22);d=smax(box(g,vec3(.155,.1,.035),.03),-box(g-vec3(0,0,.04),vec3(.112,.066,.05),.018),.008);if(FINE)d-=dome(vec2(rep(g.x,.066),abs(g.y)-.083),.011)+dome(vec2(abs(g.x)-.134,rep(g.y,.05)),.011);
    d=min(d,box(vec3(rep(clamp(g.x,-.09,.09),.045)+g.x-clamp(g.x,-.09,.09),g.y,g.z-.012),vec3(.009,.075,.009),.005));d=min(d,cap(g,vec3(-.165,.055,.0),vec3(-.165,-.055,.0),.018,.018));U(r,d*.95,2.);U(r,box(g+vec3(0,0,.004),vec3(.118,.072,.012),.004),5.);
    // pressure gauge, hoses
    vec3 u=p-vec3(-.285,1.4,.29);u.xz=rot(u.xz,-.7);d=cyl(u.xzy,.048,.026,.01);d=smax(d,-cyl((u-vec3(0,0,.03)).xzy,.036,.012,.002),.003);U(r,d,2.);
    d=cap(q,vec3(.21,.97,.28),vec3(.3,.84,.3),.03,.03);d=smin(d,cap(q,vec3(.3,.84,.3),vec3(.25,.7,.12),.03,.03),.04);if(FINE)d-=.006*abs(sin((q.y*1.+q.x*.6)*120.));U(r,d*.9,4.);d=sph(q-vec3(.215,.97,.29),.044);U(r,d,2.);
  }
  if(near(r,box(p-vec3(0,1.52,-.47),vec3(.36,.52,.22),.06))){ // boiler, chimneys
    vec3 b=p-vec3(0,1.13,-.44);d=cyl(b.yxz,.175,.27,.045);if(FINE){float R=length(b.yz);d-=.006*step(abs(q.x-.15),.018);d-=dome(vec2(rep(atan(b.y,b.z),.3927)*.17,q.x-.15),.012);}U(r,d,4.);
    vec3 A=vec3(.17,1.3,-.42),Bb=vec3(.2,1.88,-.48);d=cap(q,A,Bb,.074,.074);if(FINE){float a=atan(q.x-.185,q.z+.45);d+=.004*ln(rep(q.y-1.39,.21),.005);d-=dome(vec2(rep(a,.7854)*.074,rep(q.y-1.42,.21)),.01);d+=.004*n3(p*14.);}
    d=min(d,smin(cyl(q-vec3(.201,1.93,-.483),.1,.05,.015),cyl(q-vec3(.2,1.865,-.48),.088,.03,.01),.02));d=max(d,-cyl(q-vec3(.203,2.0,-.483),.074,.14,.0));U(r,d*.95,4.);
    d=min(tor(q-vec3(.185,1.6,-.45),.078,.017),tor(q-vec3(.176,1.42,-.432),.078,.02));d=min(d,tor(q-vec3(.202,1.975,-.483),.092,.014));U(r,d,2.);
    d=min(cap(q,vec3(.08,1.36,-.44),vec3(.17,1.6,-.45),.02,.02),cap(p,vec3(0,1.2,-.44),vec3(0,1.44,-.46),.05,.05));U(r,d,4.);U(r,min(cyl(p-vec3(0,1.47,-.46),.066,.02,.008),tor(p-vec3(0,1.55,-.46),.04,.01)),2.);U(r,cap(p,vec3(0,1.46,-.46),vec3(0,1.56,-.46),.012,.012),2.);
  }
  if(near(r,box(q-vec3(.72,1.2,.1),vec3(.32,.62,.46),.1))){ // arms and shoulder plates
    d=cyl((q-vec3(.56,1.32,0)).yxz,.13,.12,.03);d=min(d,cap(q,vec3(.68,1.3,.0),vec3(.76,.98,.06),.08,.075));if(FINE)d-=.006*abs(sin(q.y*62.));vec3 el=q-vec3(.76,.96,.07);d=min(d,cyl(el.yxz,.108,.115,.02));if(FINE)d+=.007*ln(length(el.yz)-.075,.006);U(r,d*.92,3.);U(r,cyl(el.yxz,.045,.132,.01),2.);
    d=cap(q,vec3(.62,1.26,.1),vec3(.7,1.02,.17),.018,.018);U(r,d,8.);d=cap(q,vec3(.65,1.18,.12),vec3(.7,1.02,.17),.03,.03);U(r,d,4.);
    vec3 s=q-vec3(.66,1.42,-.01);s.xy=rot(s.xy,.42);float o=ell(s,vec3(.3,.25,.32));d=smax(o,-s.y-.03,.03);d=smax(d,-smax(ell(s,vec3(.265,.215,.285)),s.y-.06,.01),.01);float sa=atan(s.x,s.z);
    if(FINE){d+=.007*ln(s.z,.006)*step(.0,s.y);d+=.006*ln(s.y-.09,.006);d-=dome(vec2(abs(s.z)-.035,rep(s.x,.08)),.013)*step(.1,s.y);d+=.003*(noise(s.xz*22.)-.5);}U(r,d,1.);
    e=smax(abs(ell(s,vec3(.302,.252,.322)))-.019,abs(s.y+.03)-.033,.012);if(FINE)e-=dome(vec2(rep(sa,.3142)*.3,s.y+.03),.016);U(r,e*.95,2.);
    // a cog badge on the plate
    vec3 cg=s-vec3(.13,.215,.0);cg.xy=rot(cg.xy,.52);float R=length(cg.xz);d=smax(R-.075-.014*smoothstep(-.3,.3,cos(atan(cg.x,cg.z)*8.)),abs(cg.y)-.018,.006);d=max(d,-(R-.034));U(r,d*.8,2.);
    vec3 E=vec3(.77,.96,.08),W=sg>0.?vec3(.74,.78,.38):vec3(.74,.82,.38);vec3 u=normalize(W-E),a=q-E;float al=dot(a,u),L=length(W-E),rr=length(a-u*al),fr=.115+.03*smoothstep(0.,L,al);
    d=smax(rr-fr,abs(al-L*.55)-L*.5,.025);if(FINE){d+=.007*ln(al-L*.4,.006);vec3 cc=normalize(cross(u,vec3(0,1,0)));float an=atan(dot(a,cc),dot(a,cross(cc,u)));d-=dome(vec2(rep(an,.5236)*fr,al-L*.27),.013);}U(r,d,0.);
    e=smax(abs(rr-fr-.004)-.013,abs(al-L*.97)-.024,.008);U(r,e,2.);
  }
  if(near(r,box(p-vec3(.74,.68,.54),vec3(.22,.24,.24),.05))){ // the open power fist
    vec3 h=p-vec3(.74,.74,.48);d=box(h,vec3(.13,.115,.095),.035);if(FINE){d+=.006*ln(bx2(h.xy-vec2(0,.0),vec2(.085,.07),.02),.006);d-=dome(vec2(abs(h.x)-.105,abs(h.z)-.05),.014)*step(.08,h.y);}
    for(int i=0;i<3;i++){float x=-.092+.092*float(i);vec3 a0=vec3(x,.03,.1),a1=vec3(x*1.12,-.03,.2),a2=vec3(x*1.12,-.135,.215);vec3 f=h-(a0+a1)*.5;f.yz=rot(f.yz,.54);d=min(d,box(f,vec3(.036,.036,.055),.012));f=h-(a1+a2)*.5;f.yz=rot(f.yz,.1);d=min(d,box(f-vec3(0,-.012,0),vec3(.032,.06,.03),.01));}
    vec3 t=h-vec3(-.15,-.05,.06);t.xy=rot(t.xy,.35);d=min(d,box(t,vec3(.03,.075,.04),.012));U(r,d,6.);
    d=1.;for(int i=0;i<3;i++){float x=-.092+.092*float(i);d=min(d,cyl((h-vec3(x,.035,.105)).yxz,.026,.043,.006));d=min(d,cyl((h-vec3(x*1.12,-.03,.2)).yxz,.027,.04,.006));}U(r,d,2.);
  }
  if(near(r,box(p-vec3(-.74,1.0,.42),vec3(.22,.98,.56),.05))){ // axe in the other fist
    vec3 h=p-vec3(-.74,.8,.48);d=box(h-vec3(0,0,-.03),vec3(.1,.105,.075),.03);for(int i=0;i<4;i++){float y=.075-.05*float(i);d=min(d,box(h-vec3(-.075,y,.035),vec3(.03,.0215,.06),.01));d=min(d,box(h-vec3(-.01,y,.082),vec3(.075,.0215,.025),.01));}d=min(d,box(h-vec3(.075,.05,.04),vec3(.025,.03,.06),.01));U(r,d,6.);
    vec3 a=p-vec3(-.74,.8,.5);a.yz=rot(a.yz,-.3);d=cyl(a-vec3(0,.2,0),.035,.72,.01);if(FINE){d+=.004*noise(vec2(atan(a.x,a.z)*4.,a.y*5.))+.003*noise(vec2(atan(a.x,a.z)*8.,a.y*14.));d-=.006*step(abs(a.y-.2),.13)*abs(sin(a.y*70.+atan(a.x,a.z)));}U(r,d*.9,7.);
    d=min(cyl(a-vec3(0,.42,0),.047,.025,.008),cyl(a-vec3(0,-.42,0),.05,.05,.014));d=min(d,cyl(a-vec3(0,.57,0),.045,.02,.006));d=min(d,sph(a-vec3(0,-.5,0),.046));U(r,d,2.);
    vec3 k=a-vec3(0,.72,.0);d=box(k,vec3(.05,.09,.1),.014);float bl=length(vec2(k.y,k.z-.02))-.33,bd=smax(bl,-(k.z-.1),.01);bd=smax(bd,-(length(vec2(abs(k.y)-.34,k.z-.09))-.17),.01);bd=max(bd,abs(k.x)-.012-.1*clamp(-bl*.35,0.,.03)*3.);bd=max(bd,-(length(k.yz-vec2(0,.17))-.032));
    if(FINE){bd+=.004*ln(bl+.055,.006)+.004*ln(bl+.075,.005);bd-=.0012*noise(vec2(k.y*90.,k.z*8.));d-=dome(vec2(abs(k.y)-.06,abs(k.z)-.07),.015);d+=.006*ln(bx2(k.yz,vec2(.035,.045),.01),.006);bd+=.01*smoothstep(.03,.0,length(vec2(k.y-.12,bl+.0)));}
    d=min(d,bd*.85);d=min(d,cap(k,vec3(0,0,-.08),vec3(0,.03,-.3),.052,.006));d=min(d,cap(k,vec3(0,.08,0),vec3(0,.2,0),.03,.004));U(r,d,8.);
  }
  ground(r,p,.92);`,
  dragon: `
  vec3 q=vec3(abs(p.x),p.yz);float d,e,b=1.;
  #define ZP(x) (-.34-.32*((x)-.2))
  if(near(r,box(p-vec3(.12,1.0,.07),vec3(.68,1.06,.94),.12))){
    b=ell(p-vec3(0,.93,-.04),vec3(.27,.32,.42));b=smin(b,ell(p-vec3(0,1.03,.14),vec3(.27,.29,.27)),.12);b=smin(b,ell(q-vec3(.13,1.02,.29),vec3(.13,.15,.11)),.06);
    b=smin(b,cap(p,vec3(0,1.12,.22),vec3(0,1.36,.4),.19,.145),.12);b=smin(b,cap(p,vec3(0,1.36,.4),vec3(0,1.6,.36),.14,.112),.08);b=smin(b,cap(p,vec3(0,1.6,.36),vec3(0,1.76,.44),.112,.1),.06);d=b;
    float tb=box(p-vec3(.29,.52,-.25),vec3(.6,.6,.7),.1);if(tb>.28)d=min(d,tb);else{float tl=cap(p,vec3(0,.86,-.36),vec3(-.04,.45,-.62),.19,.125);tl=smin(tl,cap(p,vec3(-.04,.45,-.62),vec3(.26,.17,-.68),.125,.1),.08);tl=smin(tl,cap(p,vec3(.26,.17,-.68),vec3(.6,.1,-.42),.1,.078),.06);tl=smin(tl,cap(p,vec3(.6,.1,-.42),vec3(.7,.075,-.02),.078,.055),.05);tl=smin(tl,cap(p,vec3(.7,.075,-.02),vec3(.56,.06,.34),.055,.02),.04);d=smin(d,tl,.1);}
    // legs: heavy thigh, shank, long foot. arms: shoulder, elbow, wrist
    float g=box(q-vec3(.28,.52,-.0),vec3(.2,.57,.3),.05);if(g>.28)d=min(d,g);else{g=cap(q,vec3(.22,.84,-.14),vec3(.33,.54,.08),.19,.12);g=smin(g,ell(q-vec3(.29,.74,-.0),vec3(.13,.2,.18)),.05);g=smin(g,cap(q,vec3(.33,.52,.08),vec3(.3,.24,-.1),.102,.056),.04);g=smin(g,ell(q-vec3(.325,.4,-.045),vec3(.065,.12,.075)),.04);g=smin(g,cap(q,vec3(.3,.2,-.1),vec3(.31,.07,.08),.062,.07),.04);d=smin(d,g,.07);
    for(int i=0;i<3;i++){float a=(float(i)-1.)*.42;vec3 t=q-vec3(.31,.06,.08);t.xz=rot(t.xz,a);d=smin(d,cap(t,vec3(0,.012,.03),vec3(0,.022,.12),.042,.034),.025);d=smin(d,cap(t,vec3(0,.022,.12),vec3(0,.0,.17),.034,.026),.012);}d=smin(d,cap(q,vec3(.3,.09,-.09),vec3(.3,.035,-.16),.035,.024),.03);}
    g=box(q-vec3(.26,.95,.39),vec3(.2,.27,.32),.05);if(g>.28)d=min(d,g);else{g=cap(q,vec3(.2,1.08,.2),vec3(.37,.88,.34),.1,.068);g=smin(g,ell(q-vec3(.25,1.05,.25),vec3(.1,.1,.09)),.04);g=smin(g,cap(q,vec3(.37,.88,.34),vec3(.28,.81,.54),.062,.042),.03);
    for(int i=0;i<3;i++){float a=(float(i)-1.)*.5;vec3 t=q-vec3(.275,.805,.55);t.xz=rot(t.xz,a+.25);g=smin(g,cap(t,vec3(0,0,.01),vec3(0,-.005,.075),.028,.02),.015);g=smin(g,cap(t,vec3(0,-.005,.075),vec3(0,-.045,.1),.02,.016),.008);}d=smin(d,g,.045);}
    if(FINE){ // scales follow the spine and the limbs
      vec3 S[10];S[0]=vec3(0,1.78,.46);S[1]=vec3(0,1.6,.36);S[2]=vec3(0,1.36,.4);S[3]=vec3(0,1.06,.16);S[4]=vec3(0,.86,-.3);S[5]=vec3(-.04,.45,-.62);S[6]=vec3(.26,.17,-.68);S[7]=vec3(.6,.1,-.42);S[8]=vec3(.7,.075,-.02);S[9]=vec3(.56,.06,.34);
      float bd=9.,ac=0.,al=0.,an=0.,rr=0.;for(int i=0;i<9;i++){vec3 v=S[i+1]-S[i];float L=length(v);v/=L;vec3 w=p-S[i];float t=dot(w,v);vec3 k=w-v*clamp(t,0.,L);float dd=length(k);if(dd<bd){bd=dd;al=ac+t;vec3 s=i<4?vec3(1,0,0):normalize(cross(v,vec3(0,1,0)));if(i>=4&&i<6)s=normalize(mix(vec3(1,0,0),s,.35));an=atan(dot(k,s),dot(k,cross(s,v)));rr=dd;}ac+=L;}
      float lg=9.,la=0.,lt=0.,lr=.1;for(int i=0;i<4;i++){vec3 a=i<1?vec3(.24,.82,-.1):i<2?vec3(.33,.52,.08):i<3?vec3(.25,1.0,.24):vec3(.37,.88,.34),c=i<1?vec3(.33,.53,.08):i<2?vec3(.3,.18,-.1):i<3?vec3(.37,.88,.34):vec3(.28,.81,.54),v=c-a,w=q-a;float L=length(v),o=i<1?.08:i==2?.03:0.;v/=L;float t=dot(w,v);vec3 k=w-v*clamp(t,0.,L);float dd=length(k)-o;if(dd<lg){lg=dd;lt=t+float(i)*.3;vec3 s=normalize(cross(v,vec3(0,.3,1)));la=atan(dot(k,s),dot(k,cross(s,v)));lr=i<1?18.:i==2?12.:10.;}}
      float n=bd>.2?22.:bd>.1?16.:12.;vec2 uv=vec2(an/6.2832*n,-al*(bd>.13?17.:bd>.08?22.:27.));if(lg<bd-.1)uv=vec2(la/6.2832*lr,-lt*(lr>15.?17.:23.));
      float hd=smoothstep(1.68,1.76,p.y),ft=smoothstep(.14,.2,p.y+step(.42,p.x)+step(p.z,-.2));d-=.0085*scl(uv)*(1.-hd)*ft*smoothstep(0.,.05,length(p.xz-vec2(.56,.34)));
      d+=.012*smoothstep(.03,.0,abs(rep(p.z-.2*p.y,.085)))*smoothstep(.16,.24,q.x)*smoothstep(1.15,1.05,p.y)*smoothstep(.78,.86,p.y)*smoothstep(.2,.1,p.z)*smoothstep(-.32,-.2,p.z)*.6;}
    U(r,d*.9,0.);
    // belly plates
    float by=dot(p.yz,vec2(.96,-.28)),ph=fract(by*9.);float bl=smax(b-.017+.011*ph+(FINE?.004*ln(rep(q.x,.0+.09),.004)*0.:0.),q.x-.13+.05*clamp(p.y-1.1,0.,1.)+.006*ph,.015);bl=smax(bl,-(p.z-.02-.68*clamp(p.y-.97,0.,.53)+.2*clamp(p.y-1.5,0.,1.)),.02);bl=smax(bl,p.y-1.66,.02);U(r,bl*.75,1.);
  }
  if(near(r,box(p-vec3(0,1.84,.5),vec3(.27,.34,.5),.08))){ // head
    vec3 h=q-vec3(0,1.8,.5);d=ell(h,vec3(.115,.1,.155));d=smin(d,cap(q,vec3(0,1.72,.42),vec3(0,1.8,.5),.095,.09),.05);
    d=smin(d,box(q-vec3(0,1.788,.685),vec3(.066-.13*(p.z-.68),.038-.05*(p.z-.7),.135),.032),.055);d=smin(d,ell(q-vec3(.036,1.818,.79),vec3(.026,.026,.035)),.022);d=smin(d,cap(q,vec3(.0,1.84,.56),vec3(0,1.815,.74),.024,.016),.03); // snout ridge
    d=smin(d,cap(q,vec3(.095,1.868,.47),vec3(.058,1.848,.62),.032,.018),.02);d=smin(d,ell(q-vec3(.09,1.765,.5),vec3(.045,.05,.075)),.03);
    d=smax(d,-ell(q-vec3(.095,1.826,.565),vec3(.028,.022,.036)),.01);d=smax(d,-ell(q-vec3(.043,1.826,.822),vec3(.011,.012,.018)),.006);
    vec3 j=p-vec3(0,1.7,.5);j.yz=rot(j.yz,.36);float jq=abs(j.x);float jw=box(j-vec3(0,-.025,.13),vec3(.058-.12*(j.z-.13),.022,.135),.02);jw=smin(jw,cap(vec3(jq,j.yz),vec3(.075,.03,-.02),vec3(.05,-.02,.12),.034,.022),.03);jw=smax(jw,-box(j-vec3(0,.012,.15),vec3(.034-.1*(j.z-.14),.022,.12),.01),.008);d=smin(d,jw,.022);
    d=smin(d,cap(vec3(jq,j.yz),vec3(.02,-.04,.235),vec3(.022,-.085,.25),.013,.004),.01); // chin barbs
    if(FINE){float side=smoothstep(.03,.06,q.x);d-=.0045*scl(vec2(atan(h.x,h.y)*7.6,h.z*30.))*smoothstep(.2,.12,h.z)*step(-.05,h.y);d+=.004*ln(rep(p.z-.0,.03)+.01*q.y,.004)*step(.62,p.z)*step(1.79,p.y)*step(q.y,1.83)*side;d-=dome(vec2(rep(p.z,.034),p.y-1.758),.011)*step(.6,p.z)*side;}
    U(r,d*.9,0.);
    U(r,cap(j,vec3(0,.0,.02),vec3(0,.012,.2),.022,.012),1.); // tongue
    d=cap(q,vec3(.075,1.875,.44),vec3(.135,1.97,.3),.036,.027);d=smin(d,cap(q,vec3(.135,1.97,.3),vec3(.15,2.06,.16),.027,.017),.02);d=smin(d,cap(q,vec3(.15,2.06,.16),vec3(.125,2.15,.07),.017,.003),.01);if(FINE)d+=.0055*sin(dot(q,vec3(.3,.7,-.75))*150.);
    e=cap(q,vec3(.105,1.79,.42),vec3(.18,1.815,.29),.024,.004);e=min(e,cap(q,vec3(.095,1.745,.45),vec3(.155,1.735,.34),.018,.003));e=min(e,cap(q,vec3(.105,1.835,.45),vec3(.165,1.88,.33),.018,.003));e=min(e,cap(p,vec3(0,1.82,.75),vec3(0,1.875,.73),.018,.003));if(FINE)e+=.003*sin(q.z*190.);U(r,min(d,e)*.85,4.);
    d=1.;for(int i=0;i<6;i++){float f=float(i),z=.6+.036*f,x=.063-.13*max(z-.68,0.)-.004*f;float L=i==4?.055:i==1?.04:.026;d=min(d,cap(q,vec3(x,1.756,z),vec3(x+.002,1.752-L,z+.004),.0095,.0015));vec3 u=vec3(jq,j.yz);x=.05-.12*max(.05*f-.06,0.)-.002*f;d=min(d,cap(u,vec3(x,.0,.075+.034*f),vec3(x,i==5?.055:.026,.078+.034*f),.0085,.0015));}U(r,d,7.);
    U(r,ell(q-vec3(.087,1.827,.566),vec3(.022,.02,.03)),8.);
    e=length((q-vec3(.087,1.827,.566)).yz*vec2(.35,1.))-.0035;
  }
  if(near(r,box(q-vec3(.86,1.68,-.44),vec3(.76,.68,.42),.08))){ // wings: skin stretched between long fingers
    vec3 w=q-vec3(.66,2.02,0);float a=atan(w.x,-w.y),lw=length(w.xy),R=.86-.11*abs(sin((a-.02)*5.7)),fo=cos((a-.02)*11.4),pl=q.z+.34+.32*(q.x-.2)-.035*(1.-fo)*clamp(lw*1.3,0.,1.);
    float th=.0075+.004*smoothstep(R-.03,R,lw);if(FINE){th-=.0035*sin(lw*36.+2.*noise(vec2(a*7.,lw*3.)))*smoothstep(.1,.4,lw)*(.5-.5*fo);th+=.0045*smoothstep(.07,.0,abs(noise(vec2(a*13.+2.*lw,lw*2.6))-.5))*smoothstep(.05,.3,lw);}
    d=max(lw-R-(FINE?.012*noise(vec2(a*60.,1.)):0.),abs(pl)-th);d=smax(d,dot(w.xy,vec2(-.825,.565)),.01);d=smax(d,dot(w.xy,vec2(.4,.92))-.02,.01);d=smax(d,-(q.x-.14),.01);if(w.y>.05)d=max(d,w.y);U(r,d*.55,2.);
    vec3 A=vec3(.16,1.12,-.16),E=vec3(.52,1.52,ZP(.52)),W=vec3(.66,2.02,ZP(.66));d=cap(q,A,E,.078,.046);d=smin(d,ell(q-mix(A,E,.4)-vec3(0,0,.01),vec3(.07,.09,.07)),.05);d=smin(d,cap(q,E,W,.046,.032),.03);d=smin(d,sph(q-E,.055),.03);d=smin(d,sph(q-W,.043),.03);if(FINE){d-=.006*scl(vec2((q.x-q.y*.6)*22.+q.z*16.,(q.y+q.x*.5)*19.));}
    for(int i=0;i<3;i++){float t=.02+.551*float(i);vec2 v=vec2(sin(t),-cos(t));vec2 m=W.xy+.4*v,z=W.xy+.86*v;vec3 M=vec3(m,ZP(m.x)+.018),Z=vec3(z,ZP(z.x));d=smin(d,cap(q,W,M,.026,.018),.012);d=smin(d,cap(q,M,Z,.018,.007),.008);d=smin(d,sph(q-M,.0235),.012);}U(r,d*.9,3.);
    d=1.;for(int i=0;i<3;i++){float t=.02+.551*float(i);vec2 v=vec2(sin(t),-cos(t)),z=W.xy+.855*v,y=W.xy+.915*v;d=min(d,cap(q,vec3(z,ZP(z.x)),vec3(y,ZP(y.x)-.01),.0105,.002));}
    d=min(d,cap(q,vec3(.68,2.04,ZP(.68)),vec3(.7,2.11,ZP(.7)+.03),.024,.014));d=min(d,cap(q,vec3(.7,2.11,ZP(.7)+.03),vec3(.7,2.15,ZP(.7)+.085),.014,.002));U(r,d,5.);
  }
  if(near(r,box(q-vec3(.31,.04,.24),vec3(.15,.1,.14),.03))||near(r,box(q-vec3(.29,.77,.64),vec3(.14,.11,.13),.03))){ // hooked claws
    d=1.;for(int i=0;i<3;i++){float a=(float(i)-1.)*.42;vec3 t=q-vec3(.31,.06,.08);t.xz=rot(t.xz,a);d=min(d,cap(t,vec3(0,.006,.175),vec3(0,.004,.215),.021,.014));d=min(d,cap(t,vec3(0,.004,.215),vec3(0,-.045,.25),.014,.002));
      a=(float(i)-1.)*.5;t=q-vec3(.275,.805,.55);t.xz=rot(t.xz,a+.25);d=min(d,cap(t,vec3(0,-.048,.1),vec3(0,-.08,.108),.0135,.009));d=min(d,cap(t,vec3(0,-.08,.108),vec3(0,-.115,.095),.009,.0015));}U(r,d,5.);
  }
  if(near(r,box(p-vec3(.14,1.02,-.2),vec3(.64,.95,.66),.05))){ // spines, big on the neck and small down the tail
    d=1.;for(int i=0;i<18;i++){float f=float(i),t;vec3 c,v;
      if(i<5){t=f/5.;c=mix(vec3(0,1.76,.345),vec3(0,1.32,.255),t);c.z-=.035*sin(t*3.14);v=vec3(0,.075,-.11);}
      else if(i<11){t=(f-5.)/6.;c=mix(vec3(0,1.28,.2),vec3(0,1.0,-.43),t);c.y+=.05*sin(t*3.14);v=vec3(0,.12,-.07);}
      else if(i<14){t=(f-11.)/3.;c=mix(vec3(0,.93,-.52),vec3(-.03,.55,-.72),t);v=vec3(0,.055,-.1);}
      else{t=(f-14.)/4.;c=t<.4?mix(vec3(.06,.42,-.74),vec3(.27,.265,-.7),t*2.5):mix(vec3(.27,.265,-.7),vec3(.66,.15,-.3),(t-.4)*1.8);v=vec3(-.03,.08,-.03);}
      vec3 u=p-c;if(dot(u,u)<.05){float vv=dot(v,v),h=clamp(dot(u,v)/vv,0.,1.);vec3 s=i<14?vec3(1,0,0):normalize(cross(v,vec3(1.,.0,.6)));vec3 k=u-v*h;float sx=dot(k,s);k-=s*sx;float w=(i<14?.045:.03)*(1.-h)+.002;e=(length(vec2(sx*2.8,length(k)))-w)*.4;if(FINE)e+=.0015*sin(h*40.);d=min(d,e);}else d=min(d,length(u)-.19);}
    d=min(d,cap(p*vec3(1),vec3(.575,.06,.31),vec3(.5,.075,.42),.03,.002));d=min(d,cap(p,vec3(.56,.06,.33),vec3(.6,.075,.42),.018,.002));U(r,d,6.);
  }
  ground(r,p,.86);`,
  tank: `
  vec3 q=vec3(abs(p.x),p.yz);float d,e;
  if(near(r,box(p-vec3(0,.55,-.02),vec3(.64,.27,1.05),.12))){ // hull
    vec3 h=p-vec3(0,.5,0);d=box(h,vec3(.44,.17,.92),.02);d=smax(d,dot(h-vec3(0,.02,.92),normalize(vec3(0,.8,.62))),.01);d=smax(d,dot(h-vec3(0,-.02,.9),normalize(vec3(0,-.75,.66))),.01);d=smax(d,dot(h-vec3(0,.12,-.92),normalize(vec3(0,.5,-.86))),.01);
    e=smax(box(p-vec3(0,.66,-.08),vec3(.62,.055,.78),.015),dot(p-vec3(0,.68,.66),normalize(vec3(0,.6,.8))),.01);
    float gl=dot(h-vec3(0,.02,.92),normalize(vec3(0,.8,.62)));
    if(FINE){vec2 gz=vec2(p.x,(p.z-.8)*1.2);
      d-=dome(vec2(rep(p.x,.11),h.z-.83),.013)*step(-.03,gl)+dome(vec2(abs(p.x)-.4,rep(h.z,.06)),.012)*step(-.03,gl);d+=.005*ln(h.y+.03,.005)*step(.88,p.z);
      // engine deck: louvers, panel lines, bolts
      float dk=step(.7,p.y);e+=.012*step(.5,fract(p.z*24.))*step(abs(abs(p.x)-.19),.12)*step(abs(p.z+.68),.13)*dk;e+=.006*dk*(ln(bx2(vec2(abs(p.x)-.19,p.z+.68),vec2(.14,.15),.01),.006)+ln(p.z+.49,.005)+ln(abs(p.x)-.4,.005)+ln(p.z-.36,.005));
      e-=dk*dome(vec2(abs(p.x)-.425,rep(p.z,.12)),.012);e-=dome(vec2(rep(p.z,.105),p.y-.665),.012)*step(.6,q.x);d+=.002*(n3(p*22.)-.5);e+=.002*(n3(p*22.)-.5);}
    U(r,min(d,e),0.);
    // spare track links on the glacis, tow hooks, driver's slit
    vec3 g=p-vec3(0,.565,.875);g.yz=rot(g.yz,.912);float gx=rep(clamp(g.x,-.2,.2),.1)+g.x-clamp(g.x,-.2,.2);d=box(vec3(gx,g.y,g.z-.025),vec3(.042,.05,.016),.008);d=max(d,-box(vec3(abs(gx)-.018,g.y,g.z-.04),vec3(.01,.028,.02),.004));d=min(d,cap(g,vec3(-.26,-.02,.03),vec3(.26,-.02,.03),.009,.009));U(r,d,3.);
    vec3 t=q-vec3(.3,.42,.9);t.xy=t.yx;d=tor(t.yxz,.032,.013);d=min(d,box(q-vec3(.3,.43,.885),vec3(.022,.045,.022),.008));d=min(d,tor((q-vec3(.3,.42,-.95)).xyz,.032,.013));U(r,d,8.);
    // side hatch boxes and front mudguards
    d=box(q-vec3(.6,.655,.76),vec3(.13,.012,.12),.006);d=smax(d,-(q.x-.42),.004);vec3 m=q-vec3(.6,.6,.93);m.yz=rot(m.yz,-.9);d=min(d,box(m,vec3(.125,.011,.09),.006));if(FINE)d+=.004*ln(rep(q.x-.6,.08),.005);U(r,d,2.);
  }
  if(near(r,box(q-vec3(.61,.33,0),vec3(.18,.36,1.06),.05))){ // running gear
    vec3 t=q-vec3(.6,.33,0);float zc=max(abs(t.z)-.72,0.),R=length(vec2(zc,t.y)),sg=t.y>0.?1.:-1.;
    float along=abs(t.z)>.72?(.72+atan(abs(t.z)-.72,sg*t.y)*.25)*sign(t.z):t.z;float lk=rep(along,.0698);
    float sag=t.y>0.?.014*(.5+.5*cos(t.z*17.)):0.;float rim=R-.255+sag,in2=R-.222+sag;
    d=max(max(rim,-in2),abs(t.x)-.122);float pad=max(max(rim-.017,-in2),max(abs(lk)-.026,abs(abs(t.x)-.055)-.05));pad=min(pad,max(max(rim-.026,-in2),max(abs(lk)-.007,abs(t.x)-.105)));d=min(d,pad);
    e=max(max(R-.225+sag,-(R-.175+sag)),max(abs(lk)-.013,abs(t.x)-.014));d=min(d,e);d=min(d,length(vec2(length(vec2(lk-.0349*sign(lk),R-.238+sag)),max(abs(t.x)-.118,0.)))-.0135);if(FINE)d+=.003*(n3(p*40.)-.5);U(r,d*.7,3.);
    float zi=clamp(floor(t.z/.27+.5),-2.,2.),zz=zi*.27;vec3 w=vec3(t.x,t.y+.087,t.z-zz);float wr=length(w.yz),wa=atan(w.y,w.z);
    d=smax(wr-.131,abs(abs(t.x)-.062)-.043,.012);if(FINE){d+=.007*ln(wr-.103,.006);d-=dome(vec2(rep(wa,.7854)*.052,wr-.052),.012)*step(.09,abs(t.x));d-=.004*step(wr,.095)*step(.4,cos(wa*8.)*.5+.5)*step(.07,wr);}d=smax(d,-max(abs(wr-.078)-.014,-(t.x-.092)),.007);
    d=min(d,cyl((w-vec3(.115,0,0)).yxz,.032,.02,.01));
    vec3 u=vec3(t.x,t.y,abs(t.z)-.74);float ur=length(u.yz),ua=atan(u.y,u.z);e=smax(ur-.165-.016*smoothstep(-.2,.4,cos(ua*14.))*step(.0,t.z),abs(abs(t.x)-.055)-.03,.008);e=smax(e,-max(max(length(vec2(rep(ua,1.0472)*.1,ur-.1))-.03,-(t.x-.03)),-1.),.006);if(FINE)e-=dome(vec2(rep(ua,.5236)*.055,ur-.055),.01);e=min(e,cyl((u-vec3(.07,0,0)).yxz,.06,.04,.012));d=min(d,e);
    vec3 ro=vec3(t.x,t.y-.165,abs(t.z)-.3);d=min(d,cyl(ro.yxz,.042,.09,.008));U(r,d*.9,4.);
    // swing arms and springs
    vec3 a=vec3(t.x+.09,t.y,t.z-zz);d=cap(a,vec3(0,.05,-.09),vec3(0,-.087,0),.026,.024);U(r,d,8.);
  }
  if(near(r,box(q-vec3(.752,.52,-.02),vec3(.04,.18,.84),.03))){ // side skirts: hung plates with bolts and a few dents
    vec3 s=q-vec3(.752,.52,-.02);float pz=rep(s.z,.32),pi_=floor(s.z/.32+.5);vec3 k=vec3(s.x-.006*mod(pi_,2.)-.02*max(0.,-s.y)*sin(pi_*2.+1.),s.y,pz);d=box(k,vec3(.0105,.145+.006*sin(pi_*3.),.154),.006);d=max(d,abs(s.z)-.8);d=smax(d,dot(s-vec3(0,-.02,.75),normalize(vec3(0,-.6,.8))),.01);d=smax(d,dot(s-vec3(0,-.02,-.75),normalize(vec3(0,-.6,-.8))),.01);
    if(FINE){d-=dome(vec2(abs(pz)-.13,s.y-.115),.014)+dome(vec2(abs(pz)-.13,s.y+.0),.01);d+=.006*(noise(s.zy*9.)-.5);d-=.005*step(abs(s.y-.115),.022)*step(abs(abs(pz)-.13),.02);d+=.004*ln(length(vec2(pz-.04*sin(pi_*5.),s.y+.05+.03*pi_*.3))-.012,.006)*step(mod(pi_+(p.x>0.?1.:0.),2.),.5);}U(r,d*.85,2.);
  }
  if(near(r,box(p-vec3(0,.93,-.12),vec3(.42,.36,.6),.1))){ // turret
    vec3 u=p-vec3(0,.86,-.05),uq=vec3(abs(u.x),u.yz);d=box(u,vec3(.36-.12*(u.y+.14),.145,.42),.03);d=smax(d,dot(u-vec3(0,.02,.4),normalize(vec3(0,.45,.9))),.02);d=smax(d,dot(uq-vec3(.3,0,.33),normalize(vec3(.75,.1,.65))),.02);d=min(d,box(u-vec3(0,-.01,-.5),vec3(.24,.09,.12),.02));
    if(FINE){float tp=step(.13,u.y);d-=(1.-tp)*(dome(vec2(rep(u.z,.1),u.y-.11),.012)*step(.2,uq.x)*step(u.z,.25)+.006*step(abs(u.y+.115),.012));d+=.0022*(n3(p*30.)-.5)+.002*noise(p.xz*70.)*tp;d+=.006*(1.-tp)*ln(bx2(vec2(u.z+.1,u.y-.0),vec2(.09,.065),.015),.006)*step(.25,uq.x);d+=.005*tp*ln(u.z+.28,.005);d-=.006*ln(rep(u.x,.12),.012)*step(u.z,-.6)*0.;}U(r,d*.95,1.);
    d=smax(cyl(p-vec3(0,.722,-.05),.38,.02,.008),-1.,.001);U(r,d,1.);
    // side door hinges, lifting eyes, smoke launchers, stowage rail
    d=box(uq-vec3(.352,.0,-.1),vec3(.012,.05,.012),.005);d=min(d,box(uq-vec3(.35,.0,-.19),vec3(.014,.02,.008),.004));e=1.;for(int i=0;i<3;i++){vec3 s=uq-vec3(.36,.06,.14+.055*float(i));s.xy=rot(s.xy,.75);s.yz=rot(s.yz,-.25);float c=cyl(s-vec3(0,.02,0),.024,.045,.006);c=max(c,-cyl(s-vec3(0,.06,0),.016,.03,.0));e=min(e,c);}d=min(d,e);d=min(d,length(vec2(length(vec2(uq.z-.18,uq.y-.15))-.022,uq.x-.24))-.007);U(r,d,6.);
    d=abs(length(vec2(0.))-0.)+1.;vec3 bs=u-vec3(0,.03,-.5);d=min(d,length(max(abs(vec3(uq.x-.0,rep(clamp(bs.y,-.07,.07),.07)+bs.y-clamp(bs.y,-.07,.07),bs.z+.17))-vec3(.24,0,0),0.))-.007);d=min(d,length(max(abs(vec3(rep(clamp(u.x,-.24,.24),.12)+u.x-clamp(u.x,-.24,.24),bs.y,bs.z+.17))-vec3(0,.07,0),0.))-.007);d=min(d,length(max(abs(vec3(uq.x-.24,abs(bs.y)-.07,bs.z+.14))-vec3(0,0,.04),0.))-.007);U(r,d,8.);
    // commander's cupola with vision blocks and an open ring mount
    vec3 c=u-vec3(-.15,.19,-.1);float ca=atan(c.x,c.z),cr=length(c.xz);d=cyl(c,.112,.052,.012);if(FINE)d+=.02*step(abs(rep(ca,.7854)*.112),.026)*step(abs(c.y+.002),.02);d=min(d,cyl(c-vec3(0,.058,0),.09,.014,.01));d=min(d,cyl(c-vec3(0,.073,0),.05,.01,.006));if(FINE)d-=dome(vec2(rep(ca,.7854)*.075,cr-.075),.01)*step(.05,c.y);d=min(d,cap(c,vec3(-.02,.085,-.05),vec3(.02,.085,-.05),.007,.007));
    vec3 l=u-vec3(.16,.155,.02);e=cyl(l,.087,.018,.008);e=min(e,box(l-vec3(0,.012,-.085),vec3(.05,.014,.018),.006));e=min(e,cap(l,vec3(-.025,.03,.03),vec3(.025,.03,.03),.007,.007));if(FINE)e+=.005*ln(length(l.xz)-.066,.006);d=min(d,e);d=min(d,box(u-vec3(.15,.165,.2),vec3(.035,.022,.022),.006));d=min(d,smin(cyl(u-vec3(.13,.16,-.25),.05,.025,.012),cyl(u-vec3(.13,.19,-.25),.035,.01,.004),.01));U(r,d,6.);
    // machine gun on the cupola
    vec3 m=c-vec3(0,.125,.09);d=box(m-vec3(0,0,-.03),vec3(.015,.02,.075),.006);d=min(d,cap(m,vec3(0,.004,.04),vec3(0,.004,.24),.008,.007));d=min(d,cap(m,vec3(0,.004,.05),vec3(0,.004,.14),.0125,.0125)+(FINE?.004*step(.5,fract(m.z*60.)):0.));d=min(d,cap(m,vec3(0,-.02,-.01),vec3(0,-.07,-.01),.009,.012));d=min(d,cap(vec3(abs(m.x),m.yz),vec3(.01,0,-.1),vec3(.02,-.012,-.135),.006,.006));U(r,d,8.);U(r,box(m-vec3(-.036,-.004,-.02),vec3(.02,.024,.032),.006),7.);
  }
  if(near(r,box(p-vec3(0,.88,.78),vec3(.2,.13,.74),.04))){ // gun
    vec3 u=p-vec3(0,.86,-.05);d=box(u-vec3(0,.0,.43),vec3(.17,.1,.06),.035);if(FINE)d-=dome(vec2(abs(u.x)-.135,abs(u.y)-.065),.013);d=smin(d,cyl((u-vec3(0,.02,.52)).xzy,.075,.06,.02),.03);
    float gr=length(u.xy-vec2(0,.02));d=min(d,smax(gr-.052,abs(u.z-.63)-.13,.008));d=min(d,smax(gr-.062,abs(u.z-.75)-.016,.005));d=min(d,smax(gr-.037+.006*(u.z-.9),abs(u.z-1.0)-.43,.003));d=min(d,smax(gr-.045,abs(u.z-1.02)-.014,.004));
    float mz=smax(gr-.057+.01*smoothstep(1.38,1.32,u.z),abs(u.z-1.4)-.078,.01);mz=smax(mz,-max(abs(abs(u.z-1.405)-.027)-.014,-(abs(u.x)-.02)),.004);d=min(d,mz);d=max(d,-max(gr-.024,-(u.z-1.36)));if(FINE)d+=.003*ln(u.z-.57,.005);U(r,d,5.);
    U(r,cap(u,vec3(.1,.03,.47),vec3(.1,.03,.56),.014,.011),8.);
  }
  if(near(r,box(p-vec3(0,.8,-.3),vec3(.63,.13,.62),.05))){ // stowage: bedroll, crates, jerry cans, tarp
    vec3 b=p-vec3(0,.795,-.79);float rr=length(b.yz);d=smax(rr-.07-.006*noise(vec2(p.x*20.,atan(b.y,b.z)*2.)),abs(b.x)-.27,.02);if(FINE){d+=.008*ln(rep(b.x-.09,.18),.013);d+=.005*ln(rep(rr,.017),.005)*step(.255,abs(b.x));d-=.004*noise(vec2(b.x*40.,atan(b.y,b.z)*3.));}U(r,d*.9,7.);
    vec3 c=p-vec3(.51,.775,-.5);d=box(c,vec3(.085,.06,.13),.012);if(FINE){d+=.006*ln(rep(c.y,.042),.005)+.006*step(abs(abs(c.z)-.085),.0)*1.-.006*step(abs(abs(c.z)-.09),.013);}U(r,d,7.);
    c=p-vec3(.51,.78,-.24);d=box(vec3(c.x,c.y,abs(c.z)-.042),vec3(.075,.07,.035),.014);if(FINE)d+=.006*(ln(c.x-c.y,.007)+ln(c.x+c.y,.007))*step(max(abs(c.x),abs(c.y)),.055);d=min(d,cap(vec3(c.x,c.y,abs(c.z)-.042),vec3(-.04,.082,0),vec3(.03,.082,0),.009,.009));U(r,d,7.);
    c=p-vec3(-.51,.76,-.42);d=box(c,vec3(.085,.045,.2),.035);if(FINE){d-=.018*noise(vec2(c.z*16.,c.x*22.+c.y*16.))-.008;d+=.008*ln(rep(c.z,.14),.01);}U(r,d*.85,7.);
  }
  if(near(r,box(p-vec3(0,.72,-.02),vec3(.6,.1,1.1),.05))){ // exhausts, tools, lamps
    vec3 x=q-vec3(.3,.62,-.98);d=cyl(x.xzy,.047,.1,.01);d=smax(d,-cyl((x-vec3(0,0,-.1)).xzy,.032,.05,.0),.004);if(FINE)d+=.01*step(.5,fract(x.z*30.))*step(abs(x.z),.06)*step(length(x.xy),.06);d=min(d,box(x-vec3(0,.0,.09),vec3(.06,.05,.02),.008));
    // shovel, axe, tow cable
    d=min(d,cap(p,vec3(-.52,.735,.02),vec3(-.52,.735,.42),.011,.011));vec3 s=p-vec3(-.52,.735,.49);d=min(d,smax(box(s,vec3(.04,.009,.07),.006),dot(vec3(abs(s.x),s.yz)-vec3(.02,0,.07),normalize(vec3(.8,0,.6))),.004));d=min(d,cap(p,vec3(-.455,.735,.06),vec3(-.455,.735,.44),.011,.011));d=min(d,box(p-vec3(-.465,.735,.45),vec3(.045,.012,.024),.005));
    d=min(d,box(vec3(p.x+.49,p.y-.73,abs(p.z-.22)-.12),vec3(.06,.02,.01),.004));
    float cx=p.x-.5-.05*sin(clamp(p.z,-.05,.6)*7.);e=length(vec2(cx,p.y-.733))-.014;e=max(e,abs(p.z-.27)-.28)*.85;if(FINE)e+=.004*sin(p.z*260.+atan(cx,p.y-.733));d=min(d,e);d=min(d,tor(p-vec3(.5+.05*sin(-.07),.733,-.04),.026,.01));
    vec3 l=q-vec3(.35,.735,.6);e=smax(ell(l,vec3(.046,.046,.06)),l.z-.03,.006);d=min(d,e);d=min(d,box(l-vec3(0,-.045,0),vec3(.012,.03,.012),.004));U(r,d,8.);U(r,smax(ell(l,vec3(.036,.036,.052)),-l.z,.004),6.);
  }
  if(near(r,box(p-vec3(.29,1.36,-.46),vec3(.05,.4,.08),.02))){d=cap(p,vec3(.28,1.0,-.42),vec3(.3,1.72,-.5),.0075,.004);d=min(d,cap(p,vec3(.28,.96,-.415),vec3(.282,1.06,-.427),.018,.012));U(r,d,8.);}
  ground(r,p*vec3(1.,1.,.82),1.08);`,
};
export const FRAME = { trooper: [0.9, 2.62], knight: [1.06, 2.95], brute: [0.95, 2.9], machine: [0.98, 3.35], tank: [0.66, 3.3], dragon: [1.06, 4.3] }; // [middle height, how far back]


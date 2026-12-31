// Draws the 3D test models. Each figure is a set of shapes described in a shader (a distance field), so there's no model file
// to download, and the shader can measure how deep a recess is and how sharp an edge is: that's where shade and highlight go.

// What can be painted on each figure: [key, name, the color it starts in, metal].
export const FIGURES = {
  trooper: { name: "Trooper", parts: [["armour", "Armour"], ["helmet", "Helmet"], ["trim", "Trim"], ["suit", "Undersuit"], ["visor", "Visor"], ["cloth", "Tabard"], ["leather", "Pouches and gloves"], ["weapon", "Rifle"], ["metal", "Bare metal"], ["base", "Base"]] },
  knight: { name: "Knight", parts: [["armour", "Plate armour"], ["helmet", "Helm"], ["trim", "Trim"], ["cloth", "Surcoat"], ["cloak", "Cloak"], ["leather", "Leather"], ["shield", "Shield"], ["crest", "Shield cross and plume"], ["metal", "Sword"], ["base", "Base"]] },
  brute: { name: "Brute", parts: [["skin", "Skin"], ["armour", "Armour plates"], ["cloth", "Loincloth"], ["leather", "Straps and boots"], ["trim", "Spikes"], ["teeth", "Tusks and nails"], ["visor", "Eyes"], ["weapon", "Handle"], ["metal", "Blade"], ["base", "Base"]] },
  machine: { name: "War machine", parts: [["armour", "Hull"], ["shoulder", "Shoulder plates"], ["trim", "Trim"], ["suit", "Frame"], ["pipes", "Pipes and boiler"], ["visor", "Eyes and furnace"], ["fist", "Fist"], ["weapon", "Axe haft"], ["metal", "Axe head"], ["base", "Base"]] },
  dragon: { name: "Dragon", parts: [["skin", "Scales"], ["belly", "Belly"], ["wings", "Wing skin"], ["arms", "Wing bones"], ["horns", "Horns"], ["claws", "Claws"], ["spines", "Spines"], ["teeth", "Teeth"], ["visor", "Eyes"], ["base", "Base"]] },
  tank: { name: "Tank", parts: [["armour", "Hull"], ["turret", "Turret"], ["skirt", "Side skirts"], ["tracks", "Tracks"], ["wheels", "Wheels"], ["weapon", "Gun"], ["trim", "Hatches"], ["leather", "Stowage"], ["metal", "Exhausts and tools"], ["base", "Base"]] },
};

const LIB = `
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
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float n3(vec3 p){return (noise(p.xy)+noise(p.yz+7.3)+noise(p.zx+13.7))/3.;}
void ground(inout vec2 r,vec3 p,float R){
  float d=cyl(p-vec3(0,-.07,0),R,.07,.02);
  if(p.y<.2&&d<.2){d=min(d,smax(cyl(p-vec3(0,-.01,0),R-.05,.03,.02),p.y-.012-.03*noise(p.xz*9.)-.015*noise(p.xz*23.),.02)*.8);
    d=min(d,box(vec3(rot(p.xz-vec2(R*.62,-R*.3),.6),p.y-.03).xzy,vec3(.1,.05,.07),.02));d=min(d,ell(p-vec3(-R*.62,.02,R*.42),vec3(.09,.06,.07)));d=min(d,ell(p-vec3(-R*.44,.01,R*.62),vec3(.05,.04,.05)));}
  U(r,d,9.);
}`;

// Every map() fills r with (distance, part). q is mirrored left to right, p is not. Front is +z, feet at y = 0.
const MAPS = {
  trooper: `
  vec3 q=vec3(abs(p.x),p.yz);
  float d=box(q-vec3(.235,.1,.07),vec3(.12,.1,.2),.05);d=smin(d,cap(q,vec3(.235,.2,0),vec3(.225,.52,.03),.125,.115),.05);d=max(d,-box(q-vec3(.235,.045,.28),vec3(.2,.008,.2),.0));
  U(r,d,0.);
  U(r,box(q-vec3(.225,.61,.1),vec3(.085,.085,.06),.03),2.);
  U(r,cap(q,vec3(.22,.6,.02),vec3(.14,.95,0),.105,.125),3.);
  vec3 t=q-vec3(.235,.79,.045);t.xy=rot(t.xy,-.2);U(r,box(t,vec3(.095,.115,.105),.04),0.);
  d=ell(p-vec3(0,1.0,0),vec3(.23,.13,.16));d=min(d,cyl(p-vec3(0,1.16,0),.175,.13,.04)+.004*sin(p.y*75.));U(r,d,3.);
  U(r,box(p-vec3(0,1.06,.01),vec3(.24,.04,.17),.03),6.);
  U(r,box(q-vec3(.17,1.0,.17),vec3(.055,.065,.045),.02),6.);
  U(r,box(p-vec3(0,1.06,.18),vec3(.05,.04,.02),.012),2.);
  float w=.012*sin(p.x*38.+p.y*4.);U(r,box(p-vec3(0,.83,.17+w+.05*(1.05-p.y)),vec3(.085+.06*(1.05-p.y),.2,.012),.008)*.8,5.);
  d=box(p-vec3(0,1.41,.02),vec3(.29,.18,.18),.09);d=smax(d,-box(vec3(q.x-.0,p.y-1.33,p.z-.22),vec3(.006,.13,.05),.0),.012);d=smax(d,-box(q-vec3(.13,1.3,.2),vec3(.07,.006,.05),0.),.01);U(r,d,0.);
  vec3 c=p-vec3(0,1.47,.205);U(r,min(box(vec3(rot(q.xy-vec2(.0,1.475),.35),c.z),vec3(.13,.022,.018),.01),sph(c-vec3(0,-.005,0),.037)),2.);
  U(r,tor(p-vec3(0,1.585,.02),.14,.042),2.);
  d=ell(p-vec3(0,1.77,.02),vec3(.15,.175,.165));d=smax(d,-(p.y-1.62),.03);d=smin(d,box(q-vec3(.07,1.685,.12),vec3(.06,.05,.055),.03),.03);d=smax(d,-box(p-vec3(0,1.785,.19),vec3(.12,.034,.05),.01),.012);U(r,d,1.);
  U(r,box(p-vec3(0,1.785,.13),vec3(.108,.028,.045),.02),4.);
  U(r,box(vec3(q.x,p.y-1.675,p.z-.175),vec3(.028,.04,.03),.01),8.);
  U(r,smax(box(p-vec3(0,1.86,-.01),vec3(.02,.12,.17),.012),length(p.yz-vec2(1.77,-.01))-.215,.01),2.);
  U(r,cyl((q-vec3(.155,1.76,.0)).yxz,.045,.025,.01),2.);
  vec3 s=q-vec3(.44,1.5,0);s.xy=rot(s.xy,.28);d=ell(s,vec3(.2,.215,.215));float cut=-s.y-.085;U(r,smax(d,cut,.02),0.);
  U(r,smax(abs(d+.004)-.018,abs(s.y+.09)-.026,.012),2.);
  U(r,cap(q,vec3(.42,1.42,0),vec3(.47,1.16,.05),.095,.085),3.);
  d=cap(p,vec3(.47,1.13,.07),vec3(.22,1.13,.3),.1,.082);d=min(d,cap(p,vec3(-.47,1.13,.07),vec3(-.25,1.01,.27),.1,.082));U(r,d,0.);
  U(r,min(sph(p-vec3(.15,1.13,.35),.078),sph(p-vec3(-.2,.99,.33),.078)),6.);
  vec3 g=p-vec3(0,1.08,.36);g.xy=rot(g.xy,-.33);
  d=box(g-vec3(.05,.03,0),vec3(.27,.06,.045),.018);d=min(d,box(g-vec3(-.29,.0,0),vec3(.1,.055,.035),.02));vec3 m=g-vec3(.12,-.09,0);m.xy=rot(m.xy,.2);d=min(d,box(m,vec3(.045,.1,.03),.012));U(r,d,7.);
  d=cyl((g-vec3(.44,.04,0)).yxz,.026,.15,.006);d=min(d,cyl((g-vec3(.56,.04,0)).yxz,.04,.045,.01));d=min(d,box(g-vec3(.05,.12,0),vec3(.09,.022,.02),.01));U(r,d,8.);
  U(r,box(p-vec3(0,1.44,-.25),vec3(.21,.19,.09),.04),0.);
  d=cap(q,vec3(.14,1.27,-.37),vec3(.14,1.6,-.37),.078,.078);U(r,d,8.);U(r,tor(q-vec3(.14,1.43,-.37),.078,.016),2.);
  ground(r,p,.66);`,
  knight: `
  vec3 q=vec3(abs(p.x),p.yz);
  float d=box(q-vec3(.21,.075,.08),vec3(.095,.075,.19),.05);d=smin(d,cap(q,vec3(.21,.15,0),vec3(.2,.5,.02),.095,.1),.04);d=min(d,box(q-vec3(.21,.18,.02),vec3(.11,.012,.11),.01));U(r,d,0.);
  U(r,ell(q-vec3(.2,.56,.08),vec3(.09,.09,.075)),2.);
  float f=(1.08-p.y),fold=.014*sin(atan(p.x,p.z)*9.)*clamp(f*2.,0.,1.);d=length(p.xz*vec2(1.,1.2))-(.2+f*.2+fold);d=smax(d*.85,abs(p.y-.8)-.3,.03);d=smax(d,-(length(p.xz)-(.16+f*.2)),.02);d=smax(d,-box(vec3(p.x,p.y-.55,p.z-.35),vec3(.035,.25,.3),.0),.02);U(r,d,3.);
  d=box(p-vec3(0,1.32,.01),vec3(.24+.04*(p.y-1.3),.24,.165),.1);U(r,d,3.);
  U(r,box(p-vec3(0,1.08,.01),vec3(.235,.04,.185),.03),5.);U(r,box(p-vec3(0,1.08,.19),vec3(.05,.05,.02),.012),2.);
  vec3 s=q-vec3(.35,1.5,0);s.xy=rot(s.xy,.5);d=ell(s,vec3(.19,.14,.18));d=min(d,ell(s-vec3(.03,-.09,0),vec3(.165,.1,.16)));U(r,d,0.);U(r,smax(abs(ell(s,vec3(.195,.145,.185)))-.012,abs(s.y+.03)-.018,.01),2.);
  U(r,tor(p-vec3(0,1.55,.0),.13,.05),0.);
  d=cyl(p-vec3(0,1.76,.02),.15,.13,.05);d=smin(d,ell(p-vec3(0,1.86,.02),vec3(.15,.12,.15)),.03);d=smax(d,-box(p-vec3(0,1.79,.16),vec3(.11,.011,.06),0.),.008);d=smax(d,-min(sph(vec3(q.x-.05,mod(p.y-1.64,.045)-.022,p.z-.165),.011),1.),.006);U(r,d,1.);
  U(r,min(box(p-vec3(0,1.75,.165),vec3(.016,.12,.016),.008),box(p-vec3(0,1.815,.163),vec3(.11,.014,.018),.008)),2.);
  d=1.;for(int i=0;i<4;i++){float a=float(i)*.45;d=smin(d,ell(p-vec3(0,1.99+.08*sin(a*2.),-.02-.14*float(i)),vec3(.05,.085,.1)-.007*float(i)),.05);}U(r,d+.006*sin(p.y*60.+p.z*50.),7.);
  float cz=-.2-.22*clamp(1.55-p.y,0.,1.4)-.03*sin(p.x*14.)*clamp(1.5-p.y,0.,1.);d=box(vec3(p.x,p.y-.86,p.z-cz+.35*p.x*p.x),vec3(.26+.16*clamp(1.55-p.y,0.,1.4),.7,.016),.014);U(r,d*.75,4.);
  U(r,cap(q,vec3(.3,1.5,-.13),vec3(.1,1.57,-.1),.04,.05),4.);
  d=cap(p,vec3(-.4,1.42,0),vec3(-.47,1.15,.1),.085,.08);d=min(d,cap(p,vec3(-.47,1.14,.1),vec3(-.42,1.14,.36),.082,.07));d=min(d,cap(p,vec3(.4,1.42,0),vec3(.46,1.15,.08),.085,.08));d=min(d,cap(p,vec3(.46,1.14,.08),vec3(.36,1.1,.26),.082,.07));U(r,d,0.);
  U(r,sph(p-vec3(-.42,1.15,.4),.075),5.);
  vec3 g=p-vec3(-.42,1.15,.41);g.yz=rot(g.yz,-.12);g.xy=rot(g.xy,-.1);
  U(r,cyl(g,.024,.12,.01),5.);U(r,min(sph(g-vec3(0,-.14,0),.038),box(g-vec3(0,.12,0),vec3(.14,.02,.028),.012)),2.);
  float bw=.048*smoothstep(1.02,.86,g.y);d=(abs(g.x)*.35+abs(g.z)-bw*.38)*.9;d=smax(d,abs(g.x)-bw,.004);d=max(d,abs(g.y-.58)-.45);U(r,d*.85,8.);
  vec3 h=p-vec3(.42,1.0,.36);h.xz=rot(h.xz,.35);h.z+=h.x*h.x*.9;float wd=.235*smoothstep(-.5,-.05,h.y);d=box(vec3(h.x,h.y+.02,h.z),vec3(.235,.38,.022),.015);d=smax(d,abs(h.x)-sqrt(max(.0001,.057*clamp((h.y+.41)*2.6,0.,1.))),.01);U(r,d*.8,6.);
  float cr=min(box(h,vec3(.04,.6,.2),.006),box(h-vec3(0,.12,0),vec3(.6,.04,.2),.006));cr=max(cr,-h.z);U(r,smax(cr,d-.007,.004)*.75,7.);
  float si=max(abs(h.x)-sqrt(max(.0001,.057*clamp((h.y+.41)*2.6,0.,1.))),max(h.y-.36,-h.y-.4));U(r,smax(d-.011,-(si+.028),.006)*.7,2.);
  ground(r,p,.66);`,
  brute: `
  vec3 q=vec3(abs(p.x),p.yz);
  float d=cap(q,vec3(.3,.2,.02),vec3(.33,.55,.08),.13,.15);d=smin(d,cap(q,vec3(.33,.55,.08),vec3(.18,.9,-.02),.16,.2),.08);
  float b=ell(p-vec3(0,1.02,.05),vec3(.37,.34,.31));b=smin(b,ell(p-vec3(0,1.38,-.02),vec3(.47,.31,.3)),.14);b=smin(b,ell(q-vec3(.19,1.38,.2),vec3(.21,.15,.13)),.05);b=smin(b,cap(q,vec3(.5,1.5,-.02),vec3(.66,1.14,.02),.2,.15),.09);d=smin(d,b,.08);
  d=smin(d,cap(p,vec3(.67,1.12,.03),vec3(.63,.8,.3),.15,.125),.05);d=smin(d,cap(p,vec3(-.67,1.12,.03),vec3(-.6,.98,.38),.15,.12),.05);d=smin(d,ell(p-vec3(-.58,.96,.44),vec3(.12,.12,.12)),.04);d=smin(d,ell(p-vec3(.62,.72,.34),vec3(.12,.13,.12)),.04);
  float h=ell(p-vec3(0,1.62,.27),vec3(.17,.175,.19));h=smin(h,box(p-vec3(0,1.51,.36),vec3(.15,.07,.1),.06),.06);h=smin(h,cap(q,vec3(.02,1.69,.42),vec3(.13,1.7,.36),.035,.04),.03);h=smin(h,ell(p-vec3(0,1.61,.46),vec3(.04,.045,.045)),.03);h=smin(h,cap(q,vec3(.15,1.63,.24),vec3(.31,1.7,.16),.045,.012),.03);h=smax(h,-box(p-vec3(0,1.525,.46),vec3(.09,.007,.05),0.),.012);d=smin(d,h,.05);
  d=min(d,cap(vec3(p.x-.62,abs(p.y-.7)-.035,p.z-.44),vec3(-.05,0,0),vec3(.05,0,0),.036,.036));U(r,d,0.);
  U(r,sph(q-vec3(.065,1.655,.425),.026),6.);
  U(r,min(cap(q,vec3(.085,1.5,.45),vec3(.115,1.6,.48),.026,.006),cap(vec3(q.x,p.y,p.z),vec3(.03,1.505,.465),vec3(.032,1.545,.475),.014,.006)),5.);
  d=box(q-vec3(.31,.1,.1),vec3(.15,.1,.22),.07);d=min(d,cyl(q-vec3(.305,.24,.03),.155,.07,.03));d=min(d,abs(b)-.012+max(0.,abs(p.y-.9+.05*p.z)-.05)*2.);U(r,d*.9,3.);
  float st=abs(dot(p.xy-vec2(0.,1.3),normalize(vec2(1.,-1.05))))-.045;U(r,smax(b-.02,max(st,-(p.z+.5)),.01)*.9,3.);
  U(r,min(box(p-vec3(0,.9,.37),vec3(.08,.075,.03),.02),1.),1.);
  float w=.016*sin(p.x*30.);U(r,box(p-vec3(0,.68,.3+w+.1*(.9-p.y)),vec3(.13,.2+.02*sin(p.x*50.),.014),.01)*.75,2.);U(r,box(p-vec3(0,.68,-.3-w-.1*(.9-p.y)),vec3(.15,.2+.02*sin(p.x*45.),.014),.01)*.75,2.);
  vec3 s=p-vec3(.55,1.58,-.02);s.xy=rot(s.xy,.55);d=smax(abs(ell(s,vec3(.27,.2,.26)))-.018,-s.y-.03,.02);U(r,d*.9,1.);
  d=cap(s,vec3(0,.18,0),vec3(0,.36,0),.05,.004);d=min(d,cap(s,vec3(.13,.13,.08),vec3(.2,.27,.13),.04,.004));d=min(d,cap(s,vec3(-.1,.15,.1),vec3(-.15,.3,.16),.04,.004));U(r,d,4.);
  vec3 a=p-vec3(-.605,1.05,.32);a.yz=rot(a.yz,.95);U(r,max(abs(length(a.xz)-.145)-.016,abs(a.y)-.07),1.);a=p-vec3(.65,.97,.17);a.yz=rot(a.yz,-.7);U(r,max(abs(length(a.xz)-.158)-.016,abs(a.y)-.07),1.);
  vec3 g=p-vec3(-.58,.95,.46);g.yz=rot(g.yz,-.25);g.xy=rot(g.xy,.16);
  U(r,min(cyl(g-vec3(0,.12,0),.034,.5,.01),tor(g-vec3(0,-.34,0),.04,.018)),7.);
  vec3 k=g-vec3(0,.82,.06);float e=k.z-.1*cos(k.y*3.2)-.09;d=box(k,vec3(.02+.02*clamp(-k.z*4.+.2,0.,1.),.32,.24),.006);d=smax(d,e,.004);d=smax(d,-sph(k-vec3(0,.16,-.1),.045),.008);d=smax(d,-sph(k-vec3(0,-.13,.24),.035),.006);U(r,d*.85,8.);
  ground(r,p,.8);`,
  machine: `
  vec3 q=vec3(abs(p.x),p.yz);
  float d=box(q-vec3(.34,.09,.08),vec3(.17,.09,.26),.04);d=min(d,box(q-vec3(.34,.16,.02),vec3(.12,.08,.15),.04));U(r,d,0.);U(r,box(q-vec3(.34,.09,.33),vec3(.175,.045,.03),.015),2.);
  d=cap(q,vec3(.34,.2,.0),vec3(.31,.48,.1),.08,.08);d=min(d,cyl((q-vec3(.31,.5,.1)).yxz,.11,.12,.02));d=min(d,cap(q,vec3(.31,.5,.1),vec3(.24,.78,-.02),.09,.1));d=min(d,box(p-vec3(0,.78,0),vec3(.3,.09,.18),.04));U(r,d,3.);
  d=cap(q,vec3(.42,.26,-.08),vec3(.39,.62,-.04),.028,.028);d=min(d,cap(q,vec3(.2,.95,.3),vec3(.24,.76,.24),.035,.035));U(r,d,4.);
  vec3 g=q-vec3(.33,.34,.12);g.yz=rot(g.yz,.22);U(r,box(g,vec3(.12,.14,.05),.03),0.);
  d=ell(p-vec3(0,1.2,-.04),vec3(.5,.42,.44));d=smax(d,-(p.y-.86),.05);d=smax(d,p.y-1.52,.05);d=smax(d,-box(p-vec3(0,1.3,.42),vec3(.2,.15,.2),.04),.03);d=smax(d,-(abs(length(p.xy-vec2(0,1.2))-.44)-.006),.012);U(r,d,0.);
  U(r,smax(abs(ell(p-vec3(0,1.2,-.04),vec3(.505,.425,.445)))-.014,abs(p.y-.93)-.03,.01),2.);
  d=box(p-vec3(0,1.32,.28),vec3(.13,.11,.13),.05);d=smin(d,box(p-vec3(0,1.24,.36),vec3(.085,.05,.09),.03),.03);U(r,d,0.);U(r,min(box(q-vec3(.06,1.345,.405),vec3(.03,.014,.02),.008),box(vec3(p.x,mod(p.y-1.0,.05)-.025,p.z-.37+.0*p.y),vec3(.1,.011,.03),.006)+max(0.,abs(p.y-1.05)-.075)),5.);
  U(r,box(p-vec3(0,1.05,.36),vec3(.14,.095,.03),.02),2.);U(r,min(box(vec3(p.x,mod(p.y-1.0,.045)-.022,p.z-.39),vec3(.1,.01,.02),.004)+max(0.,abs(p.y-1.05)-.07),1.),5.);
  d=cap(q,vec3(.17,1.3,-.42),vec3(.2,1.88,-.48),.075,.075);d=min(d,cyl(q-vec3(.201,1.93,-.483),.1,.05,.015));d=min(d,cyl((p-vec3(0,1.12,-.44)).yxz,.17,.26,.04));d=max(d,-cyl(q-vec3(.203,2.0,-.483),.06,.12,.0));U(r,d,4.);U(r,tor(q-vec3(.185,1.6,-.45),.077,.017),2.);
  d=cyl((q-vec3(.56,1.32,0)).yxz,.13,.12,.03);d=min(d,cap(q,vec3(.68,1.3,.0),vec3(.76,.98,.06),.085,.08));d=min(d,cyl((q-vec3(.76,.96,.07)).yxz,.11,.11,.02));U(r,d,3.);
  vec3 s=q-vec3(.66,1.42,-.01);s.xy=rot(s.xy,.42);d=ell(s,vec3(.3,.25,.32));d=smax(d,-s.y-.03,.03);d=smax(d,-(abs(s.z)-.005)+.0,.0)+0.;U(r,d,1.);U(r,smax(abs(ell(s,vec3(.302,.252,.322)))-.018,abs(s.y+.035)-.03,.012),2.);
  for(int i=0;i<3;i++){float a=float(i)*.8-.8;U(r,sph(s-vec3(.2*cos(a*.9),.13,.24*sin(a)),.024),2.);}
  d=cap(p,vec3(.77,.96,.08),vec3(.74,.78,.38),.12,.14);U(r,d,0.);d=box(p-vec3(.74,.74,.47),vec3(.13,.12,.1),.04);for(int i=0;i<3;i++){vec3 f=p-vec3(.65+.09*float(i),.76,.58);f.yz=rot(f.yz,.5);d=min(d,box(f,vec3(.036,.04,.1),.016));vec3 f2=p-vec3(.65+.09*float(i),.66,.64);f2.yz=rot(f2.yz,-.9);d=min(d,box(f2,vec3(.034,.034,.075),.014));}U(r,d,6.);
  d=cap(p,vec3(-.77,.96,.08),vec3(-.74,.82,.38),.12,.13);U(r,d,0.);U(r,box(p-vec3(-.74,.8,.46),vec3(.12,.11,.1),.04),6.);
  vec3 a=p-vec3(-.74,.8,.5);a.yz=rot(a.yz,-.3);U(r,cyl(a-vec3(0,.2,0),.036,.72,.01),7.);U(r,min(tor(a-vec3(0,.42,0),.036,.018),tor(a-vec3(0,-.4,0),.036,.022)),2.);
  vec3 k=a-vec3(0,.72,.0);d=box(k,vec3(.045,.09,.12),.015);float bl=length(vec2(k.y,k.z-.02))-.33;float bd=smax(bl,-(k.z-.1),.01);bd=smax(bd,-(length(vec2(abs(k.y)-.34,k.z-.09))-.17),.01);bd=max(bd,abs(k.x)-.012-.1*clamp(-bl*.35,0.,.03)*3.);d=min(d,bd*.85);d=min(d,cap(k,vec3(0,0,-.1),vec3(0,.03,-.3),.05,.006));U(r,d,8.);
  ground(r,p,.92);`,
  dragon: `
  vec3 q=vec3(abs(p.x),p.yz);
  float b=ell(p-vec3(0,.93,-.04),vec3(.28,.32,.42));b=smin(b,ell(p-vec3(0,1.03,.14),vec3(.27,.29,.27)),.12);
  b=smin(b,cap(p,vec3(0,1.12,.22),vec3(0,1.36,.4),.19,.145),.12);b=smin(b,cap(p,vec3(0,1.36,.4),vec3(0,1.6,.36),.14,.115),.08);b=smin(b,cap(p,vec3(0,1.6,.36),vec3(0,1.76,.44),.115,.11),.06);
  float d=b;
  float tl=cap(p,vec3(0,.86,-.36),vec3(-.04,.45,-.62),.19,.125);tl=smin(tl,cap(p,vec3(-.04,.45,-.62),vec3(.26,.17,-.68),.125,.1),.08);tl=smin(tl,cap(p,vec3(.26,.17,-.68),vec3(.6,.1,-.42),.1,.078),.06);tl=smin(tl,cap(p,vec3(.6,.1,-.42),vec3(.7,.075,-.02),.078,.055),.05);tl=smin(tl,cap(p,vec3(.7,.075,-.02),vec3(.56,.06,.34),.055,.02),.04);d=smin(d,tl,.1);
  d=smin(d,cap(q,vec3(.22,.84,-.14),vec3(.33,.52,.08),.19,.125),.07);d=smin(d,cap(q,vec3(.33,.52,.08),vec3(.3,.24,-.1),.105,.065),.04);d=smin(d,cap(q,vec3(.3,.2,-.1),vec3(.31,.07,.08),.07,.075),.04);d=smin(d,cap(q,vec3(.31,.06,.08),vec3(.32,.05,.2),.075,.05),.03);
  d=smin(d,cap(q,vec3(.2,1.06,.2),vec3(.36,.86,.34),.105,.075),.05);d=smin(d,cap(q,vec3(.36,.86,.34),vec3(.27,.8,.55),.065,.05),.03);
  float h=ell(p-vec3(0,1.8,.5),vec3(.125,.11,.16));h=smin(h,box(p-vec3(0,1.775,.68),vec3(.07-.1*(p.z-.68),.045,.13),.04),.06);h=smin(h,ell(q-vec3(.04,1.815,.78),vec3(.025,.025,.03)),.03);h=smin(h,cap(q,vec3(.07,1.87,.5),vec3(.055,1.84,.64),.03,.02),.03);
  vec3 j=p-vec3(0,1.7,.5);j.yz=rot(j.yz,.32);h=smin(h,box(j-vec3(0,-.02,.13),vec3(.058-.1*(j.z-.13),.024,.13),.022),.025);d=smin(d,h,.05);
  d+=.0018*sin(p.x*62.+p.z*18.)*sin(p.y*58.)*step(.3,p.y);U(r,d*.9,0.);
  float by=dot(p.yz,vec2(.96,-.28));float bl=smax(b-.014+.006*abs(sin(by*34.)),q.x-.13+.05*clamp(p.y-1.1,0.,1.),.02);bl=smax(bl,-(p.z-.02-.42*clamp(p.y-1.05,0.,.5)+.25*clamp(p.y-1.5,0.,1.)),.02);bl=smax(bl,p.y-1.66,.02);U(r,bl*.85,1.);
  vec3 w=q-vec3(.66,2.02,0);float a=atan(w.x,-w.y),R=.86-.11*abs(sin((a-.02)*5.7)),pl=q.z+.34+.32*(q.x-.2)-.05*sin(a*11.4)*clamp(length(w.xy),0.,1.);
  d=max(length(w.xy)-R,abs(pl)-.009);d=smax(d,dot(w.xy,vec2(-.825,.565)),.01);d=smax(d,dot(w.xy,vec2(.4,.92))-.02,.01);d=smax(d,-(q.x-.14),.01);if(w.y>.05)d=max(d,w.y);U(r,d*.62,2.);
  #define ZP(x) (-.34-.32*((x)-.2))
  d=cap(q,vec3(.16,1.12,-.16),vec3(.52,1.52,ZP(.52)),.075,.05);d=smin(d,cap(q,vec3(.52,1.52,ZP(.52)),vec3(.66,2.02,ZP(.66)),.05,.036),.03);
  for(int i=0;i<3;i++){float t=.02+.551*float(i);vec2 e=vec2(.66,2.02)+.85*vec2(sin(t),-cos(t));d=min(d,cap(q,vec3(.66,2.02,ZP(.66)),vec3(e,ZP(e.x)),.026,.009));}U(r,d,3.);
  d=cap(q,vec3(.085,1.87,.44),vec3(.15,1.98,.26),.034,.022);d=smin(d,cap(q,vec3(.15,1.98,.26),vec3(.14,2.1,.1),.022,.004),.02);d=min(d,cap(q,vec3(.11,1.76,.42),vec3(.19,1.78,.28),.022,.004));U(r,d,4.);
  d=cap(vec3(abs(q.x-.32)-.045,q.yz),vec3(0,.055,.23),vec3(.006,.016,.32),.022,.004);d=min(d,cap(q,vec3(.32,.06,.24),vec3(.322,.016,.34),.024,.004));d=min(d,cap(vec3(abs(q.x-.27)-.03,q.yz),vec3(0,.79,.58),vec3(.008,.72,.65),.018,.003));d=min(d,cap(q,vec3(.68,2.04,ZP(.68)),vec3(.7,2.14,ZP(.7)+.07),.022,.003));U(r,d,5.);
  d=1.;for(int i=0;i<9;i++){float f=float(i);vec3 c=i<3?vec3(0,1.72-.17*f,.27+.0*f+.02*f*f):i<6?vec3(0,1.34-.09*(f-3.),.14-.17*(f-3.)):vec3(-.012*(f-6.),1.0-.2*(f-6.),-.44-.11*(f-6.));vec3 dr=i<3?vec3(0,.09,-.12):i<6?vec3(0,.13,-.09):vec3(0,.08,-.12);d=min(d,cap(p*vec3(1.5,1,1),c*vec3(1.5,1,1),c*vec3(1.5,1,1)+dr,.045,.004));}U(r,d*.65,6.);
  d=cap(vec3(q.x-.045,p.y,abs(p.z-.72)-.055),vec3(0,1.735,0),vec3(0,1.69,.004),.012,.002);d=min(d,cap(vec3(q.x-.034,p.y,p.z-.74),vec3(0,1.625,0),vec3(0,1.675,0),.011,.002));U(r,d,7.);
  U(r,ell(q-vec3(.098,1.825,.57),vec3(.02,.022,.032)),8.);
  ground(r,p,.86);`,
  tank: `
  vec3 q=vec3(abs(p.x),p.yz);
  vec3 h=p-vec3(0,.5,0);float d=box(h,vec3(.44,.17,.92),.02);d=smax(d,dot(h-vec3(0,.02,.92),normalize(vec3(0,.8,.62))),.01);d=smax(d,dot(h-vec3(0,-.02,.9),normalize(vec3(0,-.75,.66))),.01);d=smax(d,dot(h-vec3(0,.12,-.92),normalize(vec3(0,.5,-.86))),.01);
  d=min(d,smax(box(p-vec3(0,.66,-.08),vec3(.62,.055,.78),.015),dot(p-vec3(0,.68,.66),normalize(vec3(0,.6,.8))),.01));U(r,d,0.);
  vec3 t=q-vec3(.6,.33,0);d=box(t,vec3(.13,.26,.98),.02);d=smax(d,length(vec2(max(abs(t.z)-.72,0.),t.y*1.0))-.27,.02);float in_=smax(length(vec2(max(abs(t.z)-.72,0.),t.y))-.225,-(t.x*0.+.0)-.5,.01);float ang=t.z;d=smax(d,-max(in_,-(abs(t.x)-.09)),.005);d-=.012*smoothstep(-.3,.3,sin(ang*62.))*step(.0,abs(t.y)-.15);U(r,d*.8,3.);
  float zz=clamp(floor(t.z/.27+.5),-2.,2.)*.27;vec3 w=vec3(t.x,t.y+.07,t.z-zz);d=cyl(w.yxz,.128,.115,.02);d=smax(d,-max(abs(length(w.yz)-.085)-.012,-(w.x-.09)),.006);vec3 w2=vec3(t.x,t.y,abs(t.z)-.74);d=min(d,cyl(w2.yxz,.17,.1,.02));d=min(d,cyl((w-vec3(.115,0,0)).yxz,.035,.025,.01));U(r,d,4.);
  vec3 sk=q-vec3(.752,.52,-.02);d=box(sk,vec3(.014,.15,.8),.006);d=smax(d,-(abs(mod(sk.z+.2,.4)-.2)-.006),.005);d=smax(d,dot(sk-vec3(0,-.02,.75),normalize(vec3(0,-.6,.8))),.01);U(r,d,2.);
  vec3 u=p-vec3(0,.86,-.05);d=box(u,vec3(.36-.12*(u.y+.14),.145,.42),.03);d=smax(d,dot(u-vec3(0,.02,.4),normalize(vec3(0,.45,.9))),.02);vec3 uq=vec3(abs(u.x),u.yz);d=smax(d,dot(uq-vec3(.3,0,.33),normalize(vec3(.75,.1,.65))),.02);d=min(d,box(u-vec3(0,-.01,-.5),vec3(.24,.09,.12),.02));U(r,d,1.);
  d=box(u-vec3(0,.0,.44),vec3(.15,.09,.07),.04);d=min(d,cyl((u-vec3(0,.02,.62)).xzy,.055,.14,.01));d=min(d,cyl((u-vec3(0,.02,.98)).xzy,.036,.42,.004));d=min(d,cyl((u-vec3(0,.02,1.4)).xzy,.056,.075,.012));d=max(d,-cyl((u-vec3(0,.02,1.5)).xzy,.024,.12,.0));U(r,d,5.);
  d=cyl(u-vec3(-.15,.19,-.1),.11,.055,.015);d=min(d,cyl(u-vec3(.16,.155,.02),.085,.018,.008));d=min(d,cyl(u-vec3(-.15,.25,-.1),.085,.018,.012));vec3 dh=p-vec3(.2,.71,.42);d=min(d,box(dh,vec3(.09,.012,.08),.008));U(r,d,6.);
  d=cap(p,vec3(-.22,.8,-.72),vec3(.22,.8,-.72),.075,.075)+.006*sin(p.x*70.);d=min(d,box(p-vec3(.5,.77,-.55),vec3(.09,.06,.14),.02));d=min(d,box(p-vec3(-.5,.76,-.4),vec3(.08,.05,.18),.03));U(r,d,7.);
  d=cyl((q-vec3(.3,.62,-.98)).xzy,.045,.1,.008);d=min(d,cap(p,vec3(-.5,.735,.05),vec3(-.5,.735,.5),.013,.013));d=min(d,box(p-vec3(-.5,.735,.54),vec3(.035,.012,.05),.006));d=min(d,cap(p,vec3(.28,1.0,-.42),vec3(.3,1.72,-.5),.008,.004));d=min(d,min(sph(q-vec3(.33,.7,.62),.045),1.));U(r,d,8.);
  ground(r,p*vec3(1.,1.,.82),1.08);`,
};
const FRAME = { trooper: [0.9, 2.62], knight: [1.06, 2.95], brute: [0.95, 2.9], machine: [0.98, 3.35], tank: [0.66, 3.3], dragon: [1.06, 3.85] }; // [middle height, how far back]

const frag = (fig) => `#version 300 es
precision highp float;
uniform vec2 uRes;uniform vec3 uCam;uniform float uPick,uSel,uFlash,uMid;uniform vec3 uB[10];uniform vec3 uS[10];uniform vec3 uH[10];uniform vec3 uK[10];uniform vec3 uRim;uniform vec2 uOff;uniform vec2 uLit;uniform float uGround;uniform vec3 uWear;
out vec4 o;
${LIB}
vec2 map(vec3 p){vec2 r=vec2(9.,-1.);${MAPS[fig]}return r;}
vec3 nor(vec3 p,float e){vec3 n=vec3(0);for(int i=min(0,int(uPick));i<4;i++){vec3 k=.5773*(2.*vec3((((i+3)>>1)&1),((i>>1)&1),(i&1))-1.);n+=k*map(p+k*e).x;}return normalize(n);}
float soft(vec3 p,vec3 l){float s=1.,t=.03;for(int i=0;i<18;i++){float h=map(p+l*t).x;s=min(s,9.*h/t);t+=clamp(h,.03,.16);if(s<.01||t>2.2)break;}return clamp(s,0.,1.);}
vec3 gam(vec3 c){return pow(clamp(c,0.,1.),vec3(1./2.2));}
void main(){
  vec2 uv=(gl_FragCoord.xy+uOff-.5*uRes)/min(uRes.x*1.18,uRes.y);
  float cy=cos(uCam.x),sy=sin(uCam.x),cp=cos(uCam.y),sp=sin(uCam.y);
  vec3 ta=vec3(0,uMid,0),f=-vec3(sy*cp,sp,cy*cp),rt=vec3(cy,0,-sy),up=cross(rt,f);
  vec3 ro=ta-f*uCam.z*2.1,rd=normalize(f*2.1+rt*uv.x+up*uv.y);
  float b=dot(ro-ta,rd),c=dot(ro-ta,ro-ta)-2.9,disc=b*b-c;o=vec4(0);if(disc<0.)return;
  float t=max(0.,-b-sqrt(disc)),tm=-b+sqrt(disc);vec2 h=vec2(1);bool hit=false;
  for(int i=0;i<110;i++){h=map(ro+rd*t);if(h.x<.0009*t){hit=true;break;}t+=h.x*.92;if(t>tm)break;}
  if(!hit){return;}
  int id=int(h.y+.5);
  if(uPick>.5){o=vec4(float(id+1)/20.,0,0,1);return;}
  vec3 p=ro+rd*t,n=nor(p,.0025);
  // recess: how much nearer the rest of the model is than open space would be. edge: how thin it gets just under the surface.
  float ao=0.,w=1.;for(int i=1;i<5;i++){float e=.028*float(i)*float(i)*.6;ao+=w*(e-map(p+n*e).x);w*=.62;}ao=clamp(1.-3.4*ao,0.,1.);
  float rec=clamp((.03-map(p+n*.03).x)/.03,0.,1.),ed=clamp((map(p-n*.034).x+.034)/.034,0.,1.);
  vec3 L=normalize(rt*uLit.x+vec3(0,1.05,0)-f*.75),V=-rd,H=normalize(L+V);
  float dif=clamp(dot(n,L),0.,1.),sh=soft(p+n*.006,L),sky=.5+.5*n.y;
  bool rim=id==9&&p.y<-.012&&abs(n.y)<.7;
  vec3 B=uB[id],S=uS[id],Hi=uH[id];vec3 emi=vec3(0);float met=uK[id].x,glow=uK[id].y,gls=uK[id].z;if(rim){B=S=Hi=uRim;met=0.;}
  // painted like a painter would: base, shade in the recesses and undersides, highlight where light from above lands and along edges
  float lit=dif*(.35+.65*sh)*.75+sky*.35;
  float dn=smoothstep(.62,.12,ao*(.45+.7*sky))+rec*.75;vec3 col=mix(B,S,clamp(dn,0.,1.)*.92);
  float upw=smoothstep(.62,1.02,lit)*smoothstep(.45,.9,ao);float line=smoothstep(.1,.42,ed)*smoothstep(.85,.55,ed)*smoothstep(-.35,.35,n.y+.35*dif)*smoothstep(.3,.7,ao);
  col=mix(col,Hi,clamp(upw*.42+line*.85,0.,1.)*(rim?0.:1.));
  if(id==9&&!rim){float g=noise(p.xz*17.)*.6+noise(p.xz*41.)*.4;col=mix(mix(S,B,smoothstep(.2,.55,g)),Hi,smoothstep(.62,.85,g)*.6);
    // what's been stuck on the base: grass, snow, cracked earth, lava, paving or swamp
    float up=smoothstep(.45,.9,n.y),k=noise(p.xz*5.+3.)*.65+noise(p.xz*17.)*.35,fz=noise(p.xz*95.);
    if(uGround>.5&&uGround<1.5){float m=smoothstep(.38,.5,k+.12*fz)*up;col=mix(col,mix(vec3(.035,.075,.012),vec3(.26,.36,.07),fz*fz+.15*g),m);}
    else if(uGround<2.5&&uGround>1.5){float m=smoothstep(.34,.44,k)*up;col=mix(col,vec3(.8,.87,.95)*(.86+.2*fz),m);gls=max(gls,.3*m);}
    else if(uGround<3.5&&uGround>2.5){float c1=abs(noise(p.xz*7.)-.5),c2=abs(noise(p.xz*11.+9.)-.5);col*=1.-.85*max(smoothstep(.035,.0,c1),smoothstep(.03,.0,c2))*up;}
    else if(uGround<4.5&&uGround>3.5){float c1=abs(noise(p.xz*5.5)-.5),m=smoothstep(.1,.0,c1)*up;col=mix(col*.3,vec3(.02),m);emi=(mix(vec3(1.,.09,.0),vec3(1.,.6,.1),smoothstep(.4,1.,m))*smoothstep(.15,.9,m)*1.5+vec3(.5,.05,0.)*smoothstep(.26,.0,c1)*.35)*up;}
    else if(uGround<5.5&&uGround>4.5){vec2 s=rot(p.xz,.45)*4.2;s.x+=.5*floor(mod(s.y,2.));vec2 f2=abs(fract(s)-.5);float m=smoothstep(.43,.48,max(f2.x,f2.y));col=mix(col*(.75+.5*hash(floor(s))),S*.35,m*up);}
    else if(uGround>5.5){float m=smoothstep(.56,.5,k)*up;col=mix(col,vec3(.018,.04,.02),m);n=normalize(mix(n,vec3(0,1,0)+.06*vec3(noise(p.xz*20.)-.5,0,noise(p.zx*20.)-.5),m));gls=max(gls,2.*m);}
    col*=.5+.5*ao;}
  if(id!=9&&glow<.5){ // wear and tear
    float hard=glow<-.5?0.:1.,sp=n3(p*31.),big=n3(p*9.);
    float rs=uWear.z*hard*smoothstep(.5,.63,n3(vec3(p.x*26.,p.y*4.,p.z*26.))*.6+.4*big+.16*(1.-ao)+.1*rec);col=mix(col,mix(vec3(.2,.055,.012),vec3(.42,.15,.03),sp),rs*.85);if(rs>.5)met=0.;
    float ch=uWear.x*hard*smoothstep(.02,.07,sp-.655+.24*smoothstep(.15,.5,ed)*smoothstep(.95,.7,ed)+.1*(big-.5));col=mix(col,vec3(.035,.028,.025),ch);float ci=uWear.x*hard*smoothstep(.1,.14,sp-.655+.24*smoothstep(.15,.5,ed)*smoothstep(.95,.7,ed)+.1*(big-.5));col=mix(col,vec3(.42,.43,.45),ci);
    float mu=uWear.y*smoothstep(.62,.08,p.y+.5*(big-.5)+.22*(sp-.5));col=mix(col,mix(vec3(.07,.042,.02),vec3(.17,.11,.06),sp),mu*.88);if(mu>.5)met=0.;
  }
  vec3 lig=vec3(1.,.97,.92)*dif*(.22+.78*sh)*1.12+vec3(.55,.62,.72)*sky*.42*ao+.1;
  vec3 c0=col*lig;
  float sp1=pow(clamp(dot(n,H),0.,1.),met>.5?26.:mix(18.,90.,gls))*sh;c0+=vec3(1.,.97,.92)*sp1*mix(.05,.5,gls);
  if(met>.5){vec3 R=reflect(rd,n);float e=smoothstep(-.15,.75,R.y)*.75+.6*smoothstep(.25,.95,dot(R,L))-.35*smoothstep(.1,-.5,R.y);c0=col*(.22+1.25*e*ao+.2*dif*sh)+mix(Hi,vec3(1),.4)*(sp1*.9+line*.35);}
  if(glow>.5){float q2=.5+.5*dot(n,V);c0=mix(B,Hi,pow(q2,3.))*1.25+.35*Hi*pow(clamp(dot(n,H),0.,1.),40.);}
  c0+=vec3(.5,.6,.72)*pow(1.-clamp(dot(n,V),0.,1.),3.5)*.12*ao;
  c0+=emi;
  if(uSel>-.5&&int(uSel+.5)==id)c0=mix(c0,vec3(1),uFlash*.45);
  o=vec4(gam(c0),1);
}`;
const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

/** One painter's stand. `paints(fig)` colors come in as [{ b, s, h, metal, glow, gloss }] in the order of the figure's parts. */
export class Stand {
  constructor(canvas) {
    this.c = canvas; this.progs = {};
    const gl = this.gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("This browser can't draw 3D models.");
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
  }
  get lost() { return this.gl.isContextLost(); }
  start(fig) {
    if (this.begun?.[fig]) return this.begun[fig];
    const gl = this.gl, sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, VERT), b = sh(gl.FRAGMENT_SHADER, frag(fig));
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    return ((this.begun ||= {})[fig] = { p, b });
  }
  program(fig) {
    if (this.progs[fig]) return this.progs[fig];
    const gl = this.gl, { p, b } = this.start(fig);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const why = gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p); if (!gl.isContextLost()) console.error(why); throw new Error("The 3D model couldn't be drawn on this device."); }
    const at = {}; for (const u of ["uRes", "uCam", "uPick", "uSel", "uFlash", "uMid", "uB", "uS", "uH", "uK", "uRim", "uOff", "uLit", "uGround", "uWear"]) at[u] = gl.getUniformLocation(p, u);
    return (this.progs[fig] = { p, at });
  }
  /** Gets a figure ready without freezing the page, where the browser can build it off to the side. */
  async ready(fig) {
    if (this.progs[fig]) return;
    const gl = this.gl, ext = gl.getExtension("KHR_parallel_shader_compile");
    if (ext) {
      const p = this.start(fig), t = Date.now();
      while (!gl.isContextLost() && !gl.getProgramParameter(p.p, ext.COMPLETION_STATUS_KHR) && Date.now() - t < 20000) await new Promise((ok) => setTimeout(ok, 40));
    } else await new Promise((ok) => setTimeout(ok, 60));
    this.program(fig);
  }
  use(v, W, H) {
    const gl = this.gl, { p, at } = this.program(v.fig), f = FRAME[v.fig], all = (k) => v.colors.flatMap((c) => lin(c[k]));
    gl.useProgram(p); gl.uniform2f(at.uRes, W, H); gl.uniform1f(at.uMid, f[0]); gl.uniform3f(at.uCam, v.yaw, v.pitch, f[1] / (v.zoom || 1));
    gl.uniform3fv(at.uB, all("b")); gl.uniform3fv(at.uS, all("s")); gl.uniform3fv(at.uH, all("h")); gl.uniform3fv(at.uK, v.colors.flatMap((c) => [c.metal ? 1 : 0, c.glow ? 1 : c.soft ? -1 : 0, c.gloss || 0]));
    gl.uniform3fv(at.uRim, lin(v.rim || "#0B0B0C")); gl.uniform1f(at.uSel, v.sel ?? -1); gl.uniform1f(at.uFlash, v.flash || 0); gl.uniform2f(at.uLit, v.light ?? -0.7, 0); gl.uniform1f(at.uGround, v.ground || 0); gl.uniform3fv(at.uWear, v.wear || [0, 0, 0]);
    return at;
  }
  /** Draws at `w` by `h` pixels. `smooth` takes four samples a pixel, for when nothing is moving. */
  draw(v, w, h) {
    const gl = this.gl; if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    gl.viewport(0, 0, w, h); const at = this.use(v, w, h); gl.uniform1f(at.uPick, 0); gl.uniform2f(at.uOff, 0, 0);
    gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Which part is under a point (0 to 1 across and down), or -1. */
  pick(v, x, y) {
    const gl = this.gl, w = 300, h = Math.round(300 * this.c.height / this.c.width);
    this.small ||= (() => { const t = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return fb; })();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.small); gl.viewport(0, 0, 1, 1);
    const at = this.use(v, w, h); gl.uniform1f(at.uPick, 1); gl.uniform2f(at.uOff, x * w - 0.5, (1 - y) * h - 0.5); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return px[3] ? Math.round((px[0] / 255) * 20) - 1 : -1;
  }
}

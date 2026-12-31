// Draws the 3D test models (sculpted in figures.js). Each figure is a set of shapes described in a shader (a distance field), so there's no model file
// to download, and the shader can measure how deep a recess is and how sharp an edge is: that's where shade and highlight go.

import { FIGURES, FRAME, LIB, MAPS } from "./figures.js";
export { FIGURES };

const frag = (fig) => `#version 300 es
precision highp float;
uniform vec2 uRes;uniform vec3 uCam;uniform float uPick,uSel,uFlash,uMid;uniform vec3 uB[10];uniform vec3 uS[10];uniform vec3 uH[10];uniform vec3 uK[10];uniform vec3 uRim;uniform vec2 uOff;uniform vec2 uLit;uniform float uGround;uniform vec3 uWear;uniform vec2 uJit;
out vec4 o;
${LIB}
vec2 map(vec3 p){vec2 r=vec2(9.,-1.);${MAPS[fig]}return r;}
// The way the surface faces, and in w how it bends there: above 0 on an edge, below 0 in a crease.
float gm=1.; // how fast the distance really grows here, since some shapes are squeezed to keep the ray safe
vec4 nor(vec3 p,float e){vec3 n=vec3(0);float c=0.;for(int i=min(0,int(uPick));i<5;i++){vec3 k=i<4?.5773*(2.*vec3((((i+3)>>1)&1),((i>>1)&1),(i&1))-1.):vec3(0);float d=map(p+k*e).x;n+=k*d;c+=i<4?d:-4.*d;}gm=clamp(length(n)/(e*1.3333),.3,1.5);return vec4(normalize(n),c/e/gm);}
float soft(vec3 p,vec3 l){float s=1.,t=.03;for(int i=0;i<18;i++){float h=map(p+l*t).x;s=min(s,9.*h/t);t+=clamp(h,.03,.16);if(s<.01||t>2.2)break;}return clamp(s,0.,1.);}
vec3 gam(vec3 c){return pow(clamp(c,0.,1.),vec3(1./2.2));}
void main(){
  vec2 uv=(gl_FragCoord.xy+uOff+uJit-.5*uRes)/min(uRes.x*1.18,uRes.y);
  float cy=cos(uCam.x),sy=sin(uCam.x),cp=cos(uCam.y),sp=sin(uCam.y);
  vec3 ta=vec3(0,uMid,0),f=-vec3(sy*cp,sp,cy*cp),rt=vec3(cy,0,-sy),up=cross(rt,f);
  vec3 ro=ta-f*uCam.z*2.1,rd=normalize(f*2.1+rt*uv.x+up*uv.y);
  float b=dot(ro-ta,rd),c=dot(ro-ta,ro-ta)-2.9,disc=b*b-c;o=vec4(0);if(disc<0.)return;
  float t=max(0.,-b-sqrt(disc)),tm=-b+sqrt(disc);vec2 h=vec2(1);bool hit=false;
  for(int i=0;i<150;i++){h=map(ro+rd*t);if(h.x<.00035*t){hit=true;break;}t+=h.x*.9;if(t>tm)break;}
  if(!hit){return;}
  int id=int(h.y+.5);
  if(uPick>.5){o=vec4(float(id+1)/20.,0,0,1);return;}
  FINE=true;vec3 p=ro+rd*t;vec4 nc=nor(p,max(.0022,.0011*t*600./uRes.y));vec3 n=nc.xyz;float edge=smoothstep(.12,.7,nc.w),crease=smoothstep(.1,.65,-nc.w);
  // recess: how much nearer the rest of the model is than open space would be. edge: how thin it gets just under the surface.
  float ao=0.,w=1.,rec=0.,ed=0.;for(int i=min(0,int(uPick));i<6;i++){float e=i<4?.0168*float((i+1)*(i+1)):i<5?.03:-.034;float d=map(p+n*e).x/(i<4?1.:gm);if(i<4){ao+=w*(e-d);w*=.62;}else if(i<5)rec=clamp((.03-d)/.03,0.,1.);else ed=clamp((d+.034)/.034,0.,1.);}ao=clamp(1.-3.4*ao,0.,1.);FINE=false;
  vec3 L=normalize(rt*uLit.x+vec3(0,1.05,0)-f*.75),V=-rd,H=normalize(L+V);
  float dif=clamp(dot(n,L),0.,1.),sh=soft(p+n*.006,L),sky=.5+.5*n.y;
  bool rim=id==9&&p.y<-.012&&abs(n.y)<.7;
  vec3 B=uB[id],S=uS[id],Hi=uH[id];vec3 emi=vec3(0);float met=uK[id].x,glow=uK[id].y,gls=uK[id].z;if(rim){B=S=Hi=uRim;met=0.;}
  // painted like a painter would: base, shade in the recesses and undersides, highlight where light from above lands and along edges
  float lit=dif*(.35+.65*sh)*.75+sky*.35;
  float dn=smoothstep(.62,.12,ao*(.45+.7*sky))+rec*.75+crease*.8;vec3 col=mix(B,S,clamp(dn,0.,1.)*.92);
  float upw=smoothstep(.62,1.02,lit)*smoothstep(.45,.9,ao);float line=smoothstep(.1,.42,ed)*smoothstep(.85,.55,ed)*smoothstep(-.35,.35,n.y+.35*dif)*smoothstep(.3,.7,ao);
  line=max(line*.3,edge*smoothstep(-.45,.3,n.y+.35*dif)*smoothstep(.25,.6,ao)*.8);col=mix(col,Hi,clamp(upw*.42+line*.85,0.,1.)*(rim||id==9?0.:1.));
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
  vec3 lig=vec3(1.,.97,.92)*dif*(.22+.78*sh)*1.12+vec3(.55,.62,.72)*sky*.42*ao+.1;lig*=1.-.45*crease;
  vec3 c0=col*lig;
  float sp1=pow(clamp(dot(n,H),0.,1.),met>.5?26.:mix(18.,90.,gls))*sh;c0+=vec3(1.,.97,.92)*sp1*mix(.05,.5,gls);
  if(met>.5){vec3 R=reflect(rd,n);float e=smoothstep(-.15,.75,R.y)*.75+.6*smoothstep(.25,.95,dot(R,L))-.35*smoothstep(.1,-.5,R.y);c0=col*(.3+.12*(.5-.5*n.y)+1.2*max(e,0.)*ao+.25*dif*sh)*(1.-.4*crease)+mix(Hi,vec3(1),.4)*(sp1*.9+line*.35);}
  if(glow>.5){float q2=.5+.5*dot(n,V);c0=mix(B,Hi,pow(q2,3.))*1.25+.35*Hi*pow(clamp(dot(n,H),0.,1.),40.);}
  c0+=vec3(.5,.6,.72)*pow(1.-clamp(dot(n,V),0.,1.),3.5)*.12*ao;
  c0+=emi;
  if(uSel>-.5&&int(uSel+.5)==id)c0=mix(c0,vec3(1),uFlash*.45);
  o=vec4(gam(c0),1);
}`;
const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

const NUDGE = [[-0.125, -0.375], [0.125, 0.375], [-0.375, 0.125], [0.375, -0.125]]; // the first two alone already smooth a slope
export const PASSES = NUDGE.length;
/** One painter's stand. `paints(fig)` colors come in as [{ b, s, h, metal, glow, gloss }] in the order of the figure's parts. */
export class Stand {
  constructor(canvas) {
    this.c = canvas; this.progs = {};
    const gl = this.gl = canvas.getContext("webgl2", { alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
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
    const at = {}; for (const u of ["uRes", "uCam", "uPick", "uSel", "uFlash", "uMid", "uB", "uS", "uH", "uK", "uRim", "uOff", "uLit", "uGround", "uWear", "uJit"]) at[u] = gl.getUniformLocation(p, u);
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
  /** Draws at `w` by `h` pixels. Passes 1, 2, 3 and so on each nudge the picture by part of a pixel and average it in, which smooths the edges. */
  draw(v, w, h, pass = 0) {
    const gl = this.gl; if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    gl.viewport(0, 0, w, h); const at = this.use(v, w, h); gl.uniform1f(at.uPick, 0); gl.uniform2f(at.uOff, 0, 0);
    const [jx, jy] = NUDGE[pass % NUDGE.length]; gl.uniform2f(at.uJit, jx, jy);
    if (pass) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (pass + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } else { gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
  }
  /** Which part is under a point (0 to 1 across and down), or -1. */
  pick(v, x, y) {
    const gl = this.gl, w = 300, h = Math.round(300 * this.c.height / this.c.width);
    this.small ||= (() => { const t = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return fb; })();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.small); gl.viewport(0, 0, 1, 1);
    const at = this.use(v, w, h); gl.uniform1f(at.uPick, 1); gl.uniform2f(at.uJit, 0, 0); gl.uniform2f(at.uOff, x * w - 0.5, (1 - y) * h - 0.5); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return px[3] ? Math.round((px[0] / 255) * 20) - 1 : -1;
  }
}

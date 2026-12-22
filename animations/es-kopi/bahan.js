// See-through materials: ice, the drink, the plastic cup and the milk cloud. All of them read `bg`, a copy of the picture so far (rgb + distance).
import * as THREE from "three";
import { rng } from "../util.js";
export const SUN = new THREE.Vector3(-0.62, 0.78, -0.3).normalize();

// four independent tileable noises in one small 3D texture
export const noise = (() => {
  const S = 48, d = new Uint8Array(S ** 3 * 4), r = rng(5), oct = [[6, 0.56], [12, 0.29], [24, 0.15]];
  for (let c = 0; c < 4; c++) { const L = oct.map(([n]) => Float32Array.from({ length: n ** 3 }, r)); for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; oct.forEach(([n, a], o) => { const f = (q) => { const p = (q / S) * n, i = Math.floor(p), u = p - i; return [i, (i + 1) % n, u * u * (3 - 2 * u)]; }, [x0, x1, u] = f(x), [y0, y1, w] = f(y), [z0, z1, s] = f(z), g = (i, j, k) => L[o][(k * n + j) * n + i], m = (a2, b, t) => a2 + (b - a2) * t; v += a * m(m(m(g(x0, y0, z0), g(x1, y0, z0), u), m(g(x0, y1, z0), g(x1, y1, z0), u), w), m(m(g(x0, y0, z1), g(x1, y0, z1), u), m(g(x0, y1, z1), g(x1, y1, z1), u), w), s); }); d[((z * S + y) * S + x) * 4 + c] = Math.max(0, Math.min(255, ((v - 0.5) * 1.75 + 0.5) * 255)); } }
  const t = new THREE.Data3DTexture(d, S, S, S); t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();

// one uniform object per name, shared by every material below
export const G = { bg: { value: null }, env: { value: null }, nz: { value: noise }, res: { value: new THREE.Vector2(1, 1) }, sun: { value: SUN }, time: { value: 0 }, mir: { value: 0 }, dive: { value: 0 } };
const HEAD = `precision highp sampler3D; uniform sampler2D bg,env; uniform sampler3D nz; uniform vec2 res; uniform vec3 sun; uniform float time,mir,dive;
vec3 envL(vec3 d,float l){vec3 c=textureLod(env,vec2(atan(d.z,d.x)*.15915+.5,asin(clamp(d.y,-1.,1.))*.31831+.5),l).rgb;c=c*c*2.1; return mix(c,vec3(.5,.22,.07)*(.25+1.6*smoothstep(-.1,.95,d.y)),dive);}
vec4 N3(vec3 p){vec3 q=p*48.+.5,i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return texture(nz,(i+f-.5)/48.);}
float ggx(vec3 n,vec3 v,float p){vec3 h=normalize(v+sun);return pow(max(dot(n,h),0.),p);}`;
const VERT = `varying vec3 vP,vN,vW; varying vec2 vU; varying float vI;
void main(){ vP=position; vU=uv; vec4 p=vec4(position,1.); vec3 n=normal; vI=0.;
#ifdef USE_INSTANCING
 p=instanceMatrix*p; n=mat3(instanceMatrix)*n; vI=float(gl_InstanceID);
#endif
 vec4 w=modelMatrix*p; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`;
const mat = (u, frag, o = {}) => new THREE.ShaderMaterial({ uniforms: { ...G, ...u }, vertexShader: VERT, fragmentShader: HEAD + "varying vec3 vP,vN,vW; varying vec2 vU; varying float vI;" + frag, ...o });

/* ---------- ice ---------- */
// frost: how milky; tint: colour of the light that made it through; fill: letters can fill up with coffee to this height
export const ice = ({ frost = 0.25, tint = [0.86, 0.96, 1.02], nf = 0.6, bend = 0.05, rough = 0.6, deep = [0.32, 0.62, 0.85], wob = 0.35, paint = [1, 1, 1, 0] } = {}, o = {}) => mat({ frost: { value: frost }, tint: { value: new THREE.Vector3(...tint) }, deep: { value: new THREE.Vector3(...deep) }, nf: { value: nf }, bend: { value: bend }, rough: { value: rough }, wob: { value: wob }, fill: { value: -9 }, alpha: { value: 1 }, paint: { value: new THREE.Vector4(...paint) } }, `
uniform float frost,nf,bend,rough,fill,alpha,wob; uniform vec3 tint,deep; uniform vec4 paint;
void main(){ vec3 v=normalize(cameraPosition-vW),n=normalize(vN); float ds=distance(cameraPosition,vW); vec3 sd=vec3(vI*.37,vI*.71,vI*.13);
 vec4 q=N3(vP*nf+sd),q2=texture(nz,vP*nf*2.7+sd.zxy); n=normalize(n+(q.xyz-.5)*wob+(q2.xyz-.5)*wob*.5);
 float f=max(dot(n,v),0.),F=.035+.965*pow(1.-f,4.); vec2 s=gl_FragCoord.xy/res; vec3 vn=(viewMatrix*vec4(n,0.)).xyz; vec2 o=vn.xy*bend*(1.+1.6*(1.-f))*6./ds*vec2(1.78,1.)*.5;
 vec3 r=mir>.5?envL(refract(-v,n,.8),3.)*.8:vec3(textureLod(bg,s-o*.94,rough).r,textureLod(bg,s-o,rough).g,textureLod(bg,s-o*1.07,rough).b);
 float body=pow(1.-f,1.6); r=mix(r*tint,r*deep+deep*.10*(1.-dive),clamp(body*.85,0.,1.));
 float cloud=smoothstep(.50,.82,q.a*.65+q2.a*.35)*f, crack=smoothstep(.035,.0,abs(q2.x-.5))*smoothstep(.5,.7,q.y)*mix(.55,.14,dive);
 vec3 lit=mix(vec3(.78,.90,1.)*(.62+.38*n.y)+vec3(.30,.27,.22)*pow(max(dot(-v,sun)*.5+.5,0.),2.),vec3(.62,.34,.14)*(.35+.65*max(n.y,0.)),dive*.85);
 vec3 c=mix(r,lit,clamp(frost+cloud*.55+crack,0.,1.));
 c=mix(c,paint.rgb*(.80+.22*n.y+.20*max(n.z,0.)+.16*cloud),paint.a);
 c+=envL(reflect(-v,n),1.2)*F*.95+vec3(1.,.97,.9)*(ggx(n,v,220.)*3.2+ggx(n,v,30.)*.18)*(1.-dive);
 if(vP.y<fill){ float e=smoothstep(.05,0.,fill-vP.y); vec3 cf=mix(vec3(.070,.021,.006),vec3(.62,.235,.050),pow(1.-f,1.5)*.85+e*.55); cf+=vec3(.30,.10,.02)*pow(max(dot(-v,sun)*.5+.5,0.),2.)*(1.-f); c=cf*(.85+.4*n.y)+envL(reflect(-v,n),1.6)*(F*.7+.055)+vec3(1.,.95,.88)*(ggx(n,v,140.)*1.6+ggx(n,v,24.)*.10); }
 gl_FragColor=vec4(c,alpha); }`, o);

/* ---------- the drink ---------- */
// absorbs like coffee, scatters like milk. `strip` holds the colours measured down the photo.
export const drink = (wallA, wallB, strip, o = {}) => mat({ wa: { value: wallA }, wb: { value: wallB }, level: { value: 0.1 }, milk: { value: 0 }, strip: { value: strip }, top: { value: 1.3 }, cupX: { value: new THREE.Vector3() } }, `
uniform float wa,wb,level,milk,top; uniform sampler2D strip; uniform vec3 cupX;
float inside(vec3 o,vec3 d){ // distance to the far side of the cone, the floor or the surface
 float k=wa+wb*o.y,a=d.x*d.x+d.z*d.z-wb*wb*d.y*d.y,b=o.x*d.x+o.z*d.z-k*wb*d.y,c=o.x*o.x+o.z*o.z-k*k,q=sqrt(max(b*b-a*c,0.)),t=max((-b-q)/a,(-b+q)/a); if(d.y>1e-4)t=min(t,(level-o.y)/d.y); if(d.y<-1e-4)t=min(t,o.y/-d.y); return max(t,0.); }
void main(){ vec3 p=vW-cupX,v=normalize(cameraPosition-vW),n=normalize(vN); float ds=distance(cameraPosition,vW),up=step(.7,n.y);
 vec4 q=texture(nz,vec3(p.x*1.5,p.z*1.5,time*.25)),w=texture(nz,vec3(p*1.1+vec3(0.,-time*.05,0.)));
 if(up>.5)n=normalize(vec3((q.x-.5)*.34,1.,(q.y-.5)*.34));
 float f=max(dot(n,v),0.),F=.02+.98*pow(1.-f,5.); vec2 s=gl_FragCoord.xy/res; vec3 vn=(viewMatrix*vec4(n,0.)).xyz; vec2 o=vn.xy*vec2(1.78,1.)*.022*6./ds;
 vec3 rd=refract(-v,n,.75); float far=inside(p,rd); vec4 b=mir>.5?vec4(.2,.2,.2,99.):textureLod(bg,s-o,.8+2.*milk); float d=min(far,max(b.a-ds,0.)*1.05);
 vec3 ph=texture2D(strip,vec2(.5,clamp(p.y/top,.02,.98))).rgb; ph=ph*vec3(1.17,1.13,1.08)+vec3(.012,.008,.002);
 vec3 ab=mix(vec3(2.1,5.6,12.),vec3(3.2,4.6,7.4),milk)*mix(1.,1.9,milk); vec3 T=exp(-ab*d);
 float back=pow(clamp(dot(-v,sun)*.5+.55,0.,1.),2.),wrap=dot(n,normalize(vec3(-.75,.45,.55)))*.5+.5;
 vec3 sc=mix(vec3(.060,.019,.005)+vec3(.30,.105,.022)*pow(1.-f,1.5)*(.5+back),ph*(.60+.62*wrap)*(.93+.14*w.x),milk); if(up>.5)sc=mix(mix(vec3(.17,.066,.018),vec3(.40,.20,.075),smoothstep(.55,.72,q.a*.6+w.y*.4)),mix(ph*1.25,vec3(.93,.80,.60),smoothstep(.42,.66,q.a)*.55),milk);
 b.rgb=mix(b.rgb,ph*(.55+1.1*dot(b.rgb,vec3(.33))),milk*.93); vec3 c=b.rgb*T*1.05+sc*(1.-exp(-mix(5.5,13.,milk)*d-.02))+vec3(.55,.20,.045)*exp(-pow(abs(level-p.y)*16.,2.))*(1.-up)*(1.-milk)*.35;
 c+=envL(reflect(-v,n),2.)*F*(up>.5?.8:.25)+up*ggx(n,v,120.)*.9; gl_FragColor=vec4(c,1.); }`, o);

/* ---------- clear plastic ---------- */
export const plastic = (u, o = {}) => mat({ logo: { value: null }, box: { value: new THREE.Vector4() }, drops: { value: null }, dew: { value: 0 }, haze: { value: 0.045 }, foot: { value: 0 }, ...u }, `
uniform sampler2D logo,drops; uniform vec4 box; uniform float dew,haze,foot;
void main(){ vec3 v=normalize(cameraPosition-vW),n=normalize(vN); float ds=distance(cameraPosition,vW),ph=atan(vP.x,vP.z); vec2 s=gl_FragCoord.xy/res; float wet=0.; vec3 dn=vec3(0.);
 vec3 tx=normalize(cross(vec3(0.,1.,0.),n)),ty=cross(n,tx);
 if(dew>.001&&foot<.5){ vec4 d=texture2D(drops,vec2(ph*.4775,vP.y*.5)); wet=smoothstep(.12,.45,d.b)*step(d.a,dew*1.02); dn=(tx*(d.r*2.-1.)+ty*(d.g*2.-1.))*wet; }
 n=normalize(n+dn*1.5); float f=max(dot(n,v),0.),F=.03+.97*pow(1.-f,3.6); vec3 vn=(viewMatrix*vec4(dn,0.)).xyz;
 vec3 b=textureLod(bg,s+vn.xy*vec2(1.78,1.)*-.030*6./ds,wet*.8).rgb; b*=1.-.10*pow(1.-f,2.); if(wet>.01)b*=.93+.32*dot(dn,normalize(vec3(.3,-.8,.3)));
 float sh=0.; if(foot<.5&&box.w>0.){ vec2 l=vec2((sin(ph)-box.x)/(box.z-box.x),(vP.y-box.y)/(box.w-box.y)); if(l.x>0.&&l.x<1.&&l.y>0.&&l.y<1.&&cos(ph)>0.)sh=texture2D(logo,l).a; }
 b=mix(b,vec3(.020,.015,.013),sh*(1.-.25*wet));
 float mist=haze+dew*.045*(1.-wet)*(1.-sh)*(foot<.5?1.:0.); b=mix(b,vec3(.86,.94,1.)*(.7+.3*n.y),clamp(mist+haze*2.*pow(1.-f,1.5),0.,.8));
 vec3 c=b+envL(reflect(-v,n),wet>.3?1.:2.3)*(F*.62*(1.-.45*wet)+wet*.012)+vec3(1.,.98,.94)*(ggx(n,v,260.)*2.4+ggx(n,v,40.)*.10); gl_FragColor=vec4(c,1.); }`, o);
// far wall of the cup: only its highlights
export const plasticBack = () => mat({}, `void main(){ vec3 v=normalize(cameraPosition-vW),n=-normalize(vN); float F=pow(1.-max(dot(n,v),0.),3.); vec3 e=envL(reflect(-v,n),1.); gl_FragColor=vec4(e*(F*.6+.03)+vec3(.8,.92,1.)*F*.16,.04+F*.22); }`, { side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });

/* ---------- inside the coffee: milk falls, curls, spells the word, then becomes the drink ---------- */
export const milkPass = (field, cream) => ({ uniforms: { ...G, fld: { value: field }, cream: { value: cream }, cp: { value: new THREE.Vector3() }, inv: { value: new THREE.Matrix4() }, T: { value: 0 }, word: { value: 0 }, calm: { value: 0 }, full: { value: 0 }, sz: { value: new THREE.Vector2(1, 0.375) } }, fragmentShader: HEAD + `
varying vec2 u; uniform sampler2D fld; uniform vec3 cream,cp; uniform mat4 inv; uniform float T,word,calm,full; uniform vec2 sz;
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,h=b-a;return length(q-h*clamp(dot(q,h)/dot(h,h),0.,1.))-r;}
float plume(vec3 p,float t,vec2 c,float r){ if(t<=0.)return 9.; float y=2.0-2.9*(1.-exp(-t*1.55)); vec2 w=c+vec2(sin(p.y*2.3+t*1.3+c.x*9.),cos(p.y*2.+t+c.y*7.))*.07*min(t,1.); float a=max(p.y-y,0.); 
 float stem=length(p.xz-w)-r*(.34+.30*min(a*.8,1.)*min(t,1.3)); stem=max(stem,y-p.y); vec3 h=vec3(p.xz-w,p.y-y).xzy; float R=r*(.75+.95*min(t,1.4)); float ring=length(vec2(length(h.xz)-R*.72,h.y))-R*.42; float hd=length(h*vec3(1.,1.35,1.)+vec3(0.,-r*.35,0.))-R*.72; return min(stem,min(ring,hd)); }
float map(vec3 p,out vec4 g){ vec4 a=.5*(texture(nz,p*.30+vec3(0.,-T*.05,T*.03))+texture(nz,p*.27+vec3(.31,-T*.05,.17))),b=texture(nz,p*.62+vec3(T*.04,-T*.10,0.)+a.yzx*.25); float am=mix(1.,.07,calm); vec3 q=p+(a.xyz-.5)*.58*am+(b.xyz-.5)*.15*am;
 float d1=min(plume(q,T,vec2(.02,.05),.23),min(plume(q,T-.20,vec2(-.36,-.30),.18),plume(q,T-.34,vec2(.38,-.18),.17)));
 vec2 l=vec2(q.x/(2.*sz.x)+.5,q.y/(2.*sz.y)+.5),lc=clamp(l,0.01,.99); float td=(texture2D(fld,lc).r-.5)*sz.y+length((l-lc)*2.*sz),e=.075; vec2 w=vec2(td,abs(q.z)-e); float d2=length(max(w+.02,0.))+min(max(w.x,w.y)+.02,0.)-.016;
 g=vec4(a.a,b.a,a.x,b.x); return mix(d1,d2,word)+(b.a-.5)*mix(.07,.010,calm)-full; }
void main(){ vec4 h=inv*vec4(u*2.-1.,1.,1.); vec3 rd=normalize(h.xyz/h.w-cp); vec4 back=textureLod(bg,u,0.),g; float lim=back.a,ig=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),t=max((1.0-cp.z)/rd.z,.03),t1=min((-1.3-cp.z)/rd.z,lim),hz=0.,mn=9.,d=9.; t+=ig*.03; bool hit=false;
 for(int i=0;i<46;i++){ d=map(cp+rd*t,g); if(d<.004){hit=true;break;} mn=min(mn,d/t); float s=clamp(d*.62,.012,.22); hz+=exp(-d*11.)*s; t+=s; if(t>t1)break; }
 vec3 col=back.rgb; float turn=smoothstep(0.,.7,full); vec3 mist=mix(vec3(.60,.33,.14),cream,turn); col=mix(col,mist,clamp(1.-exp(-hz*2.6),0.,.86)); float dz=lim;
 if(hit&&t<t1){ vec3 p=cp+rd*t; vec4 z; float e=.028; vec3 n=normalize(vec3(map(p+vec3(e,0,0),z),map(p+vec3(0,e,0),z),map(p+vec3(0,0,e),z))-d+1e-5); float ao=clamp(map(p+n*.13,z)/.13,0.,1.),up=clamp(map(p+vec3(-.10,.20,.08),z)/.16,0.,1.),df=dot(n,normalize(vec3(-.45,.75,.5)))*.5+.5,rim=pow(1.-max(dot(n,-rd),0.),3.);
  float k=clamp(df*.75+up*.35,0.,1.)*(.45+.55*ao); vec3 m=mix(vec3(.34,.145,.045),vec3(.70,.46,.25),smoothstep(0.,.45,k)); m=mix(m,vec3(.98,.90,.77),smoothstep(.32,1.02,k)); m+=vec3(.9,.5,.2)*rim*.10; m*=mix(vec3(1.),vec3(.82,.56,.33),clamp((t-2.2)*.28,0.,.8)*(1.-turn));
  float mb=smoothstep(.40,.62,g.x*.55+g.y*.45+.10*sin(g.z*22.+g.w*9.)); vec3 blend=mix(vec3(.40,.175,.055),mix(cream*1.12,vec3(.96,.82,.62),.45*mb),mb); blend=mix(blend,cream*(.94+.12*g.x),smoothstep(.55,1.45,full)); m=mix(m,blend*(.86+.22*df),turn); col=mix(m,col,clamp((t-t1+.2)*5.,0.,1.)*(1.-turn)); dz=t; }
 else col=mix(col,mist*1.15,smoothstep(.010,.001,mn)*.6);
 gl_FragColor=vec4(col,dz); }` });
// amber depths with light falling from the surface
export const depths = () => mat({}, `void main(){ vec3 d=normalize(vW-cameraPosition); float up=d.y; vec4 a=texture(nz,vec3(d.x*1.3/(1.3+up),d.z*.6,time*.06)); float ray=smoothstep(.42,.75,texture(nz,vec3(d.x*1.1-d.y*.22,.3,time*.05)).x); vec3 c=mix(vec3(.030,.009,.003),vec3(.21,.070,.016),smoothstep(-.55,.35,up)); c+=vec3(.95,.42,.11)*pow(smoothstep(-.05,.95,up),2.)*1.3+vec3(.40,.16,.035)*ray*smoothstep(-.45,.6,up)*.55+vec3(.05,.018,.004)*a.y; gl_FragColor=vec4(c,1.); }`, { side: THREE.BackSide, depthWrite: true });

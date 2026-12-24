// Texturas das ruas, calculadas na placa de vídeo quando o jogo abre (não pesam no download).
import * as T from 'three';

const BASE = `precision highp float; varying vec2 u; uniform float modo;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030)+.137);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
vec2 h2(vec2 p){return vec2(h1(p+3.1),h1(p.yx+17.7));}
float vn(vec2 x,float P){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 a=mod(i,P),b=mod(i+1.,P);return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y);}
float fbm(vec2 x,float P){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(x,P);x*=2.;P*=2.;x+=13.;a*=.5;}return s;}
vec3 vor(vec2 x,float P){vec2 n=floor(x),f=fract(x);float a=9.,b=9.,id=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),c=mod(n+g,P),r=g+h2(c)-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h1(c+71.);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
vec3 vor2(vec2 x,vec2 P){vec2 n=floor(x),f=fract(x);float a=9.,b=9.,id=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),c=mod(n+g,P),r=g+h2(c)-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h1(c+71.);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
float ls(float a,float b,float x){return clamp((x-a)/(b-a),0.,1.);}
`;
// cada textura define: void sup(vec2 p, out vec3 cor, out float alt, out float rug)  (cor em sRGB, altura 0..1)
const FIM = `uniform float relevo,passo;
void main(){vec3 c;float a,r;sup(u,c,a,r);
 if(modo<.5){gl_FragColor=vec4(c,r);return;}
 vec3 q;float ax,ay,z;sup(fract(u+vec2(passo,0.)),q,ax,z);sup(fract(u+vec2(0.,passo)),q,ay,z);
 vec3 n=normalize(vec3((a-ax)*relevo,(a-ay)*relevo,1.));gl_FragColor=vec4(n*.5+.5,r);}`;

let R, cam, malha;
function assar(renderer, codigo, lado, { cor = true, relevo = 1, aniso = 8, extra = {} } = {}) {
  R ??= renderer; cam ??= new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); malha ??= new T.Mesh(new T.PlaneGeometry(2, 2));
  const [w, h] = Array.isArray(lado) ? lado : [lado, lado];
  const rt = new T.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: aniso, depthBuffer: false });
  const mat = new T.ShaderMaterial({ uniforms: { modo: { value: cor ? 0 : 1 }, relevo: { value: relevo }, passo: { value: 1 / w }, ...extra }, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending,
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: BASE + codigo + FIM });
  malha.material = mat; const ant = renderer.getRenderTarget(), tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; renderer.setRenderTarget(rt); renderer.render(malha, cam); renderer.setRenderTarget(ant); renderer.toneMapping = tm; mat.dispose();
  rt.texture.userData.rt = rt; return rt.texture;                     // guarda valores em sRGB; o material converte (ver GAMA)
}
export const GAMA = '#include <map_fragment>\n';

// ---- asfalto: 5 m por ladrilho
const ASFALTO = `void sup(vec2 p,out vec3 c,out float alt,out float rug){
 vec3 g=vor(p*150.,150.),f=vor(p*330.+9.,330.);float gasto=fbm(p*5.,5.),manch=fbm(p*3.+40.,3.);
 float pedra=smoothstep(.62,.22,g.x),fina=smoothstep(.6,.2,f.x);
 vec3 lig=vec3(.312,.304,.306),ped=mix(vec3(.39,.382,.385),vec3(.60,.582,.565),g.z*g.z);if(g.z>.93)ped=vec3(.72,.70,.67);if(g.z<.07)ped=vec3(.27,.26,.27);
 c=mix(lig,ped,pedra*.72*mix(.55,1.,gasto));c=mix(c,vec3(.50,.49,.50)*(.72+.5*f.z),fina*.42*(1.-pedra));
 c*=mix(.86,1.12,manch);
 vec2 w=p*4.+vec2(fbm(p*16.,16.),fbm(p*16.+5.,16.))*.34;vec3 r=vor(mod(w,4.),4.);float tr=(r.y-r.x),onde=smoothstep(.50,.62,fbm(p*2.+21.,2.));
 float rach=(1.-smoothstep(.0,.022,tr))*onde;c=mix(c,vec3(.13,.125,.15),rach*.85);
 alt=pedra*.62+fina*.25*(1.-pedra)+gasto*.25-rach*.9;rug=mix(.93,.74,pedra*gasto);}`;

// ---- calçada: 5,5 m por ladrilho, 4 x 4 placas
const CALCADA = `void sup(vec2 p,out vec3 c,out float alt,out float rug){
 vec2 q=p*4.,id=floor(q),f=fract(q);float k=h1(id+5.),k2=h1(id+31.);
 vec2 e=min(f,1.-f);float b=min(e.x,e.y)+(fbm(p*48.,48.)-.5)*.004;
 float junta=1.-smoothstep(.006,.011,b),quina=smoothstep(.008,.034,b);
 float gr=vn(p*420.,420.),gr2=fbm(p*90.,90.),m=fbm(p*4.+8.,4.),m2=fbm(p*12.+k*0.+3.,12.);
 c=vec3(.765,.742,.728)*mix(.90,1.05,k);c=mix(c,c*vec3(1.02,.985,.96),k2);
 c*=.93+.13*gr2;c*=.965+.07*gr;c*=mix(.86,1.06,smoothstep(.25,.7,m));
 float ris=vn(vec2(k2>.5?p.x*14.:p.x*260.,k2>.5?p.y*260.:p.y*14.),k2>.5?14.:260.);c*=.985+.03*ris;
 c=mix(c*.80,c,smoothstep(.0,.085,b+(m2-.5)*.05));                                   // sujeira perto da junta
 vec3 v=vor(p*26.,26.);float chic=(1.-smoothstep(.07,.11,v.x*(.7+h1(vec2(v.z,3.))*.8)+(gr2-.5)*.06))*step(.955,v.z);c=mix(c,vec3(.44,.42,.43),chic*.42);
 if(k>.86){vec2 w=q*1.3+vec2(fbm(p*20.,20.),fbm(p*20.+9.,20.))*.7;vec3 r=vor(w,5.2);float rc=1.-smoothstep(.0,.028,r.y-r.x);c=mix(c,vec3(.42,.40,.41),rc*.6*quina);}
 c=mix(c,vec3(.36,.345,.36),junta*.8);
 alt=quina*.8-junta*.5+gr*.05+gr2*.10;rug=mix(.93,.82,gr2);}`;

// ---- meio-fio de granito: 2,75 m por ladrilho
const GRANITO = `void sup(vec2 p,out vec3 c,out float alt,out float rug){
 vec3 g=vor(p*vec2(120.,120.),120.);float s=vn(p*260.,260.),m=fbm(p*6.,6.);c=mix(vec3(.62,.60,.62),vec3(.78,.76,.765),s);
 c=mix(c,vec3(.36,.35,.39),step(.80,g.z)*smoothstep(.55,.3,g.x)*.75);c=mix(c,vec3(.93,.91,.90),step(g.z,.10)*smoothstep(.5,.25,g.x)*.6);c*=mix(.84,1.05,m);
 float j=min(p.x,1.-p.x);float junta=1.-smoothstep(.0028,.0050,j);c=mix(c,vec3(.27,.26,.30),junta);alt=.6+s*.1-junta;rug=.66+.2*s;}`;

// ---- grama: 4 m por ladrilho
const GRAMA = `void sup(vec2 p,out vec3 c,out float alt,out float rug){
 float a=0.,bst=0.;for(int i=0;i<5;i++){float fi=float(i);vec2 q=p*vec2(74.,30.);q.x+=sin(p.y*6.2832*(3.+fi)+fi*2.)*1.6+fi*17.;vec3 v=vor2(q+vec2(0.,fi*7.),vec2(74.,30.));float l=smoothstep(.5,.05,v.x)*(.45+.55*v.z);if(l>a){a=l;bst=v.z;}}
 float m=fbm(p*4.,4.),n=fbm(p*17.,17.);c=mix(vec3(.25,.43,.17),vec3(.60,.76,.31),clamp(a*.8+n*.35,0.,1.));c=mix(c,vec3(.72,.78,.36),smoothstep(.62,.8,m)*.35);c*=mix(.84,1.08,n);
 vec3 f=vor(p*13.,13.);if(f.z>.90){float d=f.x;c=mix(c,f.z>.95?vec3(1.,.96,.88):vec3(1.,.80,.86),1.-smoothstep(.055,.085,d));c=mix(c,vec3(1.,.78,.2),1.-smoothstep(.02,.032,d));}
 alt=a*.9+n*.2;rug=.95;}`;

// ---- casca de árvore: a volta do tronco x 1,7 m
const CASCA = `void sup(vec2 p,out vec3 c,out float alt,out float rug){
 vec2 q=vec2(p.x*15.+(fbm(p*vec2(5.,5.),5.)-.5)*3.,p.y*3.+(fbm(p*vec2(9.,9.)+3.,9.)-.5)*1.1);vec3 v=vor2(q,vec2(15.,3.));float fi=fbm(vec2(p.x*48.,p.y*8.),8.),fi2=vn(vec2(p.x*110.,p.y*14.),14.),m=fbm(p*3.+5.,3.),sulco=smoothstep(.0,.42,v.y-v.x+(fi-.5)*.22);
 c=mix(vec3(.335,.268,.232),mix(vec3(.47,.395,.345),vec3(.62,.54,.47),v.z*.5+fi*.6),sulco);c*=mix(.86,1.10,fi2)*mix(.88,1.10,m);c=mix(c,vec3(.44,.50,.32),smoothstep(.60,.80,m)*.35);alt=sulco*.62+fi*.30+fi2*.12;rug=.95;}`;

// ---- ruído suave para quebrar repetição (escala grande) e dar textura às pedras
const RUIDO = `void sup(vec2 p,out vec3 c,out float alt,out float rug){c=vec3(fbm(p*6.,6.),fbm(p*22.+3.,22.),vn(p*150.,150.)*.6+vn(p*70.+4.,70.)*.4);alt=0.;rug=1.;}`;

// ---- tinta de rua gasta: 3 m por ladrilho (alfa = quanto sobrou de tinta)
const TINTA = `void sup(vec2 p,out vec3 c,out float alt,out float rug){
 float m=fbm(p*5.,5.),n=fbm(p*26.,26.);vec3 g=vor(p*90.,90.);float g2=vn(p*180.,180.);
 float falha=smoothstep(.64,.86,m*.62+n*.52)*smoothstep(.75,.2,g.x)*.8+smoothstep(.80,1.02,g2*.55+n*.62)*.6;
 vec2 w=p*3.+vec2(fbm(p*12.,12.),fbm(p*12.+5.,12.))*.4;vec3 r=vor(mod(w,3.),3.);falha=max(falha,(1.-smoothstep(.0,.012,r.y-r.x))*.55*smoothstep(.4,.6,m));
 c=vec3(1.)*mix(.86,1.,n);alt=0.;rug=clamp(.96-falha,0.,1.);}`;

// ---- marcas de pneu e sujeira: largura da rua (16 m) x 16 m (alfa = sujeira)
const SUJEIRA = `float sq(float v){return v*v;}
void sup(vec2 p,out vec3 c,out float alt,out float rug){
 float x=(p.x-.5)*16.,a=0.;for(int i=0;i<2;i++){float l=i==0?-3.1:3.1;a+=.60*(exp(-sq((x-l-.78)/.36))+exp(-sq((x-l+.78)/.36)));a+=.42*exp(-sq((x-l)/.40));}
 float par=exp(-sq((abs(x)-6.6)/.75)),m=fbm(p*6.,6.),n=fbm(p*20.,20.),e=vn(p*96.,96.);
 a*=mix(.30,1.10,m);a+=par*smoothstep(.45,.75,n)*.50;a+=smoothstep(.62,.8,n)*.14;a+=smoothstep(6.7,8.,abs(x))*(.45+.5*n);c=vec3(.10,.095,.115);alt=0.;rug=clamp(a*(.82+.3*e),0.,1.);}`;

// ---- normal a partir de um desenho de altura (fachadas)
const DESENHO = `uniform sampler2D des;void sup(vec2 p,out vec3 c,out float alt,out float rug){c=vec3(0.);vec4 t=texture2D(des,p);alt=t.r;rug=t.g;}`;

export function criarTexturas(renderer, leve) {
  const max = renderer.capabilities.getMaxAnisotropy(), aniso = leve ? Math.min(8, max) : max, g = leve ? 1024 : 2048, p = leve ? 512 : 1024;
  const par = (c, lado, relevo) => ({ cor: assar(renderer, c, lado, { aniso }), normal: assar(renderer, c, lado, { cor: false, relevo, aniso }) });
  return {
    aniso, asfalto: par(ASFALTO, g, 2.6), calcada: par(CALCADA, g, leve ? 2.2 : 3.4), granito: par(GRANITO, p, 2.2), grama: par(GRAMA, g / 2, 2.0), casca: par(CASCA, leve ? 256 : 512, 3.4), ruido: assar(renderer, RUIDO, 512, { aniso: 4 }), tinta: assar(renderer, TINTA, p, { aniso }), sujeira: assar(renderer, SUJEIRA, p, { aniso }),
    normalDe(canvas, relevo) { const t = new T.CanvasTexture(canvas); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearFilter; t.generateMipmaps = false; const n = assar(renderer, DESENHO, [canvas.width, canvas.height], { cor: false, relevo, aniso, extra: { des: { value: t } } }); t.dispose(); return n; }
  };
}

// marcas de pneu e sujeira do meio-fio, calculadas pela posição na cidade (ruas a cada 60 m, de 16 m de largura)
const RODAGEM = `{vec2 w=vec2(vMapUv.x,-vMapUv.y)*5.,r=mod(w+240.,60.)-30.;float a1=texture2D(sujeira,vec2(r.x/16.+.5,w.y/16.)).a,a2=texture2D(sujeira,vec2(r.y/16.+.5,w.x/16.+.31)).a;
  float e1=step(abs(r.x),8.),e2=step(abs(r.y),8.),cruza=smoothstep(12.,8.5,abs(r.x))*smoothstep(12.,8.5,abs(r.y));float s=mix(a1*e1+a2*e2*(1.-e1),max(a1*(1.-smoothstep(5.6,6.6,abs(r.x))),a2*(1.-smoothstep(5.6,6.6,abs(r.y))))*.75,cruza);
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.37,.355,.365),clamp(s,0.,1.)*.80);alfaRug=mix(alfaRug,alfaRug*.86,s);}`;
// Material de chão: cor + relevo + brilho no canal alfa + variação grande que esconde a repetição
export function materialChao(tx, par, { env = .6, normal = 1, macro = .3, escala = 1, brilho = 1, rua = false } = {}) {
  const m = new T.MeshStandardMaterial({ map: par.cor, normalMap: par.normal, normalScale: new T.Vector2(normal, normal), roughness: 1, vertexColors: true, envMapIntensity: env });
  m.onBeforeCompile = s => {
    s.uniforms.ruido = { value: tx.ruido }; s.uniforms.sujeira = { value: tx.sujeira }; s.uniforms.aj = { value: new T.Vector3(macro, escala, brilho) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D ruido,sujeira;uniform vec3 aj;float alfaRug;')
      .replace('#include <map_fragment>', `vec4 tc=texture2D(map,vMapUv);alfaRug=tc.a;vec3 r1=texture2D(ruido,vMapUv*.071*aj.y).rgb,r2=texture2D(ruido,vMapUv*.23*aj.y+.37).rgb;
        diffuseColor.rgb*=pow(tc.rgb,vec3(2.2))*(1.+aj.x*((r1.r-.5)*2.4+(r2.g-.5)*1.1));${rua ? RODAGEM : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(roughness*alfaRug*aj.z-(r1.g-.5)*.18,.2,1.);`);
  };
  m.customProgramCacheKey = () => 'chao' + rua;
  return m;
}
// Camada transparente por cima do chão (tinta, sujeira): cor em sRGB e quantidade no alfa
export function materialCamada(tx, mapa, { forca = 1, rug = .8, env = .55, ordem = -2 } = {}) {
  const m = new T.MeshStandardMaterial({ map: mapa, roughness: rug, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: ordem, polygonOffsetUnits: ordem, envMapIntensity: env });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec4 tc=texture2D(map,vMapUv);diffuseColor*=vec4(pow(tc.rgb,vec3(2.2)),tc.a*${forca.toFixed(2)});`); };
  m.customProgramCacheKey = () => 'camada' + forca; return m;
}

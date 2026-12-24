// Cidade: ruas, prédios, carros, árvores, céu. Medidas em metros.
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { materialChao, materialCamada } from './texturas.js';
import { tela, tex, fachada, vitrines, letreiros, placasDeRua, figurinhas, sombras, folhagem, uvFig, FIG, LOJAS } from './desenhos.js';

export const N = 7, PASSO = 60, LADO = 44, RUA = 16, QUINA = 2.6;
export const centro = i => (i - (N - 1) / 2) * PASSO;       // centro do quarteirão i
export const rua = k => (k - N / 2) * PASSO;                // eixo da rua k (0..N)
export const LIMITE = N * PASSO / 2 + RUA / 2 + 3;
const MEIO = LADO / 2;

// Dois sorteios separados: R decide onde fica cada prédio, carro e estrela (não pode mudar, para o jogo salvo continuar valendo);
// D decide só detalhes de desenho.
const sorteio = s => { let v = s; const f = () => { v |= 0; v = v + 0x6D2B79F5 | 0; let t = Math.imul(v ^ v >>> 15, 1 | v); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.por = n => { v = n; }; return f; };
export const R = sorteio(20261224), D = sorteio(777);
const entre = (a, b) => a + R() * (b - a), um = a => a[Math.floor(R() * a.length)];
const dentre = (a, b) => a + D() * (b - a), dum = a => a[Math.floor(D() * a.length)];
const cor = c => new T.Color(c);
// ---------- céu ----------
export const NEBLINA = 0xffc9ad;
export function ceu(renderer, cena, sol, lado = 1024) {
  const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { sol: { value: sol.clone().normalize() }, luz: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sol;uniform float luz;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);float s=max(dot(v,sol),0.);
    vec3 c=mix(vec3(1.,.788,.678),vec3(.62,.68,.95),smoothstep(0.,.26,y));c=mix(c,vec3(.17,.36,.80),smoothstep(.16,.8,y));
    c+=vec3(1.,.55,.25)*pow(s,6.)*.32+vec3(1.,.85,.6)*pow(s,60.)*.5+vec3(1.,.95,.8)*smoothstep(.9985,.9993,s)*3.;
    vec2 q=v.xz/(y+.14);float f=smoothstep(.5,.78,fbm(q*.85+3.));float l=fbm(q*.85+3.+sol.xz*.16);
    vec3 nu=mix(vec3(1.,.96,.95),vec3(.86,.60,.72),smoothstep(.35,.8,l));c=mix(c,nu,f*smoothstep(.02,.2,y)*.88);
    vec3 fc=pow(c,vec3(2.2));if(luz>0.){float lm=dot(fc,vec3(.25,.6,.15));fc=mix(fc,vec3(1.05,1.,.95)*lm,luz);fc=mix(fc,vec3(.36,.29,.25),smoothstep(.02,-.10,v.y));}
    gl_FragColor=vec4(fc,1.);}` });
  const s2 = new T.Scene(), dome = new T.Mesh(new T.SphereGeometry(50, 48, 32), mat); s2.add(dome);
  const rt = new T.WebGLCubeRenderTarget(lado, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping;
  new T.CubeCamera(.1, 100, rt).update(renderer, s2); cena.background = rt.texture;
  mat.uniforms.luz.value = .52; const pm = new T.PMREMGenerator(renderer); cena.environment = pm.fromScene(s2, 0, .1, 100).texture; pm.dispose(); renderer.toneMapping = tm;
}


// ---------- montador: junta milhares de peças em poucas malhas ----------
class Lote {
  constructor() { this.m = {}; this.ped = 0; }                 // ped = pedaço atual da cidade
  _(n) { const a = this.m[n] ??= {}; return a[this.ped] ??= { p: [], n: [], u: [], c: [], i: [], a: [] }; }
  // uv: [u0,v0,u1,v1] ou os quatro cantos (8 números); força = opacidade das camadas de sombra
  quad(mat, a, b, c, d, nor, uv, k, forca = 1) {
    const g = this._(mat), o = g.p.length / 3;
    g.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { g.n.push(...nor); g.c.push(k.r, k.g, k.b); g.a.push(forca); }
    if (uv.length === 8) g.u.push(...uv); else g.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); g.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  caixa(mat, x0, y0, z0, x1, y1, z1, k, uv, topo = true, fundo = false) {
    k = k.isColor ? k : cor(k); const f = uv || (() => [0, 0, 1, 1]), w = x1 - x0, d = z1 - z0, h = y1 - y0;
    this.quad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], f(w, h), k);
    this.quad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], f(w, h), k);
    this.quad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], f(d, h), k);
    this.quad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], f(d, h), k);
    if (topo) this.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], f(w, d), k);
    if (fundo) this.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], f(w, d), k);
  }
  chao(mat, x0, z0, x1, z1, y, k, uv, forca) { this.quad(mat, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], uv || [0, 0, 1, 1], k.isColor ? k : cor(k), forca); }
  // retângulo deitado, girado: "cima" do desenho aponta para o ângulo a
  deitado(mat, x, y, z, w, h, a, uv, k = BRANCO, forca = 1) { const fx = Math.sin(a) * h / 2, fz = Math.cos(a) * h / 2, rx = -Math.cos(a) * w / 2, rz = Math.sin(a) * w / 2; this.quad(mat, [x - rx - fx, y, z - rz - fz], [x + rx - fx, y, z + rz - fz], [x + rx + fx, y, z + rz + fz], [x - rx + fx, y, z - rz + fz], [0, 1, 0], uv || [0, 0, 1, 1], k, forca); }
  geo(mat, geom, x, y, z, k, ry = 0, s = 1) {
    k = k.isColor ? k : cor(k); const g = this._(mat), o = g.p.length / 3;
    const e = geom.clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(s, s, s)));
    const p = e.attributes.position, n = e.attributes.normal, u = e.attributes.uv;
    for (let i = 0; i < p.count; i++) { g.p.push(p.getX(i), p.getY(i), p.getZ(i)); g.n.push(n.getX(i), n.getY(i), n.getZ(i)); g.u.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); g.c.push(k.r, k.g, k.b); g.a.push(1); }
    if (e.index) for (const i of e.index.array) g.i.push(o + i); else for (let i = 0; i < p.count; i++) g.i.push(o + i);
  }
  malha(mat, material, sombra = true, ordem = 0) {
    const tudo = new T.Group();
    for (const g of Object.values(this.m[mat] || {})) {
      const b = new T.BufferGeometry();
      b.setAttribute('position', new T.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(g.n, 3)); b.setAttribute('uv', new T.Float32BufferAttribute(g.u, 2));
      if (mat.startsWith('ao')) { const c4 = new Float32Array(g.a.length * 4); for (let i = 0; i < g.a.length; i++) { c4[i * 4] = c4[i * 4 + 1] = c4[i * 4 + 2] = 1; c4[i * 4 + 3] = g.a[i]; } b.setAttribute('color', new T.BufferAttribute(c4, 4)); } else b.setAttribute('color', new T.Float32BufferAttribute(g.c, 3));
      b.setIndex(g.i); const m = new T.Mesh(b, material); m.castShadow = sombra; m.receiveShadow = !mat.startsWith('ao'); m.matrixAutoUpdate = false; m.renderOrder = ordem; tudo.add(m);
    }
    return tudo;
  }
}
const BRANCO = cor('#ffffff');

// janelas dos prédios gerados: onde a pintura é azul vira vidro, com reflexo do céu e luz acesa aqui e ali
const VIDRACA = `
      float vidr;vec3 sj;{vec3 cc=diffuseColor.rgb;vidr=smoothstep(.05,.16,cc.b-cc.r*1.15);vec3 an=abs(vNm);vec2 jq=vec2(an.x>an.z?vMundo.z:vMundo.x,vMundo.y);vec2 jc=floor(jq/vec2(2.6,3.4));sj=fract(sin(vec3(dot(jc,vec2(12.9,78.2)),dot(jc,vec2(39.3,11.1)),dot(jc,vec2(73.1,52.2))))*43758.5);
      float brilho=smoothstep(.0,.05,fract((jq.x+jq.y*.55)*.36))*(1.-smoothstep(.16,.22,fract((jq.x+jq.y*.55)*.36)));diffuseColor.rgb=mix(cc,cc*mix(.62,1.25,sj.x)+brilho*.05,vidr);
      // blocos de pedra nas paredes: aparecem de perto e somem de longe
      vec2 b=vec2(jq.x/2.1,jq.y/1.05);b.x+=.5*mod(floor(b.y),2.);vec2 id=floor(b),f=fract(b),e=min(f,1.-f),w=fwidth(vec2(jq.x/2.1,jq.y/1.05));float j=1.-min(smoothstep(.002,.006+w.x*1.2,e.x),smoothstep(.004,.012+w.y*1.2,e.y)),longe=1.-smoothstep(.08,.30,max(w.x,w.y)),tom=fract(sin(dot(id,vec2(41.3,289.1)))*4375.5);
      vec3 rq=texture2D(ruido,jq*.42).rgb;diffuseColor.rgb*=1.-(1.-vidr)*step(an.y,.6)*(longe*(j*.30-(tom-.5)*.10)+(.5-rq.b)*.16*longe);}`;
// tijolinhos nítidos no prédio de tijolo, por cima da pintura do modelo
const TIJOLO = `
      {vec3 cc=diffuseColor.rgb,an=abs(vNm);vec2 jq=vec2(an.x>an.z?vMundo.z:vMundo.x,vMundo.y),b0=jq/vec2(.40,.135),b=b0;b.x+=.5*mod(floor(b.y),2.);vec2 id=floor(b),f=fract(b),e=min(f,1.-f),w=fwidth(b0);float verm=smoothstep(.45,.68,(cc.r-cc.b)/max(cc.r,.02))*step(an.y,.6),longe=1.-smoothstep(.16,.55,max(w.x,w.y)),j=1.-min(smoothstep(.02,.05+w.x,e.x),smoothstep(.05,.13+w.y,e.y)),tom=fract(sin(dot(id,vec2(41.3,289.1)))*4375.5);
      cc*=1.+verm*longe*(tom-.5)*.42;cc=mix(cc,cc*.55+vec3(.17,.115,.095),verm*longe*j*.85);vec3 rq=texture2D(ruido,jq*.42).rgb;diffuseColor.rgb=cc*(1.-(1.-verm)*(.5-rq.b)*.14*longe);}`;
// material com grão de pedra/pintura e escurecimento suave perto do chão
function encorpar(m, tx, { grao = .3, base = 1, alt = 2.4, vidro = false } = {}) {
  m.onBeforeCompile = s => {
    s.uniforms.ruido = { value: tx.ruido }; s.uniforms.aj = { value: new T.Vector3(grao, base, alt) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo,vNm;').replace('#include <project_vertex>', `#include <project_vertex>
      {vec4 pm=vec4(transformed,1.);vec3 nm=objectNormal;
      #ifdef USE_INSTANCING
        pm=instanceMatrix*pm;nm=mat3(instanceMatrix)*nm;
      #endif
      vMundo=(modelMatrix*pm).xyz;vNm=mat3(modelMatrix)*nm;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo,vNm;uniform sampler2D ruido;uniform vec3 aj;').replace('#include <color_fragment>', `#include <color_fragment>
      {vec3 an=abs(vNm);vec2 q=an.y>max(an.x,an.z)?vMundo.xz:an.x>an.z?vMundo.zy:vMundo.xy;vec3 r1=texture2D(ruido,q*.13).rgb,r2=texture2D(ruido,q*.021+.4).rgb;
      diffuseColor.rgb*=1.+aj.x*((r1.g-.5)*.9+(r1.b-.5)*.5+(r2.r-.5)*1.3);diffuseColor.rgb*=mix(aj.y,1.,smoothstep(.12,aj.z,vMundo.y));}${vidro === 'vidro' ? VIDRACA : vidro ? TIJOLO : ''}`);
    if (vidro === 'vidro') s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.10,vidr);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vidr*.42;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+vidr*.05*(vec3(sj.x,sj.y,sj.z)-.5));');
  };
  m.customProgramCacheKey = () => 'corpo' + vidro; return m;
}

// o que fica entre a câmera e a heroína desaparece em pontinhos (copas, postes, placas), para ela nunca sumir da tela
export const FOCO = { value: 5 };
const SOME = `{float vz=vViewPosition.z,rr=length(vViewPosition.xy)/max(vz,.01),aa=max(smoothstep(.13,.34,rr),smoothstep(foco-1.1,foco-.5,vz))*smoothstep(.35,1.5,vz);
  float rd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(aa<rd+.004)discard;}`;
export function some(m) {
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey?.() || ''; m.onBeforeCompile = (s, r) => { antes?.call(m, s, r); s.uniforms.foco = FOCO; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float foco;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + SOME); };
  const base = chave.length < 60 ? chave : 'padrao'; m.customProgramCacheKey = () => base + '|some'; return m;
}

// ---------- materiais (feitos aos poucos, para a tela de entrada não travar) ----------
const FAC = [
  { parede: '#c65a45', moldura: '#f3e9e2', vidro: '#4a6a92', tipo: 'tijolo' }, { parede: '#e2b48f', moldura: '#f6e3cf', vidro: '#2f78c4', tipo: 'liso' },
  { parede: '#8e4a4f', moldura: '#e6cdbb', vidro: '#466a99', tipo: 'tijolo' }, { parede: '#5fa0c9', moldura: '#dcebf4', vidro: '#2a74bd', tipo: 'vidro' },
  { parede: '#cdbfd6', moldura: '#f4edf6', vidro: '#3d73b8', tipo: 'faixa' }, { parede: '#d99a5b', moldura: '#fbe8c9', vidro: '#386fa8', tipo: 'tijolo' }];
export async function criarMateriais(tx, leve, tique = async () => { }) {
  const M = {}, padrao = o => new T.MeshStandardMaterial({ vertexColors: true, ...o });
  for (let i = 0; i < FAC.length; i++) { M['f' + i] = fachada(FAC[i], tx, leve, D); await tique(); }
  M.loja = vitrines(tx, leve, D); await tique(); M.placa = letreiros(leve); M.nome = placasDeRua(); await tique(); M.fig = figurinhas(tx, leve, D); await tique();
  const s = sombras(); Object.assign(M, { aoR: s.redonda, aoC: s.caixa, aoS: s.saia });
  M.asfalto = materialChao(tx, tx.asfalto, { env: .42, normal: .9, macro: .26, rua: true }); M.calcada = materialChao(tx, tx.calcada, { env: .5, normal: .8, macro: .22 }); M.granito = materialChao(tx, tx.granito, { env: .55, normal: .5, macro: .16, escala: .5 });
  M.grama = materialChao(tx, tx.grama, { env: .5, normal: 1, macro: .42 }); M.teto = materialChao(tx, tx.asfalto, { env: .5, normal: .8, macro: .4 });
  M.tinta = materialCamada(tx, tx.tinta, { env: .5 });
  M.liso = encorpar(padrao({ roughness: .8 }), tx, { grao: .26, base: .66, alt: 2.2 }); M.dupla = padrao({ roughness: .82, side: T.DoubleSide }); M.luz = new T.MeshBasicMaterial({ vertexColors: true });
  M.tronco = materialChao(tx, tx.casca, { env: .5, normal: 1.1, macro: .2 });
  M.folha = padrao({ map: folhagem(D, leve), alphaTest: .45, alphaToCoverage: true, side: T.DoubleSide, roughness: .78, envMapIntensity: .65 }); M.vento = { value: 0 };
  M.folha.onBeforeCompile = s2 => {                                 // balanço do vento e luz atravessando a folha
    s2.uniforms.vento = M.vento; s2.vertexShader = s2.vertexShader.replace('#include <common>', '#include <common>\nuniform float vento;').replace('#include <begin_vertex>', `#include <begin_vertex>
      {vec3 b=vec3(0.);
      #ifdef USE_INSTANCING
        b=instanceMatrix[3].xyz;
      #endif
      float f=vento*1.7+b.x*.31+b.z*.27;transformed.x+=(sin(f+position.y*1.9)+.5*sin(f*2.3+position.z*4.))*.035;transformed.z+=cos(f*.9+position.x*2.3)*.03;}`);
    s2.fragmentShader = s2.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal*=faceDirection;\n#endif');
  }; M.folha.customProgramCacheKey = () => 'folha';
  M.movel = some(encorpar(padrao({ roughness: .8 }), tx, { grao: .22, base: .8, alt: 1.2 })); some(M.tronco); some(M.folha);
  M.agua = padrao({ roughness: .06, metalness: .25, envMapIntensity: 1.3 }); M.agua.onBeforeCompile = s2 => {
    s2.uniforms.vento = M.vento; s2.uniforms.ruido = { value: tx.ruido }; s2.vertexShader = s2.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;').replace('#include <project_vertex>', '#include <project_vertex>\nvMundo=(modelMatrix*vec4(transformed,1.)).xyz;');
    s2.fragmentShader = s2.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;uniform sampler2D ruido;uniform float vento;').replace('#include <normal_fragment_maps>', `vec2 on=texture2D(ruido,vMundo.xz*.16+vento*.035).rg+texture2D(ruido,vMundo.xz*.21-vento*.028).gr-1.;normal=normalize(normal+(viewMatrix*vec4(on.x,0.,on.y,0.)).xyz*.42);`);
  }; M.agua.customProgramCacheKey = () => 'agua';
  return M;
}

// ---------- montagem ----------
export function criarCidade(cena, predios, kit, relevo, M, tx, leve, carros) {
  const L = new Lote(), caixas = [], pontos = { telhado: [] }, PI = Math.PI;
  const inst = { p1: [], p2: [], arvore: [], arbusto: [], poste: [], semaforo: [], hidrante: [], correio: [], lixeira: [], banco: [], parq: [] };
  const col = (x0, z0, x1, z1, top, sobe = true, tipo = '') => { const b = { x0, z0, x1, z1, top, sobe, tipo }; caixas.push(b); return b; };
  const mundo = (x0, z0, x1, z1, e) => [x0 / e, -z1 / e, x1 / e, -z0 / e];      // desenho preso ao mundo, não à peça
  const TOM = [['#fff', '#ffe9df', '#e9c9c0'], ['#fff', '#ffe6d8', '#f1e6da'], ['#fff', '#f0dada'], ['#fff', '#d8f0ea', '#e6def6'], ['#fff', '#efe7ff', '#ffeef0'], ['#fff', '#ffe5c8']];
  const PEDRA = ['#f1e4da', '#ecc9ab', '#e2cbbb', '#d3e2ee', '#ece2f0', '#f6dcb4'];
  const cil = (a, b, h, s = 12) => new T.CylinderGeometry(a, b, h, s);

  // sombra de contato: em volta de um retângulo (fora) ou por dentro dele (dentro)
  function saia(x0, z0, x1, z1, y, s, f, dentro = false) {
    const o = dentro ? -s : s, X0 = x0 - o, X1 = x1 + o, Z0 = z0 - o, Z1 = z1 + o, uv = [0, 1, 1, 1, 1, 0, 0, 0], q = (a, b, c, d) => dentro ? L.quad('aoS', b, a, d, c, [0, 1, 0], uv, BRANCO, f) : L.quad('aoS', a, b, c, d, [0, 1, 0], uv, BRANCO, f);
    q([X0, y, Z1], [X1, y, Z1], [x1, y, z1], [x0, y, z1]); q([X1, y, Z0], [X0, y, Z0], [x0, y, z0], [x1, y, z0]); q([X1, y, Z1], [X1, y, Z0], [x1, y, z0], [x1, y, z1]); q([X0, y, Z0], [X0, y, Z1], [x0, y, z1], [x0, y, z0]);
  }
  const mancha = (x, z, r, f = .8, y = .194) => L.deitado('aoR', x, y, z, r * 2, r * 2, 0, null, BRANCO, f), manchaC = (x, z, w, h, a, f = .8, y = .194) => L.deitado('aoC', x, y, z, w, h, a, null, BRANCO, f);
  const fig = (n, x, z, w, h, a = 0, y = .188, k = BRANCO) => L.deitado('fig', x, y, z, w, h, a, uvFig(FIG[n]), k);

  function predio(x0, z0, x1, z1, h, f, recuo) {
    const tom = cor(um(TOM[f])), ped = cor(PEDRA[f]), base = 4.4, A = 3.6, J = 3.4, tipo = FAC[f].tipo, vidro = tipo === 'vidro';
    const andares = Math.max(3, Math.round((h - base) / A)); h = base + andares * A;
    const du = Math.floor(R() * 4) / 2 + Math.floor(D() * 60), dv = Math.floor(R() * 4) / 2 + Math.floor(D() * 60);
    const uv = (w, y) => [du, dv, du + Math.max(1, Math.round(w / J)) / 2, dv + y / A / 2];
    const faixa = (a0, c0, a1, c1, y0, y1, s, k, dentro = 0) => { // anel em volta do prédio
      const e = dentro; L.caixa('liso', a0 - s, y0, c0 - s, a1 + s, y1, c0 + e, k, null, true, true); L.caixa('liso', a0 - s, y0, c1 - e, a1 + s, y1, c1 + s, k, null, true, true);
      L.caixa('liso', a0 - s, y0, c0 + e, a0 + e, y1, c1 - e, k, null, true, true); L.caixa('liso', a1 - e, y0, c0 + e, a1 + s, y1, c1 - e, k, null, true, true);
    };
    const corpo = (a0, c0, a1, c1, y0, y1) => {
      L.caixa('f' + f, a0, y0, c0, a1, y1, c1, tom, uv, false);
      L.chao('teto', a0, c0, a1, c1, y1, '#a9a3b4', mundo(a0, c0, a1, c1, 5)); saia(a0 + .4, c0 + .4, a1 - .4, c1 - .4, y1 + .012, .8, .75, true);
      const pil = .26, lp = .8;                                    // pilares
      const nx = Math.max(1, Math.round((a1 - a0) / J)), nz = Math.max(1, Math.round((c1 - c0) / J)), passo = vidro ? 1 : 2;
      const w = vidro ? .22 : lp;
      for (let i = 0; i <= nx; i += passo) { const x = a0 + (a1 - a0) * i / nx, l = (i === 0 || i >= nx) && !vidro ? 1.1 : w; for (const [z, s] of [[c0, -1], [c1, 1]]) L.caixa('liso', x - l / 2, y0, s < 0 ? z - pil : z, x + l / 2, y1 + .3, s < 0 ? z : z + pil, ped); }
      for (let i = 0; i <= nz; i += passo) { const z = c0 + (c1 - c0) * i / nz, l = (i === 0 || i >= nz) && !vidro ? 1.1 : w; for (const [x, s] of [[a0, -1], [a1, 1]]) L.caixa('liso', s < 0 ? x - pil : x, y0, z - l / 2, s < 0 ? x : x + pil, y1 + .3, z + l / 2, ped); }
      for (let y = y0 + A * 4; y < y1 - A * 2; y += A * 4) faixa(a0, c0, a1, c1, y - .22, y + .22, .34, ped);
      faixa(a0, c0, a1, c1, y1 - .55, y1 + .1, .42, ped); faixa(a0, c0, a1, c1, y1 + .1, y1 + .5, .3, ped, .4);
      if (!vidro && !leve) {                                         // dentinhos embaixo da cornija
        const e = cor(ped).multiplyScalar(.93), y = y1 - .95, t = y1 - .55, n1 = nx * 2, n2 = nz * 2;
        for (let i = 0; i < n1; i++) { const x = a0 + (a1 - a0) * (i + .5) / n1; L.caixa('liso', x - .16, y, c0 - .36, x + .16, t, c0, e, null, false, true); L.caixa('liso', x - .16, y, c1, x + .16, t, c1 + .36, e, null, false, true); }
        for (let i = 0; i < n2; i++) { const z = c0 + (c1 - c0) * (i + .5) / n2; L.caixa('liso', a0 - .36, y, z - .16, a0, t, z + .16, e, null, false, true); L.caixa('liso', a1, y, z - .16, a1 + .36, t, z + .16, e, null, false, true); }
      }
    };
    // térreo: cada loja com porta, vitrine, toldo e letreiro do mesmo assunto
    faixa(x0, z0, x1, z1, base - .5, base + .15, .45, ped); saia(x0 - .1, z0 - .1, x1 + .1, z1 + .1, .19, 1.5, .85);
    for (const [ax, sinal] of [['z', 1], ['z', -1], ['x', 1], ['x', -1]]) {
      const w = ax === 'z' ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(w / 8)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = w / n;
      const P = (l, y, s) => ax === 'z' ? [cx + l * sinal, y, (sinal > 0 ? z1 : z0) + s * sinal] : [(sinal > 0 ? x1 : x0) + s * sinal, y, cz - l * sinal];
      const nf = ax === 'z' ? [0, 0, sinal] : [sinal, 0, 0], incl = (a, b) => ax === 'z' ? [0, a, b * sinal] : [b * sinal, a, 0], bloco = (p, q, k, mat = 'liso') => L.caixa(mat, Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.max(p[2], q[2]), k, null, true, true);
      for (let i = 0; i < n; i++) {
        const t = -w / 2 + W * (i + .5), lw = W * .42; R(); const s = Math.floor(R() * 8), loja = LOJAS[s], k = cor(loja.placa), claro = cor('#fff3ea');
        const u0 = s / 8 + .0009, u1 = (s + 1) / 8 - .0009, porta = D() < .5;
        for (const [p, q, lin] of [[t - W / 2, t, porta], [t, t + W / 2, !porta]]) L.quad('loja', P(p, .18, 0), P(q, .18, 0), P(q, base, 0), P(p, base, 0), nf, [u0, lin ? .002 : .502, u1, lin ? .498 : .998], BRANCO);
        for (const p of i ? [t - W / 2] : [t - W / 2 + .3, t + (n - 1) * W + W / 2 - .3]) { bloco(P(p - .3, .18, -.05), P(p + .3, base - .5, .16), ped); bloco(P(p - .36, .18, -.05), P(p + .36, .82, .22), ped); bloco(P(p - .36, base - .95, -.05), P(p + .36, base - .5, .24), ped); }
        const NF = leve ? 6 : 8, nt = incl(.77, .64);               // toldo listrado com babado
        for (let j = 0; j < NF; j++) {
          const a = t - lw + lw * 2 * j / NF, b = t - lw + lw * 2 * (j + 1) / NF, kk = j % 2 ? claro : k; L.quad('dupla', P(a, 2.75, 1), P(b, 2.75, 1), P(b, 3.5, .1), P(a, 3.5, .1), nt, [0, 0, 1, 1], kk);
          const m = leve ? 2 : 4; for (let q = 0; q < m; q++) { const f0 = q / m, f1 = (q + 1) / m, d = v => 2.60 - .13 * Math.sin(v * PI) ** .6; L.quad('dupla', P(a + (b - a) * f0, d(f0), 1), P(a + (b - a) * f1, d(f1), 1), P(a + (b - a) * f1, 2.75, 1), P(a + (b - a) * f0, 2.75, 1), nf, [0, 0, 1, 1], kk); }
        }
        for (const l of [t - lw, t + lw]) L.quad('dupla', P(l, 2.75, 1), P(l, 2.75, .1), P(l, 3.5, .1), P(l, 3.5, .1), ax === 'z' ? [Math.sign(l - t) * sinal, 0, 0] : [0, 0, -Math.sign(l - t) * sinal], [0, 0, 1, 1], k);
        const u = s % 2 / 2, v = 1 - ((s >> 1) + 1) / 4; bloco(P(t - 1.88, 3.60, .40), P(t + 1.88, 4.56, .612), cor(loja.cor));
        L.quad('placa', P(t - 1.8, 3.66, .62), P(t + 1.8, 3.66, .62), P(t + 1.8, 4.5, .62), P(t - 1.8, 4.5, .62), nf, [u + .002, v + .004, u + .498, v + .246], BRANCO);
      }
    }
    if (recuo && h > 26) {
      const m = base + Math.round(andares * .62) * A, r = Math.min(x1 - x0, z1 - z0) * .16;
      corpo(x0, z0, x1, z1, base, m); corpo(x0 + r, z0 + r, x1 - r, z1 - r, m, h); saia(x0 + r, z0 + r, x1 - r, z1 - r, m + .014, 1.2, .8);
      const a = col(x0, z0, x1, z1, m), b = col(x0 + r, z0 + r, x1 - r, z1 - r, h); a.mureta = b.mureta = .5; a.loja = true; telhado(x0 + r, z0 + r, x1 - r, z1 - r, h, true); return b;
    }
    corpo(x0, z0, x1, z1, base, h); const b = col(x0, z0, x1, z1, h); b.mureta = .5; b.loja = true; telhado(x0, z0, x1, z1, h, h > 45); return b;
  }
  // caixa-d'água de tábuas
  function tonel(x, y, z, r, h, k) {
    const n = leve ? 14 : 24; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, q = cor(k).multiplyScalar(.78 + D() * .42), p = (t, yy) => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r]; L.quad('liso', p(b, y), p(a, y), p(a, y + h), p(b, y + h), [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], [0, 0, 1, 1], q); }
    for (let i = 0; i < 4; i++) L.geo('liso', cil(r + .04, r + .04, .09, n), x, y + h * (.12 + i * .25), z, '#3f3d4a');
  }
  function telhado(x0, z0, x1, z1, y, antena) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    pontos.telhado.push([cx, y, cz]);
    if (antena) { L.geo('liso', cil(.08, .3, 9, 6), cx + w * .24, y + 4.5, cz + d * .24, '#c9cbd6'); for (const q of [3, 5, 7]) L.caixa('liso', cx + w * .24 - (8 - q) * .16, y + q, cz + d * .24 - .04, cx + w * .24 + (8 - q) * .16, y + q + .08, cz + d * .24 + .04, '#c9cbd6'); L.geo('luz', new T.SphereGeometry(.28, 8, 6), cx + w * .24, y + 9.1, cz + d * .24, '#ff3355'); mancha(cx + w * .24, cz + d * .24, .9, .8, y + .02); }
    else { const x = cx - w * .24, z = cz + d * .22; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.geo('liso', cil(.09, .09, 1.7, 6), x + a, y + .85, z + b, '#4b4a5a'); for (const s of [-1, 1]) { L.caixa('liso', x - 1.1, y + .8, z + s - .05, x + 1.1, y + .9, z + s + .05, '#4b4a5a'); L.caixa('liso', x + s - .05, y + .8, z - 1.1, x + s + .05, y + .9, z + 1.1, '#4b4a5a'); }
      L.caixa('liso', x - 1.6, y + 1.55, z - 1.6, x + 1.6, y + 1.67, z + 1.6, '#5f5148', null, true, true); tonel(x, y + 1.67, z, 1.5, 2.5, '#8f6a55'); L.geo('liso', new T.ConeGeometry(1.8, 1.1, leve ? 14 : 24), x, y + 4.72, z, '#5b6479'); L.geo('liso', new T.SphereGeometry(.14, 8, 6), x, y + 5.3, z, '#5b6479'); mancha(x, z, 2.3, .7, y + .02); col(x - 1.4, z - 1.4, x + 1.4, z + 1.4, y + 4.1, false).piso = y; }
    const ax = cx + w * .2, az = cz - d * .24; L.caixa('liso', ax - 1.1, y + .1, az - .9, ax + 1.1, y + 1.2, az + .9, '#c6cad6'); L.caixa('liso', ax - 1, y, az - .8, ax + 1, y + .1, az + .8, '#55535f'); L.geo('liso', cil(.64, .64, .08, 16), ax, y + 1.22, az, '#8d92a2'); L.geo('liso', cil(.54, .54, .1, 16), ax, y + 1.23, az, '#2e2f3a'); for (const g of [0, 1.05, 2.1]) L.geo('liso', new T.BoxGeometry(1.06, .03, .12), ax, y + 1.29, az, '#8d92a2', g);
    if (!leve) for (let i = 0; i < 5; i++) { L.caixa('liso', ax - .95, y + .28 + i * .16, az + .9, ax + .95, y + .34 + i * .16, az + .93, '#7d8292'); L.caixa('liso', ax + 1.1, y + .28 + i * .16, az - .75, ax + 1.13, y + .34 + i * .16, az + .75, '#7d8292'); }
    manchaC(ax, az, 3.3, 2.9, 0, .8, y + .02); col(ax - 1.1, az - .9, ax + 1.1, az + .9, y + 1.2, false).piso = y;
    for (const [a, b] of [[-.34, -.33], [.36, .1]]) { L.geo('liso', cil(.13, .13, .8, 8), cx + w * a, y + .4, cz + d * b, '#a3a7b5'); L.geo('liso', new T.ConeGeometry(.26, .2, 8), cx + w * a, y + .92, cz + d * b, '#8a8f9e'); mancha(cx + w * a, cz + d * b, .5, .8, y + .02); }
  }
  // prédios gerados pelo César: caixas medidas no modelo + mapa de relevo para pisar e escalar no lugar certo
  const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const REL = Object.fromEntries(['p1', 'p2'].map(k => [k, { H: relevo[k].H, topo: bytes(relevo[k].topo), faces: bytes(relevo[k].faces) }]));
  const gira = (a, b, n) => { for (let i = 0; i < (n + 4) % 4; i++) [a, b] = [b, -a]; return [a, b]; };
  function gerado(tipo, x, z, h, giro) {
    const m = REL[tipo], s = h / m.H, y0 = tipo === 'p1' ? .18 - .02 * h : .18;   // o arranha-céu tem um pedestal: fica enterrado
    inst[tipo].push({ x, z, y: y0, s, r: giro * PI / 2 });
    const g = { m, x, z, s, h, y0, giro,
      piso(px, pz) { const [a, b] = gira((px - x) / s, (pz - z) / s, -giro), i = Math.floor((a + .26) / .52 * 64), j = Math.floor((b + .26) / .52 * 64); return i < 0 || j < 0 || i > 63 || j > 63 ? -9 : y0 + m.topo[j * 64 + i] / 255 * h; },
      // distância do centro até a parede, na face de normal (nx,nz), na altura y e no ponto t ao longo da face
      parede(px, py, pz, nx, nz) { const [a, b] = gira((px - x) / s, (pz - z) / s, -giro), [na, nb] = gira(nx, nz, -giro).map(Math.round); const f = na > 0 ? 0 : na < 0 ? 1 : nb > 0 ? 2 : 3, t = na ? b : a;
        const c = T.MathUtils.clamp(Math.floor((t + .26) / .52 * 64), 0, 63), r = T.MathUtils.clamp(Math.floor((py - y0) / h * 128), 0, 127); return m.faces[(f * 128 + r) * 64 + c] / 255 * .26 * s; } };
    const cx2 = (a0, b0, a1, b1, t, sobe = true) => { const p = gira(a0, b0, giro), q = gira(a1, b1, giro); const c = col(x + Math.min(p[0], q[0]) * s, z + Math.min(p[1], q[1]) * s, x + Math.max(p[0], q[0]) * s, z + Math.max(p[1], q[1]) * s, y0 + t * h, sobe); c.g = g; return c; };
    if (tipo === 'p1') {
      for (const [w, d, t] of [[.17, .165, .137], [.16, .151, .69], [.1385, .129, .872], [.107, .099, .998]]) cx2(-w, -d, w, d, t);
      const b = caixas[caixas.length - 4]; saia(b.x0, b.z0, b.x1, b.z1, .192, 1.7, .72); L.chao('aoS', b.x0, b.z0, b.x1, b.z1, .192, BRANCO, [0, 0, 1, 0], .72);
      L.caixa('liso', x - (giro % 2 ? .085 : .1) * s, y0 + .975 * h, z - (giro % 2 ? .1 : .085) * s, x + (giro % 2 ? .085 : .1) * s, y0 + .998 * h, z + (giro % 2 ? .1 : .085) * s, '#5a5868');
      caixas[caixas.length - 1].teto = y0 + .998 * h; pontos.telhado.push([x, y0 + .998 * h, z]);
    } else {
      const c = cx2(-.172, -.2, .199, .222, .868); c.teto = y0 + .866 * h; saia(c.x0, c.z0, c.x1, c.z1, .192, 1.5, .72); L.chao('aoS', c.x0, c.z0, c.x1, c.z1, .192, BRANCO, [0, 0, 1, 0], .72);
      const p = gira(-.16, -.19, giro), q = gira(.185, .21, giro), T0 = [x + Math.min(p[0], q[0]) * s, z + Math.min(p[1], q[1]) * s, x + Math.max(p[0], q[0]) * s, z + Math.max(p[1], q[1]) * s]; L.caixa('liso', T0[0], y0 + .85 * h, T0[1], T0[2], y0 + .862 * h, T0[3], '#4d5468'); L.chao('teto', ...T0, y0 + .8625 * h, '#8f8fa6', mundo(...T0, 5));
      const t = cx2(.045, -.085, .15, .03, .985, false); t.piso = y0 + .86 * h; const u = gira(-.07, .08, giro); pontos.telhado.push([x + u[0] * s, y0 + .866 * h, z + u[1] * s]);
    }
  }

  // ---------- quarteirões: calçada de placas, cantos arredondados e meio-fio de granito ----------
  const SEG = leve ? 4 : 8, contorno = (X, Z, d) => { const l = [], r = QUINA - d, m = MEIO - QUINA; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => { for (let i = 0; i <= SEG; i++) { const a = (q + i / SEG) * PI / 2; l.push([X + sx * m + Math.cos(a) * r, Z + sz * m + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } }); return l; };
  function quarteirao(X, Z) {
    const k = cor(dum(['#ffffff', '#f6efe9', '#eceaf2', '#fbf4ec'])), pf = [[0, 0], [0, .135], [.05, .192], [.32, .192], [.32, .17]], aneis = pf.map(([d]) => contorno(X, Z, d)), n = aneis[0].length;
    const uv = (x, z) => [(x - X + MEIO) / 5.5, -(z - Z + MEIO) / 5.5];
    { const g = L._('calcada'), o = g.p.length / 3, P = [[X, Z], ...aneis[3]]; for (const [x, z] of P) { g.p.push(x, .18, z); g.n.push(0, 1, 0); g.u.push(...uv(x, z)); g.c.push(k.r, k.g, k.b); g.a.push(1); } for (let i = 0; i < n; i++) g.i.push(o, o + 1 + (i + 1) % n, o + 1 + i); }
    let u = 0; for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, du = Math.hypot(aneis[0][j][0] - aneis[0][i][0], aneis[0][j][1] - aneis[0][i][1]) / 2.75; let v = 0;
      for (let q = 0; q < 4; q++) {
        const [d0, y0] = pf[q], [d1, y1] = pf[q + 1], dv = Math.hypot(d1 - d0, y1 - y0) / 2.75, h = [0, .7, 1, 0][q], s = [1, .7, 0, -1][q], g = L._('granito'), o = g.p.length / 3;
        for (const [r, m2, y, uu, vv] of [[q, i, y0, u, v], [q, j, y0, u + du, v], [q + 1, j, y1, u + du, v + dv], [q + 1, i, y1, u, v + dv]]) { const p = aneis[r][m2]; g.p.push(p[0], y, p[1]); g.n.push(p[2] * s, h, p[3] * s); g.u.push(uu, vv); g.c.push(1, 1, 1); g.a.push(1); }
        g.i.push(o, o + 2, o + 1, o, o + 3, o + 2); v += dv;
      }
      u += du;
    }
  }

  const praca = [3, 2];                                          // quarteirão do parque
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const X = centro(i), Z = centro(j); L.ped = (i >> 1) * 4 + (j >> 1); quarteirao(X, Z);
    // mobiliário da calçada
    const par = i === praca[0] && j === praca[1];
    for (const s of [-1, 1]) for (let t = -14; t <= 14; t += 9.4) { if (R() < .8) inst.arvore.push({ x: X + t + entre(-.6, .6), z: Z + s * (MEIO - 1.4), s: entre(.8, 1.15), r: R() * 6 }); if (R() < .8) inst.arvore.push({ x: X + s * (MEIO - 1.4), z: Z + t + entre(-.6, .6), s: entre(.8, 1.15), r: R() * 6 }); }
    for (const [a, b] of [[-1, -1], [1, 1]]) { inst.poste.push({ x: X + a * (MEIO - 1), z: Z + b * (MEIO - 5.6), r: a > 0 ? 0 : PI, s: 5 }, { x: X - a * (MEIO - 1), z: Z + b * 4.6, r: a > 0 ? PI : 0, s: 5 }, { x: X + a * 4.6, z: Z + b * (MEIO - 1), r: b > 0 ? -PI / 2 : PI / 2, s: 5 }); }
    inst.hidrante.push({ x: X - MEIO + .9, z: Z + entre(-8, -5), r: -PI / 2, s: .95 }, { x: X + entre(6, 9), z: Z + MEIO - .9, r: 0, s: .95 }); inst.correio.push({ x: X + MEIO - 1.1, z: Z + 15.3, r: PI / 2, s: 1.45 }, { x: X - 15.3, z: Z - MEIO + 1.1, r: PI, s: 1.45 }); inst.lixeira.push({ x: X + 15.6, z: Z - MEIO + 1.1, r: R() * 6, s: 1.02 }, { x: X - 15.6, z: Z + MEIO - 1.1, r: R() * 6, s: 1.02 }); if (!par) for (const s of [-1, 1]) if (R() < .6) inst.banco.push({ x: X + s * (MEIO - 1.3), z: Z + s * entre(9, 11), r: s > 0 ? -PI / 2 : PI / 2, s: 1.02 });
    for (const [a, b, r] of [[1, 0, PI / 2], [-1, 0, -PI / 2], [0, 1, 0], [0, -1, PI]]) for (const t of [-1, 1]) {   // rampas de acessibilidade na chegada das faixas
      const w = t * (MEIO - 3.6), l = MEIO - .84; for (const e of [-.92, 0, .92]) fig('rampa', a ? X + a * l : X + w + e, a ? Z + w + e : Z + b * l, .92, .92, r, .186);
    }
    for (const s of [-1, 1]) for (const e of [-9.3, .1, 9.5]) { inst.parq.push({ x: X + s * (MEIO - .62), z: Z + e, r: s > 0 ? PI / 2 : -PI / 2 }, { x: X + e, z: Z + s * (MEIO - .62), r: s > 0 ? 0 : PI }); }
    if (par) { parque(X, Z); continue; }
    if (D() < .5) { const s = dum([-1, 1]), n = dum(['amarelinha', 'giz', 'gizTeia', 'amarelinha']), q = D() < .5, t = dentre(-6, 6), l = 18.9, g = n === 'amarelinha' ? 3.4 : 1.9; fig(n, q ? X + s * l : X + t, q ? Z + t : Z + s * l, g, g, n === 'amarelinha' ? (q ? 0 : PI / 2) : q ? s * PI / 2 : s > 0 ? 0 : PI, .187); }
    for (let q = 0; q < 5; q++) { const s = dum([-1, 1]), t = dentre(-17, 17), l = dentre(18, 20.8), v = D() < .5, g = dentre(1.2, 2.2); fig(dum(['rachaA', 'rachaB', 'folhasA', 'folhasB', 'folhasA']), v ? X + s * l : X + t, v ? Z + t : Z + s * l, g, g, D() * 6.3, .1865); }
    const v = R(), borda = i === 0 || j === 0 || i === N - 1 || j === N - 1;
    const lote = (a0, c0, a1, c1, h) => { const f = Math.floor(R() * 6); return predio(X + a0, Z + c0, X + a1, Z + c1, h, f, R() < .55); };
    const alt = () => borda ? entre(16, 34) : entre(20, 50);
    if ((i + j) % 3 === 0) { gerado('p1', X, Z, entre(66, 84), 0); for (const [a, b] of [[-15.6, -7], [15.6, 7], [-15.6, 7], [15.6, -7]]) inst.banco.push({ x: X + a, z: Z + b, r: a < 0 ? -PI / 2 : PI / 2 }); }
    else if (v < .42) { const q = [[-9.4, -9.4], [9.4, -9.4], [-9.4, 9.4], [9.4, 9.4]]; const tj = Math.floor(R() * 2); q.forEach(([a, b], k) => { if (k % 2 === tj) gerado('p2', X + a - (a > 0 ? .4 : -.4), Z + b, entre(29, 34), b > 0 ? 0 : 2); else if (R() < .45) gerado('p1', X + a, Z + b, entre(40, 46), 0); else lote(a - 8, b - 8, a + 8, b + 8, alt()); }); }
    else if (v < .72) { lote(-17.4, -17.4, 17.4, -2.2, alt()); if (R() < .5) lote(-17.4, 2.2, 17.4, 17.4, alt() * .8); else { gerado('p2', X - 9.4, Z + 9.4, 33, 0); lote(1.8, 2.2, 17.4, 17.4, alt()); } }
    else { lote(-17.4, -17.4, -2, 17.4, alt()); lote(2, -17.4, 17.4, 17.4, alt() + 8); }
  }
  function parque(X, Z) {
    const y = .19, g = 17.5; L.chao('grama', X - g, Z - g, X + g, Z + g, y, '#ffffff', mundo(X - g, Z - g, X + g, Z + g, 4));
    const areia = cor('#f0dcc0'), px = [X - g, Z - 1.6, X + g, Z + 1.6], pz = [X - 1.6, Z - g, X + 1.6, Z + g]; L.chao('calcada', ...px, y + .008, areia, mundo(...px, 3.6)); L.chao('calcada', ...pz, y + .010, areia, mundo(...pz, 3.6)); L.geo('calcada', plano2(8.2, 48, 3.6), X, y + .012, Z, areia);
    for (const s of [-1, 1]) for (const q of [-1, 1]) {            // bordas de pedra dos gramados
      const a0 = X + s * 8.1, a1 = X + s * g, z = Z + q * 1.66, c0 = Z + s * 8.1, c1 = Z + s * g, x = X + q * 1.66; L.caixa('granito', Math.min(a0, a1), y, z - .09, Math.max(a0, a1), y + .11, z + .09, '#fff6ee', (w, h) => [0, 0, w / 2.75, h / 2.75]); L.caixa('granito', x - .09, y, Math.min(c0, c1), x + .09, y + .11, Math.max(c0, c1), '#fff6ee', (w, h) => [0, 0, w / 2.75, h / 2.75]);
    }
    const perfil = (...p) => new T.LatheGeometry(p.map(q => new T.Vector2(...q)), leve ? 32 : 56), pedra = '#f3e8e6';
    L.geo('liso', perfil([6.75, 0], [6.75, .1], [6.5, .16], [6.42, .34], [6.62, .42], [6.68, .52], [6.58, .60], [6.14, .60], [6.06, .50], [6.02, .2]), X, y - .01, Z, pedra); L.geo('agua', new T.CircleGeometry(6.1, 40).rotateX(-PI / 2), X, .60, Z, '#5fb4d6');
    L.geo('liso', perfil([.0, 0], [1.25, 0], [1.3, .12], [.82, .24], [.5, .55], [.40, 1.0], [.56, 1.22], [.9, 1.4], [2.0, 1.72], [2.34, 1.92], [2.36, 2.04], [2.22, 2.08], [1.96, 1.96], [0, 1.9]), X, .50, Z, pedra); L.geo('agua', new T.CircleGeometry(2.1, 28).rotateX(-PI / 2), X, 2.52, Z, '#8fd2ea');
    L.geo('liso', perfil([0, 0], [.42, 0], [.3, .2], [.18, .55], [.34, .72], [.8, .9], [.92, 1.02], [.84, 1.05], [0, .96]), X, 2.44, Z, pedra); L.geo('agua', new T.CircleGeometry(.84, 20).rotateX(-PI / 2), X, 3.45, Z, '#a6def2'); mancha(X, Z, 8.4, .75, y + .016);
    col(X - 4.9, Z - 4.9, X + 4.9, Z + 4.9, .56, false);
    for (let i = 0; i < 26; i++) { const a = entre(4, 16) * (R() < .5 ? -1 : 1), b = entre(4, 16) * (R() < .5 ? -1 : 1); if (Math.hypot(a, b) > 8.5 && Math.min(Math.abs(a), Math.abs(b)) > 3) { inst.arvore.push({ x: X + a, z: Z + b, s: entre(1, 1.55), r: R() * 6, par: true }); mancha(X + a, Z + b, 1.1, .7, y + .012); if (D() < .8) fig(dum(['folhasA', 'folhasB']), X + a + dentre(-1, 1), Z + b + dentre(-1, 1), 2.6, 2.6, D() * 6, y + .008); } }
    for (const [a, b, r] of [[8, 2.4, 0], [-8, -2.4, PI], [2.4, -9, PI / 2], [-2.4, 9, -PI / 2]]) inst.banco.push({ x: X + a, z: Z + b, r });
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { inst.arbusto.push({ x: X + a * 16.3, y: y, z: Z + b * 16.3, s: 1.5, r: a }); for (let q = 1; q < 7; q++) { inst.arbusto.push({ x: X + a * (16.3 - q * 2.05), y, z: Z + b * 16.75, s: dentre(.8, 1.05), r: q + a }, { x: X + a * 16.75, y, z: Z + b * (16.3 - q * 2.05), s: dentre(.8, 1.05), r: q * 2 + b }); } inst.arbusto.push({ x: X + a * 2.6, y, z: Z + b * 8.2, s: .8, r: b }, { x: X + a * 8.2, y, z: Z + b * 2.6, s: .8, r: a }); }
  }
  function plano2(r, n, e) { const g = new T.CircleGeometry(r, n).rotateX(-PI / 2), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / e, -p.getZ(i) / e); return g; }

  // ---------- ruas: asfalto, pintura gasta, bueiros, remendos ----------
  R.por(133577697); L.ped = 0;
  const E = N * PASSO / 2 + RUA / 2, BR = cor('#f1edf4'), AM = cor('#f4ae2c'); L.chao('asfalto', -E, -E, E, E, 0, '#ffffff', mundo(-E, -E, E, E, 5));
  for (let k = 0; k <= N; k++) { const c = rua(k);
    for (let i = 0; i < N; i++) { const m = centro(i);
      for (const ez of [true, false]) {                              // ez: rua no sentido z; t = ao longo, l = de lado
        L.ped = ez ? (Math.min(k, N - 1) >> 1) * 4 + (i >> 1) : (i >> 1) * 4 + (Math.min(k, N - 1) >> 1);
        const risca = (t0, l0, t1, l1, kk, y = .006) => { const q = ez ? [c + l0, m + t0, c + l1, m + t1] : [m + t0, c + l0, m + t1, c + l1]; L.chao('tinta', ...q, y, kk, mundo(...q, 3)); };
        const poe = (n, t, l, w, h, a = 0, y = .010) => fig(n, ez ? c + l : m + t, ez ? m + t : c + l, w, h, ez ? a : a + PI / 2, y);
        for (const s of [-1, 1]) {
          risca(-15.2, s * .22 - .065, 15.2, s * .22 + .065, AM); const fora = k === 0 && s < 0 || k === N && s > 0;
          if (!fora) { risca(-14, s * 5.52 - .05, 14, s * 5.52 + .05, BR); for (let t = -14; t <= 14.1; t += 5.6) risca(t - .05, Math.min(s * 5.52, s * 6.5), t + .05, Math.max(s * 5.52, s * 6.5), BR, .007); }
          for (let a = -7.2; a <= 7.3; a += 1.2) risca(s * (MEIO - 3.6) - 1.4, a - .32, s * (MEIO - 3.6) + 1.4, a + .32, BR);
          const lado = ez ? -s : s; risca(s * (MEIO - 6.2) - .2, lado > 0 ? .5 : -5.45, s * (MEIO - 6.2) + .2, lado > 0 ? 5.45 : -.5, BR);
          if (D() < .75) poe(D() < .72 ? 'seta' : 'seta2', s * 11.2, lado * 3.1, 1.5, 3.4, s > 0 ? 0 : PI);
          if (D() < .8) poe('grade', s * 13.2, dum([-1, 1]) * 7.66, 1.05, 1.05, PI / 2);
          if (D() < .75) poe(D() < .5 ? 'bueiroA' : 'bueiroB', dentre(-13, 13), lado * dum([1.7, 3.1, 4.3]), 1.0, 1.0, D() * 6.3, .011);
          if (D() < .55) poe('remendo', dentre(-12, 12), lado * dentre(1.6, 4.2), dentre(1.6, 2.6), dentre(2.2, 4.2), D() < .5 ? 0 : PI, .008);
          for (let q = 0; q < 2; q++) poe(dum(['rachaA', 'rachaB']), dentre(-14, 14), dentre(-6, 6), dentre(2, 3.6), dentre(2, 3.6), D() * 6.3, .009);
          poe('oleo', dentre(-11, 11), s * dentre(6.2, 6.9), 2, 2.4, D() * 6.3, .009); poe('oleo', s * 14.2, lado * 3.1, 2, 3, D() * 6.3, .009); if (D() < .6) poe(dum(['folhasA', 'folhasB']), dentre(-13, 13), s * 7.35, 1.7, 1.1, 0, .010);
        }
      }
    }
    for (let i = 0; i <= N; i++) { const d = rua(i); L.ped = (Math.min(k, N - 1) >> 1) * 4 + (Math.min(i, N - 1) >> 1);
      if (D() < .8) fig(D() < .6 ? 'bueiroA' : 'bueiroB', c + dentre(-3, 3), d + dentre(-3, 3), 1.05, 1.05, D() * 6.3, .011); fig(dum(['rachaA', 'rachaB']), c + dentre(-5, 5), d + dentre(-5, 5), 4, 4, D() * 6.3, .009);
      for (const [v, s] of [[i < N && k < N, 1], [i > 0 && k > 0, -1]]) if (v) {
        const x = c + s * (RUA / 2 + 1.3), z = d + s * (RUA / 2 + 1.3); inst.semaforo.push({ x, z, r: s > 0 ? 0 : PI });
        const placa = (n, ex, y) => { const u = n % 2 / 2, vv = 1 - ((n >> 1) + 1) / 8, uv = [u + .002, vv + .002, u + .498, vv + .123], w = 1.75, h = .42, e = .03; for (const f of [1, -1]) { const p = (l, yy) => ex ? [x + l * f, y + yy, z + e * f] : [x + e * f, y + yy, z - l * f], o = s * .98 * f * (ex ? -1 : 1); L.quad('nome', p(o - w / 2, 0), p(o + w / 2, 0), p(o + w / 2, h), p(o - w / 2, h), ex ? [0, 0, f] : [f, 0, 0], uv, BRANCO); } };
        placa(8 + i, true, 3.42); placa(k, false, 2.94);              // nome das duas ruas da esquina
      }
    }
  }
  // cais e mureta
  L.ped = 0;
  L.caixa('liso', -E - 4, -3, -E - 4, E + 4, -.02, E + 4, '#a39aa8'); L.chao('calcada', -E - 4, -E - 4, E + 4, -E, -.012, '#e6dfe6', mundo(-E - 4, -E - 4, E + 4, -E, 5.5)); L.chao('calcada', -E - 4, E, E + 4, E + 4, -.012, '#e6dfe6', mundo(-E - 4, E, E + 4, E + 4, 5.5)); L.chao('calcada', -E - 4, -E, -E, E, -.012, '#e6dfe6', mundo(-E - 4, -E, -E, E, 5.5)); L.chao('calcada', E, -E, E + 4, E, -.012, '#e6dfe6', mundo(E, -E, E + 4, E, 5.5));
  for (const s of [-1, 1]) for (const ez of [true, false]) { const c = s * (E + 3.4), m = (y0, y1, g, kk) => ez ? L.caixa('granito', -E - 4, y0, c - g, E + 4, y1, c + g, kk, (w, h) => [0, 0, w / 2.75, h / 2.75]) : L.caixa('granito', c - g, y0, -E - 4, c + g, y1, E + 4, kk, (w, h) => [0, 0, w / 2.75, h / 2.75]); m(0, .84, .26, '#e9dfe4'); m(.84, 1, .36, '#fff6f2'); }

  // ---------- sombras de contato dos objetos fixos ----------
  const ped = e => (Math.min(N - 1, Math.max(0, Math.floor((e.x + N * PASSO / 2) / PASSO))) >> 1) * 4 + (Math.min(N - 1, Math.max(0, Math.floor((e.z + N * PASSO / 2) / PASSO))) >> 1);
  for (const [k, r, f] of [['poste', .62, .85], ['hidrante', .55, .85], ['lixeira', .72, .9], ['semaforo', .6, .85], ['parq', .3, .7]]) for (const e of inst[k]) { L.ped = ped(e); mancha(e.x, e.z, r, f); }
  for (const e of inst.correio) { L.ped = ped(e); manchaC(e.x, e.z, 1.35, 1.2, e.r, .85); } for (const e of inst.banco) { L.ped = ped(e); manchaC(e.x, e.z, 2.1, 1.05, e.r, .75, .214); }
  for (const e of inst.arvore) if (!e.par) { L.ped = ped(e); fig('canteiro', e.x, e.z, 1.5, 1.5, 0, .1875); mancha(e.x, e.z, .55, .6, .196); if (D() < .55) fig(dum(['folhasA', 'folhasA', 'folhasB']), e.x + dentre(-1, 1), e.z + dentre(-1, 1), dentre(1.8, 2.8), dentre(1.8, 2.8), D() * 6.3, .189); }
  for (const e of inst.arbusto) { L.ped = ped(e); mancha(e.x, e.z, 1.15 * e.s, .8, .206); }

  R.por(1101426462);
  const g = new T.Group(); cena.add(g);

  // mar e prédios ao longe
  const mar = new T.Mesh(new T.PlaneGeometry(4000, 4000).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: 0x4f86b8, roughness: .22, metalness: .45 })); mar.position.y = -2.4; g.add(mar);
  const jan = tex(tela(128, 256, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 256); for (let y = 0; y < 20; y++) for (let x = 0; x < 9; x++) { g.fillStyle = R() < .2 ? '#fff1c9' : `rgba(92,112,170,${.35 + R() * .3})`; g.fillRect(6 + x * 13.4, 8 + y * 12.3, 8.6, 7.4); } }));
  const o = new T.Object3D(), nl = 210, longe = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), new T.MeshLambertMaterial({ map: jan, color: 0xd8d0dc, emissive: 0xb58fae, emissiveMap: jan, emissiveIntensity: .16 }), nl);
  for (let i = 0; i < nl; i++) { const a = i / nl * PI * 2 + entre(-.02, .02), d = entre(350, 560); o.position.set(Math.cos(a) * d, -3, Math.sin(a) * d); o.rotation.y = R() < .5 ? 0 : PI / 2; o.scale.set(entre(18, 34), entre(34, 105) * (R() < .14 ? 1.7 : 1), entre(18, 34)); o.updateMatrix(); longe.setMatrixAt(i, o.matrix); longe.setColorAt(i, cor(um(['#c9a8c4', '#e0b3b0', '#a9aede', '#eec3ae', '#b8c4e6']))); }
  g.add(longe);

  // ---------- objetos repetidos ----------
  const pint = (geom, c) => { geom = geom.index ? geom.toNonIndexed() : geom; const k = cor(c), n = geom.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); geom.setAttribute('color', new T.BufferAttribute(a, 3)); geom.deleteAttribute('uv'); return geom; };
  const cx = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), J = (...a) => mergeGeometries(a);
  const pedaco = e => Math.floor((e.x + E) / 109) * 4 + Math.floor((e.z + E) / 109);
  const mat4 = e => { o.position.set(e.x, e.y ?? .18, e.z); o.rotation.set(0, e.r || 0, 0); o.scale.setScalar(e.s || 1); o.updateMatrix(); return o.matrix; };
  const repetir = (lista, geom, mat, sombra = true) => {
    const tudo = new T.Group(), porPed = {}; lista.forEach(e => (porPed[pedaco(e)] ??= []).push(e));
    for (const l of Object.values(porPed)) { const m = new T.InstancedMesh(geom, mat, l.length); l.forEach((e, i) => m.setMatrixAt(i, mat4(e))); m.castShadow = sombra; m.receiveShadow = true; m.computeBoundingSphere(); tudo.add(m); }
    g.add(tudo); return tudo; };
  const dins = [];                                                // cada lista tem camadas por distância: perto (detalhado) e longe (leve)
  function dinamico(lista, camadas, corDe) {
    camadas = camadas.filter(c => c.geom); if (!lista.length) return; const mats = lista.map(e => mat4(e).clone()), cores = corDe ? lista.map(corDe) : null;
    const raio = lista.raio || 4; dins.push({ lista, mats, cores, raio, ms: camadas.map(({ geom, mat, de = 0, ate, sombra = true, pinta = true, recebe = true, ordem = 0 }) => { const m = new T.InstancedMesh(geom, mat, lista.length); m.castShadow = sombra; m.receiveShadow = recebe; m.frustumCulled = false; m.renderOrder = ordem; if (cores && pinta) cores.forEach((k, i) => m.setColorAt(i, k)); m.count = 0; g.add(m); return { m, d0: de * de, d1: ate * ate, cor: cores && pinta, corta: !sombra }; }) });
  }
  // árvore: tronco com galhos, miolo escuro e folhas de verdade em volta
  const GOMOS = [[0, 3.5, 0, 1.35], [.8, 3.0, .35, .95], [-.75, 3.1, -.3, 1], [.1, 3.05, -.85, .85], [-.1, 4.35, .25, .9], [-.2, 2.9, .9, .8]];
  const verdes = [cor('#3c7a34'), cor('#6fae48'), cor('#b4dc72')], tomFolha = (y, ny, j, k) => { const t = T.MathUtils.clamp((y - 2.1) / 3.1 * .62 + (ny + 1) * .19 + j, 0, 1); return t < .5 ? k.copy(verdes[0]).lerp(verdes[1], t * 2) : k.copy(verdes[1]).lerp(verdes[2], t * 2 - 1); };
  const copa = (det, escuro, enc) => { const p = [], k3 = new T.Color();
    for (const [x, y, z, r] of GOMOS) { let s = new T.IcosahedronGeometry(r * enc, det); s.deleteAttribute('uv'); s.deleteAttribute('normal'); s = mergeVertices(s); const a = s.attributes.position; for (let i = 0; i < a.count; i++) { const v = new T.Vector3().fromBufferAttribute(a, i), k = 1 + .08 * Math.sin(v.x * 6 + v.y * 5) * Math.cos(v.z * 6); a.setXYZ(i, v.x * k, v.y * k, v.z * k); } s.computeVertexNormals(); s.translate(x, y, z); const q = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { tomFolha(a.getY(i), s.attributes.normal.getY(i), 0, k3).multiplyScalar(escuro); q.set([k3.r, k3.g, k3.b], i * 3); } s.setAttribute('color', new T.BufferAttribute(q, 3)); p.push(s.toNonIndexed()); }
    return mergeVertices(J(...p)); };
  // cartões com folhas espalhados por cima dos gomos, com a luz do formato arredondado
  const cartoes = (gomos, porGomo, tam, centroY, semDentro = true) => {
    const p = [], n = [], u = [], c = [], ix = [], k3 = new T.Color(), v = new T.Vector3(), nn = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion();
    for (const [x, y, z, r] of gomos) for (let i = 0, m = Math.round(porGomo * r * r); i < m; i++) {
      const h = 1 - 2 * (i + .5) / m, t = i * 2.39996 + D() * .7, s = Math.sqrt(1 - h * h); nn.set(Math.cos(t) * s, h, Math.sin(t) * s); v.set(x, y, z).addScaledVector(nn, r * dentre(.92, 1.06));
      if (semDentro && gomos.some(([X, Y, Z, W]) => (X !== x || Y !== y || Z !== z) && Math.hypot(v.x - X, v.y - Y, v.z - Z) < W * .86)) continue;
      const w = nn.clone().add(new T.Vector3(D() - .5, D() - .5, D() - .5).multiplyScalar(.85)).normalize(); q.setFromUnitVectors(new T.Vector3(0, 0, 1), w); const g2 = D() * 6.3, e = tam * dentre(.75, 1.2); a.set(Math.cos(g2), Math.sin(g2), 0).applyQuaternion(q).multiplyScalar(e); b.set(-Math.sin(g2), Math.cos(g2), 0).applyQuaternion(q).multiplyScalar(e);
      const luz = nn.clone().multiplyScalar(.75).add(v.clone().sub(new T.Vector3(0, centroY, 0)).normalize()).normalize(), j = (D() - .5) * .26, o0 = p.length / 3;
      for (const [i1, i2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(v.x + a.x * i1 + b.x * i2, v.y + a.y * i1 + b.y * i2, v.z + a.z * i1 + b.z * i2); n.push(luz.x, luz.y, luz.z); u.push((i1 + 1) / 2, (i2 + 1) / 2); tomFolha(v.y, nn.y, j, k3); c.push(k3.r, k3.g, k3.b); }
      ix.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3);
    }
    const g3 = new T.BufferGeometry(); g3.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g3.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g3.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g3.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g3.setIndex(ix); return g3; };
  const tronco = lados => { const pecas = [], tubo = (pts, raios, n, vv) => { const c = new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q))), M2 = pts.length * 2, P = [], U = [], I = [], fr = c.computeFrenetFrames(M2); for (let i = 0; i <= M2; i++) { const t = i / M2, w = c.getPointAt(t), f = t * (raios.length - 1), k = Math.min(raios.length - 2, Math.floor(f)), r = T.MathUtils.lerp(raios[k], raios[k + 1], f - k); for (let j = 0; j <= n; j++) { const a = j / n * PI * 2, rr = r * (1 + (i < 2 ? .22 * Math.max(0, Math.sin(a * 5)) * (2 - i) / 2 : .04 * Math.sin(a * 3 + i))); const d = fr.normals[i].clone().multiplyScalar(Math.cos(a) * rr).addScaledVector(fr.binormals[i], Math.sin(a) * rr).add(w); P.push(d.x, d.y, d.z); U.push(j / n, t * vv); if (i < M2 && j < n) { const o1 = i * (n + 1) + j, o2 = o1 + n + 1; I.push(o1, o1 + 1, o2, o1 + 1, o2 + 1, o2); } } } const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(P, 3)); e.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); e.setIndex(I); e.computeVertexNormals(); pecas.push(e); };
    tubo([[0, -.05, 0], [.02, .3, .01], [.05, 1.2, -.02], [0, 2.2, .03], [0, 3.1, 0]], [.27, .19, .16, .14, .12, .08], lados, 1.7); tubo([[.02, 1.75, 0], [.35, 2.2, .12], [.75, 2.85, .3]], [.09, .07, .05], Math.max(5, lados - 3), .8); tubo([[.02, 1.95, 0], [-.32, 2.35, -.1], [-.7, 2.95, -.28]], [.085, .065, .045], Math.max(5, lados - 3), .8); tubo([[.01, 1.6, .02], [-.08, 2.05, .4], [-.16, 2.7, .78]], [.08, .06, .045], Math.max(5, lados - 3), .8);
    const e = J(...pecas), q = new Float32Array(e.attributes.position.count * 3).fill(1); for (let i = 0; i < q.length / 3; i++) { const y = e.attributes.position.getY(i), k = .55 + .45 * T.MathUtils.smoothstep(y, -.05, .7) - .38 * T.MathUtils.smoothstep(y, 1.9, 2.9); q[i * 3] = q[i * 3 + 1] = q[i * 3 + 2] = k; } e.setAttribute('color', new T.BufferAttribute(q, 3)); return e; };
  inst.arvore.forEach(e => e.cor = cor(um(['#ffffff', '#ffffff', '#f3ffd9', '#ffe2a8', '#ffd0d8'])));
  const rA = leve ? 48 : 84, pau = pint(cil(.11, .2, 2.8, 6, 1).translate(0, 1.4, 0), '#6f6257'), arvoreLonge = d => J(mergeVertices(copa(d, .93, d ? 1.12 : 1.2)).toNonIndexed(), pau.clone());
  dinamico(inst.arvore, [{ geom: tronco(leve ? 7 : 11), mat: M.tronco, ate: rA, pinta: false }, { geom: copa(1, .50, .86), mat: M.movel, ate: rA }, { geom: cartoes(GOMOS, leve ? 17 : 34, leve ? .70 : .56, 3.3), mat: M.folha, ate: rA }, { geom: arvoreLonge(1), mat: M.liso, de: rA, ate: leve ? 90 : 150, sombra: false }, { geom: arvoreLonge(0), mat: M.liso, de: leve ? 90 : 150, ate: 330, sombra: false }], e => e.cor);
  { const B = [[0, .42, 0, .62], [.42, .32, .1, .46], [-.38, .34, -.12, .5], [.05, .32, .4, .44], [-.05, .30, -.42, .42]], k4 = new T.Color(), miolo = J(...B.map(([x, y, z, r]) => { const s = pint(new T.IcosahedronGeometry(r * .84, 1).scale(1, .9, 1).translate(x, y, z), '#ffffff'), p = s.attributes.position, c = s.attributes.color; for (let i = 0; i < p.count; i++) { k4.set('#1f4a20').lerp(cor('#4c8a38'), T.MathUtils.clamp(p.getY(i), 0, 1)); c.setXYZ(i, k4.r, k4.g, k4.b); } return s; })), folhas = cartoes(B, leve ? 60 : 96, leve ? .27 : .23, .1); { const p = folhas.attributes.position, c = folhas.attributes.color; for (let i = 0; i < p.count; i += 4) { const flor = D() < .07; for (let q = i; q < i + 4; q++) { if (flor) k4.set('#ff9cc6'); else k4.set('#3f8436').lerp(cor('#a6d766'), T.MathUtils.clamp(p.getY(i) * .95, 0, 1)); c.setXYZ(q, k4.r, k4.g, k4.b); } } }
    dinamico(inst.arbusto, [{ geom: miolo, mat: M.movel, ate: 170 }, { geom: folhas, mat: M.folha, ate: leve ? 50 : 90 }]); }
  some(kit.mat); for (const [k, r] of [['poste', 190], ['hidrante', 90], ['correio', 110], ['lixeira', 95], ['banco', 110]]) dinamico(inst[k], [{ geom: kit[k], mat: kit.mat, ate: 62 }, { geom: kit[k], mat: kit.mat, de: 62, ate: leve ? r * .8 : r, sombra: false }]);
  { const p = new Float32Array(inst.poste.length * 3); inst.poste.forEach((e, i) => p.set([e.x, .18 + e.s * .87, e.z], i * 3)); const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(p, 3)); const halo = tex(tela(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,236,190,1)'); r.addColorStop(.25, 'rgba(255,205,130,.45)'); r.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); })); const m = new T.Points(b, new T.PointsMaterial({ map: halo, size: 2.1, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .8, fog: true })); m.frustumCulled = false; m.renderOrder = 6; g.add(m); }
  // parquímetro
  { const p = J(pint(cil(.035, .04, 1.05, 8).translate(0, .52, 0), '#6d7284'), pint(cil(.09, .11, .06, 10).translate(0, .03, 0), '#565b6c'), pint(cx(.2, .30, .15, 0, 1.17, 0), '#4a5670'), pint(cil(.1, .1, .15, 12).rotateX(PI / 2).translate(0, 1.32, 0), '#4a5670'), pint(cil(.075, .075, .02, 12).rotateX(PI / 2).translate(0, 1.31, .08), '#d9f1ff'), pint(cx(.11, .05, .02, 0, 1.12, .08), '#f2b233')); dinamico(inst.parq, [{ geom: p, mat: M.movel, ate: leve ? 38 : 60 }]); }
  // semáforo: poste com base, braços e três luzes com quebra-sol em cada caixa
  const aba = (x, y, z, ex, s) => { const a = new T.CylinderGeometry(.155, .155, .2, 10, 1, true, ex ? -PI / 2 - PI / 2 : -PI / 2, PI); a.rotateX(PI / 2); return pint(ex ? a.rotateY(s * PI / 2).translate(x + s * .1, y, z) : a.translate(x, y, z + s * .1), '#23252c'); };
  const cabeca = (x, y, z, ex) => { const l = [pint(ex ? cx(.30, 1.16, .44, x, y, z) : cx(.44, 1.16, .30, x, y, z), '#e9ab26'), pint(ex ? cx(.34, .05, .48, x, y + .6, z) : cx(.48, .05, .34, x, y + .6, z), '#c98d17'), pint(ex ? cx(.34, .05, .48, x, y - .6, z) : cx(.48, .05, .34, x, y - .6, z), '#c98d17')]; for (const s of [-1, 1]) for (const [d, k] of [[.36, '#3a1418'], [0, '#54400f'], [-.36, '#123a22']]) { const disco = pint(cil(.135, .135, .03, 14).rotateX(PI / 2), k); l.push(ex ? disco.rotateY(PI / 2).translate(x + s * .155, y + d, z) : disco.translate(x, y + d, z + s * .155)); if (!leve) l.push(aba(x + (ex ? s * .15 : 0), y + d, z + (ex ? 0 : s * .15), ex, s)); } return l; };
  const semaf = det => { const f = det ? cabeca : (x, y, z, ex) => [pint(ex ? cx(.32, 1.16, .44, x, y, z) : cx(.44, 1.16, .32, x, y, z), '#b98a22')], n = det ? 10 : 5; return J(pint(cil(.075, .11, 5.4, n).translate(0, 2.7, 0), '#39463f'), pint(cil(.17, .22, .55, n).translate(0, .27, 0), '#2e3a34'), ...(det ? [pint(new T.SphereGeometry(.11, 10, 6).translate(0, 5.45, 0), '#39463f'), pint(cx(.05, .3, .05, -4, 5.4, 0), '#39463f'), pint(cx(.05, .3, .05, 0, 5.2, -4), '#39463f'), pint(cx(.30, .46, .24, .16, 2.35, .16), '#2b2f36')] : []),
    pint(cil(.045, .07, 4.2, n - 2).rotateZ(PI / 2).translate(-2.1, 5.32, 0), '#39463f'), pint(cil(.045, .07, 4.2, n - 2).rotateX(PI / 2).rotateY(PI).translate(0, 5.08, -2.1), '#39463f'), ...f(-4, 4.72, 0, false), ...f(0, 4.5, -4, true)); };
  inst.semaforo.raio = 7; dinamico(inst.semaforo, [{ geom: semaf(true), mat: M.movel, ate: leve ? 45 : 70 }, { geom: semaf(false), mat: M.movel, de: leve ? 45 : 70, ate: 330, sombra: false }]);
  const obst = (l, r, h) => { for (const e of l) col(e.x - r, e.z - r, e.x + r, e.z + r, .18 + h * 1, false); };
  obst(inst.arvore, .2, 2.6); obst(inst.poste, .16, 4.6); obst(inst.hidrante, .24, .9); obst(inst.correio, .42, 1.42); obst(inst.lixeira, .36, 1); obst(inst.semaforo, .14, 5.2);
  for (const e of inst.banco) { const q = Math.abs(Math.sin(e.r)) > .7; col(e.x - (q ? .3 : .7), e.z - (q ? .7 : .3), e.x + (q ? .3 : .7), e.z + (q ? .7 : .3), .18 + .5, false); }
  const luzes = ['z', 'x'].map(ax => [0, 1].map(v => { const d = v ? -.36 : .36, disco = () => new T.CircleGeometry(.125, 14), pos = ax === 'z' ? [disco().translate(-4, 4.72 + d, .175), disco().rotateY(PI).translate(-4, 4.72 + d, -.175)] : [disco().rotateY(PI / 2).translate(.175, 4.5 + d, -4), disco().rotateY(-PI / 2).translate(-.175, 4.5 + d, -4)]; return repetir(inst.semaforo, J(...pos), new T.MeshBasicMaterial({ color: v ? 0x36ff8a : 0xff3148, toneMapped: false }), false); }));

  // junta tudo o que foi montado
  FAC.forEach((f, i) => g.add(L.malha('f' + i, M['f' + i])));
  for (const [n, som, ordem] of [['liso', true], ['loja', false], ['placa', false], ['nome', true], ['dupla', true], ['asfalto', false], ['calcada', false], ['granito', true], ['grama', false], ['teto', false], ['luz', false], ['agua', false], ['tinta', false, 1], ['fig', false, 2], ['aoS', false, 3], ['aoC', false, 3], ['aoR', false, 3]]) g.add(L.malha(n, M[n], som, ordem || 0));

  // prédios gerados: perto = detalhado, longe = leve
  for (const k of ['p1', 'p2']) encorpar(predios[k].mat, tx, { grao: .20, base: .55, alt: 3.2, vidro: k === 'p1' ? 'vidro' : 'tijolo' });
  const lod = ['p1', 'p2'].map(k => { const l = inst[k], P = predios[k]; const mk = (geom, q, som) => { const m = new T.InstancedMesh(geom, P.mat, q); m.count = 0; m.castShadow = som; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; }; const q = leve ? 2 : 6; return { l, q, perto: mk(P.alto, q, true), meio: mk(P.baixo, l.length, true), longe: mk(P.baixo, l.length, false), mats: l.map(e => mat4(e).clone()) }; });
  let tLod = 0; const corte = { x: 0, z: 0, fx: 1, fz: 0, meio: 9 };

  // ---------- trânsito ----------
  R.por(-1604416621);
  const vivos = [], parados = [], CORES = ['#e83e6b', '#2f86d8', '#f7f5fa', '#3c3e52', '#2fae8c', '#8a5cc4', '#f0702f', '#b9bdca', '#d6263a'];
  const pinta = e => { e.cor = e.taxi ? '#ffbe14' : um(CORES); return e; };
  for (let k = 0; k <= N; k++) for (const ax of ['x', 'z']) for (const s of [-1, 1]) for (let n = 0; n < (leve ? 1 : 2); n++) vivos.push(pinta({ ax, s, via: rua(k) + (ax === 'z' ? -1 : 1) * s * 3.1, t: -E + (n + R()) * E, v: 0, max: entre(7, 10.5), taxi: R() < .45 }));
  for (let k = 0; k <= N; k++) for (let i = 0; i < N; i++) for (const ax of ['x', 'z']) for (const s of [-1, 1]) if (R() < .5 && !(k === 0 && s < 0) && !(k === N && s > 0)) { const m = centro(i) + entre(-11, 11), c = rua(k) + s * 6.7; const e = ax === 'z' ? { x: c, z: m, r: s > 0 ? PI : 0 } : { x: m, z: c, r: s > 0 ? PI / 2 : -PI / 2 }; e.y = 0; e.taxi = R() < .15; parados.push(pinta(e)); const [a, b] = ax === 'z' ? [.95, 2.15] : [2.15, .95]; col(e.x - a, e.z - b, e.x + a, e.z + b, 1.4, false); }
  for (const e of [...parados, ...vivos]) e.kor = cor(e.cor);
  const movel = [], sc = new T.PlaneGeometry(2.7, 5.3).rotateX(-PI / 2).translate(0, .016, 0); sc.setAttribute('color', new T.BufferAttribute(new Float32Array(16).fill(1), 4));
  // peças do carro: { geom, mat, pinta (recebe a cor), taxi (só táxi / só comum / todos), ate }
  const pecas = [...carros.map(p => ({ sombra: true, ...p })), { geom: sc, mat: M.aoC, sombra: false, recebe: false, ordem: 3, ate: leve ? 70 : 120 }];
  for (const p of pecas) {
    const f = e => p.taxi === undefined || !!e.taxi === p.taxi, l = vivos.filter(f), m = new T.InstancedMesh(p.geom, p.mat, Math.max(1, l.length)); if (p.pinta) l.forEach((e, i) => m.setColorAt(i, e.kor));
    dinamico(parados.filter(f), [{ geom: p.geom, mat: p.mat, de: p.de || 0, ate: Math.min(p.ate, leve ? 130 : 190), sombra: p.sombra, recebe: p.recebe !== false, ordem: p.ordem || 0, pinta: !!p.pinta }], p.pinta ? e => e.kor : null);
    m.castShadow = p.sombra; m.receiveShadow = p.recebe !== false; m.renderOrder = p.ordem || 0; m.frustumCulled = false; m.count = 0; g.add(m); movel.push([m, l, (p.de || 0) ** 2, Math.min(p.ate, leve ? 140 : 210) ** 2, !!p.pinta]);
  }
  const verde = ax => { const t = relogio % 20; return ax === 'z' ? t < 8.5 : t > 10 && t < 18.5; };
  let relogio = 0;
  const caixaDe = c => { const z = c.ax === 'z', a = z ? .95 : 2.15, b = z ? 2.15 : .95, x = z ? c.via : c.t, q = z ? c.t : c.via; return { x0: x - a, x1: x + a, z0: q - b, z1: q + b, top: 1.4, sobe: false, vx: z ? 0 : c.v * c.s, vz: z ? c.v * c.s : 0 }; };
  const carrosPerto = p => { const l = []; for (const c of vivos) { const x = c.ax === 'z' ? c.via : c.t, z = c.ax === 'z' ? c.t : c.via; if (Math.abs(x - p.x) < 5 && Math.abs(z - p.z) < 5) l.push(caixaDe(c)); } return l; };

  const naTela = (x, z, r) => { const c = corte, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (c.meio > 2.6 || d < r * 1.7) return true; return (dx * c.fx + dz * c.fz) / d > Math.cos(Math.min(PI, c.meio + Math.asin(Math.min(1, r / d)))); };
  function atualizar(dt, p, noChao, cam) {
    relogio += dt; M.vento.value = relogio;
    for (const ax of ['z', 'x']) { const i = ax === 'z' ? 0 : 1, v = verde(ax); luzes[i][0].visible = !v; luzes[i][1].visible = v; }
    for (const c of vivos) {
      let alvo = c.max; const pos = c.t * c.s;                      // pos cresce no sentido da via
      for (let k = 0; k <= N; k++) { const d = (rua(k) - RUA / 2 - 6.6) - pos - 2.2; if (d > -.6 && d < 9 && !verde(c.ax)) alvo = Math.min(alvo, Math.max(0, d * 1.1)); }
      for (const q of vivos) if (q !== c && q.ax === c.ax && q.via === c.via) { const d = q.t * q.s - pos; if (d > 0) alvo = Math.min(alvo, Math.max(0, (d - 6) * 1.2)); }
      if (noChao && p.y < 1.2) { const lat = Math.abs((c.ax === 'z' ? p.x : p.z) - c.via), d = (c.ax === 'z' ? p.z : p.x) * c.s - pos; if (lat < 1.9 && d > 0 && d < 13) alvo = Math.min(alvo, Math.max(0, (d - 4.4) * 1.3)); }
      c.v += T.MathUtils.clamp(alvo - c.v, -16 * dt, 5 * dt); c.t += c.v * c.s * dt; if (Math.abs(c.t) > E - 3 && c.t * c.s > 0) c.t = -c.t;
      c.x = c.ax === 'z' ? c.via : c.t; c.z = c.ax === 'z' ? c.t : c.via; c.d2 = (c.x - p.x) ** 2 + (c.z - p.z) ** 2; o.position.set(c.x, 0, c.z); o.rotation.set(0, c.ax === 'z' ? c.s > 0 ? 0 : PI : c.s > 0 ? PI / 2 : -PI / 2, 0); o.scale.setScalar(1); o.updateMatrix(); (c.mat ??= new T.Matrix4()).copy(o.matrix);
    }
    // para onde a câmera olha: o que está fora da tela não é desenhado
    const e = cam.matrixWorld.elements, fl = Math.hypot(e[8], e[10]), fx = -e[8] / (fl || 1), fz = -e[10] / (fl || 1), meio = fl < .55 ? 9 : Math.atan(Math.tan(cam.fov * PI / 360) * Math.max(1, cam.aspect) / fl) + .16;
    const mudou = fx * corte.fx + fz * corte.fz < .9985 || Math.hypot(e[12] - corte.x, e[14] - corte.z) > 1.5 || Math.abs(meio - corte.meio) > .04; if (mudou) Object.assign(corte, { x: e[12], z: e[14], fx, fz, meio });
    for (const [m, l, d0, d1, tinge] of movel) { let i = 0; for (const c of l) if (c.d2 >= d0 && c.d2 < d1 && (m.castShadow || naTela(c.x, c.z, 4))) { m.setMatrixAt(i, c.mat); if (tinge) m.setColorAt(i, c.kor); i++; } m.count = i; m.instanceMatrix.needsUpdate = true; if (tinge && m.instanceColor) m.instanceColor.needsUpdate = true; }
    if ((tLod -= dt) < 0 || mudou) { const tudo = tLod < 0; if (tudo) tLod = .5;
      for (const d of dins) {
        if (tudo) for (const e of d.lista) e.q = (e.x - p.x) ** 2 + (e.z - p.z) ** 2;
        for (const k of d.ms) { if (!tudo && !k.corta) continue; let n = 0; for (let i = 0; i < d.lista.length; i++) { const e = d.lista[i]; if (e.q < k.d0 || e.q >= k.d1 || k.corta && !naTela(e.x, e.z, d.raio)) continue; k.m.setMatrixAt(n, d.mats[i]); if (k.cor) k.m.setColorAt(n, d.cores[i]); n++; } k.m.count = n; k.m.instanceMatrix.needsUpdate = true; if (k.cor) k.m.instanceColor.needsUpdate = true; }
      }
      for (const d of lod) { const ord = d.l.map((e, i) => [Math.hypot(e.x - p.x, e.z - p.z), i]).sort((a, b) => a[0] - b[0]); let a = 0, b = 0, c = 0; ord.forEach(([dist, i], k) => { if (k < d.q && dist < 75) d.perto.setMatrixAt(a++, d.mats[i]); else if (dist < 155) d.meio.setMatrixAt(b++, d.mats[i]); else if (naTela(d.l[i].x, d.l[i].z, 42)) d.longe.setMatrixAt(c++, d.mats[i]); }); d.perto.count = a; d.meio.count = b; d.longe.count = c; for (const m of [d.perto, d.meio, d.longe]) m.instanceMatrix.needsUpdate = true; } }
  }
  const noBloco = (x, z) => { if (Math.abs(x) >= N * PASSO / 2 || Math.abs(z) >= N * PASSO / 2) return false; const f = v => Math.abs(((v + N * PASSO / 2) % PASSO + PASSO) % PASSO - PASSO / 2), a = f(x), b = f(z), q = MEIO - QUINA; return a < MEIO && b < MEIO && (a < q || b < q || Math.hypot(a - q, b - q) < QUINA); };

  // busca rápida das caixas perto de um ponto
  const CEL = 12, grade = new Map(), ch = (a, b) => a * 1000 + b;
  for (const b of caixas) for (let a = Math.floor((b.x0 - 1.5) / CEL); a <= Math.floor((b.x1 + 1.5) / CEL); a++) for (let c = Math.floor((b.z0 - 1.5) / CEL); c <= Math.floor((b.z1 + 1.5) / CEL); c++) { const k = ch(a, c); grade.has(k) ? grade.get(k).push(b) : grade.set(k, [b]); }
  const perto = (x, z) => grade.get(ch(Math.floor(x / CEL), Math.floor(z / CEL))) || [];
  const altas = caixas.filter(b => b.sobe && b.top > 12);
  return { grupo: g, caixas, altas, perto, carrosPerto, pontos, atualizar, noBloco, praca: [centro(praca[0]), centro(praca[1])] };
}

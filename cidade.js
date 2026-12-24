// Cidade: ruas, prédios, carros, árvores, céu. Medidas em metros.
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const N = 7, PASSO = 60, LADO = 44, RUA = 16;
export const centro = i => (i - (N - 1) / 2) * PASSO;       // centro do quarteirão i
export const rua = k => (k - N / 2) * PASSO;                // eixo da rua k (0..N)
export const LIMITE = N * PASSO / 2 + RUA / 2 + 3;
const MEIO = LADO / 2;

let semente = 20261224;
export const R = () => { semente |= 0; semente = semente + 0x6D2B79F5 | 0; let t = Math.imul(semente ^ semente >>> 15, 1 | semente); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const entre = (a, b) => a + R() * (b - a), um = a => a[Math.floor(R() * a.length)];
const cor = c => new T.Color(c);

// ---------- montador: junta milhares de peças em poucas malhas ----------
class Lote {
  constructor() { this.m = {}; this.ped = 0; }                 // ped = pedaço atual da cidade
  _(n) { const a = this.m[n] ??= {}; return a[this.ped] ??= { p: [], n: [], u: [], c: [], i: [] }; }
  quad(mat, a, b, c, d, nor, uv, k) {
    const g = this._(mat), o = g.p.length / 3;
    g.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { g.n.push(...nor); g.c.push(k.r, k.g, k.b); }
    g.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); g.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  // caixa; uv(face) devolve [u0,v0,u1,v1]; topo=false não desenha a tampa
  caixa(mat, x0, y0, z0, x1, y1, z1, k, uv, topo = true, fundo = false) {
    k = k.isColor ? k : cor(k); const f = uv || (() => [0, 0, 1, 1]), w = x1 - x0, d = z1 - z0, h = y1 - y0;
    this.quad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], f(w, h), k);
    this.quad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], f(w, h), k);
    this.quad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], f(d, h), k);
    this.quad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], f(d, h), k);
    if (topo) this.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], f(w, d), k);
    if (fundo) this.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], f(w, d), k);
  }
  chao(mat, x0, z0, x1, z1, y, k, uv) { this.quad(mat, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], uv || [0, 0, 1, 1], k.isColor ? k : cor(k)); }
  geo(mat, geom, x, y, z, k, ry = 0, s = 1) {
    k = k.isColor ? k : cor(k); const g = this._(mat), o = g.p.length / 3;
    const e = geom.clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(s, s, s)));
    const p = e.attributes.position, n = e.attributes.normal, u = e.attributes.uv;
    for (let i = 0; i < p.count; i++) { g.p.push(p.getX(i), p.getY(i), p.getZ(i)); g.n.push(n.getX(i), n.getY(i), n.getZ(i)); g.u.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); g.c.push(k.r, k.g, k.b); }
    if (e.index) for (const i of e.index.array) g.i.push(o + i); else for (let i = 0; i < p.count; i++) g.i.push(o + i);
  }
  malha(mat, material, sombra = true) {
    const tudo = new T.Group();
    for (const g of Object.values(this.m[mat] || {})) {
      const b = new T.BufferGeometry();
      b.setAttribute('position', new T.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(g.n, 3));
      b.setAttribute('uv', new T.Float32BufferAttribute(g.u, 2)); b.setAttribute('color', new T.Float32BufferAttribute(g.c, 3)); b.setIndex(g.i);
      const m = new T.Mesh(b, material); m.castShadow = sombra; m.receiveShadow = true; m.matrixAutoUpdate = false; tudo.add(m);
    }
    return tudo;
  }
}

// ---------- texturas desenhadas ----------
const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, srgb = true) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
const mistura = (a, b, t) => '#' + cor(a).lerp(cor(b), t).getHexString();

// fachada: ladrilho de 4 janelas x 4 andares, no estilo dos prédios de referência
function fachada({ parede, moldura, vidro, tipo }) {
  const S = 1024, q = S / 4, acesas = [];
  const c = tela(S, S, g => {
    g.fillStyle = parede; g.fillRect(0, 0, S, S);
    if (tipo === 'tijolo') for (let y = 0; y < S; y += 14) for (let x = (y / 14 % 2) * 18 - 18; x < S; x += 36) { g.fillStyle = mistura(parede, R() < .5 ? '#000000' : '#ffffff', R() * .1); g.fillRect(x + 1, y + 1, 34, 12); }
    else for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,255,255'},.025)`; g.fillRect(R() * S, R() * S, 60 + R() * 160, 4 + R() * 22); }
    for (let a = 0; a < 4; a++) for (let j = 0; j < 4; j++) {
      const x = j * q, y = a * q, acesa = R() < .13;
      let wx = 62, wy = 46, ww = q - 124, wh = q - 96;
      if (tipo === 'vidro') { wx = 7; wy = 9; ww = q - 14; wh = q - 34; } else if (tipo === 'faixa') { wx = 26; wy = 52; ww = q - 52; wh = q - 118; }
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + wx - 10, y + wy - 2, ww + 26, wh + 34);
      g.fillStyle = moldura; g.fillRect(x + wx - 14, y + wy - 14, ww + 28, wh + 26);
      if (tipo !== 'vidro') { g.fillStyle = mistura(moldura, '#ffffff', .35); g.fillRect(x + wx - 24, y + wy + wh + 6, ww + 48, 16); g.fillRect(x + wx - 20, y + wy - 30, ww + 40, 18); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + wx - 24, y + wy + wh + 22, ww + 48, 7); }
      const v = g.createLinearGradient(0, y + wy, 0, y + wy + wh);
      if (acesa) { v.addColorStop(0, '#ffd98f'); v.addColorStop(.6, '#ffb45a'); v.addColorStop(1, '#d9813f'); } else { v.addColorStop(0, mistura(vidro, '#ffffff', .38)); v.addColorStop(.55, vidro); v.addColorStop(1, mistura(vidro, '#06122a', .4)); }
      g.fillStyle = v; g.fillRect(x + wx, y + wy, ww, wh);
      if (acesa) { acesas.push([x + wx, y + wy, ww, wh]); g.fillStyle = 'rgba(190,90,40,.35)'; g.fillRect(x + wx, y + wy, ww * .2, wh); g.fillRect(x + wx + ww * .8, y + wy, ww * .2, wh); }
      else { g.fillStyle = 'rgba(255,255,255,.17)'; g.beginPath(); g.moveTo(x + wx + ww * .15, y + wy + wh); g.lineTo(x + wx + ww * .5, y + wy); g.lineTo(x + wx + ww * .74, y + wy); g.lineTo(x + wx + ww * .39, y + wy + wh); g.fill(); }
      g.fillStyle = moldura; g.fillRect(x + wx + ww / 2 - 4, y + wy, 8, wh); g.fillRect(x + wx, y + wy + wh * .5 - 4, ww, 8);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + wx, y + wy, ww, 9);
    }
  });
  const e = tela(256, 256, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); for (const [x, y, w, h] of acesas) { const v = g.createLinearGradient(0, y / 4, 0, (y + h) / 4); v.addColorStop(0, '#ffb45c'); v.addColorStop(1, '#6b3414'); g.fillStyle = v; g.fillRect(x / 4, y / 4, w / 4, h / 4); } });
  const vid = tipo === 'vidro';
  return new T.MeshStandardMaterial({ map: tex(c), emissiveMap: tex(e), emissive: 0xffffff, emissiveIntensity: .55, roughness: vid ? .2 : .82, metalness: vid ? .3 : 0, envMapIntensity: vid ? 1 : .8, vertexColors: true });
}

function lojas() { // 4 vitrines
  const S = 1024, c = tela(S, 256, g => {
    for (let j = 0; j < 4; j++) {
      const x = j * 256; g.fillStyle = um(['#3b2b3f', '#23405c', '#6b2d3a', '#2f4a3c']); g.fillRect(x, 0, 256, 256);
      const v = g.createLinearGradient(0, 40, 0, 220); v.addColorStop(0, '#fff0c8'); v.addColorStop(1, '#f7a95c'); g.fillStyle = v;
      if (j === 1) { g.fillRect(x + 78, 30, 100, 220); g.fillStyle = '#3b2b3f'; g.fillRect(x + 122, 30, 10, 220); g.fillStyle = '#ffd66b'; g.fillRect(x + 110, 140, 6, 30); g.fillRect(x + 138, 140, 6, 30); }
      else { g.fillRect(x + 18, 34, 220, 172); for (let i = 0; i < 9; i++) { g.fillStyle = um(['#e8488a', '#3aa0d8', '#7d4bb5', '#f05c3c', '#45a66a', '#ffffff']); const h = 24 + R() * 54; g.fillRect(x + 28 + i * 23, 206 - h, 18, h); } g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(x + 50, 206); g.lineTo(x + 120, 34); g.lineTo(x + 160, 34); g.lineTo(x + 90, 206); g.fill(); }
    }
  });
  const t = tex(c); return new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .55, roughness: .5, vertexColors: true });
}
const PLACAS = ['PIZZA', 'CAFÉ', 'FLORES', 'LIVROS', 'DONUTS', 'SORVETE', 'MÚSICA', 'PADARIA'];
function placas() {
  const c = tela(1024, 512, g => PLACAS.forEach((p, i) => { const x = i % 2 * 512, y = (i >> 1) * 128; g.fillStyle = ['#d81e72', '#1f6fb5', '#2e8b57', '#6a3fa0', '#e8772e', '#12a3a8', '#23233a', '#b8322f'][i]; g.fillRect(x, y, 512, 128); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(x + 10, y + 10, 492, 108); g.fillStyle = '#fff'; g.font = '900 78px "Lilita One",Arial Black,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p, x + 256, y + 69); }));
  const t = tex(c); return new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .45, roughness: .6, vertexColors: true });
}
const asfalto = () => { const t = tex(tela(512, 512, g => { g.fillStyle = '#5d5c63'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R() < .5 ? '20,20,30' : '190,190,205'},${R() * .13})`; g.fillRect(R() * 512, R() * 512, 2 + R() * 2, 2); } for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(25,25,35,.13)'; g.fillRect(R() * 400, R() * 400, 60 + R() * 90, 40 + R() * 90); } })); return new T.MeshStandardMaterial({ map: t, roughness: .86, vertexColors: true, envMapIntensity: .55 }); };
const calcada = () => { const t = tex(tela(512, 512, g => { g.fillStyle = '#c3bdc6'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = mistura('#c3bdc6', R() < .5 ? '#8d8794' : '#ffffff', R() * .25); g.fillRect(x * 256 + 4, y * 256 + 4, 248, 248); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x * 256 + 4, y * 256 + 4, 248, 7); } for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(70,60,80,${R() * .12})`; g.fillRect(R() * 512, R() * 512, 3, 3); } })); return new T.MeshStandardMaterial({ map: t, roughness: .85, vertexColors: true, envMapIntensity: .6 }); };

// ---------- céu ----------
export const NEBLINA = 0xffc9ad;
export function ceu(renderer, cena, sol, lado = 1024) {
  const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { sol: { value: sol.clone().normalize() } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sol;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);float s=max(dot(v,sol),0.);
    vec3 c=mix(vec3(1.,.788,.678),vec3(.62,.68,.95),smoothstep(0.,.26,y));c=mix(c,vec3(.17,.36,.80),smoothstep(.16,.8,y));
    c+=vec3(1.,.55,.25)*pow(s,6.)*.32+vec3(1.,.85,.6)*pow(s,60.)*.5+vec3(1.,.95,.8)*smoothstep(.9985,.9993,s)*3.;
    vec2 q=v.xz/(y+.14);float f=smoothstep(.5,.78,fbm(q*.85+3.));float l=fbm(q*.85+3.+sol.xz*.16);
    vec3 nu=mix(vec3(1.,.96,.95),vec3(.86,.60,.72),smoothstep(.35,.8,l));c=mix(c,nu,f*smoothstep(.02,.2,y)*.88);
    gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}` });
  const s2 = new T.Scene(), dome = new T.Mesh(new T.SphereGeometry(50, 48, 32), mat); s2.add(dome);
  const rt = new T.WebGLCubeRenderTarget(lado, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping;
  new T.CubeCamera(.1, 100, rt).update(renderer, s2); cena.background = rt.texture;
  const pm = new T.PMREMGenerator(renderer); cena.environment = pm.fromScene(s2, 0, .1, 100).texture; pm.dispose(); renderer.toneMapping = tm;
}

// ---------- carros ----------
function carro(taxi) {
  const perfil = (pts, larg, bev) => { const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const g = new T.ExtrudeGeometry(s, { depth: larg - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -(larg - bev * 2) / 2); g.rotateY(-Math.PI / 2); return g; };
  const lataria = [perfil([[-2.05, .42], [2.0, .42], [2.1, .72], [1.95, .92], [1.0, 1.02], [-1.35, 1.04], [-2.1, .96], [-2.15, .7]], 1.86, .1), perfil([[-.98, 1.5], [.28, 1.5], [.2, 1.55], [-.9, 1.55]], 1.36, .06)];
  for (const x of [.8]) void x;
  const pintar = (g, c) => { const k = cor(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, b = new Float32Array(n * 3); for (let i = 0; i < n; i++) { b[i * 3] = k.r; b[i * 3 + 1] = k.g; b[i * 3 + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(b, 3)); return g; };
  const cx = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const det = [pintar(perfil([[-1.5, .98], [.95, .98], [.3, 1.5], [-1.0, 1.5]], 1.5, .07), '#3d6fa8')];
  for (const z of [-1.28, 1.3]) for (const l of [-1, 1]) { det.push(pintar(new T.CylinderGeometry(.36, .36, .24, 18).rotateZ(Math.PI / 2).translate(l * .84, .36, z), '#1d1c24')); det.push(pintar(new T.CylinderGeometry(.2, .2, .26, 12).rotateZ(Math.PI / 2).translate(l * .84, .36, z), '#d5d5df')); }
  for (const l of [-1, 1]) { det.push(pintar(cx(.42, .17, .08, l * .6, .74, 2.17), '#fff6d8')); det.push(pintar(cx(.38, .16, .08, l * .62, .8, -2.22), '#ff2a3c')); det.push(pintar(cx(.1, .1, .16, l * 1.0, 1.05, .55), '#26252e')); }
  det.push(pintar(cx(1.7, .16, .14, 0, .45, 2.14), '#30303a'), pintar(cx(1.7, .16, .14, 0, .45, -2.18), '#30303a'), pintar(cx(.7, .13, .06, 0, .7, 2.19), '#2b2b34'));
  if (taxi) { det.push(pintar(cx(.62, .22, .26, 0, 1.73, -.3), '#fff3c4')); for (let i = 0; i < 9; i++) for (const l of [-1, 1]) det.push(pintar(cx(.03, .1, .16, l * .955, i % 2 ? .82 : .72, -1.3 + i * .32), '#17161c')); }
  const lim = a => { a = a.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; }); return mergeGeometries(a); };
  return { pintura: lim(lataria), det: lim(det) };
}

// ---------- montagem ----------
export function criarCidade(cena, predios, kit, relevo, leve, carroGLB) {
  const L = new Lote(), caixas = [], blocos = [], pontos = { telhado: [], parede: [], chao: [] };
  const inst = { p1: [], p2: [], arvore: [], poste: [], semaforo: [], hidrante: [], correio: [], lixeira: [], banco: [] };
  const col = (x0, z0, x1, z1, top, sobe = true, tipo = '') => { const b = { x0, z0, x1, z1, top, sobe, tipo }; caixas.push(b); return b; };

  const FAC = [
    { parede: '#c65a45', moldura: '#f3e9e2', vidro: '#4a6a92', tipo: 'tijolo' }, { parede: '#e2b48f', moldura: '#f6e3cf', vidro: '#2f78c4', tipo: 'liso' },
    { parede: '#8e4a4f', moldura: '#e6cdbb', vidro: '#466a99', tipo: 'tijolo' }, { parede: '#5fa0c9', moldura: '#dcebf4', vidro: '#2a74bd', tipo: 'vidro' },
    { parede: '#cdbfd6', moldura: '#f4edf6', vidro: '#3d73b8', tipo: 'faixa' }, { parede: '#d99a5b', moldura: '#fbe8c9', vidro: '#386fa8', tipo: 'tijolo' }];
  const TOM = [['#fff', '#ffe9df', '#e9c9c0'], ['#fff', '#ffe6d8', '#f1e6da'], ['#fff', '#f0dada'], ['#fff', '#d8f0ea', '#e6def6'], ['#fff', '#efe7ff', '#ffeef0'], ['#fff', '#ffe5c8']];
  const PEDRA = ['#f1e4da', '#ecc9ab', '#e2cbbb', '#d3e2ee', '#ece2f0', '#f6dcb4'];

  function predio(x0, z0, x1, z1, h, f, recuo) {
    const tom = cor(um(TOM[f])), ped = cor(PEDRA[f]), base = 4.4, A = 3.6, J = 3.4;
    const andares = Math.max(3, Math.round((h - base) / A)); h = base + andares * A;
    const du = Math.floor(R() * 4) / 4, dv = Math.floor(R() * 4) / 4;
    const uv = (w, y) => [du, dv, du + Math.max(1, Math.round(w / J)) / 4, dv + y / A / 4];
    const corpo = (a0, c0, a1, c1, y0, y1) => {
      L.caixa('f' + f, a0, y0, c0, a1, y1, c1, tom, uv, false);
      L.chao('liso', a0, c0, a1, c1, y1, '#565666');
      const pil = .26, lp = .8, vidro = FAC[f].tipo === 'vidro';           // pilares
      const nx = Math.max(1, Math.round((a1 - a0) / J)), nz = Math.max(1, Math.round((c1 - c0) / J)), passo = vidro ? 1 : 2;
      const w = vidro ? .22 : lp;
      for (let i = 0; i <= nx; i += passo) { const x = a0 + (a1 - a0) * i / nx, l = (i === 0 || i >= nx) && !vidro ? 1.1 : w; for (const [z, s] of [[c0, -1], [c1, 1]]) L.caixa('liso', x - l / 2, y0, s < 0 ? z - pil : z, x + l / 2, y1 + .3, s < 0 ? z : z + pil, ped); }
      for (let i = 0; i <= nz; i += passo) { const z = c0 + (c1 - c0) * i / nz, l = (i === 0 || i >= nz) && !vidro ? 1.1 : w; for (const [x, s] of [[a0, -1], [a1, 1]]) L.caixa('liso', s < 0 ? x - pil : x, y0, z - l / 2, s < 0 ? x : x + pil, y1 + .3, z + l / 2, ped); }
      for (let y = y0 + A * 4; y < y1 - A * 2; y += A * 4) faixa(a0, c0, a1, c1, y - .22, y + .22, .34, ped);
      faixa(a0, c0, a1, c1, y1 - .55, y1 + .1, .42, ped); faixa(a0, c0, a1, c1, y1 + .1, y1 + .5, .3, ped, .4);
    };
    const faixa = (a0, c0, a1, c1, y0, y1, s, k, dentro = 0) => { // anel em volta do prédio
      const e = dentro; L.caixa('liso', a0 - s, y0, c0 - s, a1 + s, y1, c0 + e, k, null, true, true); L.caixa('liso', a0 - s, y0, c1 - e, a1 + s, y1, c1 + s, k, null, true, true);
      L.caixa('liso', a0 - s, y0, c0 + e, a0 + e, y1, c1 - e, k, null, true, true); L.caixa('liso', a1 - e, y0, c0 + e, a1 + s, y1, c1 - e, k, null, true, true);
    };
    // térreo com lojas
    L.caixa('loja', x0, .18, z0, x1, base, z1, '#ffffff', (w) => [0, 0, Math.max(1, Math.round(w / 4)) / 4, 1], false);
    faixa(x0, z0, x1, z1, base - .5, base + .15, .45, ped); faixa(x0, z0, x1, z1, .18, .6, .15, ped);
    for (const [ax, sinal] of [['z', 1], ['z', -1], ['x', 1], ['x', -1]]) {  // toldos e placas
      const w = ax === 'z' ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(w / 8)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      for (let i = 0; i < n; i++) {
        const t = -w / 2 + w * (i + .5) / n, k = cor(um(['#e0307f', '#2f7fc4', '#f2a030', '#3c9d6a', '#7a4fb3', '#e8573f'])), lw = w / n * .42;
        const P = (l, y, s) => ax === 'z' ? [cx + l * sinal, y, (sinal > 0 ? z1 : z0) + s * sinal] : [(sinal > 0 ? x1 : x0) + s * sinal, y, cz - l * sinal];
        const nn = ax === 'z' ? [0, .8, .6 * sinal] : [.6 * sinal, .8, 0];
        for (let j = 0; j < 6; j++) { const a = t - lw + lw * 2 * j / 6, b = t - lw + lw * 2 * (j + 1) / 6, kk = j % 2 ? cor('#fff7f0') : k; L.quad('dupla', P(a, 2.75, 1), P(b, 2.75, 1), P(b, 3.5, .1), P(a, 3.5, .1), nn, [0, 0, 1, 1], kk); L.quad('dupla', P(a, 2.48, 1), P(b, 2.48, 1), P(b, 2.75, 1), P(a, 2.75, 1), [nn[0], 0, nn[2]], [0, 0, 1, 1], kk); }
        const s = Math.floor(R() * 8), u = s % 2 / 2, v = 1 - ((s >> 1) + 1) / 4;
        L.quad('placa', P(t - 1.8, 3.66, .62), P(t + 1.8, 3.66, .62), P(t + 1.8, 4.5, .62), P(t - 1.8, 4.5, .62), ax === 'z' ? [0, 0, sinal] : [sinal, 0, 0], [u, v, u + .5, v + .25], cor('#fff'));
      }
    }
    if (recuo && h > 26) {
      const m = base + Math.round(andares * .62) * A, r = Math.min(x1 - x0, z1 - z0) * .16;
      corpo(x0, z0, x1, z1, base, m); corpo(x0 + r, z0 + r, x1 - r, z1 - r, m, h);
      const a = col(x0, z0, x1, z1, m), b = col(x0 + r, z0 + r, x1 - r, z1 - r, h); a.mureta = b.mureta = .5; a.loja = true; telhado(x0 + r, z0 + r, x1 - r, z1 - r, h, true); return b;
    }
    corpo(x0, z0, x1, z1, base, h); const b = col(x0, z0, x1, z1, h); b.mureta = .5; b.loja = true; telhado(x0, z0, x1, z1, h, h > 45); return b;
  }
  const cil = (a, b, h, s = 12) => new T.CylinderGeometry(a, b, h, s);
  function telhado(x0, z0, x1, z1, y, antena) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    pontos.telhado.push([cx, y, cz]);
    if (antena) { L.geo('liso', cil(.08, .3, 9, 6), cx + w * .24, y + 4.5, cz + d * .24, '#c9cbd6'); L.geo('luz', new T.SphereGeometry(.28, 8, 6), cx + w * .24, y + 9.1, cz + d * .24, '#ff3355'); }
    else { const x = cx - w * .24, z = cz + d * .22; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.geo('liso', cil(.09, .09, 1.7, 6), x + a, y + .85, z + b, '#4b4a5a'); L.geo('liso', cil(1.5, 1.5, 2.5, 16), x, y + 2.9, z, '#7f5a49'); L.geo('liso', new T.ConeGeometry(1.75, 1.1, 16), x, y + 4.7, z, '#5b6479'); L.geo('liso', cil(1.55, 1.55, .14, 16), x, y + 2.3, z, '#3f3d4a'); L.geo('liso', cil(1.55, 1.55, .14, 16), x, y + 3.6, z, '#3f3d4a'); col(x - 1.4, z - 1.4, x + 1.4, z + 1.4, y + 4.1, false).piso = y; }
    const ax = cx + w * .2, az = cz - d * .24; L.caixa('liso', ax - 1.1, y, az - .9, ax + 1.1, y + 1.2, az + .9, '#c6cad6'); L.geo('liso', cil(.6, .6, .12, 14), ax, y + 1.26, az, '#6d7284'); col(ax - 1.1, az - .9, ax + 1.1, az + .9, y + 1.2, false).piso = y;
  }
  // prédios gerados pelo César: caixas medidas no modelo + mapa de relevo para pisar e escalar no lugar certo
  const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const REL = Object.fromEntries(['p1', 'p2'].map(k => [k, { H: relevo[k].H, topo: bytes(relevo[k].topo), faces: bytes(relevo[k].faces) }]));
  const gira = (a, b, n) => { for (let i = 0; i < (n + 4) % 4; i++) [a, b] = [b, -a]; return [a, b]; };
  function gerado(tipo, x, z, h, giro) {
    const m = REL[tipo], s = h / m.H, y0 = tipo === 'p1' ? .18 - .02 * h : .18;   // o arranha-céu tem um pedestal: fica enterrado
    inst[tipo].push({ x, z, y: y0, s, r: giro * Math.PI / 2 });
    const g = { m, x, z, s, h, y0, giro,
      piso(px, pz) { const [a, b] = gira((px - x) / s, (pz - z) / s, -giro), i = Math.floor((a + .26) / .52 * 64), j = Math.floor((b + .26) / .52 * 64); return i < 0 || j < 0 || i > 63 || j > 63 ? -9 : y0 + m.topo[j * 64 + i] / 255 * h; },
      // distância do centro até a parede, na face de normal (nx,nz), na altura y e no ponto t ao longo da face
      parede(px, py, pz, nx, nz) { const [a, b] = gira((px - x) / s, (pz - z) / s, -giro), [na, nb] = gira(nx, nz, -giro).map(Math.round); const f = na > 0 ? 0 : na < 0 ? 1 : nb > 0 ? 2 : 3, t = na ? b : a;
        const c = T.MathUtils.clamp(Math.floor((t + .26) / .52 * 64), 0, 63), r = T.MathUtils.clamp(Math.floor((py - y0) / h * 128), 0, 127); return m.faces[(f * 128 + r) * 64 + c] / 255 * .26 * s; } };
    const cx2 = (a0, b0, a1, b1, t, sobe = true) => { const p = gira(a0, b0, giro), q = gira(a1, b1, giro); const c = col(x + Math.min(p[0], q[0]) * s, z + Math.min(p[1], q[1]) * s, x + Math.max(p[0], q[0]) * s, z + Math.max(p[1], q[1]) * s, y0 + t * h, sobe); c.g = g; return c; };
    if (tipo === 'p1') {
      for (const [w, d, t] of [[.17, .165, .137], [.16, .151, .69], [.1385, .129, .872], [.107, .099, .998]]) cx2(-w, -d, w, d, t);
      L.caixa('liso', x - (giro % 2 ? .085 : .1) * s, y0 + .975 * h, z - (giro % 2 ? .1 : .085) * s, x + (giro % 2 ? .085 : .1) * s, y0 + .998 * h, z + (giro % 2 ? .1 : .085) * s, '#5a5868');
      caixas[caixas.length - 1].teto = y0 + .998 * h; pontos.telhado.push([x, y0 + .998 * h, z]);
    } else {
      const c = cx2(-.172, -.2, .199, .222, .868); c.teto = y0 + .866 * h;
      const p = gira(-.16, -.19, giro), q = gira(.185, .21, giro); L.caixa('liso', x + Math.min(p[0], q[0]) * s, y0 + .85 * h, z + Math.min(p[1], q[1]) * s, x + Math.max(p[0], q[0]) * s, y0 + .862 * h, z + Math.max(p[1], q[1]) * s, '#4d5468');
      const t = cx2(.045, -.085, .15, .03, .985, false); t.piso = y0 + .86 * h; const u = gira(-.07, .08, giro); pontos.telhado.push([x + u[0] * s, y0 + .866 * h, z + u[1] * s]);
    }
  }

  const praca = [3, 2];                                          // quarteirão do parque
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const X = centro(i), Z = centro(j); blocos.push([X - MEIO, Z - MEIO, X + MEIO, Z + MEIO]); L.ped = (i >> 1) * 4 + (j >> 1);
    const cu = LADO / 4;
    L.caixa('calcada', X - MEIO, 0, Z - MEIO, X + MEIO, .18, Z + MEIO, '#ffffff', (w, d) => d < 1 ? [0, 0, cu, .05] : [0, 0, cu, cu]);
    // meio-fio
    for (const s of [-1, 1]) { L.caixa('liso', X - MEIO, 0, Z + s * (MEIO - .15) - .15, X + MEIO, .2, Z + s * (MEIO - .15) + .15, '#a7a2b0'); L.caixa('liso', X + s * (MEIO - .15) - .15, 0, Z - MEIO, X + s * (MEIO - .15) + .15, .2, Z + MEIO, '#a7a2b0'); }
    // mobiliário da calçada
    const par = i === praca[0] && j === praca[1];
    for (const s of [-1, 1]) for (let t = -14; t <= 14; t += 9.4) { if (R() < .8) inst.arvore.push({ x: X + t + entre(-.6, .6), z: Z + s * (MEIO - 1.4), s: entre(.8, 1.15), r: R() * 6 }); if (R() < .8) inst.arvore.push({ x: X + s * (MEIO - 1.4), z: Z + t + entre(-.6, .6), s: entre(.8, 1.15), r: R() * 6 }); }
    for (const [a, b] of [[-1, -1], [1, 1]]) { inst.poste.push({ x: X + a * (MEIO - 1), z: Z + b * (MEIO - 5.6), r: a > 0 ? 0 : Math.PI, s: 5 }, { x: X - a * (MEIO - 1), z: Z + b * 4.6, r: a > 0 ? Math.PI : 0, s: 5 }, { x: X + a * 4.6, z: Z + b * (MEIO - 1), r: b > 0 ? -Math.PI / 2 : Math.PI / 2, s: 5 }); }
    inst.hidrante.push({ x: X - MEIO + .9, z: Z + entre(-8, -5), r: -Math.PI / 2, s: .95 }, { x: X + entre(6, 9), z: Z + MEIO - .9, r: 0, s: .95 }); inst.correio.push({ x: X + MEIO - 1.1, z: Z + 18, r: Math.PI / 2, s: 1.45 }, { x: X - 18, z: Z - MEIO + 1.1, r: Math.PI, s: 1.45 }); inst.lixeira.push({ x: X + 18, z: Z - MEIO + 1.1, r: R() * 6, s: 1.02 }, { x: X - 18, z: Z + MEIO - 1.1, r: R() * 6, s: 1.02 }); if (!par) for (const s of [-1, 1]) if (R() < .6) inst.banco.push({ x: X + s * (MEIO - 1.3), z: Z + s * entre(9, 11), r: s > 0 ? -Math.PI / 2 : Math.PI / 2, s: 1.02 });
    if (par) { parque(X, Z); continue; }
    const v = R(), borda = i === 0 || j === 0 || i === N - 1 || j === N - 1;
    const lote = (a0, c0, a1, c1, h) => { const f = Math.floor(R() * 6); return predio(X + a0, Z + c0, X + a1, Z + c1, h, f, R() < .55); };
    const alt = () => borda ? entre(16, 34) : entre(20, 50);
    if ((i + j) % 3 === 0) { gerado('p1', X, Z, entre(66, 84), 0); for (const [a, b] of [[-15.6, -7], [15.6, 7], [-15.6, 7], [15.6, -7]]) inst.banco.push({ x: X + a, z: Z + b, r: a < 0 ? -Math.PI / 2 : Math.PI / 2 }); }
    else if (v < .42) { const q = [[-9.4, -9.4], [9.4, -9.4], [-9.4, 9.4], [9.4, 9.4]]; const tj = Math.floor(R() * 2); q.forEach(([a, b], k) => { if (k % 2 === tj) gerado('p2', X + a - (a > 0 ? .4 : -.4), Z + b, entre(29, 34), b > 0 ? 0 : 2); else if (R() < .45) gerado('p1', X + a, Z + b, entre(40, 46), 0); else lote(a - 8, b - 8, a + 8, b + 8, alt()); }); }
    else if (v < .72) { lote(-17.4, -17.4, 17.4, -2.2, alt()); if (R() < .5) lote(-17.4, 2.2, 17.4, 17.4, alt() * .8); else { gerado('p2', X - 9.4, Z + 9.4, 33, 0); lote(1.8, 2.2, 17.4, 17.4, alt()); } }
    else { lote(-17.4, -17.4, -2, 17.4, alt()); lote(2, -17.4, 17.4, 17.4, alt() + 8); }
  }
  function parque(X, Z) {
    const y = .19; L.chao('liso', X - 17.5, Z - 17.5, X + 17.5, Z + 17.5, y, '#7fb556');
    L.chao('liso', X - 17.5, Z - 1.6, X + 17.5, Z + 1.6, y + .01, '#e7d3b4'); L.chao('liso', X - 1.6, Z - 17.5, X + 1.6, Z + 17.5, y + .012, '#e7d3b4');
    L.geo('liso', cil(6.4, 6.4, .5, 36), X, .3, Z, '#e9dfe4'); L.geo('agua', new T.CircleGeometry(5.8, 36).rotateX(-Math.PI / 2), X, .56, Z, '#7cc8e8'); L.geo('liso', cil(.5, .8, 2, 14), X, 1.2, Z, '#efe6ea'); L.geo('liso', cil(2.2, .6, .5, 20), X, 2.3, Z, '#f5edf0'); L.geo('agua', new T.CircleGeometry(2, 20).rotateX(-Math.PI / 2), X, 2.56, Z, '#a6def2');
    col(X - 4.9, Z - 4.9, X + 4.9, Z + 4.9, .56, false);
    for (let i = 0; i < 26; i++) { const a = entre(4, 16) * (R() < .5 ? -1 : 1), b = entre(4, 16) * (R() < .5 ? -1 : 1); if (Math.hypot(a, b) > 8.5 && Math.min(Math.abs(a), Math.abs(b)) > 3) inst.arvore.push({ x: X + a, z: Z + b, s: entre(1, 1.55), r: R() * 6 }); }
    for (const [a, b, r] of [[8, 2.4, 0], [-8, -2.4, Math.PI], [2.4, -9, Math.PI / 2], [-2.4, 9, -Math.PI / 2]]) inst.banco.push({ x: X + a, z: Z + b, r });
    for (const [a, b] of [[-17.5, -17.5], [17.5, -17.5], [-17.5, 17.5], [17.5, 17.5]]) L.geo('liso', new T.SphereGeometry(1.3, 12, 8), X + a * .93, .7, Z + b * .93, '#5f9a48');
  }

  // ruas, faixas e travessias
  L.ped = 0;
  const E = N * PASSO / 2 + RUA / 2; L.chao('asfalto', -E, -E, E, E, 0, '#ffffff', [0, 0, E / 5, E / 5]);
  for (let k = 0; k <= N; k++) { const c = rua(k);
    for (let i = 0; i < N; i++) { const m = centro(i); L.ped = (k >> 1) * 4 + (i >> 1);
      for (const s of [-1, 1]) for (const d of [.13]) { L.chao('tinta', c + s * .22 - d / 2, m - MEIO + 5, c + s * .22 + d / 2, m + MEIO - 5, .015, '#f6b93b'); L.chao('tinta', m - MEIO + 5, c + s * .22 - d / 2, m + MEIO - 5, c + s * .22 + d / 2, .015, '#f6b93b'); }
      for (const s of [-1, 1]) { for (let a = -6.6; a <= 6.7; a += 1.2) { L.chao('tinta', c + a - .32, m + s * (MEIO - 2) - 1.4, c + a + .32, m + s * (MEIO - 2) + 1.4, .016, '#eeeaf2'); L.chao('tinta', m + s * (MEIO - 2) - 1.4, c + a - .32, m + s * (MEIO - 2) + 1.4, c + a + .32, .016, '#eeeaf2'); }
        L.chao('tinta', s < 0 ? c + .5 : c - 5.6, m + s * (MEIO - 4.2) - .2, s < 0 ? c + 5.6 : c - .5, m + s * (MEIO - 4.2) + .2, .016, '#eeeaf2'); L.chao('tinta', m + s * (MEIO - 4.2) - .2, s < 0 ? c - 5.6 : c + .5, m + s * (MEIO - 4.2) + .2, s < 0 ? c - .5 : c + 5.6, .016, '#eeeaf2'); }
      if (R() < .6) L.geo('tinta', new T.CircleGeometry(.42, 18).rotateX(-Math.PI / 2), c + entre(-4, 4), .017, m + entre(-14, 14), '#33343f');
    }
    for (let i = 0; i <= N; i++) { const d = rua(i); if (i < N && k < N) inst.semaforo.push({ x: c + RUA / 2 + 1, z: d + RUA / 2 + 1, r: 0 }); if (i > 0 && k > 0) inst.semaforo.push({ x: c - RUA / 2 - 1, z: d - RUA / 2 - 1, r: Math.PI }); }
  }
  // cais e mureta
  L.ped = 0;
  L.caixa('liso', -E - 4, -3, -E - 4, E + 4, -.02, E + 4, '#a39aa8');
  for (const s of [-1, 1]) { L.caixa('liso', -E - 4, 0, s * (E + 3.4) - .3, E + 4, 1, s * (E + 3.4) + .3, '#d9cfd8'); L.caixa('liso', s * (E + 3.4) - .3, 0, -E - 4, s * (E + 3.4) + .3, 1, E + 4, '#d9cfd8'); }

  const liso = new T.MeshStandardMaterial({ vertexColors: true, roughness: .78 });
  const g = new T.Group(); cena.add(g);
  FAC.forEach((f, i) => g.add(L.malha('f' + i, fachada(f))));
  g.add(L.malha('liso', liso), L.malha('loja', lojas()), L.malha('placa', placas(), false), L.malha('dupla', new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide })),
    L.malha('asfalto', asfalto(), false), L.malha('calcada', calcada(), false), L.malha('tinta', new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false),
    L.malha('agua', new T.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: .3 }), false), L.malha('luz', new T.MeshBasicMaterial({ vertexColors: true }), false));

  // mar e prédios ao longe
  const mar = new T.Mesh(new T.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x4f86b8, roughness: .22, metalness: .45 })); mar.position.y = -2.4; g.add(mar);
  const jan = tex(tela(128, 256, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 256); for (let y = 0; y < 20; y++) for (let x = 0; x < 9; x++) { g.fillStyle = R() < .2 ? '#fff1c9' : `rgba(92,112,170,${.35 + R() * .3})`; g.fillRect(6 + x * 13.4, 8 + y * 12.3, 8.6, 7.4); } }));
  const o = new T.Object3D(), nl = 210, longe = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), new T.MeshLambertMaterial({ map: jan }), nl);
  for (let i = 0; i < nl; i++) { const a = i / nl * Math.PI * 2 + entre(-.02, .02), d = entre(350, 560); o.position.set(Math.cos(a) * d, -3, Math.sin(a) * d); o.rotation.y = R() < .5 ? 0 : Math.PI / 2; o.scale.set(entre(18, 34), entre(34, 105) * (R() < .14 ? 1.7 : 1), entre(18, 34)); o.updateMatrix(); longe.setMatrixAt(i, o.matrix); longe.setColorAt(i, cor(um(['#c9a8c4', '#e0b3b0', '#a9aede', '#eec3ae', '#b8c4e6']))); }
  g.add(longe);

  // ---------- objetos repetidos ----------
  const pint = (geom, c) => { geom = geom.index ? geom.toNonIndexed() : geom; const k = cor(c), n = geom.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); geom.setAttribute('color', new T.BufferAttribute(a, 3)); geom.deleteAttribute('uv'); return geom; };
  const cx = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), J = (...a) => mergeGeometries(a);
  const pedaco = e => Math.floor((e.x + E) / 109) * 4 + Math.floor((e.z + E) / 109);
  const repetir = (lista, geom, mat, sombra = true, corDe) => {
    const tudo = new T.Group(), porPed = {}; lista.forEach((e, i) => (porPed[pedaco(e)] ??= []).push(e));
    for (const l of Object.values(porPed)) { const m = new T.InstancedMesh(geom, mat, l.length); l.forEach((e, i) => { o.position.set(e.x, e.y ?? .18, e.z); o.rotation.set(0, e.r || 0, 0); o.scale.setScalar(e.s || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (corDe) m.setColorAt(i, corDe(e)); }); m.castShadow = sombra; m.receiveShadow = true; m.computeBoundingSphere(); tudo.add(m); }
    g.add(tudo); return tudo; };
  const dins = [];                                                // [lista, matrizes, malha de perto, malha de longe, raios]
  function dinamico(lista, alto, baixo, mat, r1, r2, corDe) {
    const mats = lista.map(e => { o.position.set(e.x, e.y ?? .18, e.z); o.rotation.set(0, e.r || 0, 0); o.scale.setScalar(e.s || 1); o.updateMatrix(); return o.matrix.clone(); }), cores = corDe ? lista.map(corDe) : null;
    const mk = (geom, som) => { const m = new T.InstancedMesh(geom, mat, lista.length); m.castShadow = som; m.receiveShadow = true; m.frustumCulled = false; if (cores) cores.forEach((k, i) => m.setColorAt(i, k)); m.count = 0; g.add(m); return m; };
    dins.push({ lista, mats, cores, a: mk(alto, true), b: mk(baixo || alto, false), r1: r1 * r1, r2: r2 * r2 });
  }
  const copa = det => { const p = [], es = cor('#4f8f3c'), cl = cor('#a5d86c'), k3 = new T.Color();
    for (const [x, y, z, r] of [[0, 3.5, 0, 1.35], [.8, 3.0, .35, .95], [-.75, 3.1, -.3, 1], [.1, 3.05, -.85, .85], [-.1, 4.35, .25, .9], [-.2, 2.9, .9, .8]]) { let s = new T.IcosahedronGeometry(r, det); s.deleteAttribute('uv'); s.deleteAttribute('normal'); s = mergeVertices(s); const a = s.attributes.position; for (let i = 0; i < a.count; i++) { const v = new T.Vector3().fromBufferAttribute(a, i), k = 1 + .06 * Math.sin(v.x * 6 + v.y * 5) * Math.cos(v.z * 6); a.setXYZ(i, v.x * k, v.y * k, v.z * k); } s.computeVertexNormals(); s.translate(x, y, z); const q = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { k3.copy(es).lerp(cl, T.MathUtils.clamp((a.getY(i) - 2) / 3 * .75 + (s.attributes.normal.getY(i) + 1) * .17, 0, 1)); q.set([k3.r, k3.g, k3.b], i * 3); } s.setAttribute('color', new T.BufferAttribute(q, 3)); p.push(s.toNonIndexed()); }
    p.push(pint(cil(.12, .2, 2.8, 8).translate(0, 1.4, 0), '#7a5644')); return mergeVertices(J(...p)); };
  inst.arvore.forEach(e => e.cor = cor(um(['#ffffff', '#ffffff', '#f3ffd9', '#ffe2a8', '#ffd0d8'])));
  dinamico(inst.arvore, copa(leve ? 1 : 2), copa(leve ? 0 : 1), liso, leve ? 60 : 80, 300, e => e.cor);
  for (const [k, r] of [['poste', 190], ['hidrante', 90], ['correio', 110], ['lixeira', 95], ['banco', 110]]) dinamico(inst[k], kit[k], null, kit.mat, 62, leve ? r * .8 : r);
  { const p = new Float32Array(inst.poste.length * 3); inst.poste.forEach((e, i) => p.set([e.x, .18 + e.s * .87, e.z], i * 3)); const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(p, 3)); const halo = tex(tela(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,236,190,1)'); r.addColorStop(.25, 'rgba(255,205,130,.45)'); r.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); })); const m = new T.Points(b, new T.PointsMaterial({ map: halo, size: 2.1, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .8, fog: true })); m.frustumCulled = false; g.add(m); }
  repetir(inst.semaforo, J(pint(cil(.08, .12, 5.4, 8).translate(0, 2.7, 0), '#3b4a42'), pint(cx(4.2, .1, .1, -2, 5.3, 0), '#3b4a42'), pint(cx(.1, .1, 4.2, 0, 5.1, -2), '#3b4a42'), pint(cx(.42, 1.1, .36, -4, 4.8, 0), '#f0b42e'), pint(cx(.36, 1.1, .42, 0, 4.6, -4), '#f0b42e')), liso);
  const obst = (l, r, h) => { for (const e of l) col(e.x - r, e.z - r, e.x + r, e.z + r, .18 + h * 1, false); };
  obst(inst.arvore, .2, 2.6); obst(inst.poste, .16, 4.6); obst(inst.hidrante, .24, .9); obst(inst.correio, .42, 1.42); obst(inst.lixeira, .36, 1); obst(inst.semaforo, .14, 5.2);
  for (const e of inst.banco) { const q = Math.abs(Math.sin(e.r)) > .7; col(e.x - (q ? .3 : .7), e.z - (q ? .7 : .3), e.x + (q ? .3 : .7), e.z + (q ? .7 : .3), .18 + .5, false); }
  const luzes = ['z', 'x'].map(ax => [0, 1].map(v => { const pos = ax === 'z' ? [[-4, 4.8 + (v ? -.33 : .33), .2], [-4, 4.8 + (v ? -.33 : .33), -.2]] : [[.2, 4.6 + (v ? -.33 : .33), -4], [-.2, 4.6 + (v ? -.33 : .33), -4]]; return repetir(inst.semaforo, J(...pos.map(p => new T.SphereGeometry(.13, 7, 5).translate(...p))), new T.MeshBasicMaterial({ color: v ? 0x36ff8a : 0xff3148 }), false); }));

  // prédios gerados: perto = detalhado, longe = leve
  const lod = ['p1', 'p2'].map(k => { const l = inst[k], P = predios[k]; const mk = (geom, q, som) => { const m = new T.InstancedMesh(geom, P.mat, q); m.count = 0; m.castShadow = som; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; }; const q = leve ? 2 : 6; return { l, q, perto: mk(P.alto, q, true), longe: mk(P.baixo, l.length, true), mats: l.map(e => { o.position.set(e.x, e.y, e.z); o.rotation.set(0, e.r, 0); o.scale.setScalar(e.s); o.updateMatrix(); return o.matrix.clone(); }) }; });
  let tLod = 0;

  // ---------- trânsito ----------
  const vivos = [], parados = [], CORES = ['#e83e6b', '#2f86d8', '#f7f5fa', '#3c3e52', '#2fae8c', '#8a5cc4', '#f0702f', '#b9bdca', '#d6263a'];
  const pinta = e => { e.cor = e.taxi ? '#ffbe14' : um(CORES); return e; };
  for (let k = 0; k <= N; k++) for (const ax of ['x', 'z']) for (const s of [-1, 1]) for (let n = 0; n < (leve ? 1 : 2); n++) vivos.push(pinta({ ax, s, via: rua(k) + (ax === 'z' ? -1 : 1) * s * 3.1, t: -E + (n + R()) * E, v: 0, max: entre(7, 10.5), taxi: R() < .45 }));
  for (let k = 0; k <= N; k++) for (let i = 0; i < N; i++) for (const ax of ['x', 'z']) for (const s of [-1, 1]) if (R() < .5 && !(k === 0 && s < 0) && !(k === N && s > 0)) { const m = centro(i) + entre(-11, 11), c = rua(k) + s * 6.7; const e = ax === 'z' ? { x: c, z: m, r: s > 0 ? Math.PI : 0 } : { x: m, z: c, r: s > 0 ? Math.PI / 2 : -Math.PI / 2 }; e.y = 0; e.taxi = R() < .15; parados.push(pinta(e)); const [a, b] = ax === 'z' ? [.95, 2.15] : [2.15, .95]; col(e.x - a, e.z - b, e.x + a, e.z + b, 1.4, false); }
  const movel = [];                                               // [malha, lista de carros]
  const pecasCarro = carroGLB ? [[carroGLB.geo, carroGLB.mat, () => true], [carroGLB.placa, brilhante(true), e => e.taxi]]
    : (() => { const a = carro(false), b = carro(true); return [[a.pintura, brilhante(false), () => true], [a.det, brilhante(true), e => !e.taxi], [b.det, brilhante(true), e => e.taxi]]; })();
  function brilhante(v) { return new T.MeshStandardMaterial({ vertexColors: v, roughness: .32, metalness: .1 }); }
  pecasCarro.forEach(([geom, mat, f], n) => {
    dinamico(parados.filter(f), geom, null, mat, 65, leve ? 130 : 190, n ? null : e => cor(e.cor));
    const l = vivos.filter(f), m = new T.InstancedMesh(geom, mat, l.length); if (!n) { l.forEach((e, i) => m.setColorAt(i, cor(e.cor))); m.colorido = true; } l.forEach(e => e.kor ??= cor(e.cor)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); movel.push([m, l]);
  });
  const verde = ax => { const t = relogio % 20; return ax === 'z' ? t < 8.5 : t > 10 && t < 18.5; };
  let relogio = 0;
  const caixaDe = c => { const z = c.ax === 'z', a = z ? .95 : 2.15, b = z ? 2.15 : .95, x = z ? c.via : c.t, q = z ? c.t : c.via; return { x0: x - a, x1: x + a, z0: q - b, z1: q + b, top: 1.4, sobe: false, vx: z ? 0 : c.v * c.s, vz: z ? c.v * c.s : 0 }; };
  const carrosPerto = p => { const l = []; for (const c of vivos) { const x = c.ax === 'z' ? c.via : c.t, z = c.ax === 'z' ? c.t : c.via; if (Math.abs(x - p.x) < 5 && Math.abs(z - p.z) < 5) l.push(caixaDe(c)); } return l; };

  function atualizar(dt, p, noChao) {
    relogio += dt;
    for (const ax of ['z', 'x']) { const i = ax === 'z' ? 0 : 1, v = verde(ax); luzes[i][0].visible = !v; luzes[i][1].visible = v; }
    for (const c of vivos) {
      let alvo = c.max; const pos = c.t * c.s;                      // pos cresce no sentido da via
      for (let k = 0; k <= N; k++) { const d = (rua(k) - RUA / 2 - 3.9) - pos - 2.2; if (d > -.6 && d < 9 && !verde(c.ax)) alvo = Math.min(alvo, Math.max(0, d * 1.1)); }
      for (const q of vivos) if (q !== c && q.ax === c.ax && q.via === c.via) { const d = q.t * q.s - pos; if (d > 0) alvo = Math.min(alvo, Math.max(0, (d - 6) * 1.2)); }
      if (noChao && p.y < 1.2) { const lat = Math.abs((c.ax === 'z' ? p.x : p.z) - c.via), d = (c.ax === 'z' ? p.z : p.x) * c.s - pos; if (lat < 1.9 && d > 0 && d < 13) alvo = Math.min(alvo, Math.max(0, (d - 4.4) * 1.3)); }
      c.v += T.MathUtils.clamp(alvo - c.v, -16 * dt, 5 * dt); c.t += c.v * c.s * dt; if (Math.abs(c.t) > E - 3 && c.t * c.s > 0) c.t = -c.t;
    }
    for (const [m, l] of movel) { let i = 0; l.forEach(c => { if (Math.hypot((c.ax === 'z' ? c.via : c.t) - p.x, (c.ax === 'z' ? c.t : c.via) - p.z) > (leve ? 140 : 210)) return; o.scale.setScalar(1); if (c.ax === 'z') { o.position.set(c.via, 0, c.t); o.rotation.set(0, c.s > 0 ? 0 : Math.PI, 0); } else { o.position.set(c.t, 0, c.via); o.rotation.set(0, c.s > 0 ? Math.PI / 2 : -Math.PI / 2, 0); } o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (m.colorido) m.setColorAt(i, c.kor); i++; }); m.count = i; m.instanceMatrix.needsUpdate = true; if (m.colorido) m.instanceColor.needsUpdate = true; }
    if ((tLod -= dt) < 0) { tLod = .5;
      for (const d of dins) { let a = 0, b = 0; for (let i = 0; i < d.lista.length; i++) { const e = d.lista[i], q = (e.x - p.x) ** 2 + (e.z - p.z) ** 2; if (q < d.r1) { d.a.setMatrixAt(a, d.mats[i]); if (d.cores) d.a.setColorAt(a, d.cores[i]); a++; } else if (q < d.r2) { d.b.setMatrixAt(b, d.mats[i]); if (d.cores) d.b.setColorAt(b, d.cores[i]); b++; } } d.a.count = a; d.b.count = b; for (const m of [d.a, d.b]) { m.instanceMatrix.needsUpdate = true; if (d.cores) m.instanceColor.needsUpdate = true; } }
      for (const d of lod) { const ord = d.l.map((e, i) => [Math.hypot(e.x - p.x, e.z - p.z), i]).sort((a, b) => a[0] - b[0]); let a = 0, b = 0; ord.forEach(([dist, i], k) => { if (k < d.q && dist < 75) d.perto.setMatrixAt(a++, d.mats[i]); else d.longe.setMatrixAt(b++, d.mats[i]); }); d.perto.count = a; d.longe.count = b; d.perto.instanceMatrix.needsUpdate = d.longe.instanceMatrix.needsUpdate = true; } }
  }
  const noBloco = (x, z) => { const f = v => { const m = ((v + N * PASSO / 2) % PASSO + PASSO) % PASSO; return m > RUA / 2 && m < PASSO - RUA / 2; }; return Math.abs(x) < N * PASSO / 2 && Math.abs(z) < N * PASSO / 2 && f(x) && f(z); };

  // busca rápida das caixas perto de um ponto
  const CEL = 12, grade = new Map(), ch = (a, b) => a * 1000 + b;
  for (const b of caixas) for (let a = Math.floor((b.x0 - 1.5) / CEL); a <= Math.floor((b.x1 + 1.5) / CEL); a++) for (let c = Math.floor((b.z0 - 1.5) / CEL); c <= Math.floor((b.z1 + 1.5) / CEL); c++) { const k = ch(a, c); grade.has(k) ? grade.get(k).push(b) : grade.set(k, [b]); }
  const perto = (x, z) => grade.get(ch(Math.floor(x / CEL), Math.floor(z / CEL))) || [];
  const altas = caixas.filter(b => b.sobe && b.top > 12);
  return { grupo: g, caixas, altas, perto, carrosPerto, pontos, atualizar, noBloco, praca: [centro(praca[0]), centro(praca[1])] };
}

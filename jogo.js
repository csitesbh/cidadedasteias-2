// Cidade das Teias: a heroína, a física, a câmera e as regras do jogo.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { criarCidade, criarMateriais, ceu, FOCO, NEBLINA, LIMITE, RUA, PASSO, N, rua, R } from './cidade.js';
import { criarTexturas } from './texturas.js';
import { lerCarro } from './carro.js';

const $ = id => document.getElementById(id);
const TESTE = location.hash === '#teste';
const TOQUE = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window && innerWidth < 1100;
const { clamp, lerp } = T.MathUtils, PI = Math.PI;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), CIMA = V(0, 1, 0);
const rumo = a => V(Math.sin(a), 0, Math.cos(a)), giroDe = v => Math.atan2(v.x, v.z);
const dAng = (a, b) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };
const suave = (k, dt) => 1 - Math.exp(-k * dt);
const baseQ = (frente, cima, q = new T.Quaternion()) => { const y = cima.clone().normalize(), x = y.clone().cross(frente).normalize(), z = x.clone().cross(y); return q.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); };

// ------------------------------------------------------------ carregar
const ARQUIVOS = { heroi: ['heroi.json', 5034347], heroiT: ['heroi.jpg', 815821], p1: ['predio1.json', 645331], p1l: ['predio1_leve.json', 199387], p1T: ['predio1.jpg', 528502], p2: ['predio2.json', 828599], p2l: ['predio2_leve.json', 234419], p2T: ['predio2.jpg', 786294], kit: ['kit.json', 212979], kitT: ['kit.jpg', 199316], relevo: ['relevo.json', 98427], carro: ['carro.json', 274545] };
const total = Object.values(ARQUIVOS).reduce((s, a) => s + a[1], 0); let baixado = 0;
const anda = p => { $('barra').style.width = p + '%'; $('carga').setAttribute('aria-valuenow', Math.round(p)); };
async function baixar([nome]) {
  const r = await fetch(nome); if (!r.ok) throw new Error('Não consegui baixar ' + nome);
  const soma = n => { baixado += n; anda(4 + Math.min(1, baixado / total) * 66); };
  if (!r.body) { const b = await r.arrayBuffer(); soma(b.byteLength); return new Uint8Array(b); }
  const lei = r.body.getReader(), partes = []; let n = 0;
  for (;;) { const { done, value } = await lei.read(); if (done) break; partes.push(value); n += value.length; soma(value.length); }
  const t = new Uint8Array(n); let o = 0; for (const p of partes) { t.set(p, o); o += p.length; } return t;
}
const texturaDe = async b => { const t = new T.Texture(await createImageBitmap(new Blob([b], { type: 'image/jpeg' }))); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
const lerGLB = b => { const t = atob(JSON.parse(new TextDecoder().decode(b)).glb), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new GLTFLoader().parseAsync(u.buffer, ''); };   // modelos 3D guardados em texto (base64)
const geosDe = g => { const r = {}; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) r[o.name] = o.geometry.clone().applyMatrix4(o.matrixWorld); }); return r; };

let renderer, cena, cam, sol, cid, heroi, corpo, mixer, ac = {}, ossos = {}, nivel = 0;
const DIRSOL = V(.55, .78, .42).normalize(), RS = TOQUE ? 46 : 68;

async function iniciar() {
  const canvas = $('tela');
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TESTE });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  cena = new T.Scene(); cena.fog = new T.Fog(NEBLINA, 110, 620); cam = new T.PerspectiveCamera(60, 1, .12, 1300);
  const pr = Object.entries(ARQUIVOS).map(async ([k, a]) => [k, await baixar(a)]);
  const fonte = Promise.race([document.fonts.load('40px "Lilita One"'), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  const A = Object.fromEntries(await Promise.all(pr)); await fonte;

  ceu(renderer, cena, DIRSOL, TOQUE ? 512 : 1024); cena.environmentIntensity = .7;
  sol = new T.DirectionalLight(0xffe2bd, 3.1); sol.castShadow = true; const m = TOQUE ? 1024 : 2048; sol.shadow.mapSize.set(m, m);
  Object.assign(sol.shadow.camera, { left: -RS, right: RS, top: RS, bottom: -RS, near: 1, far: 320 }); sol.shadow.bias = -.0006; sol.shadow.normalBias = .05; cena.add(sol, sol.target);
  cena.add(new T.HemisphereLight(0xffeef0, 0xe0a98f, 1));

  const [gh, g1, g1l, g2, g2l, gk, tH, t1, t2, tk] = await Promise.all([lerGLB(A.heroi), lerGLB(A.p1), lerGLB(A.p1l), lerGLB(A.p2), lerGLB(A.p2l), lerGLB(A.kit), texturaDe(A.heroiT), texturaDe(A.p1T), texturaDe(A.p2T), texturaDe(A.kitT)]);
  const so = g => Object.values(geosDe(g))[0], mt = t => new T.MeshStandardMaterial({ map: t, roughness: .75 });
  const kit = geosDe(gk); kit.mat = mt(tk);
  let feito = 70; const tique = () => { anda(feito = Math.min(94, feito + 1.9)); return new Promise(r => setTimeout(r)); }; await tique(); const tx = criarTexturas(renderer, TOQUE); await tique(); const mats = await criarMateriais(tx, TOQUE, tique);
  cid = criarCidade(cena, { p1: { alto: so(g1), baixo: so(g1l), mat: mt(t1) }, p2: { alto: so(g2), baixo: so(g2l), mat: mt(t2) } }, kit, JSON.parse(new TextDecoder().decode(A.relevo)), mats, tx, TOQUE, lerCarro(JSON.parse(new TextDecoder().decode(A.carro)), TOQUE));
  montarHeroi(gh, tH); montarSombra(); montarEfeitos(); R.por(TOQUE ? 1990528305 : -296202187); montarEstrelas(); ajustarTela(); addEventListener('resize', ajustarTela);
  await tique(); recomecar(); if (!TESTE) carregarSalvo(); passo(1 / 60); await renderer.compileAsync(cena, cam); await tique(); desenhar();
  anda(100); await new Promise(r => setTimeout(r, TESTE ? 0 : 380)); document.body.className = 'titulo';
}

function ajustarTela() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, TOQUE ? 1.6 : 2) * [1, .82, .68, .56][Math.min(nivel, 3)];
  renderer.setPixelRatio(TESTE ? 1 : dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
}

// ------------------------------------------------------------ heroína
const ESC = 1.5, CENTRO = .86;                                   // escala e altura do centro do corpo
function montarHeroi(g, mapa) {
  const bruto = Object.fromEntries(g.animations.map(a => [a.name, a]));
  heroi = new T.Group(); corpo = g.scene; corpo.scale.setScalar(ESC); corpo.position.y = -CENTRO; heroi.add(corpo); cena.add(heroi);
  const mat = new T.MeshStandardMaterial({ map: mapa, roughness: .6 });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.) * vec3(.34, .22, .26);\n#include <opaque_fragment>'); };
  corpo.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } if (o.isBone) ossos[o.name.replace('mixamorig', '')] = o; });
  mixer = new T.AnimationMixer(corpo);
  // corta, centraliza e (se pedido) espelha um movimento; os ossos esquerdo/direito são simétricos
  const clipe = (nome, { de = 0, ate = 99, xz = 'zero', y = null, espelho = false } = {}) => {
    const c = bruto[nome]; ate = Math.min(ate, c.duration); const n = Math.max(2, Math.round((ate - de) * 30) + 1), t = Float32Array.from({ length: n }, (_, i) => i * (ate - de) / (n - 1)), trilhas = [];
    for (const tr of c.tracks) {
      const q = tr.name.endsWith('.quaternion'), h = tr.name === 'mixamorigHips.position'; if (!q && !h) continue;
      const it = tr.createInterpolant(), k = q ? 4 : 3, v = new Float32Array(n * k); let nm = tr.name;
      for (let i = 0; i < n; i++) v.set(it.evaluate(de + t[i]), i * k);
      if (espelho) { nm = nm.replace(/Left|Right/, s => s === 'Left' ? 'Right' : 'Left'); for (let i = 0; i < n; i++) if (q) { v[i * 4 + 1] *= -1; v[i * 4 + 2] *= -1; } else v[i * 3] *= -1; }
      if (h) { const x0 = v[0], z0 = v[1], dx = v[(n - 1) * 3] - x0, dz = v[(n - 1) * 3 + 1] - z0;   // eixos do quadril: x, z, -altura
        for (let i = 0; i < n; i++) { const f = i / (n - 1), j = i * 3; if (xz === 'zero') v[j] = v[j + 1] = 0; else if (xz === 'reta') { v[j] -= x0 + dx * f; v[j + 1] -= z0 + dz * f; } else { v[j] -= x0; v[j + 1] -= z0; } if (y !== null) v[j + 2] = typeof y === 'number' ? -y : v[j + 2] - y.mais; } }
      trilhas.push(new (q ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack)(nm, t, v));
    }
    return new T.AnimationClip(nome, ate - de, trilhas);
  };
  const L = {
    parada: clipe('parada', { xz: 'solto' }), andar: clipe('andar', { xz: 'reta' }), correr: clipe('correr', { xz: 'reta' }),
    pula: clipe('pular', { de: .72, ate: 1.36, y: .57 }), salta: clipe('saltar', { de: .02, ate: .68, y: .57 }), cai: clipe('caindo', { y: .55 }),
    pousa: clipe('pousar', { de: .12, ate: 1.75, xz: 'solto' }), pousaHeroi: clipe('soltar', { de: 1.5, ate: 2.4, y: { mais: -1.36 } }),
    solta: clipe('soltar', { de: 1.0, ate: 1.62, y: .55 }), soltaE: clipe('soltar', { de: 1.0, ate: 1.62, y: .55, espelho: true }),
    atiraD: clipe('teia_ar', { de: .14, ate: .95, y: .6 }), atiraE: clipe('teia_ar', { de: .14, ate: .95, y: .6, espelho: true }),
    balancaE: clipe('balancar', { de: 0, ate: 1.18, y: .6 }), balancaD: clipe('balancar', { de: 0, ate: 1.18, y: .6, espelho: true }),
    pendurada: clipe('pendurada', { y: .6 }), agarra: clipe('agarrar', { de: .62, ate: 1.25, y: .6 }), escalaIni: clipe('subir_ini', { de: .18, ate: 1.2, y: .6 }),
    escala: clipe('subir', { xz: 'reta' }), lanca: clipe('teia', { de: .4, ate: 2.05, xz: 'solto' }), vitoria: clipe('vitoria', { xz: 'solto' })
  };
  for (const [k, c] of Object.entries(L)) ac[k] = mixer.clipAction(c);
}
let atual = null;
function tocar(n, { f = .16, v = 1, uma = false, t0 = 0, de_novo = false } = {}) {
  const a = ac[n]; if (atual === a && !de_novo) { a.timeScale = v; return a; }
  const ant = atual; a.reset(); a.time = t0; a.setLoop(uma ? T.LoopOnce : T.LoopRepeat, uma ? 1 : Infinity); a.clampWhenFinished = uma; a.timeScale = v; a.setEffectiveWeight(1); a.play();
  if (ant && ant !== a) a.crossFadeFrom(ant, f, false); atual = a; return a;
}

// ------------------------------------------------------------ sombra dela no chão
// O corpo é desenhado de verdade, visto do sol, numa imagem pequena; essa silhueta é deitada no chão, com a borda mais macia longe dos pés.
// Aparece no sol e também na sombra dos prédios, e some quando ela sai do chão.
const sombra = { f: 0 };
function montarSombra() {
  const S = TOQUE ? 256 : 512, NX = TOQUE ? 7 : 10, NY = TOQUE ? 9 : 14; sombra.rt = new T.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  sombra.cam = new T.OrthographicCamera(-1.25, 1.25, 1.3, -1.3, .1, 24); sombra.cam.layers.set(3); corpo.traverse(o => { if (o.isMesh) o.layers.enable(3); });
  sombra.preto = new T.MeshBasicMaterial({ color: 0, fog: false, toneMapped: false });
  const g = new T.PlaneGeometry(1, 1, NX, NY), n = g.attributes.position.count; g.setAttribute('ve', new T.BufferAttribute(new Float32Array(n), 1)); g.attributes.position.setUsage(T.DynamicDrawUsage);
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: false, uniforms: { sil: { value: sombra.rt.texture }, f: { value: 0 }, pes: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4()] } },
    vertexShader: 'attribute float ve;varying vec2 u;varying float vv;varying vec3 w;void main(){u=uv;vv=ve;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D sil;uniform float f;uniform vec4 pes[3];varying vec2 u;varying float vv;varying vec3 w;
    void main(){float r=mix(.004,.040,smoothstep(.22,1.,u.y)),l=mix(.4,3.2,smoothstep(.22,1.,u.y)),a=0.;
    for(int i=0;i<12;i++){float t=float(i)*2.39996,d=sqrt((float(i)+.5)/12.);a+=textureLod(sil,u+vec2(cos(t),sin(t))*d*r,l).a;}a/=12.;
    a*=mix(.70,.46,smoothstep(.25,1.,u.y));                                    // mais forte perto dos pés
    for(int i=0;i<3;i++){vec2 q=w.xz-pes[i].xz;float c=max(0.,1.-dot(q,q)/(pes[i].w*pes[i].w));a=1.-(1.-a)*(1.-c*c*pes[i].y);}
    vec2 b=smoothstep(vec2(0.),vec2(.05),u)*smoothstep(vec2(0.),vec2(.05),1.-u);gl_FragColor=vec4(.030,.018,.055,a*f*vv*b.x*b.y);}` });
  sombra.m = new T.Mesh(g, mat); sombra.m.frustumCulled = false; sombra.m.matrixAutoUpdate = false; sombra.m.renderOrder = 4; cena.add(sombra.m);
}
const vS = V(), vD = V(), vC = V();
function passoSombra(dt) {
  const s = sombra, e = h.est, chao = piso(h.p.x, h.p.y + (e === 'chao' ? 0 : .1), h.p.z), alt = vis.p.y - CENTRO - chao, quer = e === 'parede' ? 0 : 1 - T.MathUtils.smoothstep(alt, .06, .62);
  s.f = lerp(s.f, quer, suave(quer < s.f ? 30 : 16, dt)); if (s.f < .015 && quer === 0) s.f = 0; const m = s.m, mt = m.material.uniforms; m.visible = s.f > 0; mt.f.value = s.f;
  const parede = e === 'parede' || e === 'topo'; if (parede !== s.parede) { s.parede = parede; corpo.traverse(o => { if (o.isMesh) o.castShadow = parede; }); }     // na parede, usa a sombra do sol
  if (!m.visible) return;
  const c = s.cam; c.position.copy(vis.p).addScaledVector(DIRSOL, 12); c.up.set(0, 1, 0); c.lookAt(vis.p); c.updateMatrixWorld(); vD.setFromMatrixColumn(c.matrixWorld, 0); vC.setFromMatrixColumn(c.matrixWorld, 1);
  const p = m.geometry.attributes.position, ve = m.geometry.attributes.ve, u = m.geometry.attributes.uv; for (let i = 0; i < p.count; i++) {
    vS.copy(vis.p).addScaledVector(vD, (u.getX(i) - .5) * 2.5).addScaledVector(vC, (u.getY(i) - .5) * 2.6); let y = chao, x = 0, z = 0, v = 1; for (let k = 0; k < 2; k++) { const t = (vS.y - y) / DIRSOL.y; x = vS.x - DIRSOL.x * t; z = vS.z - DIRSOL.z * t; if (!k) { const g = piso(x, chao - .3, z); if (g < chao - .5) v = 0; else y = g; } }
    p.setXYZ(i, x, y + .026, z); ve.setX(i, v); } p.needsUpdate = ve.needsUpdate = true;
  ['Left', 'Right'].forEach((l, i) => { const a = ossos[l + 'Foot'].getWorldPosition(vS), b = ossos[l + 'ToeBase']?.getWorldPosition(vC) || a, y = Math.min(a.y - .13, b.y - .03) - chao; mt.pes.value[i].set((a.x + b.x) / 2, .62 * (1 - T.MathUtils.smoothstep(y, .03, .30)), (a.z + b.z) / 2, .30); });
  mt.pes.value[2].set(vis.p.x, .46, vis.p.z, .74);                            // mancha macia embaixo do corpo todo
}
function desenharSilhueta() {
  if (!sombra.m.visible) return; const r = renderer, fundo = cena.background, sm = r.shadowMap.autoUpdate; cena.background = null; cena.overrideMaterial = sombra.preto; r.shadowMap.autoUpdate = false; r.setRenderTarget(sombra.rt); r.setClearColor(0, 0); r.clear(); r.render(cena, sombra.cam);
  r.setRenderTarget(null); cena.overrideMaterial = null; cena.background = fundo; r.shadowMap.autoUpdate = sm;
}

// ------------------------------------------------------------ entrada
const tecla = {}, ent = { x: 0, y: 0, m: 0, pulo: false, puloAgora: false, teiaAgora: false }, joy = { id: null, x: 0, y: 0 };
const MAPA = { ArrowUp: 'c', KeyW: 'c', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'e', KeyA: 'e', ArrowRight: 'd', KeyD: 'd', Space: 'pulo', KeyE: 'teia', Enter: 'teia', ControlLeft: 'teia', ShiftLeft: 'devagar' };
addEventListener('keydown', e => {
  const k = MAPA[e.code]; if (e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) pausar(); return; } if (e.code === 'KeyM' && !e.repeat) { $('bmus').click(); return; }
  if (!k) return; if (modo !== 'titulo' && modo !== 'fim') e.preventDefault(); if (e.repeat) return; tecla[k] = true; if (modo !== 'jogo') return;
  if (k === 'pulo') ent.puloAgora = true; if (k === 'teia') ent.teiaAgora = true;
});
addEventListener('keyup', e => { const k = MAPA[e.code]; if (k) tecla[k] = false; });
addEventListener('blur', () => { for (const k in tecla) tecla[k] = false; });
function lerEntrada() {
  let x = (tecla.d ? 1 : 0) - (tecla.e ? 1 : 0) + joy.x, y = (tecla.c ? 1 : 0) - (tecla.b ? 1 : 0) + joy.y; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  if (modo === 'fim') { ent.x = ent.y = ent.m = 0; ent.pulo = ent.puloAgora = ent.teiaAgora = false; return; }
  ent.x = x; ent.y = y; ent.m = Math.min(1, m); ent.pulo = !!tecla.pulo;
}
let arrasto = null, semArrasto = 9;
function ligarToque() {
  const c = $('tela'); addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('pointerdown', e => {
    if (modo !== 'jogo') return; c.setPointerCapture?.(e.pointerId);
    if (e.pointerType === 'touch' && e.clientX < innerWidth * .46 && joy.id === null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; const b = $('joy'); b.style.left = e.clientX + 'px'; b.style.top = e.clientY + 'px'; b.classList.add('on'); }
    else arrasto = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  c.addEventListener('pointermove', e => {
    if (e.pointerId === joy.id) { let x = e.clientX - joy.ox, y = e.clientY - joy.oy; const m = Math.hypot(x, y), r = 56; if (m > r) { x *= r / m; y *= r / m; } joy.x = x / r; joy.y = -y / r; if (Math.hypot(joy.x, joy.y) < .16) joy.x = joy.y = 0; $('joyb').style.transform = `translate(${x}px,${y}px)`; }
    else if (arrasto && e.pointerId === arrasto.id) { const k = e.pointerType === 'touch' ? .0062 : .0046; C.y -= (e.clientX - arrasto.x) * k; C.p = clamp(C.p + (e.clientY - arrasto.y) * k * .8, -.95, 1.1); arrasto.x = e.clientX; arrasto.y = e.clientY; semArrasto = 0; }
  });
  const fim = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; $('joy').classList.remove('on'); $('joyb').style.transform = ''; } if (arrasto && e.pointerId === arrasto.id) arrasto = null; };
  c.addEventListener('pointerup', fim); c.addEventListener('pointercancel', fim);
  const bt = (id, k, agora) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); tecla[k] = true; if (modo === 'jogo') ent[agora] = true; b.classList.add('on'); }); const s = () => { tecla[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', s); b.addEventListener('pointercancel', s); };
  bt('bpulo', 'pulo', 'puloAgora'); bt('bteia', 'teia', 'teiaAgora');
}

// ------------------------------------------------------------ mundo: chão e paredes
let extras = [];
const perto = (x, z) => { const l = cid.perto(x, z); return extras.length ? l.concat(extras) : l; };
function piso(x, y, z) {
  let g = cid.noBloco(x, z) ? .18 : 0; piso.dono = null;
  for (const b of perto(x, z)) if (x > b.x0 - .1 && x < b.x1 + .1 && z > b.z0 - .1 && z < b.z1 + .1) {
    let t = b.top; if (b.g) t = Math.max(b.g.piso(x, z), b.teto ?? -9); else if (b.mureta && Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z) < .42) t += b.mureta;
    if (t <= y + .68 && t > g) { g = t; piso.dono = b; }
  }
  return g;
}
function colide(p, r = .38, alt = 1.45) {
  let bat = null;
  for (const b of perto(p.x, p.z)) {
    if (p.y >= b.top - .66 || b.piso !== undefined && p.y + alt < b.piso) continue;
    const a = p.x - b.x0 + r, c = b.x1 + r - p.x, d = p.z - b.z0 + r, e = b.z1 + r - p.z; if (a <= 0 || c <= 0 || d <= 0 || e <= 0) continue;
    const m = Math.min(a, c, d, e), n = V(); if (m === a) { p.x = b.x0 - r; n.x = -1; } else if (m === c) { p.x = b.x1 + r; n.x = 1; } else if (m === d) { p.z = b.z0 - r; n.z = -1; } else { p.z = b.z1 + r; n.z = 1; }
    if (!bat || b.sobe) bat = { b, n };
  }
  const L = LIMITE - .6; p.x = clamp(p.x, -L, L); p.z = clamp(p.z, -L, L); return bat;
}
const plano = (b, n) => n.x > 0 ? b.x1 : n.x < 0 ? b.x0 : n.z > 0 ? b.z1 : b.z0;
const topoDe = b => Math.max(b.top + (b.mureta || 0), b.teto ?? -9);
function relevoEm(b, p, n) {                                       // quanto a parede avança em relação à caixa
  if (b.g) { const d = b.g.parede(p.x, p.y, p.z, n.x, n.z); return d ? d - Math.abs(plano(b, n) - (n.x ? b.g.x : b.g.z)) : 0; }
  if (b.loja && p.y > 1.9 && p.y < 4.8) return .98; return p.y > b.top - .9 ? .44 : .15;
}

// ------------------------------------------------------------ estado da heroína
const G = 23, h = { p: V(), v: V(), yaw: 0, est: 'chao', n: V(0, 0, 1), frente: V(0, 1, 0), t: 0 };
const vis = { p: V(), q: new T.Quaternion(), dp: V() };             // desl: diferença que some aos poucos entre um estado e outro
const alvo = { p: V(), q: new T.Quaternion() };
let modo = 'carregando', tempo = 0, tremor = 0;
const mudar = e => { h.est = e; h.t = 0; };
const dirEntrada = () => ent.m < .15 ? null : rumo(C.y).multiplyScalar(ent.y).add(V(-Math.cos(C.y), 0, Math.sin(C.y)).multiplyScalar(ent.x)).normalize();

function pular(fx = 0, fz = 0, vy = 9.6) {
  h.v.set(fx, vy, fz); mudar('ar'); h.origem = 'pulo'; h.usouPulo = true; som.pulo();
  if (Math.hypot(fx, fz) > 5) tocar('salta', { f: .08, uma: true, v: .85, de_novo: true }); else tocar('pula', { f: .08, uma: true, v: .8, de_novo: true });
}
function passoChao(dt) {
  const d = dirEntrada(); let quero = 0; h.anda = d ? (h.anda || 0) + dt : 0;
  if (h.trava > 0) h.trava -= dt;
  if (d && !(h.trava > 0 && h.duro) && !(h.lanca > .5)) quero = tecla.devagar || (joy.id !== null ? ent.m < .62 : h.anda < .26) ? 2.5 : 8.2;
  const atualV = Math.hypot(h.v.x, h.v.z); let nv = atualV < quero ? Math.min(quero, atualV + 24 * dt) : Math.max(quero, atualV - 34 * dt);
  if (d) h.yaw += dAng(h.yaw, giroDe(d)) * suave(11, dt);
  const r = rumo(h.yaw); h.v.set(r.x * nv, 0, r.z * nv); h.p.addScaledVector(h.v, dt); h.andou = (h.andou || 0) + nv * dt;
  const dono = h.dono; if (dono?.vx !== undefined) { h.p.x += dono.vx * dt; h.p.z += dono.vz * dt; }
  const bat = colide(h.p);
  if (bat && d && bat.b.sobe && topoDe(bat.b) - h.p.y > 2 && d.dot(bat.n) < -.55) { h.empurra = (h.empurra || 0) + dt; if (h.empurra > .1) return grudar(bat.b, bat.n, false); } else h.empurra = 0;
  const g = piso(h.p.x, h.p.y, h.p.z); h.dono = piso.dono;
  if (g < h.p.y - .5) { mudar('ar'); h.origem = 'queda'; h.v.y = 0; tocar('cai', { f: .3 }); return; }
  h.p.y = g;
  if (ent.puloAgora) return pular(h.v.x * 1.12 + (dono?.vx || 0), h.v.z * 1.12 + (dono?.vz || 0), nv > 5 ? 10.4 : 9.8);
  if (ent.teiaAgora && !(h.lanca > 0)) return lancar();
  if (h.lanca > 0) { h.lanca -= dt; if (d && h.lanca < .55) h.lanca = 0; return; }
  if (nv > 4.6) { tocar('correr', { f: .14, v: nv / 5.1 }); h.trava = 0; } else if (nv > .35) { tocar('andar', { f: .16, v: clamp(nv / 1.55, .6, 1.9) }); h.trava = 0; } else if (!(h.trava > 0)) tocar(modo === 'fim' ? 'vitoria' : 'parada', { f: .28 });
}
function pousar(vy) {
  const f = -vy; h.p.y = piso(h.p.x, h.p.y + .4, h.p.z); h.dono = piso.dono; h.v.y = 0; mudar('chao'); h.auto = false; h.duro = false;
  if (f > 13) { tocar('pousaHeroi', { f: .07, uma: true, v: 1.5, de_novo: true }); h.trava = .75; h.duro = f > 19; if (h.duro) { h.v.set(0, 0, 0); h.trava = .45; } tremor = Math.min(.5, f / 50); poeira(h.p, 10); som.pouso(1); }
  else { som.pouso(.4); poeira(h.p, 3); if (Math.hypot(h.v.x, h.v.z) < 3) { tocar('pousa', { f: .08, uma: true, v: 1.9, t0: .12, de_novo: true }); h.trava = .6; } }
}
function passoAr(dt) {
  const d = dirEntrada(); if (d) { const alvoV = Math.max(8, Math.hypot(h.v.x, h.v.z)); h.v.x += clamp(d.x * alvoV - h.v.x, -15 * dt, 15 * dt); h.v.z += clamp(d.z * alvoV - h.v.z, -15 * dt, 15 * dt); h.yaw += dAng(h.yaw, giroDe(d)) * suave(5, dt); }
  h.v.y = Math.max(-30, h.v.y - G * dt * (h.v.y > 0 && !ent.pulo && h.origem === 'pulo' ? 1.35 : 1)); h.p.addScaledVector(h.v, dt);
  const bat = colide(h.p);
  if (bat) { const contra = -(h.v.x * bat.n.x + h.v.z * bat.n.z); if (bat.b.sobe && topoDe(bat.b) - h.p.y > 1.4 && h.t > .12 && (d && d.dot(bat.n) < -.2 || contra > 3)) return grudar(bat.b, bat.n, true); if (contra > 0) { h.v.x += bat.n.x * contra; h.v.z += bat.n.z * contra; } }
  const g = piso(h.p.x, h.p.y - Math.min(0, h.v.y) * dt, h.p.z); if (h.v.y <= 0 && h.p.y <= g + .02) return pousar(h.v.y);
  if (ent.puloAgora || h.auto && h.t > .3 && d || ent.pulo && h.t > .34 && h.v.y < 3.5) { if (tentarTeia(d)) return; if (ent.puloAgora) dica('Chegue perto de um prédio alto para prender a teia', 2.4); h.auto = false; }
  if (ent.teiaAgora) atirarNoAlvo();
  if (h.v.y < -5 && h.t > .3 && atual !== ac.cai) tocar('cai', { f: .35 });
}

// ------------------------------------------------------------ teia: âncora, tiro, balanço e pendurada
function acharAncora(dir) {
  const p = h.p, a = dir ? p.clone().addScaledVector(dir, 10) : p; let melhor = null, nota = 1e9;
  for (const b of cid.altas) {
    if (topoDe(b) < p.y + 6.5) continue; let x = clamp(a.x, b.x0, b.x1), z = clamp(a.z, b.z0, b.z1), d = Math.hypot(x - a.x, z - a.z); if (d > 36) continue;
    if (d < .01) { x = clamp(p.x, b.x0, b.x1); z = clamp(p.z, b.z0, b.z1); d = 6; }                  // prédio bem na frente: prende na fachada
    const rx = x - p.x, rz = z - p.z; if (dir && rx * dir.x + rz * dir.z < 1.5) continue;
    const lado = dir ? Math.sign(rx * -dir.z + rz * dir.x) : 0, nt = d + (dir && lado === h.lado ? 7 : 0) + (topoDe(b) < p.y + 11 ? 5 : 0); if (nt >= nota) continue;
    const n = V(); const ds = [Math.abs(x - b.x0), Math.abs(x - b.x1), Math.abs(z - b.z0), Math.abs(z - b.z1)], k = ds.indexOf(Math.min(...ds)); n.set(...[[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]][k]);
    const q = V(x, Math.min(topoDe(b) - .8, p.y + (dir ? 11 + d * .28 : 15 + d * .7)), z); q.addScaledVector(n, relevoEm(b, q, n)); nota = nt; melhor = { q, n, lado };
  }
  return melhor;
}
function tentarTeia(d) {
  const dir = d || (h.est === 'pendurada' ? rumo(h.yaw) : null), a = acharAncora(dir); if (!a) return false;
  h.anc = a.q; h.ancN = a.n; h.lado = a.lado; h.mao = h.mao === 'D' ? 'E' : 'D'; h.vai = dir ? dir.clone() : null; mudar('atira'); h.colou = false; h.usouTeia = true;
  if (dir) h.yaw += dAng(h.yaw, giroDe(dir)) * .5;
  tocar('atira' + h.mao, { f: .07, v: 1.9, uma: true, t0: .12, de_novo: true }); som.teia(); fios[0].comeca(h.mao); return true;
}
function passoAtira(dt) {                                          // o braço estica e o fio voa até o prédio
  h.v.y -= G * .35 * dt; h.v.x *= 1 - .6 * dt; h.v.z *= 1 - .6 * dt; h.p.addScaledVector(h.v, dt); colide(h.p);
  h.yaw += dAng(h.yaw, giroDe(h.vai || V(h.anc.x - h.p.x, 0, h.anc.z - h.p.z))) * suave(9, dt);
  const g = piso(h.p.x, h.p.y + .5, h.p.z); if (h.p.y < g + .3) h.p.y = g + .3;
  fios[0].prog = clamp((h.t - .07) / .17, 0, 1); if (fios[0].prog >= 1 && !h.colou) { h.colou = true; marca(h.anc, h.ancN); som.cola(); }
  if (h.t > .3) h.vai ? balancar() : pendurar();
}
function balancar() {
  const dir = h.vai, L = 16, a1 = .84; let g = 0; for (let s = 0; s <= 26; s += 3.2) g = Math.max(g, piso(h.p.x + dir.x * s, h.p.y + 1, h.p.z + dir.z * s));
  const desce = clamp(h.p.y - (g + 1.1), .15, 6.4), alto = Math.max(15, g + 8), a0 = lerp(-.34, -.94, clamp((h.p.y - g - 1.1) / 5, 0, 1)), sobe = clamp(desce + (alto - h.p.y) * .62, 1.2, 10);
  h.b = { dir: dir.clone(), L, a: a0, a0, a1, desce, sobe, fundo: h.p.y - desce }; h.querSoltar = false; mudar('balanco'); tocar('balanca' + (h.mao === 'D' ? 'D' : 'E'), { f: .16, v: 0, uma: true, de_novo: true }); h.contaBalanco = (h.contaBalanco || 0) + 1;
}
const alturaArco = b => b.fundo + (b.a < 0 ? b.desce * (1 - Math.cos(b.a)) / (1 - Math.cos(b.a0)) : b.sobe * (1 - Math.cos(b.a)) / (1 - Math.cos(b.a1)));
function passoBalanco(dt) {
  const b = h.b, d = dirEntrada(); let ang = giroDe(b.dir);
  if (d && Math.abs(ent.x) > .25) ang += clamp(dAng(ang, giroDe(d)), -1.5 * dt, 1.5 * dt);
  else { const reto = Math.round(ang / (PI / 2)) * PI / 2; if (Math.abs(dAng(ang, reto)) < .5) ang += dAng(ang, reto) * suave(1.6, dt); }   // sem virar: segue a avenida
  b.dir.copy(rumo(ang)); const vel = 11.5 + 6 * Math.cos(b.a), da = vel / b.L * dt; b.a += da; const ds = b.L * Math.cos(b.a) * da, y0 = h.p.y; h.p.addScaledVector(b.dir, ds); h.p.y = alturaArco(b);
  if (!(d && Math.abs(ent.x) > .25)) { const ax = Math.abs(b.dir.x) > .9 ? 'z' : Math.abs(b.dir.z) > .9 ? 'x' : null; if (ax) { const k = Math.round(h.p[ax] / PASSO + N / 2), c = rua(clamp(k, 0, N)), dif = c - h.p[ax]; if (Math.abs(dif) < 11) h.p[ax] += clamp(dif, -3.2 * dt, 3.2 * dt); } }   // volta ao meio da rua
  h.v.copy(b.dir).multiplyScalar(ds / dt); h.v.y = (h.p.y - y0) / dt; h.yaw = ang;
  const bat = colide(h.p); if (bat?.b.sobe && topoDe(bat.b) - h.p.y > 1.4 && b.dir.dot(bat.n) < -.5) { fios[0].solta(); return grudar(bat.b, bat.n, true); }
  const g = piso(h.p.x, h.p.y + .3, h.p.z); if (h.p.y < g + .04) { fios[0].solta(); h.p.y = g; h.v.y = 0; mudar('chao'); h.auto = false; poeira(h.p, 4); return; }
  if (ent.teiaAgora) atirarNoAlvo();
  if (ent.puloAgora) h.querSoltar = true; const cedo = h.querSoltar && b.a > .3;                     // só solta depois do ponto mais baixo
  if (cedo || b.a >= b.a1) { fios[0].solta(); h.auto = !cedo && !!(d || ent.pulo); h.v.set(b.dir.x * 14.5, cedo ? Math.max(7.6, h.v.y * .6 + 5) : 7.6, b.dir.z * 14.5); mudar('ar'); h.origem = 'teia'; tocar(h.mao === 'D' ? 'soltaE' : 'solta', { f: .12, uma: true, v: 1.1, de_novo: true }); som.pulo(.5); if (!cedo && !d && !ent.pulo) { h.parar = true; } }
}
function pendurar() {
  mudar('pendurada'); h.pen = { x: h.p.x, z: h.p.z, vx: h.v.x, vz: h.v.z, vy: clamp(h.v.y, -4, 2) }; tocar('pendurada', { f: .22 }); fios[0].duplo(); h.lado = 0; h.usouPendurar = true;
}
function passoPendurada(dt) {                                      // fica dependurada, sobe e desce pelo fio
  const s = h.pen, a = h.anc, dx = a.x - s.x, dz = a.z - s.z, dist = Math.hypot(dx, dz), quer = Math.max(2.4, dist * .55), k = dist > .01 ? (dist - quer) / dist : 0;
  if (h.t < 6) { s.x += dx * k * .22 * dt; s.z += dz * k * .22 * dt; }
  const ox = h.p.x - s.x, oz = h.p.z - s.z; s.vx += (-ox * 5.5 - s.vx * .75) * dt; s.vz += (-oz * 5.5 - s.vz * .75) * dt; s.vx = clamp(s.vx, -7, 7); s.vz = clamp(s.vz, -7, 7);
  h.p.x += s.vx * dt; h.p.z += s.vz * dt; s.vy = lerp(s.vy, ent.y * 3.6, suave(5, dt)); h.p.y += s.vy * dt; h.p.y = Math.min(h.p.y, a.y - 3.6); if (Math.abs(ent.x) > .2) h.yaw -= ent.x * 1.9 * dt; h.v.set(s.vx, s.vy, s.vz);
  colide(h.p, .5); const g = piso(h.p.x, h.p.y + .3, h.p.z); if (h.p.y <= g + .05) { h.p.y = g; fios[0].solta(); h.v.set(0, 0, 0); mudar('chao'); tocar('pousa', { f: .15, uma: true, v: 1.8, t0: .5, de_novo: true }); h.trava = .4; return; }
  if (ent.puloAgora) { fios[0].solta(); const r = rumo(h.yaw); h.v.set(r.x * 8, 5, r.z * 8); mudar('ar'); h.origem = 'teia'; h.auto = false; if (!tentarTeia(r)) tocar('salta', { f: .12, uma: true, de_novo: true }); return; }
  if (ent.teiaAgora) atirarNoAlvo();
}

// ------------------------------------------------------------ parede: escala igual aranha
function encostar() { const b = h.b, n = h.n, e = .45, c = (v, a, z) => z - a < 2 * e ? (a + z) / 2 : clamp(v, a + e, z - e); if (n.x) { h.p.x = plano(b, n); h.p.z = c(h.p.z, b.z0, b.z1); } else { h.p.z = plano(b, n); h.p.x = c(h.p.x, b.x0, b.x1); } }
function grudar(b, n, doAr) {
  mudar('parede'); h.b = b; h.n.copy(n); h.frente.copy(CIMA); h.p.y += .72; h.entra = doAr ? .3 : .52; h.doAr = doAr; h.v.set(0, 0, 0); h.auto = false; h.empurra = 0; h.corre = 0; encostar(); if (atual !== ac.agarra) tocar(doAr ? 'agarra' : 'escalaIni', { f: .1, uma: true, v: doAr ? 1.8 : 1.7, t0: doAr ? .1 : 0, de_novo: true }); som.gruda(); h.usouParede = true;
}
const naCaixa = (b, x, z, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
function passoParede(dt) {
  const n = h.n, dir = CIMA.clone().multiplyScalar(ent.y).add(n.clone().negate().cross(CIMA).multiplyScalar(ent.x)); if (h.entra > 0) { h.entra -= dt; if (!h.doAr) h.p.y += 1.9 * dt; }
  const mexe = ent.m > .15; h.corre = mexe ? (h.corre || 0) + dt : 0; const vel = mexe && h.entra <= .1 ? (h.corre > 1.4 ? 6 : 3.4) * ent.m : 0;
  const ant = h.p.clone(); if (vel) { dir.normalize(); h.p.addScaledVector(dir, vel * dt); h.frente.lerp(dir, suave(9, dt)); h.frente.addScaledVector(n, -h.frente.dot(n)); if (h.frente.lengthSq() < .01) h.frente.copy(dir).add(CIMA.clone().multiplyScalar(.05)); h.frente.normalize(); h.escalou = (h.escalou || 0) + vel * dt; }
  h.v.copy(dir).multiplyScalar(vel);
  if (ent.puloAgora) { const vx = n.x * 8.5, vz = n.z * 8.5; h.yaw = giroDe(n); h.p.addScaledVector(n, 1); h.p.y -= .6; pular(vx, vz, 8.6); h.origem = 'teia'; return; }
  if (ent.teiaAgora) atirarNoAlvo();
  // outro prédio ou degrau encostado
  const fora = h.p.clone().addScaledVector(n, .35);
  for (const c of cid.perto(h.p.x, h.p.z)) if (c !== h.b && c.sobe && fora.y < c.top - .05 && naCaixa(c, fora.x, fora.z)) { if (Math.abs(dir.y) > .5 && vel || h.entra > 0) { h.b = c; encostar(); } else { h.p.x = ant.x; h.p.z = ant.z; } break; }
  // quina: vira para a outra face
  const eixo = n.x ? 'z' : 'x', lo = n.x ? h.b.z0 : h.b.x0, hi = n.x ? h.b.z1 : h.b.x1, t = h.p[eixo];
  if (vel && (t > hi - .3 && dir[eixo] > .3 || t < lo + .3 && dir[eixo] < -.3)) {
    const s = t > hi - .3 ? 1 : -1, nn = V(); nn[eixo] = s; const p2 = h.p.clone(); p2[eixo] = s > 0 ? hi : lo; p2.addScaledVector(n, -.6); const q = p2.clone().addScaledVector(nn, .5);
    if (!cid.perto(q.x, q.z).some(c => c !== h.b && c.sobe && q.y < c.top && naCaixa(c, q.x, q.z))) { const f = h.frente.clone(); h.frente.set(0, f.y, 0).addScaledVector(n, -f[eixo] * s); h.p.copy(p2); h.n.copy(nn); h.frente.normalize(); } else h.p[eixo] = clamp(t, lo + .3, hi - .3);
  }
  // topo: passa para o andar recuado ou sobe no telhado
  const alto = topoDe(h.b);
  if (h.p.y > alto - .12) {
    const nn = h.n, pl = plano(h.b, nn), s = nn.x + nn.z; const c = cid.perto(h.p.x - nn.x * 1.5, h.p.z - nn.z * 1.5).find(c => c !== h.b && c.sobe && topoDe(c) > alto + 1.6 && (pl - plano(c, nn)) * s > -.2 && (pl - plano(c, nn)) * s < 2.7 && naCaixa(c, h.p.x - nn.x * 4, h.p.z - nn.z * 4, .3));
    if (c) { h.b = c; encostar(); } else { h.topoDe = alvoVis(); const f = h.p.clone().addScaledVector(nn, -1.15); f.y = piso(f.x, alto + .3, f.z); h.topoPara = f; h.yaw = giroDe(nn.clone().negate()); mudar('topo'); return; }
  }
  const g = piso(h.p.x + n.x * .6, h.p.y, h.p.z + n.z * .6);
  if (h.p.y < g + .5) { if (ent.y < -.2 && h.entra <= 0) { h.p.addScaledVector(n, .75); h.p.y = g; h.yaw = giroDe(n); h.v.set(0, 0, 0); mudar('chao'); tocar('parada', { f: .25 }); return; } h.p.y = g + .5; }
  if (h.entra <= 0) tocar('escala', { f: .22, v: vel ? Math.max(1.4, vel * .82) : 0 });
}
function passoTopo(dt) { if (h.t > .42) { h.p.copy(h.topoPara); h.v.set(0, 0, 0); mudar('chao'); tocar('parada', { f: .2 }); h.trava = 0; h.usouTelhado = true; } }

// ------------------------------------------------------------ lançar teia (botão da teia)
function alvoTeia() {                                              // estrela mais perto à frente, ou a parede/chão adiante
  const o = h.p.clone().addScaledVector(CIMA, 1.1), f = rumo(C.y); let m = null, md = 30;
  for (const e of estrelas) if (!e.pega) { const d = e.p.distanceTo(o); if (d < md && (d < 6 || e.p.clone().sub(o).setY(0).normalize().dot(f) > .1)) { md = d; m = e; } }
  if (m) return { estrela: m, q: m.p };
  const r = h.est === 'chao' ? rumo(h.yaw) : f; for (let s = 1; s < 24; s += .5) { const q = o.clone().addScaledVector(r, s); q.y += s * .28; for (const b of cid.perto(q.x, q.z)) if (b.sobe && q.y < b.top && naCaixa(b, q.x, q.z)) { const n = V(); const ds = [q.x - b.x0, b.x1 - q.x, q.z - b.z0, b.z1 - q.z], k = ds.indexOf(Math.min(...ds)); n.set(...[[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]][k]); if (n.x) q.x = plano(b, n); else q.z = plano(b, n); q.addScaledVector(n, relevoEm(b, q, n) + .02); return { q, n }; } }
  const q = h.p.clone().addScaledVector(r, 11); q.y = piso(q.x, h.p.y + 1, q.z) + .03; return { q, n: CIMA };
}
function lancar() { h.lanca = 1.0; h.v.set(0, 0, 0); const a = h.alvoL = alvoTeia(); h.yaw = giroDe(a.q.clone().sub(h.p)); h.usouLanca = true; tocar('lanca', { f: .1, uma: true, v: 1.75, de_novo: true }); espera(.36, () => tiro(a)); }
function atirarNoAlvo() { if (fios[1].vivo) return; h.usouLanca = true; tiro(alvoTeia()); }
function tiro(a) { const f = fios[1]; f.comeca('D'); f.q.copy(a.q); f.vel = 1 / Math.max(.1, a.q.distanceTo(h.p) / 95); f.aoColar = () => { som.cola(); if (a.estrela) { a.estrela.puxa = .001; f.segue = a.estrela; } else { marca(a.q, a.n); f.resta = .35; } }; som.teia(); }
const esperas = []; const espera = (t, f) => esperas.push({ t, f });

// ------------------------------------------------------------ passo do jogo
const PASSOS = { chao: passoChao, ar: passoAr, atira: passoAtira, balanco: passoBalanco, pendurada: passoPendurada, parede: passoParede, topo: passoTopo };
const REC = {};
function alvoVis() {                                               // onde e como desenhar o corpo em cada estado
  const p = V(), q = new T.Quaternion(), e = h.est;
  if (e === 'parede') {
    let r = relevoEm(h.b, h.p, h.n); for (const s of [-.5, .5]) r = Math.max(r, relevoEm(h.b, h.p.clone().addScaledVector(h.frente, s), h.n)); h.rel = h.rel === undefined || h.t < .05 ? r : lerp(h.rel, r, .16);
    if (h.entra > 0) { p.copy(h.p).addScaledVector(h.n, h.rel + .36).addScaledVector(CIMA, CENTRO - .72); baseQ(h.n.clone().negate(), CIMA, q); }
    else { p.copy(h.p).addScaledVector(h.n, h.rel + CENTRO + .03); baseQ(h.frente, h.n, q); }
  } else if (e === 'topo') {
    const u = clamp(h.t / .42, 0, 1), s = u * u * (3 - 2 * u), f = h.topoPara.clone().addScaledVector(CIMA, CENTRO); p.copy(h.topoDe.p).lerp(f, s).addScaledVector(CIMA, Math.sin(PI * u) * .45); q.copy(h.topoDe.q).slerp(baseQ(rumo(h.yaw), CIMA), s);
  } else {
    p.copy(h.p).addScaledVector(CIMA, CENTRO); const cima = CIMA.clone(), fr = rumo(h.yaw);
    if (e === 'balanco' || e === 'atira' || e === 'pendurada') { const c = h.anc.clone().sub(p).normalize(); cima.lerp(c, e === 'balanco' ? .72 : e === 'atira' ? .25 * clamp(h.t * 5, 0, 1) : .3).normalize(); if (e === 'pendurada') cima.addScaledVector(V(h.pen.vx, 0, h.pen.vz), -.03).normalize(); }
    else if (e === 'chao') { const g = clamp((h.giroAnt === undefined ? 0 : dAng(h.giroAnt, h.yaw)) * 1.6, -.2, .2); h.incl = lerp(h.incl || 0, Math.hypot(h.v.x, h.v.z) > 5 ? g * 1.4 : 0, .15); h.giroAnt = h.yaw; cima.addScaledVector(V(-fr.z, 0, fr.x), -h.incl).normalize(); }
    baseQ(fr.addScaledVector(cima, -fr.dot(cima)).normalize(), cima, q);
  }
  return { p, q };
}
const NOME = { chao: 'PULAR', ar: 'TEIA', atira: 'SOLTAR', balanco: 'SOLTAR', pendurada: 'BALANÇAR', parede: 'SALTAR', topo: 'PULAR' }; let nomeBotao = '';
let estVis = '';
function passo(dt) {
  tempo += dt; lerEntrada(); extras = h.p.y < 5 && h.est !== 'balanco' ? cid.carrosPerto(h.p) : [];
  if (modo === 'jogo' || modo === 'fim') { h.t += dt; const chave = () => h.est + (h.est === 'parede' ? h.entra > 0 ? 1 : 2 : '') + h.n.x + h.n.z + (h.b?.x0 ?? ''); PASSOS[h.est](dt); const a = alvoVis(), k = chave(); if (k !== estVis) { vis.dp.copy(vis.p).sub(a.p); estVis = k; if (vis.dp.length() > 6) vis.dp.set(0, 0, 0); } vis.dp.multiplyScalar(1 - suave(9, dt)); vis.p.copy(a.p).add(vis.dp); vis.q.slerp(a.q, suave(h.est === 'topo' ? 30 : 13, dt)); }
  for (let i = esperas.length; i--;) if ((esperas[i].t -= dt) <= 0) esperas.splice(i, 1)[0].f();
  if (h.est === 'balanco' && atual) { const b = h.b, u = (b.a - b.a0) / (b.a1 - b.a0); atual.time = clamp(u * 1.12, 0, 1.17); }
  heroi.position.copy(vis.p); heroi.quaternion.copy(vis.q); mixer.update(dt); heroi.updateMatrixWorld(true);
  cid.atualizar(dt, h.p, h.est === 'chao', cam); passoEstrelas(dt); passoEfeitos(dt); passoSombra(dt); passoCamera(dt); FOCO.value = cam.position.distanceTo(vis.p); som.vento(h.est === 'balanco' || h.est === 'ar' ? h.v.length() / 26 : 0);
  if (modo === 'jogo') { passoDicas(dt); if (TOQUE && nomeBotao !== NOME[h.est]) $('bpulo').textContent = nomeBotao = NOME[h.est]; } ent.puloAgora = ent.teiaAgora = false;
  // a sombra acompanha a heroína, presa a uma grade para não tremer
  const px = 2 * RS / sol.shadow.mapSize.x * 4, c = modo === 'titulo' ? h.p : h.p.clone().addScaledVector(rumo(C.y), RS * .42); sol.target.position.set(Math.round(c.x / px) * px, 0, Math.round(c.z / px) * px); sol.position.copy(sol.target.position).addScaledVector(DIRSOL, 165); sol.target.updateMatrixWorld();
}

// ------------------------------------------------------------ câmera
const C = { y: 0, p: .16, d: 5.4, pos: V(), alvo: V(), fov: 60, u: 0 };
const JEITO = { chao: [5.2, .16], ar: [6.4, .12], atira: [6, -.05], balanco: [6.2, .0], pendurada: [6.6, -.16], parede: [4.7, -.14], topo: [5.8, .16] };
function passoCamera(dt) {
  if (modo === 'titulo' || modo === 'carregando') { const v = innerWidth / innerHeight, a = .28 + Math.sin(tempo * .22) * .1, d = v < 1 ? 4.6 : 3.7, c = vis.p; C.pos.set(c.x + Math.sin(h.yaw + a) * d, c.y + .25, c.z + Math.cos(h.yaw + a) * d); const lat = v < 1 ? 0 : -.95; cam.fov = v < 1 ? 50 : 38; cam.position.copy(C.pos); cam.lookAt(c.x + Math.cos(h.yaw + a) * lat, c.y + (v < 1 ? .1 : .12), c.z - Math.sin(h.yaw + a) * lat); cam.updateProjectionMatrix(); C.y = h.yaw + PI * .0; C.alvo.copy(c); return; }
  semArrasto += dt; const [dist, inc] = JEITO[h.est]; let quer = null, k = 0;
  if (modo === 'fim') quer = null;
  else if (h.est === 'parede' || h.est === 'topo') { quer = giroDe(h.n) + PI; k = 3; } else if (h.est === 'balanco' || h.est === 'atira' && h.vai) { quer = h.yaw; k = 2.4; }
  else if (h.est === 'pendurada') { quer = h.yaw; k = 1.8; } else if (ent.m > .2) { const d = Math.abs(dAng(C.y, h.yaw)); if (d < 2.5) { quer = h.yaw; k = h.est === 'chao' ? .95 : 1.1; } }
  if (semArrasto > 1.3) { if (quer !== null) C.y += dAng(C.y, quer) * suave(k * clamp((semArrasto - 1.3) * 2, 0, 1), dt); C.p = lerp(C.p, inc, suave(1.5, dt)); }
  C.d = lerp(C.d, (modo === 'fim' ? 3.9 : dist) * (innerWidth < innerHeight ? 1.18 : 1), suave(2.6, dt)); const a = vis.p.clone(); a.y += modo === 'fim' ? .05 : h.est === 'parede' ? .3 : .42; C.alvo.lerp(a, suave(h.est === 'balanco' || h.est === 'atira' ? 26 : 15, dt)); if (C.alvo.distanceTo(a) > 3) C.alvo.copy(a);
  const f = V(Math.sin(C.y) * Math.cos(C.p), -Math.sin(C.p), Math.cos(C.y) * Math.cos(C.p)); let livre = C.d;
  for (let s = .6; s <= C.d; s += .3) { const x = C.alvo.x - f.x * s, y = C.alvo.y - f.y * s, z = C.alvo.z - f.z * s; if (cid.perto(x, z).some(b => b.sobe && y < b.top + .3 && naCaixa(b, x, z, .28))) { livre = Math.max(1.3, s - .35); break; } }
  C.livre = C.livre === undefined ? livre : livre < C.livre ? lerp(C.livre, livre, suave(22, dt)) : lerp(C.livre, livre, suave(3, dt));
  C.pos.copy(C.alvo).addScaledVector(f, -C.livre); const chao = (cid.noBloco(C.pos.x, C.pos.z) ? .18 : 0) + .35; if (C.pos.y < chao) C.pos.y = chao;
  const rap = clamp((Math.hypot(h.v.x, h.v.y, h.v.z) - 8) / 14, 0, 1); C.fov = lerp(C.fov, (innerWidth < innerHeight ? 72 : 60) + rap * 8, suave(3, dt)); tremor = Math.max(0, tremor - dt * 1.4);
  cam.fov = C.fov; cam.position.copy(C.pos); if (tremor > 0) cam.position.add(V(Math.sin(tempo * 71) * tremor * .16, Math.sin(tempo * 83) * tremor * .16, 0)); cam.lookAt(C.alvo.x, C.alvo.y, C.alvo.z); cam.updateProjectionMatrix();
}

// ------------------------------------------------------------ fios de teia, marcas, poeira, brilhos
const fios = [];
const desenho = (w, f) => { const c = document.createElement('canvas'); c.width = c.height = w; f(c.getContext('2d'), w); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
class Fio {
  constructor() {
    this.S = 30; this.F = 3; this.K = 4; const nv = 2 * this.F * (this.S + 1) * this.K, ix = []; this.pos = new Float32Array(nv * 3);
    for (let r = 0; r < 2 * this.F; r++) for (let i = 0; i < this.S; i++) for (let k = 0; k < this.K; k++) { const o = (r * (this.S + 1) + i) * this.K, a = o + k, b = o + (k + 1) % this.K; ix.push(a, a + this.K, b, b, a + this.K, b + this.K); }
    const g = new T.BufferGeometry(); this.at = new T.BufferAttribute(this.pos, 3); this.at.setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.at); g.setIndex(ix);
    this.m = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false, side: T.DoubleSide, transparent: true })); this.m.frustumCulled = false; this.m.visible = false; cena.add(this.m); this.q = V(); this.a = V(); this.vivo = false;
  }
  comeca(mao) { this.vivo = true; this.mao = mao; this.prog = 0; this.some = 0; this.vel = 0; this.dois = false; this.preso = true; this.segue = null; this.resta = 0; this.aoColar = null; this.m.visible = true; this.m.material.opacity = 1; this.onda = 1; this.mist = 0; }
  duplo() { this.dois = true; }
  solta() { if (this.vivo && this.preso) { this.preso = false; this.some = .55; this.livre = this.a.clone(); } }
  passo(dt, ancora) {
    if (!this.vivo) return; if (ancora) this.q.copy(ancora);
    if (this.vel) { const antes = this.prog; this.prog = Math.min(1, this.prog + this.vel * dt); if (this.prog >= 1 && antes < 1) this.aoColar?.(); }
    if (this.segue) { this.q.copy(this.segue.p); if (this.segue.pega) this.solta(), this.segue = null; }
    if (this.resta > 0 && (this.resta -= dt) <= 0) this.solta();
    if (!this.preso) { this.some -= dt; this.livre.y -= 5 * dt * (.6 - this.some) * 4; this.m.material.opacity = clamp(this.some / .4, 0, 1); if (this.some <= 0) { this.vivo = false; this.m.visible = false; return; } }
    this.onda = this.prog >= 1 ? lerp(this.onda, 0, suave(9, dt)) : 1;
    const e = ossos.LeftHand.getWorldPosition(V()), d = ossos.RightHand.getWorldPosition(V()), M = { E: e, D: d };
    if (this.preso) this.a.copy(M[this.mao]); else this.a.copy(this.livre);
    this.traca(0, this.a, this.q); this.traca(this.F, this.dois && this.preso ? M[this.mao === 'D' ? 'E' : 'D'] : this.a, this.q); this.at.needsUpdate = true;
  }
  traca(r0, a, q) {
    const S = this.S, d = q.clone().sub(a), len = d.length(), u = d.clone().normalize(), s1 = V(u.z, 0, -u.x); if (s1.lengthSq() < .01) s1.set(1, 0, 0); s1.normalize(); const s2 = u.clone().cross(s1), dist = cam.position.distanceTo(a), gr = Math.max(.011, dist * .00115), P = this.pos, passo = Math.min(len * 1.7, 34);
    for (let r = 0; r < this.F; r++) for (let i = 0; i <= S; i++) {
      const v = i / S, w = v * this.prog, fi = v * passo + r * 2 * PI / 3, ab = gr * 1.5 * Math.min(1, v * 9, (1 - v) * 9 + .25), on = Math.sin(v * 15 + tempo * 26) * this.onda * Math.min(.55, len * .03) * Math.sin(PI * v) + 0, fl = this.preso ? 0 : -Math.sin(PI * v) * (.6 - this.some) * 5;
      const cx = a.x + d.x * w + s1.x * on + (s1.x * Math.cos(fi) + s2.x * Math.sin(fi)) * ab, cy = a.y + d.y * w + s1.y * on + fl + (s1.y * Math.cos(fi) + s2.y * Math.sin(fi)) * ab, cz = a.z + d.z * w + s1.z * on + (s1.z * Math.cos(fi) + s2.z * Math.sin(fi)) * ab;
      for (let k = 0; k < this.K; k++) { const t = k * PI / 2, o = (((r0 + r) * (S + 1) + i) * this.K + k) * 3, c = Math.cos(t) * gr * .8, s = Math.sin(t) * gr * .8; P[o] = cx + s1.x * c + s2.x * s; P[o + 1] = cy + s1.y * c + s2.y * s; P[o + 2] = cz + s1.z * c + s2.z * s; }
    }
  }
}
const marcas = [], pos = [], brilhos = { l: [] };
function montarEfeitos() {
  fios.push(new Fio(), new Fio());
  const web = desenho(256, (g, w) => { g.translate(w / 2, w / 2); g.strokeStyle = '#fff'; g.lineCap = 'round'; const n = 11, raio = i => 104 + (i * 37 % 5) * 5; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * raio(i), Math.sin(a) * raio(i)); g.stroke(); } g.lineWidth = 3.2; for (let k = 1; k < 6; k++) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, r = k * 17.5, m = (a + b) / 2; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.quadraticCurveTo(Math.cos(m) * r * .8, Math.sin(m) * r * .8, Math.cos(b) * r, Math.sin(b) * r); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); });
  for (let i = 0; i < 10; i++) { const m = new T.Mesh(new T.PlaneGeometry(2.1, 2.1), new T.MeshBasicMaterial({ map: web, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, side: T.DoubleSide })); m.visible = false; cena.add(m); marcas.push({ m, t: 0 }); }
  const fofo = desenho(64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  for (let i = 0; i < 20; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: fofo, color: 0xe9dbe0, transparent: true, depthWrite: false })); m.visible = false; cena.add(m); pos.push({ m, t: 0, v: V() }); }
  const s = formaEstrela(.11, .05, .02); brilhos.m = new T.InstancedMesh(s, new T.MeshBasicMaterial({ color: 0xffd84a, toneMapped: false }), 90); brilhos.m.frustumCulled = false; brilhos.m.count = 0; cena.add(brilhos.m);
}
function marca(q, n) { const e = marcas.reduce((a, b) => a.t < b.t ? a : b); e.t = 9; e.m.visible = true; e.m.position.copy(q).addScaledVector(n, .05); e.m.quaternion.setFromUnitVectors(V(0, 0, 1), n); e.m.rotateZ(R() * 6); e.m.scale.setScalar(.2); }
function poeira(p, n) { for (let i = 0; i < n; i++) { const e = pos.reduce((a, b) => a.t < b.t ? a : b), a = i / n * 6.3 + R(); e.t = e.t0 = .55 + R() * .3; e.v.set(Math.cos(a) * (1.6 + R() * 2), .7 + R(), Math.sin(a) * (1.6 + R() * 2)); e.m.position.copy(p).add(V(e.v.x * .12, .15, e.v.z * .12)); e.m.visible = true; } }
function estouro(p, n = 16) { for (let i = 0; i < n; i++) { const a = R() * 6.3, b = R() * 2 - .6; brilhos.l.push({ p: p.clone(), v: V(Math.cos(a) * 3.4, 2 + b * 3, Math.sin(a) * 3.4), t: .7 + R() * .4, r: R() * 6 }); } }
const oTmp = new T.Object3D();
function passoEfeitos(dt) {
  const prende = h.est === 'atira' || h.est === 'balanco' || h.est === 'pendurada'; fios[0].passo(dt, prende ? h.anc : null); fios[1].passo(dt);
  for (const e of marcas) if (e.t > 0) { e.t -= dt; e.m.scale.setScalar(Math.min(1, e.m.scale.x + dt * 7)); e.m.material.opacity = clamp(e.t, 0, 1); if (e.t <= 0) e.m.visible = false; }
  for (const e of pos) if (e.t > 0) { e.t -= dt; e.m.position.addScaledVector(e.v, dt); e.v.multiplyScalar(1 - 3 * dt); const u = 1 - e.t / e.t0; e.m.scale.setScalar(.5 + u * 1.6); e.m.material.opacity = (1 - u) * .5; if (e.t <= 0) e.m.visible = false; }
  brilhos.l = brilhos.l.filter(b => (b.t -= dt) > 0).slice(-90); brilhos.l.forEach((b, i) => { b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); oTmp.position.copy(b.p); oTmp.rotation.set(0, b.r + tempo * 6, 0); oTmp.scale.setScalar(Math.min(1, b.t * 2.4)); oTmp.updateMatrix(); brilhos.m.setMatrixAt(i, oTmp.matrix); }); brilhos.m.count = brilhos.l.length; brilhos.m.instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------ estrelas
const estrelas = []; let mEst, mFac, pegas = 0;
function formaEstrela(re, ri, e) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 2, r = i % 2 ? ri : re; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new T.ExtrudeGeometry(s, { depth: e, bevelEnabled: true, bevelSize: re * .1, bevelThickness: re * .16, bevelSegments: 3, curveSegments: 1 }); g.translate(0, 0, -e / 2); return g; }
function montarEstrelas() {
  const l = [], longe = (p, d) => l.every(q => q.distanceTo(p) > d), por = (n, f, d = 34) => { let c = 0; for (let i = 0; i < 900 && c < n; i++) { const p = f(); if (p && longe(p, d)) { l.push(p); c++; } } }, raio = 135;
  l.push(V(-20.3, 1.35, -30));                                      // a primeira fica logo na frente
  por(6, () => { const v = rua(2 + Math.floor(R() * 4)), t = (R() - .5) * 2 * raio, lado = (R() < .5 ? -1 : 1) * (RUA / 2 + 2.6); return R() < .5 ? V(v + lado, 1.35, t) : V(t, 1.35, v + lado); });
  por(6, () => { const v = rua(2 + Math.floor(R() * 4)), t = (R() - .5) * 2 * raio; return R() < .5 ? V(v, 11 + R() * 8, t) : V(t, 11 + R() * 8, v); });
  por(6, () => { const p = cid.pontos.telhado[Math.floor(R() * cid.pontos.telhado.length)]; return Math.abs(p[0]) < raio && Math.abs(p[2]) < raio && p[1] > 14 ? V(p[0], p[1] + 1.35, p[2]) : null; });
  por(5, () => { const b = cid.altas[Math.floor(R() * cid.altas.length)], n = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(R() * 4)], nv = V(n[0], 0, n[1]), p = V((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2); if (Math.abs(p.x) > raio || Math.abs(p.z) > raio || b.top < 18) return null; p.y = b.top * (.45 + R() * .25); if (n[0]) p.x = plano(b, nv); else p.z = plano(b, nv); p.addScaledVector(nv, relevoEm(b, p, nv) + 1.1); const k = p.clone().addScaledVector(nv, 3); return cid.perto(p.x, p.z).some(c => c.sobe && p.y < c.top && naCaixa(c, p.x, p.z)) || cid.perto(k.x, k.z).some(c => c.sobe && p.y < c.top && naCaixa(c, k.x, k.z)) ? null : p; });
  for (const p of l) estrelas.push({ p, o: p.clone(), pega: false, puxa: 0 });
  mEst = new T.InstancedMesh(formaEstrela(.52, .24, .12), new T.MeshStandardMaterial({ color: 0xffc928, emissive: 0xff9a00, emissiveIntensity: .55, roughness: .25, metalness: .35 }), l.length); mEst.frustumCulled = false; cena.add(mEst);
  const grad = desenho(128, (g, w) => { const d = g.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = (x / (w - 1) - .5) * 2, v = y / (w - 1), a = Math.exp(-u * u * 7) * (1 - Math.abs(u)) * v ** 1.6, o = (y * w + x) * 4; d.data[o] = 255; d.data[o + 1] = 226; d.data[o + 2] = 140; d.data[o + 3] = a * 255; } g.putImageData(d, 0, 0); });
  mFac = new T.InstancedMesh(new T.PlaneGeometry(2.4, 26).translate(0, 13, 0), new T.MeshBasicMaterial({ map: grad, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false, opacity: .55 }), l.length); mFac.frustumCulled = false; cena.add(mFac);
}
function passoEstrelas(dt) {
  const c = h.p.clone().addScaledVector(CIMA, .9); let prox = null, pd = 1e9;
  estrelas.forEach((e, i) => {
    if (!e.pega) { const d = e.p.distanceTo(c); if (modo === 'jogo') { if (d < pd) { pd = d; prox = e; } if (!e.puxa && d < 3.2) e.puxa = .001; if (e.puxa) { e.puxa += dt; e.p.lerp(c, suave(3 + e.puxa * 14, dt)); if (d < .75) pegar(e); } } }
    oTmp.position.copy(e.p); if (!e.puxa) oTmp.position.y += Math.sin(tempo * 2 + i) * .12; oTmp.rotation.set(0, tempo * 1.8 + i, 0); oTmp.scale.setScalar(e.pega ? 0 : 1); oTmp.updateMatrix(); mEst.setMatrixAt(i, oTmp.matrix); oTmp.rotation.set(0, Math.atan2(cam.position.x - e.p.x, cam.position.z - e.p.z), 0); oTmp.scale.setScalar(e.pega || e.puxa ? 0 : 1); oTmp.updateMatrix(); mFac.setMatrixAt(i, oTmp.matrix);
  });
  mEst.instanceMatrix.needsUpdate = mFac.instanceMatrix.needsUpdate = true;
  if (prox && modo === 'jogo') { const d = prox.p.clone().sub(c), ang = dAng(giroDe(d), C.y); $('seta').style.transform = `rotate(${ang}rad)`; const dy = d.y; $('dist').textContent = Math.round(pd) + ' m' + (dy > 7 ? ', no alto' : dy < -7 ? ', lá embaixo' : ''); }
}
const CHAVE = 'cidade-das-teias', idEst = e => Math.round(e.o.x) + '|' + Math.round(e.o.z);
const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(estrelas.filter(e => e.pega).map(idEst))); } catch { } };
function carregarSalvo() { try { const l = JSON.parse(localStorage.getItem(CHAVE) || '[]'); if (l.length < estrelas.length) for (const e of estrelas) if (l.includes(idEst(e))) { e.pega = true; pegas++; } $('n').textContent = pegas; } catch { } }
function pegar(e) { e.pega = true; pegas++; salvar(); estouro(e.p); som.estrela(pegas); $('n').textContent = pegas; const m = $('placar'); m.classList.remove('pulsa'); void m.offsetWidth; m.classList.add('pulsa'); if (pegas === estrelas.length) espera(1, vencer); }

// ------------------------------------------------------------ dicas de quem está começando
const T1 = TOQUE ? { mover: 'Arraste o dedo no lado esquerdo para andar', pular: 'Toque em PULAR', teia: 'No ar, toque de novo no mesmo botão para se balançar na teia', parede: 'Ande contra um prédio para escalar', lanca: 'Toque no botão da teia para puxar uma estrela', pend: 'Solte o direcional durante a teia para ficar dependurada' }
  : { mover: 'Use as setas para andar', pular: 'Aperte ESPAÇO para pular', teia: 'No ar, aperte ESPAÇO de novo para se balançar na teia', parede: 'Ande contra um prédio para escalar', lanca: 'Aperte E para lançar a teia numa estrela', pend: 'Pule sem apertar as setas e aperte ESPAÇO de novo para ficar dependurada' };
const ORDEM = [['mover', () => (h.andou || 0) > 5], ['pular', () => h.usouPulo], ['teia', () => (h.contaBalanco || 0) > 1], ['parede', () => (h.escalou || 0) > 5], ['lanca', () => h.usouLanca], ['pend', () => h.usouPendurar]];
let iDica = 0, tDica = 0, avisoT = 0;
function dica(t, s) { avisoT = s; mostra(t); }
const mostra = t => { const d = $('dica'); if (t) { if (d.textContent !== t) d.textContent = t; d.classList.add('on'); } else d.classList.remove('on'); };
function passoDicas(dt) {
  if (avisoT > 0) { avisoT -= dt; if (avisoT <= 0) mostra(''); return; } if (iDica >= ORDEM.length) return; tDica += dt; const [k, f] = ORDEM[iDica]; if (f()) { iDica++; tDica = -1.6; mostra(''); return; } if (tDica > 0) mostra(T1[k]);
}

// ------------------------------------------------------------ sons feitos na hora
const guarda = { le(k) { try { return localStorage.getItem(k); } catch { return null; } }, poe(k, v) { try { localStorage.setItem(k, v); } catch { } } };
const LACO = [2.033, 33.5835];                                     // a música volta neste ponto, no tempo certo, sem corte
const tema = new Promise(r => setTimeout(r, 60)).then(() => fetch('tema.mp3')).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
const som = (() => {
  let c, m, ru, vg, vf, mudo = false, mg, mf, toca = null, comMusica = guarda.le('cidade-das-teias-musica') !== 'nao';
  const VOL = .40, nivelMusica = () => comMusica && !mudo ? VOL * (modo === 'pausa' ? .45 : 1) : 0;
  const acerta = (t = .35) => { if (!c || !mg) return; mg.gain.setTargetAtTime(nivelMusica(), c.currentTime, t); mf.frequency.setTargetAtTime(modo === 'pausa' ? 900 : 18000, c.currentTime, t); };
  const musica = async () => { if (toca || !c) return; toca = 1; const a = await tema; if (!a) { toca = null; return; } try { const b = await c.decodeAudioData(a.slice(0)), s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = LACO[0]; s.loopEnd = Math.min(LACO[1], b.duration); s.connect(mf); s.start(0, 0); toca = s; acerta(.5); } catch { toca = null; } };
  const liga = () => { if (c) { if (c.state !== 'running') c.resume?.(); musica(); return; } try { c = new (window.AudioContext || window.webkitAudioContext)(); m = c.createGain(); m.gain.value = mudo ? 0 : .5; m.connect(c.destination); mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 18000; mg = c.createGain(); mg.gain.value = 0; mf.connect(mg).connect(c.destination); const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ru = b; const s = c.createBufferSource(); s.buffer = b; s.loop = true; vf = c.createBiquadFilter(); vf.type = 'bandpass'; vf.frequency.value = 400; vf.Q.value = .6; vg = c.createGain(); vg.gain.value = 0; s.connect(vf).connect(vg).connect(m); s.start(); musica(); } catch { c = null; } };
  const env = (g, a, v, d) => { const t = c.currentTime + a; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); };
  const nota = (f, f2, d, v, tipo = 'sine', a = 0) => { if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + a; o.type = tipo; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); env(g, a, v, d); o.connect(g).connect(m); o.start(t); o.stop(t + d + .05); };
  const chiado = (f, f2, d, v, q = 1, a = 0) => { if (!c) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + a; s.buffer = ru; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d); env(g, a, v, d); s.connect(b).connect(g).connect(m); s.start(t, Math.random() * .5, d + .05); };
  return { liga, teia() { chiado(5200, 900, .2, .9, 1.4); nota(1500, 320, .13, .16, 'triangle'); }, cola() { chiado(1500, 500, .09, .6, 2); nota(300, 130, .1, .25); }, gruda() { chiado(900, 400, .09, .5, 2); nota(220, 150, .08, .2); }, pulo(k = 1) { nota(230, 520, .16, .16 * k, 'triangle'); chiado(700, 1500, .14, .2 * k); }, pouso(k) { nota(130, 45, .22, .55 * k); chiado(500, 120, .2, .7 * k); }, estrela(n) { const b = 660 * 2 ** ([0, 2, 4, 7, 9][n % 5] / 12); [1, 1.25, 1.5, 2].forEach((r, i) => nota(b * r, b * r * 1.003, .3, .15, 'triangle', i * .06)); }, vitoria() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => nota(f, f * 1.002, .42, .2, 'triangle', i * .14)); },
    vento(k) { if (c && vg) { vg.gain.setTargetAtTime(clamp(k - .25, 0, 1) * .5, c.currentTime, .12); vf.frequency.setTargetAtTime(300 + k * 700, c.currentTime, .15); } }, troca() { mudo = !mudo; if (m) m.gain.value = mudo ? 0 : .5; acerta(.05); return mudo; }, trocaMusica() { comMusica = !comMusica; guarda.poe('cidade-das-teias-musica', comMusica ? 'sim' : 'nao'); acerta(.12); return comMusica; }, get comMusica() { return comMusica; }, acerta, dorme(d) { if (c) d ? c.suspend?.() : c.resume?.(); }, get estado() { return { ctx: c?.state, tocando: !!toca && toca !== 1, laco: toca?.loop, volume: mg?.gain.value, t: c?.currentTime }; }, get no() { return { c, mg, m }; } };
})();

// ------------------------------------------------------------ fluxo: título, pausa, fim
function recomecar() { h.p.set(-20.3, .18, -40.2); h.v.set(0, 0, 0); h.yaw = 0; mudar('chao'); atual = null; mixer.stopAllAction(); tocar('parada'); pegas = 0; for (const e of estrelas) { e.pega = false; e.puxa = 0; e.p.copy(e.o); } $('n').textContent = 0; $('nt').textContent = estrelas.length; const a = alvoVis(); vis.p.copy(a.p); vis.q.copy(a.q); vis.dp.set(0, 0, 0); estVis = ''; for (const f of fios) { f.vivo = false; f.m.visible = false; } }
const irPara = m => { modo = m; document.body.className = m; som.acerta(); };
function jogar() { som.liga(); if (TOQUE && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { }); if (modo === 'fim') { recomecar(); salvar(); } if (modo === 'titulo') { C.y = 0; C.alvo.copy(vis.p); C.d = 3; C.livre = undefined; } irPara('jogo'); ent.puloAgora = false; $('tela').focus?.(); }
function pausar() { if (modo === 'jogo') irPara('pausa'); else if (modo === 'pausa') irPara('jogo'); }
function vencer() { irPara('fim'); h.v.set(0, 0, 0); h.auto = false; som.vitoria(); if (h.est === 'balanco' || h.est === 'pendurada' || h.est === 'atira') { fios[0].solta(); mudar('ar'); h.origem = 'queda'; } else if (h.est === 'parede') { h.p.addScaledVector(h.n, 1.2); mudar('ar'); h.origem = 'queda'; } h.yaw = C.y + PI * .94; for (let i = 0; i < 8; i++) espera(i * .45, () => estouro(vis.p.clone().add(V((R() - .5) * 5, 1.4, (R() - .5) * 5)), 14)); mostra(''); }

function desenhar() { desenharSilhueta(); renderer.render(cena, cam); }
let ult = 0, somaT = 0, nT = 0;
function quadro(t) {
  requestAnimationFrame(quadro); const bruto = (t - ult) / 1000; ult = t; if (modo === 'pausa' || modo === 'titulo' || document.hidden) return; let dt = clamp(bruto, .001, .06);
  const np = dt > .024 ? 2 : 1; for (let i = 0; i < np; i++) passo(dt / np); desenhar();
  if (modo === 'jogo' && bruto < .25) { somaT += bruto; if (++nT === 75) { const med = somaT / nT; somaT = nT = 0; if (med > .0255 && nivel < 4) { nivel++; if (nivel === 4) { renderer.shadowMap.enabled = false; sol.castShadow = false; cena.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); } else ajustarTela(); } } }
}

$('jogar').onclick = jogar; $('denovo').onclick = jogar; $('continuar').onclick = pausar; $('bpausa').onclick = pausar; $('reiniciar').onclick = () => { recomecar(); salvar(); irPara('jogo'); };
$('bsom').onclick = () => { const m = som.troca(); $('bsom').setAttribute('aria-pressed', m); };
const pintaMusica = () => $('bmus').setAttribute('aria-pressed', !som.comMusica); pintaMusica(); $('bmus').onclick = () => { som.trocaMusica(); pintaMusica(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && modo === 'jogo') pausar(); som.dorme(document.hidden); });
for (const e of ['pointerup', 'keydown']) addEventListener(e, () => som.liga(), true);      // o navegador só deixa tocar depois do primeiro toque
if (TOQUE) document.documentElement.classList.add('toque'); ligarToque();
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.documentElement.classList.add('toque'); }, true);
iniciar().then(() => { modo = 'titulo'; window.__j = { h, C, ent, tecla, joy, passo, desenhar, jogar, estrelas, vis, fios, cam, get cid() { return cid; }, get modo() { return modo; }, get atual() { return atual?.getClip().name; }, renderer: renderer, T, ac, vencer, som, sombra }; if (!TESTE) requestAnimationFrame(t => { ult = t; quadro(t); }); window.done = 1; })
  .catch(e => { console.error(e); $('erro').textContent = 'O jogo não carregou: ' + e.message + '. Recarregue a página para tentar de novo.'; $('erro').hidden = false; });

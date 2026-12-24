// Carro modelado no Blender, guardado em carro.json: pintura (muda de cor) e detalhes (cor e brilho por ponto).
import * as T from 'three';
import { tela, tex } from './desenhos.js';

export function lerCarro(j, leve) {
  const perto = leve ? 24 : 42;
  const bin = (s, Tipo) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Tipo(u.buffer); };
  const geo = k => { const g = j[k], b = new T.BufferGeometry(), p = bin(g.p, Int16Array), q = new Float32Array(p.length); for (let i = 0; i < p.length; i++) q[i] = p[i] / 8000; b.setAttribute('position', new T.BufferAttribute(q, 3)); b.setAttribute('normal', new T.BufferAttribute(bin(g.nn, Int8Array), 3, true));
    const c = bin(g.c, Uint8Array), f = new Float32Array(c.length), l = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; for (let i = 0; i < c.length; i++) f[i] = i % 4 === 3 ? c[i] / 255 : l(c[i] / 255); b.setAttribute('color', new T.BufferAttribute(f, 4)); b.setIndex(new T.BufferAttribute(bin(g.i, g.n < 65536 ? Uint16Array : Uint32Array), 1)); return b; };
  const pintura = new T.MeshStandardMaterial({ roughness: .24, metalness: .12, envMapIntensity: 1.25 });
  const det = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 1.35 });      // brilho no canal alfa da cor
  det.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(.045,vColor.a);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vColor.a>.10&&vColor.a<.22?.55:vColor.a<.06?.78:0.;'); }; det.customProgramCacheKey = () => 'carro';
  // letreiro e quadriculado do táxi
  const c = tela(512, 256, g => { g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 512, 160); g.fillStyle = '#1b1a22'; g.font = '400 118px "Lilita One",Arial Black,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TÁXI', 256, 88); g.fillStyle = '#ffffff'; g.fillRect(0, 160, 512, 96); g.fillStyle = '#17161c'; for (let i = 0; i < 16; i++) for (let l = 0; l < 3; l++) if ((i + l) % 2) g.fillRect(i * 32, 160 + l * 32, 32, 32); });
  const P = [], N = [], U = [], I = [], quad = (a, b, d, e, n, u) => { const o = P.length / 3; P.push(...a, ...b, ...d, ...e); for (let i = 0; i < 4; i++) N.push(...n); U.push(u[0], u[1], u[2], u[1], u[2], u[3], u[0], u[3]); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const y0 = 1.53, y1 = 1.74, w = .33, z = -.32, d = .085, A = [0, .378, 1, 1], B = [.02, .40, .06, .44];
  quad([-w, y0, z + d], [w, y0, z + d], [w * .94, y1, z + d * .5], [-w * .94, y1, z + d * .5], [0, .2, .98], A); quad([w, y0, z - d], [-w, y0, z - d], [-w * .94, y1, z - d * .5], [w * .94, y1, z - d * .5], [0, .2, -.98], A);
  quad([w, y0, z + d], [w, y0, z - d], [w * .94, y1, z - d * .5], [w * .94, y1, z + d * .5], [1, 0, 0], B); quad([-w, y0, z - d], [-w, y0, z + d], [-w * .94, y1, z + d * .5], [-w * .94, y1, z - d * .5], [-1, 0, 0], B); quad([-w * .94, y1, z + d * .5], [w * .94, y1, z + d * .5], [w * .94, y1, z - d * .5], [-w * .94, y1, z - d * .5], [0, 1, 0], B);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const t = tex(c), placa = new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .35, roughness: .4 });
  return [{ geom: geo('pintura_perto'), mat: pintura, pinta: true, ate: perto }, { geom: geo('det_perto'), mat: det, ate: perto, sombra: false }, { geom: geo('pintura_longe'), mat: pintura, pinta: true, de: perto, ate: 210, sombra: false }, { geom: geo('det_longe'), mat: det, de: perto, ate: 210, sombra: false }, { geom: g, mat: placa, taxi: true, ate: 90, sempre: true, sombra: false }];
}

// js/booster3d.js — le sachet EdenPack en 3D : film aluminium imprimé, gonflé, soudé et froissé.
// Utilisé par /vault (ouverture), par la fiche booster du mini-site et pour les photos de /image/edenpack.
import * as THREE from 'three';

export const BRAND = 'EdenPack';
export const PW = 1.14, PH = 2, PD = .05, CRIMP = .115, SEAM = PH / 2 - CRIMP - .07; // SEAM : hauteur de la déchirure

// ── Relief ────────────────────────────────────────────────────
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const ridge = (x, y) => 1 - Math.abs(noise(x, y) * 2 - 1);           // crêtes : le film plie, il n'ondule pas
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Demi-épaisseur du sachet en (x, y)
function height(x, y, back) {
  const nx = Math.min(1, Math.abs(x) / (PW / 2)), d = PH / 2 - Math.abs(y) - CRIMP, o = back ? 31 : 0;
  if (d <= 0) return .004;
  const swell = 1 - Math.exp(-((d / .2) ** 1.25)), side = (1 - nx ** 3.4) ** .62, top = y > 0 ? 7 : 19;
  let h = .092 * swell * side;
  // Paquet de cartes deviné sous le film
  h += .012 * smooth(.5, .43, Math.abs(x)) * smooth(.74, .66, Math.abs(y));
  // Fronces qui partent des soudures
  const wx = x + (noise(x * 3 + top, d * 5 + o) - .5) * .1 * Math.min(1, d * 5);
  h += .034 * Math.exp(-d / .14) * smooth(0, .05, d) * side * (ridge(wx * 9 + top + o, d * 1.2) - .5);
  h += .02 * Math.exp(-d / .28) * smooth(0, .08, d) * side * (ridge(wx * 5 + top * 2 + o, 3.1 + d) - .5);
  // Plis en éventail depuis les coins
  const r = Math.hypot(PW / 2 - Math.abs(x), d), an = Math.atan2(d, PW / 2 - Math.abs(x));
  h += .034 * Math.exp(-r / .24) * smooth(.06, .24, r) * (ridge(an * 2.7 + top + (x > 0 ? 5 : 0) + o, r * 1.5) - .5);
  // Bords pincés + froissé général
  h += .02 * smooth(.6, .95, nx) * side * (ridge(y * 4.6 + (x > 0 ? 3 : 11) + o, nx * 2) - .5);
  h += .009 * swell * side * (ridge(x * 2.6 + y * 1.3 + o, y * 2.1 - x * .8) - .5);
  return Math.max(.004 * side, h);
}
// Le film n'est jamais parfaitement plat : légère vague commune aux deux faces
const sway = (x, y) => (noise(x * 1.6 + 4, y * 1.3 + 9) - .5) * .028 + smooth(.12, 0, PH / 2 - Math.abs(y) - CRIMP) * Math.sin(x * 6 + y * 2) * .008;
// Les flancs rentrent là où le sachet gonfle
const waist = (y, s) => 1 - .03 * (1 - Math.exp(-Math.max(0, PH / 2 - Math.abs(y) - CRIMP) / .16)) + (noise(y * 3.4 + s * 5, 2) - .5) * .014;
const jag = x => (noise(x * 34, 5) - .5) * .02 + (noise(x * 90, 8) - .5) * .008;   // bord déchiré irrégulier

function sheet(y0, y1, back, seg) {
  const nx = seg, ny = Math.max(6, Math.round(seg * 1.7 * (y1 - y0) / PH)), g = new THREE.PlaneGeometry(1, 1, nx, ny);
  const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, E = .006;
  const z = (x, y) => sway(x, y) + (back ? -1 : 1) * height(x, y, back);
  for (let i = 0; i < p.count; i++) {
    const ix = i % (nx + 1), iy = Math.floor(i / (nx + 1)), u = ix / nx, x = (u - .5) * PW;
    let y = y1 + (y0 - y1) * iy / ny;
    if (Math.abs(y - SEAM) < 1e-6) y += jag(x);
    const c = Math.min(PH / 2, Math.max(-PH / 2, y)), zz = z(x, c);
    // Coupe crantée en haut et en bas
    const cut = Math.abs(Math.abs(y) - PH / 2) < 1e-6 && ix % 2 ? .016 * Math.sign(y) : 0;
    const w = waist(c, Math.sign(x));
    p.setXYZ(i, x * w, y - cut, zz);
    uv.setXY(i, back ? 1 - u : u, (y - cut + PH / 2) / PH);
    const s = back ? -1 : 1, X = Math.max(-PW / 2 + E, Math.min(PW / 2 - E, x));
    const v = new THREE.Vector3(-(z(X + E, c) - z(X - E, c)) / (2 * E), -(z(x, c + E) - z(x, c - E)) / (2 * E), 1).normalize();
    n.setXYZ(i, v.x * s, v.y * s, v.z * s);
  }
  if (back) { const id = g.index.array; for (let i = 0; i < id.length; i += 3) { const t = id[i]; id[i] = id[i + 1]; id[i + 1] = t; } }
  return g;
}
const geoms = {};
function geometries(seg) {
  if (geoms[seg]) return geoms[seg];
  const strip = b => sheet(SEAM, PH / 2, b, seg).translate(-PW / 2, -SEAM, 0);   // la bande pivote autour de son bord droit
  return (geoms[seg] = { body: sheet(-PH / 2, SEAM, false, seg), bodyBack: sheet(-PH / 2, SEAM, true, seg), strip: strip(false), stripBack: strip(true) });
}

// Détail fin (stries des soudures, plis marqués, grain) : sert à fabriquer /image/edenpack/relief.jpg
export function detailNormals(W = 1024) {
  const H = Math.round(W * PH / PW), h = new Float32Array(W * H), px = PW / W, folds = [];
  for (let k = 0; k < 34; k++) {
    const e = k % 3, a = hash(k, 1), b = hash(k, 2), q = hash(k, 3), sg = hash(k, 4) > .5 ? 1 : -1, L = .1 + .3 * hash(k, 5);
    const x = e ? sg * (PW / 2 - .02 - a * .06) : (a - .5) * PW * .92, y = e ? (b - .5) * 1.5 : sg * (PH / 2 - CRIMP - .01);
    const ang = e ? (sg > 0 ? Math.PI : 0) + (q - .5) * 1.5 : -sg * Math.PI / 2 + (q - .5) * .9;
    folds.push([x, y, x + Math.cos(ang) * L, y + Math.sin(ang) * L, (hash(k, 6) > .4 ? 1 : -1) * (.0016 + .0022 * hash(k, 7)), .005 + .007 * hash(k, 8)]);
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i / W - .5) * PW, y = (.5 - j / H) * PH, d = PH / 2 - Math.abs(y) - CRIMP;
    let v = 0;
    if (d < 0) {
      const e = smooth(0, .012, -d) * smooth(0, .012, d + CRIMP - .012);
      v = .0028 * e * Math.abs(Math.sin(x / PW * Math.PI * 74)) + .001 * (noise(x * 9, y * 9) - .5);
      v -= .0016 * Math.exp(-(((-d) - .008) ** 2) / 1e-5);
    } else {
      for (const [ax, ay, bx, by, am, w] of folds) {
        const vx = bx - ax, vy = by - ay, t = ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy);
        if (t < -.1 || t > 1.1) continue;
        const dist = Math.abs((x - ax) * vy - (y - ay) * vx) / Math.hypot(vx, vy) + (noise(x * 14, y * 14) - .5) * .004;
        if (dist < w * 5) v += am * Math.exp(-Math.abs(dist) / w) * smooth(-.1, .12, t) * smooth(1.1, .45, t);
      }
      v += .0007 * noise(x * 22, y * 22) + .00022 * noise(x * 90, y * 90);
    }
    h[j * W + i] = v;
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), im = g.createImageData(W, H), at = (i, j) => h[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const nx = -(at(i + 1, j) - at(i - 1, j)) / (2 * px), ny = (at(i, j + 1) - at(i, j - 1)) / (2 * px), l = Math.hypot(nx, ny, 1), k = (j * W + i) * 4;
    im.data[k] = (nx / l * .5 + .5) * 255; im.data[k + 1] = (ny / l * .5 + .5) * 255; im.data[k + 2] = (1 / l * .5 + .5) * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}

// ── Impression ────────────────────────────────────────────────
// Couleurs de chaque booster : [foncé, moyen, clair]
export const COLORS = {
  ar: ['#3a1503', '#c9571a', '#ffd98a'], ex: ['#04142e', '#1767b8', '#9fdcff'], legend: ['#1b0636', '#7a2fd0', '#efb4ff'],
  gift: ['#4a0512', '#c71f38', '#ffb3a8'],
};
const mixHex = (a, b, k) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const colors = box => COLORS[box.id] || [...(box.theme || []), '#1b1b22', '#6b6b78', '#e8e8f0'].slice(0, 3);
export const loadFonts = () => Promise.all(['800 100px Fraunces', '800 30px Manrope'].map(f => document.fonts.load(f))).catch(() => {});

// Deux calques aux mêmes formes : l'encre (couleur) et le métal (rouge = dorure à chaud, vert = reflet holographique)
function print(box, back, W) {
  const S = W / 1000, H = Math.round(W * PH / PW), [dark, mid, light] = colors(box), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const ci = mk(), cm = mk(), g = ci.getContext('2d'), m = cm.getContext('2d'), top = H * CRIMP / PH, bot = H - top, cx = W / 2;
  m.fillStyle = '#000'; m.fillRect(0, 0, W, H); m.lineJoin = g.lineJoin = 'round';
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
  const grad = (y0, y1, l) => { const q = g.createLinearGradient(0, y0, 0, y1); l.forEach(([o, c]) => q.addColorStop(o, c)); return q; };
  const chrome = (y0, y1) => grad(y0, y1, [[0, '#ffffff'], [.42, light], [.5, mid], [.53, '#ffffff'], [.8, '#fff7e4'], [1, light]]);
  const gold = (y0, y1) => grad(y0, y1, [[0, '#fffbe2'], [.4, '#ffd76a'], [.52, '#c57f14'], [.58, '#ffe9a6'], [1, '#e79a1c']]);
  // Lettrage de booster : contour sombre épais, liseré clair, remplissage métallisé
  const lettering = (str, y, px, maxW, fill, o = {}) => {
    const f = s => `800 ${s}px Fraunces, Georgia, serif`; px *= S; maxW *= S;
    g.font = f(px); const w = g.measureText(str).width; if (w > maxW) px *= maxW / w;
    for (const q of [g, m]) { q.save(); q.translate(cx, y * S); q.rotate(o.rot || 0); q.font = f(px); q.textAlign = 'center'; q.textBaseline = 'alphabetic'; }
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 26 * S; g.shadowOffsetY = 12 * S;
    g.strokeStyle = o.outer || dark; g.lineWidth = px * .2; g.strokeText(str, 0, px * .035); g.shadowColor = 'transparent';
    g.strokeStyle = o.inner || '#fff'; g.lineWidth = px * .085; g.strokeText(str, 0, 0);
    g.strokeStyle = rgba(dark, .9); g.lineWidth = px * .03; g.strokeText(str, 0, 0);
    g.fillStyle = fill(-px * .74, px * .06); g.fillText(str, 0, 0);
    m.strokeStyle = '#000'; m.lineWidth = px * .2; m.strokeText(str, 0, px * .035); m.fillStyle = '#f00'; m.fillText(str, 0, 0);
    g.restore(); m.restore();
  };
  const small = (str, y, px, color, o = {}) => {
    g.font = `800 ${px * S}px Manrope, sans-serif`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = px * .3 * S; g.strokeText(str, o.x === undefined ? cx : o.x * S, y * S); }
    g.fillStyle = color; g.fillText(str, o.x === undefined ? cx : o.x * S, y * S);
  };
  const h1 = H / S, k = box.name.indexOf(' '), first = k > 0 ? box.name.slice(0, k) : '', big = (k > 0 ? box.name.slice(k + 1) : box.name).toUpperCase();
  const inside = box.free ? '1 cadeau à l’intérieur' : box.draws > 1 ? `${box.draws} boosters scellés` : '1 carte japonaise';
  if (!back) {
    // L'encre s'assombrit en haut et en bas pour porter les titres
    g.fillStyle = grad(top, H * .3, [[0, rgba(dark, .88)], [.45, rgba(dark, .5)], [1, rgba(dark, 0)]]); g.fillRect(0, 0, W, H * .3);
    g.fillStyle = grad(H * .55, bot, [[0, rgba(dark, 0)], [.5, rgba(dark, .72)], [1, rgba(dark, .96)]]); g.fillRect(0, H * .55, W, H * .45);
    lettering(BRAND, 312, 215, 830, gold, { rot: -.045 });
    small('par Eden Project TCG', 382, 29, '#fff', { stroke: dark });
    if (first) lettering(first, h1 - (big.length > 3 ? 440 : 528), 118, 700, chrome, { inner: mid });
    lettering(big, h1 - 236, big.length > 3 ? 235 : 330, 850, chrome, { inner: mid });
    // Contenu : ligne dorée imprimée
    const cy = (h1 - 158) * S, str = inside.toUpperCase();
    for (const q of [g, m]) {
      q.save(); q.font = `800 ${32 * S}px Manrope, sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; if ('letterSpacing' in q) q.letterSpacing = 4 * S + 'px';
      const w = q.measureText(str).width / 2 + 26 * S; q.fillStyle = q === g ? gold(cy - 16 * S, cy + 16 * S) : '#f00'; q.fillText(str, cx + 2 * S, cy);
      for (const s of [-1, 1]) q.fillRect(s < 0 ? cx - w - 110 * S : cx + w, cy - 1.5 * S, 110 * S, 3 * S);
      q.restore();
    }
  } else {
    // Dos : fond profond, rayons dorés, médaillon frappé, texte imprimé à même le film
    const HB = h1, ey = 770, bg = g.createRadialGradient(cx, ey * S, 0, cx, ey * S, HB * .62 * S);
    [[0, mixHex(mid, dark, .3)], [.3, mixHex(mid, dark, .78)], [.6, mixHex(dark, '#000000', .35)], [1, mixHex(dark, '#000000', .7)]].forEach(([o, c]) => bg.addColorStop(o, c));
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const goldX = g.createLinearGradient(60 * S, 160 * S, 940 * S, 1600 * S);
    [[0, '#fff3c0'], [.2, '#e2ab45'], [.4, '#fff0b8'], [.6, '#c98a26'], [.8, '#ffe7a0'], [1, '#d59a35']].forEach(([o, c]) => goldX.addColorStop(o, c));
    const both = (w, fn, metal = '#f00', ink = goldX) => { for (const [q, c] of [[g, ink], [m, metal]]) { q.save(); q.strokeStyle = q.fillStyle = c; q.lineWidth = w * S; fn(q); q.restore(); } };
    const ring = (r, w, metal, ink) => both(w, q => { q.beginPath(); q.arc(cx, ey * S, r * S, 0, 7); q.stroke(); }, metal, ink);
    const frame = d => q => { const a = d * S, t = top + a * .8, b = bot - a * .8, k = 46 * S; q.beginPath(); q.moveTo(a + k, t); q.lineTo(W - a - k, t); q.arc(W - a, t, k, Math.PI, Math.PI / 2, true); q.lineTo(W - a, b - k); q.arc(W - a, b, k, -Math.PI / 2, Math.PI, true); q.lineTo(a + k, b); q.arc(a, b, k, 0, -Math.PI / 2, true); q.lineTo(a, t + k); q.arc(a, t, k, Math.PI / 2, 0, true); q.closePath(); };
    // Rayons fins, coupés au cadre
    for (const q of [g, m]) { q.save(); frame(84)(q); q.clip(); }
    for (let i = 0; i < 144; i++) {
      const a = i / 144 * Math.PI * 2, r0 = i % 2 ? 330 : 312, r1 = i % 4 === 0 ? 1200 : i % 2 ? 620 : 900, w = i % 4 === 0 ? 3 : 1.8;
      both(w, q => { q.globalAlpha = i % 4 === 0 ? .55 : .3; q.beginPath(); q.moveTo(cx + Math.cos(a) * r0 * S, (ey + Math.sin(a) * r0) * S); q.lineTo(cx + Math.cos(a) * r1 * S, (ey + Math.sin(a) * r1) * S); q.stroke(); }, '#ff0');
    }
    // Zones calmes sous les textes
    const calm = (y, h, a) => { for (const [q, c] of [[g, mixHex(dark, '#000000', .45)], [m, '#000000']]) { const z = q.createLinearGradient(0, (y - h) * S, 0, (y + h) * S); [[0, 0], [.35, a], [.65, a], [1, 0]].forEach(([o, v]) => z.addColorStop(o, rgba(c, v))); q.fillStyle = z; q.fillRect(0, (y - h) * S, W, h * 2 * S); } };
    calm(300, 190, .96); calm(1330, 400, .97);
    g.restore(); m.restore();
    both(5, q => { frame(58)(q); q.stroke(); }); both(2, q => { frame(74)(q); q.stroke(); });
    // Médaillon : rosace guillochée holographique, couronne de texte, monogramme
    for (let k = 0; k < 16; k++) both(1.7, q => { q.beginPath(); for (let i = 0; i <= 720; i++) { const a = i / 720 * Math.PI * 2, r = (270 + 30 * Math.cos(a * 12 + k * Math.PI / 8)) * S; q.lineTo(cx + Math.cos(a) * r, ey * S + Math.sin(a) * r); } q.stroke(); }, '#ff0');
    for (const [q, c] of [[g, mixHex(dark, '#000000', .3)], [m, '#000']]) { q.fillStyle = c; q.beginPath(); q.arc(cx, ey * S, 236 * S, 0, 7); q.fill(); }
    ring(236, 7); ring(222, 2); ring(168, 2);
    both(0, q => { const s = 'EDEN PROJECT TCG  ◆  BREST, FRANCE  ◆  ', n = s.length; q.font = `800 ${27 * S}px Manrope, sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; for (let i = 0; i < n; i++) { q.save(); q.translate(cx, ey * S); q.rotate(i / n * Math.PI * 2 - 1.42); q.fillText(s[i], 0, -195 * S); q.restore(); } });
    both(0, q => { q.beginPath(); q.arc(cx, ey * S, 156 * S, 0, 7); q.fill(); }, '#ff0', mixHex(mid, light, .35)); ring(156, 5);
    for (const q of [g, m]) { q.save(); q.font = `800 ${230 * S}px Fraunces, Georgia, serif`; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.lineJoin = 'round'; q.lineWidth = 20 * S; q.strokeStyle = q === g ? dark : '#000'; q.strokeText('E', cx, (ey + 82) * S); q.fillStyle = q === g ? gold((ey - 90) * S, (ey + 84) * S) : '#f00'; q.fillText('E', cx, (ey + 82) * S); q.restore(); }
    // Textes
    const line = (str, y, px, font, ink, metal, sp = 0) => both(0, q => { q.font = `800 ${px * S}px ${font}`; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; if ('letterSpacing' in q) q.letterSpacing = sp * S + 'px'; q.fillText(str, cx + sp * S / 2, y * S); }, metal, ink);
    const FR = 'Fraunces, Georgia, serif', MA = 'Manrope, sans-serif', soft = 'rgba(255,255,255,.88)', K = '#000';
    line(BRAND, 330, 142, FR, gold(220 * S, 340 * S), '#f00');
    line(box.name, 1196, 88, FR, chrome(1130 * S, 1200 * S), '#f00');
    both(2.5, q => { const y = 1246 * S; for (const s of [-1, 1]) { q.beginPath(); q.moveTo(cx + s * 26 * S, y); q.lineTo(cx + s * 230 * S, y); q.stroke(); } q.beginPath(); q.moveTo(cx, y - 11 * S); q.lineTo(cx + 11 * S, y); q.lineTo(cx, y + 11 * S); q.lineTo(cx - 11 * S, y); q.fill(); });
    line(inside.toUpperCase(), 1312, 33, MA, goldX, '#f00', 4);
    (box.free ? ['Ton cadeau est tiré au hasard.', 'Code valable 30 jours sur la boutique.'] : ['Contenu tiré au hasard dans notre stock.', 'Chances affichées avant l’achat.']).forEach((l, i) => line(l, 1370 + i * 44, 30, MA, soft, K));
    (box.free ? ['Offert par Eden Project TCG'] : ['Réservé aux 18 ans et plus', 'Sachet EdenPack, non officiel Pokémon']).forEach((l, i) => line(l, 1478 + i * 32, 22, MA, 'rgba(255,255,255,.68)', K));
    line('edenprojecttcg.com', 1562, 27, MA, goldX, '#f00', 2);
  }
  // Soudures : bande métallisée à la couleur du booster
  for (const [y0, y1] of [[0, top], [bot, H]]) {
    const q = g.createLinearGradient(0, 0, W, 0); [[0, mid], [.5, light], [1, mid]].forEach(([o, c]) => q.addColorStop(o, c));
    g.fillStyle = q; g.fillRect(0, y0, W, y1 - y0); m.fillStyle = '#b80000'; m.fillRect(0, y0, W, y1 - y0);
  }
  return [ci, cm];
}
// Booster sans illustration (cadeau) : papier brillant, rayons et ruban
function plainArt(box, W) {
  const H = Math.round(W * PH / PW), c = document.createElement('canvas'), g = c.getContext('2d'), [dark, mid, light] = colors(box); c.width = W; c.height = H;
  const cx = W / 2, cy = H * .47, rg = g.createRadialGradient(cx, cy, 0, cx, cy, H * .6); [[0, light], [.3, mid], [1, dark]].forEach(([o, q]) => rg.addColorStop(o, q));
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.09)'; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, H, a, a + Math.PI / 18); g.fill(); }
  const gold = (x0, y0, x1, y1) => { const q = g.createLinearGradient(x0, y0, x1, y1); [[0, '#a8650c'], [.25, '#ffe9a3'], [.5, '#eeb23a'], [.75, '#fff3c4'], [1, '#a8650c']].forEach(([o, s]) => q.addColorStop(o, s)); return q; };
  const b = W * .13; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = W * .03;
  g.fillStyle = gold(cx - b / 2, 0, cx + b / 2, 0); g.fillRect(cx - b / 2, 0, b, H); g.fillStyle = gold(0, cy - b / 2, 0, cy + b / 2); g.fillRect(0, cy - b / 2, W, b);
  for (const s of [-1, 1]) {
    g.fillStyle = gold(cx, cy - W * .2, cx + s * W * .3, cy + W * .1);
    g.beginPath(); g.moveTo(cx, cy); g.bezierCurveTo(cx + s * W * .12, cy - W * .34, cx + s * W * .46, cy - W * .3, cx + s * W * .34, cy - W * .03); g.bezierCurveTo(cx + s * W * .3, cy + W * .05, cx + s * W * .1, cy + W * .03, cx, cy); g.fill();
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + s * W * .27, cy + W * .3); g.lineTo(cx + s * W * .17, cy + W * .29); g.lineTo(cx + s * W * .13, cy + W * .35); g.closePath(); g.fill();
  }
  g.fillStyle = gold(cx - W * .07, cy - W * .07, cx + W * .07, cy + W * .07); g.beginPath(); g.roundRect(cx - W * .075, cy - W * .065, W * .15, W * .13, W * .04); g.fill();
  return c;
}

// Illustrations nettes au format du sachet : [fichier, zone de l'image d'origine couverte (x, y, largeur, hauteur)]
const ART_HD = {
  '/image/vault3d/mew.jpg': ['art-ar', [.31953, .10741, .3349, .89259]], '/image/vault3d/mew-sm.jpg': ['art-ar', [.31953, .10741, .3349, .89259]],
  '/image/vault3d/pack-dracaufeu.jpg': ['art-ex', [.33177, .10417, .29635, .83981]], '/image/vault3d/pack-mewtwo.jpg': ['art-legend', [.32133, .02917, .47733, .97083]],
};
const hd = box => ART_HD[(box.art || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0]];

const ART = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  // Éclair procédural : ligne brisée qui tremble entre deux points, visible par flashs
  float bolt(vec2 p, vec2 a, vec2 b, float seed){
    vec2 ab = b - a; float h = clamp(dot(p - a, ab) / dot(ab, ab), 0., 1.);
    vec2 nrm = normalize(vec2(-ab.y, ab.x));
    float off = (fbm(vec3(h * 9., floor(t * 14.) + seed, seed)) - .5) * .09 * sin(h * 3.1416);
    float d = abs(dot(p - (a + ab * h), nrm) - off);
    return smoothstep(.006, 0., d) + smoothstep(.03, 0., d) * .35;
  }
  // Booster Légende : Mewtwo et Mew, éclairs bleus, orbe psychique rose, particules d'énergie, couleurs vives
  vec3 psyArt(vec2 p){
    vec2 mt = vec2(.507, .5), mw = vec2(.62, .533), oc = vec2(.787, .608), fist = vec2(.36, .53);
    float mtm = 1. - smoothstep(.6, 1., length((p - mt) / vec2(.16, .36)));
    float mwm = 1. - smoothstep(.5, 1., length((p - mw) / vec2(.05, .07)));
    // Mewtwo respire depuis les pieds, Mew flotte sur son épaule
    vec2 base = vec2(.507, .18);
    vec2 q = mix(p, base + (p - base) / (1. + .006 * sin(t * 1.2)), mtm);
    q -= vec2(sin(t * .9) * .002, sin(t * 1.7) * .0045) * mwm;
    // L'orbe tourbillonne : rotation qui s'atténue en s'éloignant du centre
    vec2 d = q - oc; float r = length(d * vec2(1., 1.25));
    float sw = (1. - smoothstep(.02, .22, r)) * (1. - mtm) * (1. - mwm);
    q = oc + rot(sw * (.55 * sin(t * .7) + .25 * sin(t * 1.9 + r * 30.))) * d;
    // La brume d'énergie dérive
    vec3 c0 = A( q);
    float fog = smoothstep(.35, .9, dot(c0, vec3(.33))) * (1. - mtm) * (1. - mwm);
    q += (vec2(fbm(vec3(q * 4. + vec2(t * .05, 0.), t * .06)), fbm(vec3(q * 4. + vec2(3., t * .04), 1.))) - .5) * .014 * fog;
    vec3 col = A( clamp(q, 0., 1.));
    // Couleurs plus vives : saturation et contraste renforcés
    float L = dot(col, vec3(.299, .587, .114));
    col = mix(vec3(L), col, 1.5);
    // La brume blanche se colore : bleu électrique côté poing, magenta côté orbe, violet en haut
    float chroma = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
    float mist = smoothstep(.45, .9, L) * (1. - smoothstep(.1, .3, chroma)) * (1. - mtm * .85) * (1. - mwm);
    vec3 tint = mix(vec3(.3, .7, 1.15), vec3(1.1, .4, .95), smoothstep(.38, .72, p.x));
    tint = mix(tint, vec3(.75, .5, 1.15), smoothstep(.62, .9, p.y) * .6);
    col = mix(col, col * tint, mist * (.75 + .1 * sin(t * .8 + p.x * 6.)));
    col = pow(max((col - .5) * 1.12 + .49, 0.), vec3(1.12));
    // Énergie bleue du poing : lueur douce qui respire (sans éclairs)
    float cyan = smoothstep(.12, .45, col.b - col.r) * smoothstep(.35, .8, col.b);
    col += vec3(.3, .8, 1.) * cyan * (.18 + .1 * sin(t * 1.6));
    // Orbe rose : cœur qui pulse + anneaux d'onde
    float orb = 1. - smoothstep(0., .17, r);
    col += vec3(1., .3, .85) * orb * (.3 + .25 * sin(t * 2.2));
    for (int k = 0; k < 2; k++) { float ph = fract(t * .35 + float(k) * .5); col += vec3(1., .55, .95) * smoothstep(.007, 0., abs(r - ph * .24)) * (1. - ph) * .9; }
    // Particules d'énergie qui spiralent vers l'orbe (roses) et autour du poing (bleues)
    float ang = atan(d.y, d.x), lr = log(max(r, .001));
    vec2 sp = vec2(ang * 3.2 + lr * 2. + t * .8, lr * 6. + t * 1.6);
    vec2 id = floor(sp), f = fract(sp) - .5;
    col += vec3(1., .6, .95) * step(.86, h2(id)) * smoothstep(.16, 0., length(f)) * smoothstep(.36, .05, r) * 1.2;
    vec2 g = p * vec2(40., 32.) + vec2(t * .3, t * 1.2); vec2 gid = floor(g), gf = fract(g) - .5;
    float side = smoothstep(.62, .3, p.x);
    col += mix(vec3(.4, .9, 1.), vec3(1., .5, .9), 1. - side) * step(.94, h2(gid)) * smoothstep(.14, 0., length(gf - (vec2(h2(gid + 3.), h2(gid + 7.)) - .5) * .6)) * (.6 + .4 * sin(t * 4. + h2(gid) * 30.));
    // Aura bleue / rose qui pulse autour de Mewtwo
    col += mix(vec3(.3, .75, 1.), vec3(1., .4, .9), smoothstep(.42, .66, p.x)) * (1. - smoothstep(0., 1.2, length((p - mt) / vec2(.22, .42)))) * (.5 + .5 * sin(t * 1.5)) * .16;
    return col;
  }
  // Illustration du sachet : kind 0 = Mew, 1 = Dracaufeu, 2 = Mewtwo, 3 = image fixe au format du sachet
  vec3 artColor(vec2 u){
    vec3 col = vec3(0.);
    if (kind > 2.5) return A( u);
    if (kind > 1.5) return psyArt(clamp(vec2(.56, .5) + (u - vec2(.5, .47)) * vec2(aspect, 1.) * zoom, .002, .998));
    bool mew = kind < .5;
    // L'image 16:9 couvre tout le sachet (format portrait), cadrée sur le héros
    vec2 c = mew ? vec2(.487, .56) : vec2(.48, .5);
    vec2 p = clamp(c + (u - vec2(.5, .47)) * vec2(aspect, 1.) * zoom, .002, .998);
    vec2 rad = mew ? vec2(.085, .2) : vec2(.19, .25);
    float hero = 1. - smoothstep(.55, 1., length((p - c) / rad));
    vec2 bob = mew ? vec2(sin(t * .55) * .0035, sin(t * .9) * .009 + sin(t * 2.1) * .0015)
                   : vec2(sin(t * .4) * .005, sin(t * .8) * .008 + sin(t * 1.9) * .0015);
    vec2 q = p - bob * hero;
    vec3 c0 = A( p);
    float fx;
    if (mew) {
      fx = clamp((c0.r - c0.b) * 1.6, 0., 1.) * (1. - hero);
      q += (vec2(fbm(vec3(p * vec2(5., 3.) + vec2(0., -t * .32), 1.)), fbm(vec3(p * vec2(4., 6.) + vec2(3.7, -t * .45), 2.))) - .5) * .018 * fx;
    } else {
      fx = smoothstep(.42, .85, dot(c0, vec3(.33))) * (1. - hero);
      q += (vec2(fbm(vec3(p * vec2(3., 5.) + vec2(t * .05, 0.), t * .03)), fbm(vec3(p * vec2(4., 3.) + vec2(5., t * .04), 1.))) - .5) * .014 * fx;
    }
    col = A( clamp(q, 0., 1.));
    if (mew) {
      col *= 1. + (fbm(vec3(p * vec2(7., 9.) + vec2(t * .08, -t * .7), 3.)) - .45) * .55 * fx;
      col += vec3(1., .8, .62) * (1. - smoothstep(0., 1.25, length((p - c) / vec2(.16, .3)))) * (.5 + .5 * sin(t * 1.3)) * .1;
    } else {
      col += vec3(1., .9, .72) * .1 * smoothstep(.55, 1., p.y) * (.5 + .5 * sin(t * .6 + p.x * 6.)) * fx;
      float tail = 1. - smoothstep(0., .04, length((p - vec2(.372, .424) - bob) * vec2(1., 1.6)));
      col += vec3(1., .45, .12) * tail * (.45 + .25 * sin(t * 9.) + .15 * sin(t * 23.));
      vec2 sp = p * vec2(46., 26.) + vec2(t * .9, t * 2.4);
      vec2 id = floor(sp), f = fract(sp) - .5;
      col += vec3(.92, .96, 1.) * step(.93, h2(id)) * smoothstep(.13, 0., length(f - (vec2(h2(id + 3.), h2(id + 7.)) - .5) * .6)) * .7;
    }
    return col;
  }
`;

// ── Studio photo : boîtes à lumière sur fond sombre ───────────
export function studioEnv(renderer) {
  const s = new THREE.Scene(), add = (w, h, x, y, z, i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i * 1.02), side: THREE.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p); };
  s.background = new THREE.Color(.05, .05, .058);
  add(.9, 9, -6.2, 1, 3.4, 6.5); add(.6, 8, 6.4, .5, 3, 6); add(9, 3, 0, 7, 3, 5); add(12, 7, 0, 1, 10, .22); add(8, 1.2, 0, -6, 4, 1.6); add(2, 7, -5, 0, -6, 4); add(2, 7, 5, 0, -6, 4);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, .015).texture; pm.dispose(); return t;
}

/** Fabrique de sachets. opts : { renderer, loader, mobile, time (uniform partagé {value}), light (part de lumière reçue), cap (plafond de brillance) } */
export function boosterFactory({ renderer, loader = new THREE.TextureLoader(), mobile = false, time = { value: 0 }, env = studioEnv(renderer), light = 1, cap = 100, width }) {
  const W = width || (mobile ? 900 : 1400), seg = mobile ? 74 : 110, cache = {}, an = renderer.capabilities.getMaxAnisotropy();
  const tune = (t, srgb) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = an; return t; };
  const relief = tune(loader.load('/image/edenpack/relief.jpg'));
  const textures = (box, back) => {
    const key = box.id + (back ? ':b' : ':f');
    if (!cache[key]) { const [a, b] = print(box, back, W); cache[key] = [tune(new THREE.CanvasTexture(a), true), tune(new THREE.CanvasTexture(b))]; }
    return cache[key];
  };
  const art = box => (cache[box.id] ||= tune(box.art ? loader.load(hd(box) ? `/image/edenpack/${hd(box)[0]}.webp` : box.art) : new THREE.CanvasTexture(plainArt(box, W)), true));
  function material(box, back) {
    const [ink, foil] = textures(box, back), kind = !box.art ? 3 : box.artKind === 'psy' ? 2 : box.artKind === 'sky' ? 1 : 0;
    const u = { map2: { value: art(box) }, ink: { value: ink }, foil: { value: foil }, t: time, kind: { value: kind }, aspect: { value: PW / PH / (box.artAspect || 16 / 9) }, zoom: { value: [.92, .8, .96, 1][kind] }, crop: { value: new THREE.Vector4(...(hd(box)?.[1] || [0, 0, 1, 1])) }, open: { value: 0 }, tear: { value: -1 }, isBack: { value: back ? -1 : 1 } };
    const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(light, light, light), metalness: .1, roughness: .42, normalMap: relief, normalScale: new THREE.Vector2(back ? -1 : 1, 1), clearcoat: .85, clearcoatRoughness: .09, envMap: env, envMapIntensity: .4 + .6 * light, side: THREE.DoubleSide });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform float open, tear, isBack;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vP = uv;
          float ux = position.x / ${PW.toFixed(3)};
          if (tear < 0.) { float lip = smoothstep(${(SEAM - .5).toFixed(3)}, ${SEAM.toFixed(3)}, position.y); transformed.z += isBack * open * lip * max(0., 1. - pow(ux * 2., 2.)); }
          else { float k = max(0., tear - (1. + ux)); transformed.y += k * k * .42; transformed.z += k * k * .75; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vP; uniform sampler2D map2, ink, foil; uniform float t, kind, aspect, zoom; uniform vec4 crop;
          vec3 A(vec2 p){ return texture2D(map2, (p - crop.xy) / crop.zw).rgb; }
          ${ART}`)
        .replace('#include <map_fragment>', `
          vec4 inkC = texture2D(ink, vP); vec4 foilT = texture2D(foil, vP); float foilM = foilT.r;
          float inner = gl_FrontFacing ? 0. : 1.;
          vec3 artC = max(artColor(vP), 0.); artC = clamp(mix(vec3(dot(artC, vec3(.3, .59, .11))), artC, 1.18), 0., 1.);
          vec3 sq = sqrt(artC); sq = mix(sq, sq * sq * (3. - 2. * sq), .42); artC = sq * sq;   // contraste
          float hp = vNormal.x * 1.7 + vNormal.y * 1.1 + vP.x * .9 + vP.y * 1.6;
          vec3 holo = .5 + .5 * cos(6.2832 * (hp + vec3(0., .33, .67))); inkC.rgb = mix(inkC.rgb, inkC.rgb * .35 + holo * .85, foilT.g * (1. - inner) * .62);
          diffuseColor.rgb *= mix(mix(artC, inkC.rgb, inkC.a), vec3(.62, .63, .66), inner); foilM = max(foilM, inner * .9);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .2, foilM);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .92, foilM);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular *= ${light < 1 ? '.18' : '1.'}; clearcoatSpecularDirect *= ${light < 1 ? '.18' : '1.'};`)
        .replace('#include <opaque_fragment>', `outgoingLight += inkC.rgb * foilM * (1. - inner) * ${light < 1 ? '.3' : '.2'};\noutgoingLight = min(outgoingLight, vec3(${cap.toFixed(2)}));\n#include <opaque_fragment>`)
        .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\n${light < 1 ? '' : 'vec3 gc = clamp(gl_FragColor.rgb, 0., 1.); gc = mix(vec3(dot(gc, vec3(.3, .59, .11))), gc, 1.1); gc = clamp(gc, 0., 1.); gl_FragColor.rgb = mix(gc, gc * gc * (3. - 2. * gc), .38);'}`);
    };
    mat.customProgramCacheKey = () => 'edenpack' + light;
    mat.userData.u = u;
    return mat;
  }
  /** Un sachet : corps + bande à déchirer. userData : { body, strip, mats, set(open, tear), fade(o), dispose() } */
  function build(box) {
    const G = geometries(seg), g = new THREE.Group(), body = new THREE.Group(), strip = new THREE.Group();
    const mats = [material(box, false), material(box, true)], sm = [material(box, false), material(box, true)];
    sm.forEach(m => { m.userData.u.tear.value = 0; });
    body.add(new THREE.Mesh(G.body, mats[0]), new THREE.Mesh(G.bodyBack, mats[1]));
    strip.add(new THREE.Mesh(G.strip, sm[0]), new THREE.Mesh(G.stripBack, sm[1])); strip.position.set(PW / 2, SEAM, 0);
    g.add(body, strip);
    const all = [...mats, ...sm];
    g.userData = { body, strip, mats: all,
      open(v) { mats.forEach(m => { m.userData.u.open.value = v; }); }, tear(v) { sm.forEach(m => { m.userData.u.tear.value = v; }); },
      fade(o) { all.forEach(m => { m.transparent = true; m.opacity = o; }); }, dispose() { all.forEach(m => m.dispose()); } };
    return g;
  }
  return { build, env };
}

/**
 * Sachet vivant dans une page. Se tourne à 360°, s'incline avec la souris ; en mode `full` : molette, pincement et boutons pour zoomer.
 * Renvoie { flip(), zoom(facteur), turn(rad), reset(), pause(bool), stop() } ou null si la 3D n'est pas disponible.
 */
export async function liveBooster(el, box, { full = false, width, onTap, onZoom, face = 0 } = {}) {
  await loadFonts();
  let r; try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return null; }
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const mg = new THREE.LoadingManager(), loaded = new Promise(z => { mg.onLoad = z; mg.onError = z; }), time = { value: 0 };
  const F = boosterFactory({ renderer: r, loader: new THREE.TextureLoader(mg), mobile: innerWidth < 720, time, width });
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(18, 1, .1, 50), k = new THREE.DirectionalLight(0xfffaf2, 2.3), p = F.build(box), T = Math.tan(9 * Math.PI / 180);
  k.position.set(-1.5, 2.5, 6); s.add(k, p); await loaded;
  if (!el.isConnected) { r.dispose(); r.forceContextLoss(); return null; }
  const cv = r.domElement; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `Booster ${box.name} en 3D`); el.append(cv); el.classList.add('pk3d');
  let oy = 0;
  const size = () => {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w) return; r.setSize(w, h, false); cam.aspect = w / h;
    // Fiche : même cadrage que la photo. Plein écran : le sachet tient en hauteur et en largeur
    cam.position.z = full ? Math.max(1.03 * h / Math.max(200, h - 118), PW / 2 * 1.16 / cam.aspect) / T : 1.0185 / T * h / el.clientHeight; cam.updateProjectionMatrix();
    oy = full ? 58 / h * cam.position.z * T : 0;   // place pour la barre de boutons
  };
  const ro = new ResizeObserver(size); ro.observe(cv); size();
  const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), REST = full ? 0 : .2;
  let base = face * PI, yaw = base + REST, pitch = .03, ty = yaw, tp = .03, z = 1, tz = 1, px = 0, py = 0, tx = 0, tY = 0, vel = 0, seen = true, paused = false, last = performance.now(), moved = 0, t0 = 0;
  const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; }); io.observe(cv);
  const half = () => cam.position.z * T, pts = new Map();
  const at = (x, y) => { const b = cv.getBoundingClientRect(); return [((x - b.x) / b.width * 2 - 1) * half() * cam.aspect, (1 - (y - b.y) / b.height * 2) * half()]; };
  const lim = () => { const q = 1 - 1 / tz; tx = clamp(tx, -PW / 2 * q, PW / 2 * q); tY = clamp(tY, -PH / 2 * q, PH / 2 * q); };
  // Zoom vers un point : ce qui est sous le curseur y reste
  const zoomTo = (n, x, y) => { n = clamp(n, 1, 6); if (x !== undefined) { const [a, b] = at(x, y); tx += a / n - a / tz; tY += b / n - b / tz; } tz = n; if (tz < 1.02) { tz = 1; tx = tY = 0; } lim(); onZoom?.(tz); };
  const mid = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const settle = () => { base = Math.round(ty / PI) * PI; ty = base + REST; tp = .03; };
  cv.onpointerdown = e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; t0 = performance.now(); vel = 0; } else moved = 99; cv.setPointerCapture(e.pointerId); };
  const move = e => {
    const o = pts.get(e.pointerId);
    if (!o) {
      if (e.pointerType !== 'mouse' || pts.size || tz > 1.02) return; const b = el.getBoundingClientRect();
      ty = base + clamp((e.clientX - b.x - b.width / 2) / innerWidth * 1.4, -.5, .5); tp = clamp((e.clientY - b.y - b.height / 2) / innerHeight * .6, -.25, .25); return;
    }
    const before = pts.size === 2 ? mid() : null, dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    const u = 2 * half() / cv.clientHeight / tz;
    if (before) { if (!full) return; const a = mid(); tx += (a.x - before.x) * u; tY -= (a.y - before.y) * u; zoomTo(tz * a.d / before.d, a.x, a.y); return; }
    if (tz > 1.02) { const want = tx + dx * u; tY -= dy * u; tx = want; lim(); ty += (want - tx) * tz * .9; return; }   // au bord, on continue en tournant
    vel = dx * .011; ty += vel; tp = clamp(tp + dy * .006, -.6, .6);
  };
  const up = e => {
    if (!pts.delete(e.pointerId) || pts.size) return;
    if (moved < 7 && performance.now() - t0 < 350) { if (tz === 1 && onTap) onTap(); return; }
    if (tz <= 1.02) { ty += clamp(vel * 9, -2.2, 2.2); settle(); }
  };
  if (full) {
    cv.onwheel = e => { e.preventDefault(); zoomTo(tz * Math.exp(-e.deltaY * (e.deltaMode === 1 ? .05 : .0016)), e.clientX, e.clientY); };
    cv.ondblclick = e => zoomTo(tz > 1.02 ? 1 : 2.6, e.clientX, e.clientY);
  }
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  const stop = () => { r.setAnimationLoop(null); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); r.dispose(); r.forceContextLoss(); cv.remove(); };
  r.setAnimationLoop(now => {
    if (!el.isConnected) return stop();
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (!seen || paused) return;
    time.value += dt; const q = 1 - Math.pow(.004, dt), c = 1 - Math.pow(.0004, dt), calm = 1 / (z * z);
    yaw += (ty - yaw) * q; pitch += (tp - pitch) * q; z += (tz - z) * c; px += (tx - px) * c; py += (tY - py) * c;
    p.rotation.set(pitch * calm, yaw + Math.sin(time.value * .7) * .05 * calm, 0); p.position.set(px, py + (oy + Math.sin(time.value * 1.1) * .012) * calm, 0);
    if (Math.abs(cam.zoom - z) > 1e-4) { cam.zoom = z; cam.updateProjectionMatrix(); } r.render(s, cam);
  });
  return { flip() { base += PI; ty = base + REST; tp = .03; }, zoom: f => zoomTo(tz * f), turn(a) { ty += a; base = Math.round(ty / PI) * PI; }, reset: () => zoomTo(1), pause(v) { paused = v; }, back: () => Math.round(yaw / PI) % 2 !== 0, stop };
}

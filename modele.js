/* Modèle de thermiques : relief + soleil + occupation du sol + profil de l'atmosphère.
   Heuristique physique, non calée sur des traces de vol. */
const Modele = (() => {
  const R = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const TAUX_CHUTE = 1.1; // m/s, voile en spirale

  function soleil(d, lat, lon) {
    const j = d / 864e5 - 10957.5, g = (357.529 + 0.98560028 * j) * R, q = 280.459 + 0.98564736 * j;
    const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = 23.439 * R;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    const H = ((18.697374558 + 24.06570982441908 * j) % 24) * 15 * R + lon * R - ra, f = lat * R;
    const el = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.cos(f) * Math.sin(dec) - Math.sin(f) * Math.cos(dec) * Math.cos(H));
    return { el, x: Math.cos(el) * Math.sin(az), y: Math.sin(el), z: -Math.cos(el) * Math.cos(az) }; // x est, z sud
  }

  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  // Poids ajustés sur les points de déclenchement kk7 (outils/fit.py)
  const POIDS = { tpi: [[3, 50, -.848], [8, 100, 1.261], [20, 200, .062], [40, 300, .544]], pente: .767, sud: .461, est: -.397, src: .952, flux: -.79, flancSud: 1.463 };
  const REF = { src: 230.7, flux: 230.7 };
  function terrain(j) {
    const n = j.n, c = j.cell, h = j.h instanceof Float32Array ? j.h : Float32Array.from(new Uint16Array(b64(j.h).buffer)), lc = typeof j.lc === 'string' ? b64(j.lc) : j.lc;
    const gx = new Float32Array(n * n), gz = new Float32Array(n * n), cv = new Float32Array(n * n);
    const at = (i, k) => h[clamp(k, 0, n - 1) * n + clamp(i, 0, n - 1)];
    let max = 0, min = 9999;
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const p = k * n + i; max = Math.max(max, h[p]); min = Math.min(min, h[p]);
      gx[p] = (at(i + 1, k) - at(i - 1, k)) / (2 * c); gz[p] = (at(i, k + 1) - at(i, k - 1)) / (2 * c);
      let s = 0; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [2, -2], [-2, 2], [-2, -2]]) s += at(i + a, k + b);
      cv[p] = h[p] - s / 8; // > 0 sur crêtes et ruptures de pente
    }
    const stat = new Float32Array(n * n), large = flou(Float32Array.from(h), n, 5);
    for (const [r, e, w] of POIDS.tpi) { const m = flou(Float32Array.from(h), n, r, 1); for (let p = 0; p < n * n; p++) stat[p] += w * (h[p] - m[p]) / e; }
    for (let p = 0; p < n * n; p++) stat[p] += POIDS.pente * Math.hypot(gx[p], gz[p]) + POIDS.sud * clamp(-gz[p], -1, 1) + POIDS.est * clamp(-gx[p], -1, 1) + POIDS.flancSud * clamp(-(large[Math.min(n * n - 1, p + n)] - large[Math.max(0, p - n)]) / (2 * c), -1, 1);
    const ordre = Uint32Array.from(h.keys()).sort((a, b) => h[a] - h[b]);
    const alt = (x, z) => { // x, z en mètres depuis le centre
      const u = clamp(x / c + n / 2 - .5, 0, n - 1.001), v = clamp(z / c + n / 2 - .5, 0, n - 1.001), i = u | 0, k = v | 0, a = u - i, b = v - k, p = k * n + i;
      return (h[p] * (1 - a) + h[p + 1] * a) * (1 - b) + (h[p + n] * (1 - a) + h[p + n + 1] * a) * b;
    };
    return { ...j, h, lc, gx, gz, cv, stat, ordre, alt, max, min };
  }

  // Limite de neige moyenne supposée au 15 du mois (hypothèse, pas une mesure du jour)
  const NEIGE = [1500, 1500, 1700, 2000, 2400, 2850, 3300, 3400, 3200, 2700, 2100, 1700];
  const cyc = (t, m) => { const a = ((m % 12) + 12) % 12, i = a | 0, f = a - i; return t[i] * (1 - f) + t[(i + 1) % 12] * f; };
  const moisDec = d => d.getUTCMonth() + (d.getUTCDate() - 15) / 30.4;

  function lire(prof, z, k) {
    if (z <= prof[0][0]) return prof[0][k];
    for (let i = 1; i < prof.length; i++) if (z <= prof[i][0]) { const a = prof[i - 1], b = prof[i], f = (z - a[0]) / (b[0] - a[0]); return a[k] + (b[k] - a[k]) * f; }
    return prof[prof.length - 1][k];
  }
  const rosee = (t, rh) => { const g = Math.log(clamp(rh, 3, 100) / 100) + 17.62 * t / (243.12 + t); return 243.12 * g / (17.62 - g); };

  // Météo prévue (AROME), interpolée entre deux heures
  function meteoPrevue(heures, t) {
    let i = heures.findIndex(h => Date.parse(h.t) >= t); if (i < 0) i = heures.length - 1;
    let a = heures[Math.max(0, i - 1)], b = heures[i];
    if (Date.parse(b.t) - Date.parse(a.t) > 36e5) a = b;
    const f = a === b ? 0 : clamp((t - Date.parse(a.t)) / (Date.parse(b.t) - Date.parse(a.t)), 0, 1), m = (x, y) => x + (y - x) * f, o = {};
    for (const k of ['t0', 'tz', 'rh0', 'rhz', 'sw', 'cl', 'cm', 'ch', 'pr', 'g', 'u10', 'v10']) o[k] = m(a[k] ?? 0, b[k] ?? 0);
    const prof = a.p.map((l, n) => l.map((v, k) => m(v, b.p[n][k])));
    const ts = z => o.t0 + o.tz * z / 1000;
    return { sw: o.sw, prof, ts, td: z => rosee(ts(z), o.rh0 + o.rhz * z / 1000), pluie: o.pr, rafales: o.g, u10: o.u10, v10: o.v10, nuages: Math.max(o.cl, o.cm) };
  }

  // Journée calme et ensoleillée typique du mois (médianes ERA5 2015-2021)
  function meteoSaison(clim, d) {
    const m = moisDec(d), h = clamp(d.getUTCHours() + d.getUTCMinutes() / 60, 5, 19.99), i = (h - 5) | 0, f = h - 5 - i;
    const v = k => { const g = n => cyc(clim.mois.map(o => o[k][n]), m); return g(i) * (1 - f) + g(i + 1) * f; };
    const z0 = clim.z, t = v('t'), td = v('td'), haut = z0 + v('blh'), u = v('u'), w = v('v');
    const T = z => z < haut ? t - 9.8 * (z - z0) / 1000 : t - 9.8 * (haut - z0) / 1000 - 5.8 * (z - haut) / 1000;
    const prof = []; for (let z = 200; z <= 6000; z += 100) { const k = 1 + clamp((z - z0) / 2000, -.3, .8); prof.push([z, T(z), 0, u * k, w * k]); }
    return { sw: v('sw'), prof, ts: T, td: z => td - 2 * (z - z0) / 1000, pluie: 0, rafales: 0, nuages: v('cc') };
  }

  // Part du rayonnement qui chauffe l'air, selon le sol, le mois et la neige
  function albedoFlux(lc, h, sud, mois, neige) {
    if (lc === 80) return 0;
    const enneige = lc === 70 || h > neige + 250 * sud;
    if (enneige) return lc === 10 ? .22 : .04;
    const sec = cyc([.8, .8, .8, .75, .75, .85, 1, 1.05, 1, .9, .8, .8], mois);
    return ({ 10: .34, 20: .36, 30: .36 * sec, 40: .36 * sec, 50: .45, 60: .45, 90: .15, 100: .3 })[lc] ?? .33;
  }

  function ombres(T, s) {
    const { n, cell, h, max } = T, o = new Uint8Array(n * n); if (s.el <= .01) return o;
    const l = Math.max(Math.abs(s.x), Math.abs(s.z)), dx = s.x / l, dz = s.z / l, dy = s.y / l * cell;
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      let y = h[k * n + i] + 4, x = i, z = k, ok = 1;
      for (; ;) { x += dx; z += dz; y += dy; if (y > max) break; const a = Math.round(x), b = Math.round(z); if (a < 0 || b < 0 || a >= n || b >= n) break; if (h[b * n + a] > y) { ok = 0; break; } }
      o[k * n + i] = ok;
    }
    return o;
  }

  function flou(a, n, r, passes = 2) {
    for (let pass = 0; pass < passes; pass++) for (const [s, t] of [[1, n], [n, 1]]) {
      const b = new Float32Array(n);
      for (let j = 0; j < n; j++) { let q = 0, c = 0; for (let i = -r; i < n; i++) { if (i + r < n) { q += a[(i + r) * s + j * t]; c++; } if (i - r - 1 >= 0) { q -= a[(i - r - 1) * s + j * t]; c--; } if (i >= 0) b[i] = q / c; } for (let i = 0; i < n; i++) a[i * s + j * t] = b[i]; }
    }
    return a;
  }

  // Méthode de la particule : l'air chauffé au sol monte à -9,8 °C/km jusqu'à la température du profil AROME
  function parcelle(wx, z0, H) {
    const t0 = wx.ts(z0) + .3 + H / 300, td0 = wx.td(z0), base = z0 + 125 * Math.max(0, t0 - td0);
    let z = z0 + 50; while (z < 5500 && t0 - 9.8 * (z - z0) / 1000 > lire(wx.prof, z, 1)) z += 25;
    const sec = z0 + (z - z0) * .9; // 10 % de marge pour le mélange avec l'air voisin
    return { t0, td0, base, sommet: z, sec, plafond: Math.min(sec, base) };
  }

  // Chaleur donnée à l'air par chaque pente à cet instant
  function chaleur(T, wx, d) {
    const { n, h, lc, gx, gz } = T, N = n * n, mois = moisDec(d), neige = cyc(NEIGE, mois);
    const s = soleil(d, T.lat, T.lon), s2 = soleil(new Date(d - 18e5), T.lat, T.lon); // le sol réagit avec retard
    const omb2 = ombres(T, s2);
    const c = Math.max(0, s2.y), ciel = c > .02 ? 1098 * c * Math.exp(-.057 / c) : 0, kt = ciel ? clamp(wx.sw / ciel, 0, 1) : 0;
    const diff = 1 - .85 * clamp((kt - .25) / .65, 0, 1), direct = Math.min(950, wx.sw * (1 - diff) / Math.max(c, .1));
    const flux = new Float32Array(N);
    for (let p = 0; p < N; p++) {
      const g = Math.hypot(1, gx[p], gz[p]), cosi = Math.max(0, (-gx[p] * s2.x + s2.y - gz[p] * s2.z) / g), sud = clamp(-gz[p] * 1.5, -1, 1);
      const irr = (omb2[p] ? direct * cosi : 0) + wx.sw * diff * (1 + 1 / g) / 2;
      flux[p] = Math.max(0, irr * albedoFlux(lc[p], h[p], sud, mois, neige) - 15);
    }
    return { s, mois, neige, kt, flux, fm: flou(Float32Array.from(flux), n, 5) };
  }
  // Hauteur et force d'un thermique pour une chaleur H donnée
  function force(wx, z0, H, indice) {
    const { sec, base, plafond } = parcelle(wx, z0, H), prof = plafond - z0; if (prof < 200) return null;
    const ws = Math.pow(9.81 / 285 * H / 1150 * prof, 1 / 3), zm = z0 + prof / 2;
    const vent = Math.hypot(lire(wx.prof, zm, 3), lire(wx.prof, zm, 4)), casse = vent > 6 ? Math.exp(-(vent - 6) / 8) : 1;
    const brut0 = ws * (.9 + .6 * indice) * casse * (wx.pluie > .3 ? .3 : 1), modele = brut0 - TAUX_CHUTE; if (modele < .1) return null;
    const vario = modele * (wx.force || 1); return { sec, base, plafond, prof, vent, brut: vario + TAUX_CHUTE, modele, vario }; // force : correction apprise en vol
  }
  // Force de chaque thermique un peu plus tard (soleil, ombres et air de ce moment-là)
  function apres(T, res, wx, d) { const { fm } = chaleur(T, wx, d); for (const t of res.th) { const f = fm[t.p] >= 8 ? force(wx, t.sol, fm[t.p], t.indice) : null; t.apres = f ? f.vario : 0; } }

  function calculer(T, wx, d) {
    const { n, cell, h, gx, gz, cv } = T, N = n * n, { s, mois, neige, kt, flux, fm } = chaleur(T, wx, d), omb = ombres(T, s), q = Float32Array.from(flux), src = new Float32Array(N);
    // L'air chaud remonte les pentes et décroche sur les ruptures et les crêtes
    const V = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, .707], [1, -1, .707], [-1, 1, .707], [-1, -1, .707]], w = new Float32Array(8);
    for (const p of T.ordre) {
      const i = p % n, k = (p / n) | 0; let t = 0;
      for (let a = 0; a < 8; a++) { const x = i + V[a][0], z = k + V[a][1]; w[a] = 0; if (x < 0 || z < 0 || x >= n || z >= n) continue; const dh = (h[z * n + x] - h[p]) * V[a][2]; if (dh > 0) t += w[a] = dh * dh; }
      const dec = t ? clamp(.015 + cv[p] / 130, .005, .6) : 1; src[p] = q[p] * dec;
      if (t) for (let a = 0; a < 8; a++) if (w[a]) q[(k + V[a][1]) * n + i + V[a][0]] += q[p] * (1 - dec) * w[a] / t;
    }
    flou(src, n, 1, 1);
    // Score = forme du relief + air chaud collecté à cette heure, ramené à l'échelle d'une journée d'été (moyenne de référence)
    let ms = 0, mf = 0; for (let p = 0; p < N; p++) { ms += src[p] / N; mf += fm[p] / N; }
    const score = new Float32Array(N), ks = REF.src / Math.max(1e-6, ms), kf = REF.flux / Math.max(1e-6, mf);
    for (let p = 0; p < N; p++) score[p] = T.stat[p] + POIDS.src * Math.log1p(src[p] * ks) / 3 + POIDS.flux * fm[p] * kf / 100;
    // Maxima locaux, espacés d'au moins 600 m
    const cand = [];
    for (let k = 5; k < n - 5; k++) for (let i = 5; i < n - 5; i++) { const p = k * n + i, v = score[p]; if (fm[p] < 8) continue; if (v >= score[p + 1] && v > score[p - 1] && v >= score[p + n] && v > score[p - n]) cand.push(p); }
    cand.sort((a, b) => score[b] - score[a]); const pris = [], th = [], connu = new Map();
    // Points de déclenchement observés dans les vols réels (kk7) d'abord, puis ceux que seul le calcul propose
    for (const [x, z, , pr] of T.kk7 || []) { const i = clamp(Math.round(x / cell + n / 2 - .5), 5, n - 6), k = clamp(Math.round(z / cell + n / 2 - .5), 5, n - 6); connu.set(k * n + i, pr); }
    for (const p of [...[...connu.keys()].sort((a, b) => connu.get(b) - connu.get(a)), ...cand]) {
      if (th.length >= 90) break;
      const i = p % n, k = (p / n) | 0; if (pris.some(o => (o[0] - i) ** 2 + (o[1] - k) ** 2 < 64)) continue; pris.push([i, k]);
      const z0 = h[p], H = fm[p], kk7 = connu.get(p) || 0, indice = kk7 ? clamp(.45 + kk7 / 100, .5, 1) : .15 + .35 * Math.max(0, 1 - pris.length / 90);
      const F = force(wx, z0, H, indice); if (!F) continue; const { sec, base, plafond, prof, vent, brut, vario } = F;
      const x0 = (i - n / 2 + .5) * cell, y0 = (k - n / 2 + .5) * cell, axe = []; let x = x0, y = y0;
      // Géométrie : profil vertical d'Allen (NASA, 2006). Rayon et ascendance varient avec la hauteur relative ;
      // le vent de chaque altitude couche la colonne et l'étire.
      for (let a = 0; a <= 12; a++) {
        const f = Math.max(a / 12, .03), zz = z0 + prof * a / 12, u = lire(wx.prof, zz, 3), v = lire(wx.prof, zz, 4), c3 = Math.cbrt(f);
        const w = brut * Math.max(.3, Math.min(1, c3 * (1 - 1.1 * f) / .4575)), ray = Math.max(25, .102 * c3 * (1 - .25 * f) * prof) * (a === 12 ? .8 : 1);
        axe.push([x, zz, y, ray, w, 1 + Math.min(1.2, Math.hypot(u, v) / 12), Math.atan2(-v, u)]);
        const m = prof / 12 / Math.max(.8, w); x += u * m; y -= v * m;
      }
      const derive = Math.hypot(x - x0, y - y0), rayon = Math.max(...axe.map(o => o[3]));
      const pente = Math.hypot(gx[p], gz[p]), face = pente < .12 ? (cv[p] > 8 ? 'crête' : 'fond de vallée ou plateau') : ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'][Math.round(((Math.atan2(-gx[p], gz[p]) / R + 360) % 360) / 45) % 8];
      th.push({ p, modele: F.modele, kk7, H, x: x0, z: y0, sol: z0, plafond, vario, indice, nuage: base <= sec && prof > 300, axe, face, vent, rayon, derive });
    }
    const pl = th.map(t => t.plafond).sort((a, b) => a - b), plafond = pl.length ? pl[Math.floor(pl.length * .8)] : null;
    const zv = plafond ?? T.min + 1200, u = lire(wx.prof, zv, 3), v = lire(wx.prof, zv, 4);
    return { th, plafond, flux, fm, ombre: omb, soleil: s, neige, mois, kt, vent: { ms: Math.hypot(u, v), de: (Math.atan2(-u, -v) / R + 360) % 360, u, v }, wx };
  }

  // Zones sous le vent, à titre indicatif. Derrière une crête, la zone abritée descend d'environ 1 m pour 7,5 m :
  // haut = altitude de son sommet, abri = 0 à 1 selon son épaisseur et le vent à la crête (rien sous 4 m/s, maximum à 11 m/s)
  function sousLeVent(T, wx) {
    const { n, cell, h } = T, N = n * n, haut = new Float32Array(N), abri = new Float32Array(N), C = []; let fort = 0;
    for (let z = 0; z <= 6000; z += 200) { const u = lire(wx.prof, z, 3), v = lire(wx.prof, z, 4), V = Math.hypot(u, v); C.push([V ? -u / V : 0, V ? v / V : 0, V]); }
    const vit = z => C[clamp(Math.round(z / 200), 0, 30)];
    for (let k = 0, p = 0; k < n; k++) for (let i = 0; i < n; i++, p++) {
      const z0 = h[p], [dx, dz] = vit(z0 + 200); let m = z0, c = z0; for (let a = 1; a <= 50; a++) { const x = Math.round(i + dx * a), y = Math.round(k + dz * a); if (x < 0 || y < 0 || x >= n || y >= n) break; const q = h[y * n + x], s = q - a * cell * .133; if (s > m) { m = s; c = q; } }
      haut[p] = m; const e = m - z0; if (e > 60) { const V = vit(c)[2]; abri[p] = clamp((e - 60) / 220, 0, 1) * clamp((V - 4) / 7, 0, 1) * (1 - .6 * clamp((e - 600) / 900, 0, 1)); }
    }
    flou(abri, n, 1, 1); for (let p = 0; p < N; p++) if (abri[p] > .3) fort++; return { haut, abri, part: fort / N };
  }
  const abrite = (T, a, x, z, alt) => { const i = clamp(Math.round(x / T.cell + T.n / 2 - .5), 0, T.n - 1), k = clamp(Math.round(z / T.cell + T.n / 2 - .5), 0, T.n - 1), p = k * T.n + i; return alt < a.haut[p] ? a.abri[p] : 0; };
  // Axes des vallées : on fait couler l'eau sur le relief (inondation par priorité depuis les bords), les vallées sont là où elle se rassemble ;
  // l'amont donne le sens de la brise montante. Calculé une fois par fenêtre
  function vallees(T) {
    const { n, h } = T, N = n * n, r = 24, G = [], aval = new Int32Array(N).fill(-2), z = Float32Array.from(h), ordre = new Int32Array(N), eau = new Float32Array(N).fill(1), amont = new Int32Array(N).fill(-1); let fait = 0;
    const mettre = p => { let i = G.length; G.push(p); while (i) { const q = (i - 1) >> 1; if (z[G[q]] <= z[p]) break; G[i] = G[q]; i = q; } G[i] = p; }, oter = () => { const t = G[0], p = G.pop(), m = G.length; if (m) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && z[G[c + 1]] < z[G[c]]) c++; if (z[G[c]] >= z[p]) break; G[i] = G[c]; i = c; } G[i] = p; } return t; };
    for (let i = 0; i < n; i++) for (const p of [i, N - 1 - i, i * n, i * n + n - 1]) if (aval[p] === -2) { aval[p] = -1; mettre(p); }
    while (G.length) { const p = oter(), i = p % n, k = (p / n) | 0; ordre[fait++] = p; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = k + b, q = y * n + x; if (x < 0 || y < 0 || x >= n || y >= n || aval[q] !== -2) continue; aval[q] = p; z[q] = Math.max(h[q], z[p] + .001); mettre(q); } }
    for (let i = N - 1; i >= 0; i--) { const p = ordre[i], q = aval[p]; if (q < 0) continue; eau[q] += eau[p]; if (amont[q] < 0 || eau[p] > eau[amont[q]]) amont[q] = p; }
    const S = []; for (let p = 0; p < N; p++) if (eau[p] > 1400) S.push(p); S.sort((a, b) => eau[b] - eau[a]); const L = [];
    for (const p of S) { const i = p % n, k = (p / n) | 0; if (i < 6 || k < 6 || i > n - 7 || k > n - 7 || L.some(o => Math.hypot(o.i - i, o.k - k) < 17)) continue;
      let haut = p, bas = p; for (let a = 0; a < 16; a++) { if (amont[haut] >= 0) haut = amont[haut]; if (aval[bas] >= 0) bas = aval[bas]; } const dx = haut % n - bas % n, dz = ((haut / n) | 0) - ((bas / n) | 0), l = Math.hypot(dx, dz); if (l < 10) continue;
      let m = 0; for (let b = Math.max(0, k - r); b <= Math.min(n - 1, k + r); b += 3) for (let a = Math.max(0, i - r); a <= Math.min(n - 1, i + r); a += 3) m = Math.max(m, h[b * n + a]); const prof = m - h[p]; if (prof < 350) continue;
      L.push({ i, k, x: (i - n / 2 + .5) * T.cell, z: (k - n / 2 + .5) * T.cell, sol: h[p], dx: dx / l, dz: dz / l, prof }); }
    return L;
  }
  // Brise de vallée montante, en m/s : soleil reçu par les pentes, profondeur de la vallée et heure solaire (elle s'installe en fin de matinée, tombe le soir)
  function brises(T, res, d) {
    T.vallees ??= vallees(T); const H = d.getUTCHours() + d.getUTCMinutes() / 60 + T.lon / 15, heure = clamp((H - 9.5) / 4, 0, 1) * clamp((19 - H) / 2, 0, 1); let m = 0; for (let p = 0; p < res.fm.length; p += 37) m += res.fm[p]; m /= Math.ceil(res.fm.length / 37);
    return T.vallees.map(v => ({ ...v, v: 7.5 * heure * clamp(m / 170, 0, 1.1) * clamp(v.prof / 1100, .35, 1.1) })).filter(v => v.v > 1.5);
  }

  const position = (t, alt) => { const a = t.axe, f = clamp((alt - t.sol) / (t.plafond - t.sol), 0, 1) * 12, i = Math.min(11, f | 0), g = f - i; return [a[i][0] + (a[i + 1][0] - a[i][0]) * g, a[i][2] + (a[i + 1][2] - a[i][2]) * g]; };

  // Thermiques devant soi, classés selon gain, distance et écart au cap
  const reglage = { finesse: 8 }; // finesse sans vent, réglée par le pilote
  function devant(res, P, demi = 45, portee = 6000, finesse = reglage.finesse) {
    const L = [];
    for (const t of res.th) {
      let alt = P.alt, x, z, dist = 0, ecart = 0;
      for (let k = 0; k < 3; k++) { [x, z] = position(t, alt); dist = Math.hypot(x - P.x, z - P.z); const cap = Math.atan2(x - P.x, -(z - P.z)); const v = 10, vv = (res.vent.u * Math.sin(cap) + res.vent.v * Math.cos(cap)) * .7; alt = P.alt - dist / (finesse * Math.max(.25, (v + vv) / v)); ecart = ((cap / R - P.cap + 540) % 360) - 180; }
      if (dist > portee || Math.abs(ecart) > demi) continue;
      const bas = alt < t.sol + 60, haut = alt > t.plafond - 50;
      L.push({ t, x, z, dist, ecart, arrivee: alt, bas, haut, note: (bas || haut ? -5 : 0) + t.vario * (.5 + t.indice / 2) - dist / 3000 - Math.abs(ecart) / 60 });
    }
    return L.sort((a, b) => b.note - a.note);
  }
  // Glisser du pilote jusqu'à un thermique, à la finesse réglée, dans l'air, vent compris : arrivée, relief survolé, gain et temps
  function atteindre(res, T, P, t, finesse = reglage.finesse) {
    let alt = P.alt, x, z, dist = 0, cap = 0, k = 1;
    for (let i = 0; i < 4; i++) { [x, z] = position(t, clamp(alt, t.sol, t.plafond)); dist = Math.hypot(x - P.x, z - P.z); cap = Math.atan2(x - P.x, -(z - P.z)); k = Math.max(.25, 1 + (res.vent.u * Math.sin(cap) + res.vent.v * Math.cos(cap)) * .07); alt = P.alt - dist / (finesse * k); }
    let libre = 1e4; const n = Math.max(1, Math.ceil(dist / 100)); for (let i = Math.min(3, n); i <= n; i++) { const f = i / n; libre = Math.min(libre, P.alt + (alt - P.alt) * f - T.alt(P.x + (x - P.x) * f, P.z + (z - P.z) * f)); }
    const sous = alt - T.alt(x, z), gain = t.plafond - alt, duree = dist / (10 * k);
    const etat = libre < 30 || alt < t.sol + 60 ? 'bas' : gain < 100 ? 'haut' : libre < 100 || sous < 200 ? 'juste' : 'ok';
    const va = t.apres == null ? t.vario : t.vario + (t.apres - t.vario) * Math.min(1, duree / 1200); // force à l'heure d'arrivée
    return { t, va, x, z, dist, cap: (cap / R + 360) % 360, arrivee: alt, sous, libre, gain, duree, etat };
  }
  // Les trois meilleurs choix autour de la route suivie ; un choix déjà affiché garde un avantage pour éviter les sauts
  function options(res, T, P, route, tenu = () => false, nb = 3) {
    const ec = c => Math.abs(((c - route + 540) % 360) - 180), L = [], tout = res.th.map(t => atteindre(res, T, P, t));
    for (const d of tout) { if ((d.etat !== 'ok' && d.etat !== 'juste') || d.dist < 300 || d.dist > 10000 || ec(d.cap) > 110 || d.va < .1) continue;
      d.note = (.5 + d.t.indice / 2) * (d.t.kk7 ? 1 : .5) * (d.etat === 'ok' ? 1 : .6) * d.gain / (d.duree + d.gain / d.va) * (.55 + .45 * Math.cos(ec(d.cap) * R)) * (tenu(d.t) ? 1.25 : 1); L.push(d); }
    const C = []; for (const d of L.sort((a, b) => b.note - a.note)) { if (C.length === nb) break; if (C.every(c => Math.hypot(c.x - d.x, c.z - d.z) > 800)) C.push(d); } return C;
  }
  // Thermiques à portée depuis le plafond de celui-ci, dans le sens de la route
  function relais(res, T, t, route) {
    const y = t.plafond - 150, [x, z] = position(t, y); let n = 0; const Q = { x, z, alt: y };
    for (const u of res.th) { if (u === t || Math.hypot(u.x - t.x, u.z - t.z) < 1500) continue; const d = atteindre(res, T, Q, u); if (d.dist < 10000 && (d.etat === 'ok' || d.etat === 'juste') && Math.abs(((d.cap - route + 540) % 360) - 180) < 60) n++; } return n;
  }
  return { sousLeVent, abrite, vallees, brises, apres, reglage, atteindre, options, relais, soleil, terrain, parcelle, rosee, meteoPrevue, meteoSaison, calculer, devant, position, lire, clamp, R, flou, moisDec };
})();
if (typeof module !== 'undefined') module.exports = Modele;

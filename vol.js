// Ce que l'appli apprend du vol réel : spirales, noyau, vent mesuré, et trace IGC. Aucune dépendance à l'affichage, testé par outils/essai_vol.js
const Vol = (() => {
  const R = Math.PI / 180, M = 111132, tour = a => ((a + 540) % 360) - 180;
  // Analyse en continu : fixes { t (s), la, lo, alt }, une par seconde environ
  function analyseur() {
    let F = [], montee = null, droit = 0, fin = 0;
    return { ajouter(f) {
      const p = F[F.length - 1]; if (p && (f.t <= p.t || f.t - p.t > 15)) F = []; F.push(f); while (F.length && f.t - F[0].t > 100) F.shift();
      const r = spirale(F); let fini = null;
      if (r) { droit = 0; if (!montee) { const d = F.find(q => q.t >= Math.max(r.debut, fin)) || F[F.length - 1]; montee = { t0: d.t, bas: d.alt, haut: d.alt, V: [], la: r.noyau[0], lo: r.noyau[1], alt: f.alt }; } montee.haut = Math.max(montee.haut, f.alt); montee.t1 = f.t; montee.fin = f.alt; montee.V.push([r.vent[0], r.vent[1], f.alt]); montee.noyau = r.noyau; montee.altN = f.alt; }
      else if (montee && (++droit > 12 || F.length < 3)) { const m = montee, n = m.V.length; fin = m.t1; const moy = i => m.V.reduce((s, v) => s + v[i], 0) / n; montee = null; droit = 0; const gain = m.fin - m.bas, duree = m.t1 - m.t0;
        if (duree >= 40 && gain >= 50) fini = { t0: m.t0, t1: m.t1, bas: m.bas, haut: m.haut, gain, vario: gain / duree, vent: [moy(0), moy(1)], altVent: moy(2), la: m.noyau[0], lo: m.noyau[1], alt: m.altN }; }
      return { spirale: r, fini };
    }, vider() { F = []; montee = null; droit = 0; fin = 0; } };
  }
  // En spirale si l'on a tourné d'au moins 300° dans le même sens en 45 s. Le vent est le déplacement moyen sur des tours entiers ;
  // une fois la dérive retirée, le vario plus fort d'un côté du cercle donne la direction et la distance du noyau
  function spirale(F) {
    const n = F.length; if (n < 15) return null; const f = F[n - 1], kx = M * Math.cos(f.la * R), X = F.map(q => (q.lo - f.lo) * kx), Y = F.map(q => (q.la - f.la) * M), cap = [];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); cap.push(Math.atan2(X[b] - X[a], Y[b] - Y[a]) / R); }
    const S = new Float64Array(n); for (let i = n - 2; i >= 0; i--) S[i] = S[i + 1] + tour(cap[i + 1] - cap[i] + 360);
    const il = F.findIndex(q => f.t - q.t <= 45), ic = F.findIndex(q => f.t - q.t <= 12); if (Math.abs(S[il]) < 300 || Math.abs(S[ic]) < 50 || S[ic] * S[il] < 0) return null;
    let k = 0, i0 = -1, debut = f.t; const s = Math.sign(S[il]); for (let i = n - 1; i >= 0; i--) { if (S[i] * s >= 360 * (k + 1)) { k++; i0 = i; if (k === 2) break; } } for (let i = n - 2; i >= 0 && tour(cap[i + 1] - cap[i] + 360) * s > -12; i--) debut = F[i].t;
    if (i0 < 0) i0 = il; const dt = f.t - F[i0].t, u = -X[i0] / dt, v = -Y[i0] / dt, N = [], L = [];
    for (let i = i0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), e = f.t - F[i].t; N.push([X[i] + u * e, Y[i] + v * e]); L.push((F[b].alt - F[a].alt) / (F[b].t - F[a].t)); }
    const m = N.length, cx = N.reduce((q, p) => q + p[0], 0) / m, cy = N.reduce((q, p) => q + p[1], 0) / m, l = L.map(w => Math.log(Math.max(.25, w + 1.3))), lm = l.reduce((q, w) => q + w, 0) / m;
    let xx = 0, yy = 0, xy = 0, xl = 0, yl = 0; N.forEach(([x, y], i) => { x -= cx; y -= cy; const w = l[i] - lm; xx += x * x; yy += y * y; xy += x * y; xl += x * w; yl += y * w; });
    const det = xx * yy - xy * xy || 1, gx = (xl * yy - yl * xy) / det, gy = (yl * xx - xl * xy) / det, e = 70 * 70 / 2, d = Math.hypot(gx, gy) * e, q = d > 70 ? 70 / d : 1, ex = gx * e * q, ey = gy * e * q; // ascendance en cloche, 70 m de large
    return { vario: (f.alt - F[i0].alt) / dt, vent: [u, v], debut, noyau: [f.la + (cy + ey) / M, f.lo + (cx + ex) / kx], decale: Math.hypot(ex, ey), rayon: Math.sqrt((xx + yy) / m), tours: k };
  }
  // Point du sol d'où part un thermique rencontré : on redescend sa dérive depuis le bas de la montée
  function source(m, sol) { let la = m.la, lo = m.lo; const kx = M * Math.cos(la * R); for (let i = 0; i < 4; i++) { const t = Math.max(0, m.alt - sol(la, lo)) / (Math.max(.3, m.vario) + 1.1); la = m.la - m.vent[1] * t / M; lo = m.lo - m.vent[0] * t / kx; } return [la, lo]; }
  // Correction des prévisions : force (moyenne prudente, une seule mesure compte pour moitié) et vent, à l'altitude mesurée
  function corriger(wx, L) {
    if (!L.length) return wx; const r = L.filter(m => m.prevu > 0), force = r.length ? Math.min(1.7, Math.max(.5, Math.exp(r.reduce((s, m) => s + Math.log(Math.min(3, Math.max(.33, m.vario / m.prevu))), 0) / (r.length + 1)))) : 1;
    const lire = (z, c) => { const P = wx.prof; if (z <= P[0][0]) return P[0][c]; for (let i = 1; i < P.length; i++) if (z <= P[i][0]) return P[i - 1][c] + (P[i][c] - P[i - 1][c]) * (z - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[P.length - 1][c]; };
    const E = L.map(m => [m.altVent, m.vent[0] - lire(m.altVent, 3), m.vent[1] - lire(m.altVent, 4)]), prof = wx.prof.map(l => { let s = .4, a = 0, b = 0; for (const [z, u, v] of E) { const w = Math.exp(-(((l[0] - z) / 900) ** 2)); s += w; a += u * w; b += v * w; } const o = l.slice(); o[3] += a / s; o[4] += b / s; return o; });
    return { ...wx, prof, force };
  }
  // Une montée interrompue moins de 45 s reste le même thermique
  function regrouper(L) { const O = []; for (const q of L.slice().sort((a, b) => a.t - b.t)) { const p = O[O.length - 1]; if (p && q.t - p.t - p.duree < 45) { const d = q.t + q.duree - p.t; Object.assign(p, { gain: p.gain + q.gain, duree: d, vario: (p.gain + q.gain) / d, prevu: p.prevu || q.prevu, annonce: p.annonce || q.annonce }); } else O.push({ ...q }); } return O; }
  const dist = (a, b) => Math.hypot((a[1] - b[1]) * M, (a[2] - b[2]) * M * Math.cos(a[1] * R));
  // P : points [t ms, la, lo, altitude GPS brute, altitude baro ou null]. Garde le vol, avec 30 s de marge, sans l'attente au sol
  function envol(P) {
    const v = []; for (let i = 0; i < P.length; i++) { let a = i, b = i; while (a > 0 && P[i][0] - P[a][0] < 5000) a--; while (b < P.length - 1 && P[b][0] - P[i][0] < 5000) b++; v.push(b > a ? dist(P[a], P[b]) / (P[b][0] - P[a][0]) * 1000 : 0); }
    const vite = (i, s) => { for (let j = i; P[j] && Math.abs(P[j][0] - P[i][0]) < 15000; j += s) if (v[j] < 4) return false; return true; };
    let a = 0; while (a < P.length && !vite(a, 1)) a++; let b = P.length - 1; while (b > a && !vite(b, -1)) b--; if (a >= b || P[b][0] - P[a][0] < 30000) return null;
    return P.filter(p => p[0] >= P[a][0] - 30000 && p[0] <= P[b][0] + 30000);
  }
  function bilan(P) { let d = 0, q = P[0], h = -1e9; for (const p of P) { if (p[3] > h) h = p[3]; if (dist(p, q) > 100) { d += dist(p, q); q = p; } } return { debut: P[0][0], duree: (P[P.length - 1][0] - P[0][0]) / 1000, haut: h, loin: Math.max(...P.map(p => dist(p, P[0]))), distance: d }; }
  const z = (n, l) => String(Math.abs(Math.round(n))).padStart(l, '0'), alt = a => a == null ? '00000' : a < 0 ? '-' + z(a, 4) : z(Math.min(a, 99999), 5), jour = t => new Date(t).toISOString();
  const degre = (v, l, c) => { let m = Math.round(Math.abs(v) * 60000); return z(Math.floor(m / 60000), l) + z(m % 60000, 5) + c[v < 0 ? 1 : 0]; };
  // Lecture d'un fichier IGC : { pts, mer } ; mer dit si l'altitude GPS est au-dessus de la mer (vrai, faux, ou null si le fichier ne le précise pas)
  function lire(txt) {
    const L = txt.split(/\r?\n/); let jr = null, mer = null, decal = 0, av = null; const B = [];
    for (const l of L) {
      let m; if ((m = /^H[A-Z]DTE(?:DATE)?:?\s*(\d\d)(\d\d)(\d\d)/i.exec(l))) { if (jr === null) jr = Date.UTC(2000 + +m[3] - (+m[3] > 79 ? 100 : 0), m[2] - 1, +m[1]); continue; }
      if (/^H.ALG/i.test(l)) { if (/ELL/i.test(l)) mer = false; else if (/GEO|MSL/i.test(l)) mer = true; continue; } if (/^AXXXTHE/.test(l) && mer === null) mer = false;
      if (!(m = /^B(\d\d)(\d\d)(\d\d)(\d\d)(\d{5})([NS])(\d{3})(\d{5})([EW])([AV])(-\d{4}|\d{5})(-\d{4}|\d{5})/.exec(l))) continue;
      const s = m[1] * 3600 + m[2] * 60 + +m[3], la = (+m[4] + m[5] / 60000) * (m[6] === 'S' ? -1 : 1), lo = (+m[7] + m[8] / 60000) * (m[9] === 'W' ? -1 : 1); if (!la && !lo) continue;
      if (av !== null && s < av - 43200) decal += 864e5; av = s; B.push([s * 1000 + decal, la, lo, +m[12], +m[11]]);
    }
    if (jr === null || B.length < 30) return null; const gps = B.filter(p => p[3]).length > B.length / 2, bar = B.filter(p => p[4]).length > B.length / 2, pts = [];
    for (const p of B) { const q = [jr + p[0], +p[1].toFixed(6), +p[2].toFixed(6), gps && p[3] ? p[3] : null, bar ? p[4] : null], a = pts[pts.length - 1]; if (a && (q[0] <= a[0] || dist(a, q) > 100 * (q[0] - a[0]) / 1000 + 50)) continue; pts.push(q); }
    return pts.length < 30 ? null : { pts, mer };
  }
  // Un point par seconde : les fichiers à un point toutes les 2 à 12 s ne suffiraient pas pour reconnaître une spirale. P : [t ms, la, lo, alt]
  function densifier(P) {
    const O = []; for (let i = 0; i < P.length; i++) { O.push(P[i]); const a = P[i], b = P[i + 1]; if (!b) break; const n = Math.round((b[0] - a[0]) / 1000); if (n < 2 || n > 12) continue; const z = P[i - 1] && a[0] - P[i - 1][0] <= 12000 ? P[i - 1] : a, y = P[i + 2] && P[i + 2][0] - b[0] <= 12000 ? P[i + 2] : b, h = b[0] - a[0];
      for (let k = 1; k < n; k++) { const f = k / n, g = f * f, c = g * f, v = [a[0] + h * f]; for (let j = 1; j < 4; j++) { const p = z === a ? b[j] - a[j] : (b[j] - z[j]) / (b[0] - z[0]) * h, q = y === b ? b[j] - a[j] : (y[j] - a[j]) / (y[0] - a[0]) * h; v.push((2 * c - 3 * g + 1) * a[j] + (c - 2 * g + f) * p + (3 * g - 2 * c) * b[j] + (c - g) * q); } O.push(v); } }
    return O;
  }
  function igc(P, mer) {
    const j = jour(P[0][0]), L = ['AXXXTHE', `HFDTEDATE:${j.slice(8, 10)}${j.slice(5, 7)}${j.slice(2, 4)},01`, 'HFPLTPILOTINCHARGE:', 'HFGTYGLIDERTYPE:', 'HFDTMGPSDATUM:WGS84', 'HFALGALTGPS:' + (mer ? 'GEO' : 'ELL'), 'HFRFWFIRMWAREVERSION:1', 'HFFTYFRTYPE:Thermaps']; let s = -1;
    for (const p of P) { const t = Math.floor(p[0] / 1000); if (t <= s) continue; s = t; L.push(`B${jour(p[0]).slice(11, 19).replace(/:/g, '')}${degre(p[1], 2, 'NS')}${degre(p[2], 3, 'EW')}A${alt(p[4])}${alt(p[3])}`); } return L.join('\r\n') + '\r\n';
  }
  return { analyseur, spirale, source, corriger, envol, bilan, igc, lire, densifier, dist, regrouper };
})();
if (typeof module !== 'undefined') module.exports = Vol;

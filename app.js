{
if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...n) { this.textContent = ''; this.append(...n); }; // WebView anciens
const $ = id => document.getElementById(id), { clamp, R } = Modele, K = 100; // 1 unité 3D = 100 m
const ZONES = { louron: 'Louron et Luchon', argeles: 'Argelès et Hautacam', accous: 'Accous, vallée d’Aspe', castejon: 'Castejón de Sos', bigorre: 'Bigorre et Campan', couserans: 'Couserans, Saint-Girons', cerdagne: 'Cerdagne et Targasonne', organya: 'Organyà', ager: 'Àger et Montsec', annecy: 'Annecy et Aravis', chamonix: 'Chamonix et Passy', tarentaise: 'Haute Tarentaise', chartreuse: 'Chartreuse, Saint-Hilaire', briancon: 'Briançon', gap: 'Gap et Céüse', laragne: 'Laragne et Chabre', saintvincent: 'Saint-Vincent-les-Forts', saintandre: 'Saint-André-les-Alpes', greolieres: 'Gréolières' };
// Massifs embarqués ; e : limites du relief (sud, nord, ouest, est) ; g : limites de la grille météo et climat (0,25°)
const MASSIFS = { pyrenees: { nom: 'Pyrénées', dos: 'data/chaine', e: [41.895, 43.450, -2.050, 3.348], g: [42, 43.25, -1.75, 3], zones: ['louron', 'argeles', 'accous', 'castejon', 'bigorre', 'couserans', 'cerdagne', 'organya', 'ager'] }, alpes: { nom: 'Alpes', dos: 'data/alpes', e: [43.367, 46.650, 5.100, 8.027], g: [43.5, 46.5, 5.25, 7.75], zones: ['annecy', 'chamonix', 'tarentaise', 'chartreuse', 'briancon', 'gap', 'laragne', 'saintvincent', 'saintandre', 'greolieres'] },
  centre: { nom: 'Massif central', dos: 'data/centre', e: [43.122, 46.750, -1.600, 5.718], g: [43.25, 46.5, -1.5, 5.5], zones: [] },
  sud: { nom: 'Provence', dos: 'data/sud', e: [42.886, 43.750, 4.600, 7.686], g: [43, 43.75, 4.75, 7.5], zones: [] },
  corse: { nom: 'Corse', dos: 'data/corse', e: [41.200, 43.100, 8.400, 9.797], g: [41.25, 43, 8.5, 9.75], zones: [] },
  nordest: { nom: 'Vosges et Jura', dos: 'data/nordest', e: [46.450, 50.251, 4.400, 8.548], g: [46.5, 50.25, 4.5, 8.5], zones: [] },
  nordouest: { nom: 'Nord et Ouest', dos: 'data/nordouest', e: [46.363, 51.200, -5.200, 5.032], g: [46.5, 51, -5, 5], zones: [] } };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const TZ = 'Europe/Paris', nf = (x, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const cdir = a => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(a / 45) % 8];
const fmtJ = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric' }), fmtC = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
// Heure locale (Paris) d'un jour AAAA-MM-JJ vers un instant UTC
function local(j, h) { const u = Date.parse(j + 'T00:00Z') + h * 36e5, p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', hour: 'numeric', day: 'numeric' }).formatToParts(u); const hl = +p.find(x => x.type === 'hour').value, hu = new Date(u).getUTCHours(); return new Date(u - ((hl - hu + 24) % 24) * 36e5); }
const heureLoc = d => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d).split(':'); return +p[0] + p[1] / 60; };

// Vue de vol pour le plein soleil : fond clair, thermiques sombres, peu d'informations mais très grosses
const soleil = true;
const S = { zone: 'louron', jour: null, mode: 'carte', sel: null }; let T, METEO, res, P;

/* ---------- scène ---------- */
const rd = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true }); rd.setPixelRatio(Math.min(devicePixelRatio, 1.75));
const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .3, 900), ciel = new THREE.Color(0xa9cce3); sc.background = ciel; sc.fog = new THREE.Fog(ciel, 200, 700);
const monde = new THREE.Group(); sc.add(monde); let sol, socle, col, nuages, plan, marques, grains, volutes;
// Amplification des hauteurs (relief, thermiques, plafond et pilote ensemble, donc les comparaisons restent justes) : forte en plaine, faible en haute montagne
let E = 1, Evise = 1, reel = false; try { reel = localStorage.getItem('reel') === '1'; } catch { }
const ampli = () => reel ? 1 : clamp(3 * Math.pow(Math.max(60, T.max - T.min) / 250, -.32), 1.2, 3);
function etirer(v) { E = v; monde.scale.y = v; U.ampl.value = v; }
function viserAmpli(net) { Evise = Math.round(ampli() * 10) / 10; if (net) etirer(Evise); $('amp').textContent = reel ? 'Hauteurs réelles' : `Hauteurs ×${nf(Evise, 1)}`; }
// Ciel : bleu profond en haut, brume claire à l'horizon, halo autour du soleil
const voute = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { bas: { value: ciel }, haut: { value: new THREE.Color() }, astre: { value: new THREE.Vector3(0, 1, 0) }, halo: { value: 1 } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 d;uniform vec3 bas,haut,astre;uniform float halo;void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.);vec3 k=mix(bas,haut,1.-exp(-h*4.2));float s=max(0.,dot(n,normalize(astre)));k+=vec3(1.,.86,.62)*(pow(s,350.)*1.2+pow(s,14.)*.16)*halo;gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}' })); voute.renderOrder = -10; voute.frustumCulled = false; sc.add(voute);
const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), im = x.createImageData(128, 128); for (let i = 0; i < 16384; i++) { const v = 205 + Math.random() * 50; im.data.set([v, v, v, 255], i * 4); } x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24, 24); t.anisotropy = 4; return t; })();
const bouffee = (() => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'), g = x.createRadialGradient(48, 44, 4, 48, 48, 46); g.addColorStop(0, '#fff'); g.addColorStop(.6, 'rgba(250,252,255,.75)'); g.addColorStop(1, 'rgba(240,246,252,0)'); x.fillStyle = g; x.fillRect(0, 0, 96, 96); return new THREE.CanvasTexture(c); })();

const rond = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); return new THREE.CanvasTexture(c); })();
let sommets = [];
function trouverSommets() { // points dominants à 1,5 km à la ronde, avec leur altitude
  const { n, cell, hm: h } = T, r = 20, L = []; for (let k = 4; k < n - 4; k++) for (let i = 4; i < n - 4; i++) { const p = k * n + i, v = h[p]; if (v < h[p - 1] || v < h[p + 1] || v < h[p - n] || v < h[p + n]) continue; let ok = 1, bas = v; for (let b = -r; b <= r && ok; b += 2) for (let a = -r; a <= r; a += 2) { const x = i + a, z = k + b; if (x < 0 || z < 0 || x >= n || z >= n) continue; const u = h[z * n + x]; if (u > v) { ok = 0; break; } bas = Math.min(bas, u); } if (ok && v - bas > 250) L.push({ x: (i - n / 2 + .5) * cell, z: (k - n / 2 + .5) * cell, y: v }); }
  // Un sommet connu porte son nom ; sinon, seulement son altitude
  const N = T.noms.s.map(a => { const [x, z] = versXZ(a[0], a[1], T); return { x, z, y: a[3], nom: a[2], iso: a[4] }; }).filter(a => Math.abs(a.x) < 11800 && Math.abs(a.z) < 11800);
  sommets = L.filter(q => !N.some(a => Math.hypot(a.x - q.x, a.z - q.z) < 450)).map(q => ({ ...q, iso: 2 })).concat(N); for (const q of sommets) q.h = Math.max(q.y, T.alt(q.x, q.z));
}
function poserRelief() {
  trouverSommets();
  for (const o of [sol, socle]) if (o) { monde.remove(o); o.geometry.dispose(); }
  const { n, cell, hm: h } = T, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = new Uint32Array((n - 1) * (n - 1) * 6);
  for (let k = 0, p = 0; k < n; k++) for (let i = 0; i < n; i++, p++) { pos[p * 3] = (i - n / 2 + .5) * cell / K; pos[p * 3 + 1] = h[p] / K; pos[p * 3 + 2] = (k - n / 2 + .5) * cell / K; uv[p * 2] = (i + .5) / n; uv[p * 2 + 1] = (k + .5) / n; }
  let q = 0; for (let k = 0; k < n - 1; k++) for (let i = 0; i < n - 1; i++) { const p = k * n + i; idx.set([p, p + n, p + 1, p + 1, p + n, p + n + 1], q); q += 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('jour', new THREE.BufferAttribute(new Uint8Array(n * n), 1, true)); g.setAttribute('chauffe', new THREE.BufferAttribute(new Uint8Array(n * n), 1, true)); g.setAttribute('abri', new THREE.BufferAttribute(new Uint8Array(n * n), 1, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const N = 2 * n, tex = (d, m) => { const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, rd.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
  for (const t of [U.teinte.value, U.forme.value, U.photo.value, U.lignes.value]) if (t) t.dispose(); U.lignes.value = tracerLignes(); U.avecPhoto.value = T.photo ? 1 : 0; U.photo.value = null; if (T.photo) { const t = U.photo.value = new THREE.CanvasTexture(T.photo); t.flipY = false; t.anisotropy = Math.min(8, rd.capabilities.getMaxAnisotropy()); } U.teinte.value = tex(new Uint8Array(N * N * 4)); U.forme.value = tex(formes()); cleTeinte = '';
  const mat = new THREE.MeshBasicMaterial();
  mat.onBeforeCompile = m => { Object.assign(m.uniforms, U, { fumee: { value: fumee }, vol: matCol.uniforms.vol }); m.vertexShader = m.vertexShader.replace('#include <common>', '#include <common>\nattribute float jour,chauffe,abri;varying float ch,sv;varying vec2 plat;varying float haut;varying float loin;varying float lum;varying vec2 vu;varying vec3 lieu;').replace('#include <project_vertex>', '#include <project_vertex>\nlieu=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;haut=position.y;loin=-mvPosition.z;lum=jour;ch=chauffe;sv=abri;plat=position.xz;vu=uv;');
    m.fragmentShader = m.fragmentShader.replace('#include <common>', `#include <common>
varying float ch,sv;varying vec2 plat;varying float haut;varying float loin;varying float lum;varying vec2 vu;uniform float vol,clair,ampl,avecPhoto,leger,soleil;varying vec3 lieu;uniform vec3 astre,chaud;uniform sampler2D teinte,forme,grain,photo,fumee,lignes;
float courbe(float pas,float l){float x=haut/pas,d=fwidth(x);return (1.-smoothstep(l*.5,l*.5+1.,abs(fract(x-.5)-.5)/max(d,1e-5)))*(1.-smoothstep(.12,.4,d));}`)
      // La forme fine (pentes, crêtes et creux) est dans une texture à 37,5 m : l'éclairage est calculé pixel par pixel. Un éclairage fixe de nord-ouest complète le soleil pour que crêtes et vallons se lisent même à midi ou à l'ombre
      .replace('#include <map_fragment>', `vec4 f=texture2D(forme,vu);vec2 p=(f.xy*255.-128.)/42.*ampl;float g=sqrt(1.+dot(p,p));
float dir=max(0.,(-p.x*astre.x+astre.y-p.y*astre.z)/g)*lum*step(0.,astre.y),rel=(p.x*.75+p.y*.55)/g,fin=(f.z*255.-128.)/127.,gros=(f.w*255.-128.)/127.;
float amb=.40+.16/g+.12*(1.-clair)+fin*mix(.34,.32,vol)+gros*mix(.32,.24,vol)+rel*mix(.62,.55,vol);
float pres=(1.-smoothstep(6.,45.,loin))*(1.-leger);
if(soleil<.5){vec4 te=texture2D(teinte,vu);if(avecPhoto>.5){vec3 ph=pow(texture2D(photo,vu).rgb,vec3(.66))*1.05+.02;ph*=1.1-.3*dot(ph,vec3(.33));ph=mix(vec3(dot(ph,vec3(.3,.55,.15))),ph,1.12);te.rgb=mix(ph,te.rgb,te.a);}
if(avecPhoto>.5){if(pres>.002){vec2 o=p*.004;float m=texture2D(fumee,vu*61.+o).r*.45+texture2D(fumee,vu.yx*149.-o).r*.35+texture2D(fumee,vu*23.).r*.2;te.rgb*=1.+(m-.45)*1.15*pres;}vec3 net=te.rgb-pow(texture2D(photo,vu,2.).rgb,vec3(.66))*1.05;te.rgb+=net*.45*(1.-te.a);}float gr=mix(1.,texture2D(grain,vu*24.).r*texture2D(grain,vu*91.).r*1.3,mix(.16,.5,pres));
vec3 k=clamp(te.rgb*(vec3(.86,.95,1.1)*max(.16,amb)+chaud*dir*clair*mix(.68,.62,vol))*1.14,0.,1.);
diffuseColor.rgb=k*k*gr*mix(vec3(1.),vec3(1.75,1.18,.42),ch*.75);}
else{vec3 cl=texture2D(teinte,vu).rgb;
float bois=smoothstep(.1,.18,cl.g-cl.r)*(1.-smoothstep(.0,.08,cl.b-cl.g)),det=0.;if(avecPhoto>.5){vec3 w=vec3(.3,.55,.15);float a=sqrt(dot(texture2D(photo,vu).rgb,w)),b=sqrt(dot(texture2D(photo,vu,3.5).rgb,w));det=clamp((a-b)*2.2,-.28,.28);}
if(pres>.002)det+=(texture2D(fumee,vu*157.).r*.6+texture2D(fumee,vu.yx*331.).r*.4-.45)*mix(.16,.62,bois)*pres;
float om=clamp(.55+rel*1.6+gros*.5+fin*.85,0.,1.);vec3 q=clamp(cl+det,0.,1.)*mix(.60,1.2,om);
float fa=abs(dot(normalize(vec3(-p.x,1.,-p.y)),normalize(lieu)));q*=mix(vec3(1.),vec3(1.08,.92,.52),ch*.65*(1.-.6*bois));vec4 li=texture2D(lignes,vu);q=q*(1.-li.a)+li.rgb;q=mix(q,vec3(.05),(1.-smoothstep(.02,.13,fa))*.85*(1.-smoothstep(90.,170.,loin)));q=clamp(q,0.,1.);diffuseColor.rgb=q*q;}
if(sv>.22){float x=(plat.x+plat.y)/exp2(ceil(log2(max(loin,4.)*mix(.02,.045,soleil)))),d=max(fwidth(x),1e-4),l=mix(.11,.2,smoothstep(.25,.8,sv))*mix(.72,1.,soleil),b=abs(fract(x)-.5),tr=1.-smoothstep(l-d,l+d,b),bl=1.-smoothstep(l+.13-d,l+.13+d,b),fl=smoothstep(.3,.7,d),z=smoothstep(.22,.32,sv);tr=mix(tr,.35,fl);bl=mix(bl,.5,fl);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95),bl*z*mix(.22,.9,soleil));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004),tr*z*mix(.78,.96,soleil));}
float c=soleil>.5?0.:vol>.5?max(courbe(1.,.6)*.14*(1.-smoothstep(30.,60.,loin)),courbe(5.,1.2)*.28*(1.-smoothstep(70.,130.,loin))):max(courbe(1.,.5)*.12*(1.-smoothstep(120.,200.,loin)),courbe(5.,1.)*.2);diffuseColor.rgb*=1.-c;`); };
  sol = new THREE.Mesh(g, mat); monde.add(sol);
  const b = [], fond = (T.min - 250) / K, bord = []; for (let i = 0; i < n; i++) bord.push(i); for (let k = 1; k < n; k++) bord.push(k * n + n - 1); for (let i = n - 2; i >= 0; i--) bord.push((n - 1) * n + i); for (let k = n - 2; k >= 0; k--) bord.push(k * n);
  for (let a = 0; a < bord.length - 1; a++) { const A = bord[a] * 3, B = bord[a + 1] * 3, u = [pos[A], pos[A + 1], pos[A + 2]], v = [pos[B], pos[B + 1], pos[B + 2]], u0 = [u[0], fond, u[2]], v0 = [v[0], fond, v[2]]; b.push(...u, ...v, ...u0, ...v, ...v0, ...u0); }
  const gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); socle = new THREE.Mesh(gs, new THREE.MeshBasicMaterial({ color: 0x5d5a55, side: THREE.DoubleSide })); monde.add(socle);
}

// Routes principales et rivières : tracés nets posés sur le sol en vue Vol, pour se repérer
function tracerLignes() {
  const N = innerWidth * devicePixelRatio > 700 ? 1600 : 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), L = T.n * T.cell, kx = T.mx / L * N, kz = -T.mz / L * N, C = [0, 1, 2, 3].map(() => new Path2D()); g.lineCap = g.lineJoin = 'round';
  for (const l of T.lignes || []) { let x = (l[1] / 1e5 - T.lon) * kx + N / 2, y = (l[2] / 1e5 - T.lat) * kz + N / 2, dans = false, px = x, py = y; const a = kx / 1e5, b = kz / 1e5, P = C[l[0]]; for (let i = 3; i < l.length; i += 2) { px = x; py = y; x += l[i] * a; y += l[i + 1] * b; if (Math.max(x, px) < -9 || Math.min(x, px) > N + 9 || Math.max(y, py) < -9 || Math.min(y, py) > N + 9) { dans = false; continue; } if (!dans) { P.moveTo(px, py); dans = true; } P.lineTo(x, y); } }
  const k = N / 1280, t = (i, e, f) => { g.lineWidth = e * k; g.strokeStyle = f; g.stroke(C[i]); }; t(3, 5.2, '#0d4f9e'); t(3, 3.2, '#2b8be6'); for (const [i, e] of [[2, 4.2], [1, 5.4], [0, 7.4]]) t(i, e, '#2a2a2a'); for (const [i, e, f] of [[2, 2.3, '#fff'], [1, 3.2, '#fff'], [0, 4.8, '#ffe14a']]) t(i, e, f);
  const x = new THREE.CanvasTexture(c); x.flipY = false; x.premultiplyAlpha = true; x.anisotropy = Math.min(8, rd.capabilities.getMaxAnisotropy()); return x;
}
const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const TEINTE = { // [hiver, printemps, été, automne]
  10: [[.30, .33, .26], [.25, .40, .20], [.17, .34, .17], [.46, .36, .16]], 30: [[.62, .57, .40], [.45, .56, .31], [.54, .57, .36], [.62, .53, .33]],
  60: [[.60, .58, .55], [.60, .58, .55], [.63, .60, .56], [.60, .57, .53]], 50: [[.70, .62, .58], [.72, .63, .58], [.74, .64, .58], [.72, .62, .56]], 80: [[.22, .38, .50], [.20, .45, .56], [.16, .47, .60], [.20, .42, .54]] };
const U = { soleil: { value: 0 }, leger: { value: 0 }, ampl: { value: 1 }, photo: { value: null }, lignes: { value: null }, avecPhoto: { value: 0 }, teinte: { value: null }, forme: { value: null }, grain: { value: grain }, astre: { value: new THREE.Vector3() }, chaud: { value: new THREE.Vector3() }, clair: { value: 1 } }; let cleTeinte = '';
// Pentes, relief fin (crêtes claires, ravins sombres) et relief large, à 37,5 m
function formes() {
  const N = 2 * T.n, H = T.hf, o = new Uint8Array(N * N * 4), c = T.cell, a = Modele.flou(Float32Array.from(H), N, 2, 1), b = Modele.flou(Float32Array.from(H), N, 12, 1), t = T.pentes = new Float32Array(N * N);
  for (let k = 0, p = 0; k < N; k++) for (let i = 0; i < N; i++, p++) { const x = (H[i < N - 1 ? p + 1 : p] - H[i ? p - 1 : p]) / c, z = (H[k < N - 1 ? p + N : p] - H[k ? p - N : p]) / c, q = p * 4; t[p] = Math.hypot(x, z);
    o[q] = clamp(128 + x * 42, 0, 255); o[q + 1] = clamp(128 + z * 42, 0, 255); o[q + 2] = 128 + 127 * Math.tanh((H[p] - a[p]) / 14); o[q + 3] = 128 + 127 * Math.tanh((H[p] - b[p]) / 110); }
  return o;
}
// Couleur du sol sans éclairage ; refaite seulement si le mois, la neige ou la vue changent
function peindre(pal, vol) {
  const N = 2 * T.n, H = T.hf, lc = T.lf, D = U.teinte.value.image.data, A = [.40, .56, .36], B = [.68, .71, .54], C = [.80, .78, .76], roc = [.60, .57, .54], ph = T.photo, ete = Math.abs(((res.mois - 6.5 + 18) % 12) - 6), hors = .42 * clamp((ete - 1.2) / 2.5, 0, 1), e0 = T.max - T.min, tab = []; for (const k in pal) tab[k] = pal[k];
  for (let k = 0, p = 0; k < N; k++) for (let i = 0; i < N; i++, p++) {
    const l = lc[p], q = p * 4; let t = tab[l] || tab[30], r = t[0], g = t[1], b = t[2], w = l === 80 ? .45 : l === 50 || l === 60 ? .08 : hors; // w : part de la teinte de saison par-dessus la photo d'été
    if (l !== 80) {
      const y = H[p], pe = T.pentes[p]; if (!ph) { const x = clamp((y - T.min) / e0 * 1.15, 0, 1), f = vol ? .5 : .3 * clamp(e0 / 900, 0, 1), u = x < .5 ? A : B, v = x < .5 ? B : C, m = x < .5 ? x * 2 : x * 2 - 1;
      r += (u[0] + (v[0] - u[0]) * m - r) * f; g += (u[1] + (v[1] - u[1]) * m - g) * f; b += (u[2] + (v[2] - u[2]) * m - b) * f;
      const ro = clamp((pe - .75) / .6, 0, 1) * (l === 10 ? .3 : l === 50 ? 0 : .85); r += (roc[0] - r) * ro; g += (roc[1] - g) * ro; b += (roc[2] - b) * ro; } // parois
      const gz = k && k < N - 1 ? (H[p + N] - H[p - N]) / T.cell : 0, e = clamp((y - res.neige - 250 * clamp(-gz * 1.5, -1, 1)) / 160, 0, 1) * (pe > 1.25 ? .5 : 1) * (l === 10 ? .6 : 1);
      if (e) { const n0 = l === 10 ? .62 : .95, n1 = l === 10 ? .68 : .97, n2 = l === 10 ? .70 : 1; r += (n0 - r) * e; g += (n1 - g) * e; b += (n2 - b) * e; w += (1 - w) * e * (l === 10 ? .7 : .94); }
    }
    D[q] = r * 255; D[q + 1] = g * 255; D[q + 2] = b * 255; D[q + 3] = ph ? w * 255 : 255;
  }
  U.teinte.value.needsUpdate = true;
}
function teinter() {
  const { n } = T, s = res.soleil, m = ((res.mois + 12 + 1) % 12) / 3, a = Math.floor(m) % 4, f = clamp((m - Math.floor(m)) * 1.6 - .3, 0, 1);
  const pal = {}; for (const k in TEINTE) pal[k] = mix(TEINTE[k][a], TEINTE[k][(a + 1) % 4], f); pal[20] = mix(pal[10], pal[30], .5); pal[40] = pal[30]; pal[90] = pal[30]; pal[100] = mix(pal[60], pal[30], .4); pal[70] = [.93, .96, 1]; const vol = S.mode === 'vol';
  if (vol) { const h = clamp((Math.abs(((res.mois - 6.5 + 18) % 12) - 6) - 2) / 3, 0, 1) * .6, c = (a, b) => mix(a, b, h); Object.assign(pal, { 10: c([.37, .58, .37], [.48, .56, .40]), 20: c([.50, .65, .38], [.62, .60, .42]), 30: c([.76, .83, .52], [.82, .76, .54]), 40: c([.88, .82, .54], [.84, .76, .56]), 50: [.95, .84, .78], 60: [.76, .73, .70], 80: [.17, .50, .85], 90: [.60, .76, .55], 100: c([.74, .78, .56], [.78, .74, .58]) }); } // en vol : couleurs franches et stables, pour reconnaître bois, prés, cultures, rochers, eau et villages
  const jour = clamp(s.el / .25, 0, 1), chaud = mix([1.0, .72, .5], [1.0, .98, .93], jour), vu = clamp(.35 + res.kt, .35, 1);
  U.astre.value.set(s.x, s.el > 0 ? s.y : -1, s.z); U.chaud.value.set(...chaud); U.clair.value = vu;
  const j = sol.geometry.attributes.jour; for (let p = 0; p < n * n; p++) j.array[p] = res.ombre[p] ? 255 : 0; j.needsUpdate = true;
  { const c = sol.geometry.attributes.chauffe, f = Modele.flou(Float32Array.from(res.flux), n, 1, 1), e = []; for (let p = 7; p < n * n; p += 41) e.push(f[p]); e.sort((a, b) => a - b); const a = e[e.length * .55 | 0], b = e[e.length * .97 | 0], k = clamp(b / 120, 0, 1) * 255 / Math.max(1, b - a); for (let p = 0; p < n * n; p++) c.array[p] = clamp((f[p] - a) * k, 0, 255); c.needsUpdate = true; } // versants qui chauffent le plus en ce moment
  const cle = [vol, res.mois.toFixed(2), Math.round(res.neige)].join(); if (cle !== cleTeinte) { cleTeinte = cle; peindre(pal, vol); }
  const gris = clamp(1 - res.kt * 1.3, 0, 1); ciel.setRGB(...mix(mix([.93, .74, .60], [.56, .77, .92], jour), [.72, .77, .81], gris)); ciel.lerp(new THREE.Color(1, 1, 1), .28); ciel.convertSRGBToLinear(); sc.fog.color.copy(ciel); voute.material.uniforms.haut.value.setRGB(...mix(mix([.38, .46, .66], [.17, .42, .74], jour), [.58, .64, .70], gris)).convertSRGBToLinear(); voute.material.uniforms.astre.value.set(s.x, s.y, s.z); voute.material.uniforms.halo.value = s.el > 0 ? 1 - gris * .8 : 0; if (U.soleil.value) { ciel.setRGB(.93, .96, .98); sc.fog.color.copy(ciel); voute.material.uniforms.haut.value.setRGB(.62, .80, .93); voute.material.uniforms.halo.value = 0; }
  matCol.uniforms.astre.value.set(s.x, Math.max(.2, s.y), s.z).normalize();
}

const couleur = v => { const E = U.soleil.value ? [[.62, .30, 0], [.68, .15, 0], [.62, 0, .12], [.36, 0, .34]] : [[1, .89, .36], [1, .62, .18], [.93, .24, .24], [.63, .08, .55]], x = clamp(v, 0, 2.999), i = x | 0; return mix(E[i], E[i + 1], x - i); };
// Bruit doux et répétable, pour la matière des colonnes
const fumee = (() => { const n = 128, D = new Uint8Array(n * n * 4), v = new Float32Array(n * n); for (const [m, w] of [[4, .5], [8, .3], [16, .2]]) { const g = Float32Array.from({ length: m * m }, Math.random), f = x => x * x * (3 - 2 * x); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = x / n * m, b = y / n * m, i = a | 0, j = b | 0, u = f(a - i), w1 = f(b - j), q = (c, d) => g[((j + d) % m) * m + (i + c) % m]; v[y * n + x] += w * ((q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - w1) + (q(0, 1) * (1 - u) + q(1, 1) * u) * w1); } }
  for (let p = 0; p < n * n; p++) { D.fill(clamp((v[p] - .25) * 2, 0, 1) * 255, p * 4, p * 4 + 4); } const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
// Colonne d'air : dense au centre et fondue au bord comme une vraie masse d'air, éclairée par le soleil, avec un noyau plus vif où ça monte le plus
const matCol = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, vol: { value: 0 }, fumee: { value: fumee }, soleil: U.soleil, astre: { value: new THREE.Vector3(0, 1, 0) } },
  // info : hauteur (m), angle, vitesse, accent (thermique devant soi) ; sur : point connu ou calcul seul ; coeur : 1 pour le noyau
  vertexShader: `attribute vec3 teinte;attribute vec4 info;attribute float sur,bout,coeur;varying float q,z,e,co,lum;uniform float vol,t;uniform vec3 astre;varying vec3 c;varying vec4 f;varying vec3 n,v;void main(){c=teinte;f=info;q=sur;e=bout;co=coeur;float d=length((modelViewMatrix*vec4(position,1.)).xyz);z=d;
    float a=info.y*6.2832,h=info.x;float bosse=.5*sin(a*3.+h*.013-t*info.z*.9)+.35*sin(a*2.-h*.021-t*info.z*1.3)+.3*sin(h*.011-t*info.z*.8);
    vec4 m=modelViewMatrix*vec4(position+normal*(mix(.9,clamp((d-12.)*.012,0.,.9),vol)*(1.-.6*coeur)+bosse*mix(.35,.22,vol)*(1.-.5*coeur)*smoothstep(0.,.15,bout)),1.);
    lum=dot(normal.xz,normalize(astre.xz+vec2(1e-4,0.)));n=normalize(normalMatrix*normal);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`,
  fragmentShader: `uniform float t,vol,soleil;uniform sampler2D fumee;varying float q,z,e,co,lum;varying vec3 c;varying vec4 f;varying vec3 n,v;void main(){
    float ep=abs(dot(normalize(n),normalize(v)));float u=f.y;float h=f.x;
    float b1=texture2D(fumee,vec2(u+h/2600.,h/1000.-t*f.z*.05)).r,b2=texture2D(fumee,vec2(u*2.-h/1400.,h/520.-t*f.z*.10)).r;float b=b1*.62+b2*.38;
    float dens=smoothstep(.02,.85,ep)*(.35+1.1*b);dens*=smoothstep(0.,.05,e)*(1.-smoothstep(.86,1.,e)*.75);if(!gl_FrontFacing)dens*=.45;
    vec3 k=c*(.74+.42*lum)*(.72+.5*b);k=mix(k,vec3(1.,.93,.84),smoothstep(.5,1.,b)*(.22+.2*max(0.,lum)));k*=mix(.82,1.,smoothstep(0.,.5,e));
    float a=dens*mix(.3,.7,co)*min(1.,q);
    if(vol>.5){float plein=mix(.2,.5,co),pale=mix(.13,.2,co);a=dens*max(mix(pale*min(1.,q*1.2),plein,f.w),0.)*mix(1.,.8,step(q,.8));a*=1.-smoothstep(60.,85.,z);a*=smoothstep(.5,2.5,z);}
    if(soleil>.5){float tr=1.-smoothstep(.10,.34,ep);k=mix(c*(.75+.35*lum),vec3(.02,0.,.01),tr*(1.-co));a=f.w*mix(mix(.82,.97,tr),.0,co)*smoothstep(0.,.03,e)*(gl_FrontFacing?1.:.0)*smoothstep(.5,2.5,z);}
    gl_FragColor=vec4(k,clamp(a,0.,.96));\n#include <colorspace_fragment>\n}` });
// Volutes : boules d'air éclairées par le soleil qui montent en tournant et s'élargissent ; ce sont elles qui donnent le volume
const matVolutes = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: matCol.uniforms.t, vol: matCol.uniforms.vol, astre: matCol.uniforms.astre, soleil: U.soleil, fumee: matCol.uniforms.fumee, px: { value: 800 } },
  vertexShader: `attribute vec3 p1,p2,p3,teinte;attribute vec4 g;attribute float acc;uniform float t,vol,px,soleil;uniform vec3 astre;varying float a,al;varying vec3 c,l;varying vec2 o;void main(){float e=fract(g.y+t*g.z),w=g.y*61.+e*9.;
    float x1=e-1./3.,x2=e-2./3.,x3=e-1.;vec3 p=position*(-4.5*x1*x2*x3)+p1*(13.5*e*x2*x3)+p2*(-13.5*e*x1*x3)+p3*(4.5*e*x1*x2);float x=fract(g.y*7.3),r=g.x*(.5+.5*smoothstep(0.,.6,e));vec2 ec=vec2(cos(w),sin(w))*sqrt(x);p.xz+=ec*r*.72;
    vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=clamp(px*projectionMatrix[1][1]*r*mix(1.5,2.6,fract(g.y*3.7))*mix(1.5,1.,vol)/d,2.,420.);c=teinte;al=dot(ec,normalize(astre.xz+vec2(1e-4,0.)));
    l=normalize((viewMatrix*vec4(normalize(astre+vec3(0.,.35,0.)),0.)).xyz);o=vec2(fract(g.y*5.1),fract(g.y*9.7));
    a=smoothstep(0.,.07,e)*(1.-smoothstep(.82,1.,e))*mix(.42*g.w,max(acc*mix(.55,.8,soleil),.05*g.w*(1.-soleil))*smoothstep(1.2,4.,d)*(1.-smoothstep(60.,85.,d)),vol);}`,
  fragmentShader: `uniform sampler2D fumee;varying float a,al;varying vec3 c,l;varying vec2 o;void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;float b=texture2D(fumee,gl_PointCoord*.42+o).r;float r=length(q)*(1.22-.42*b);if(r>1.)discard;
    vec3 n=normalize(vec3(q+(b-.5)*.5,sqrt(max(0.,1.-r*r))+.15));float lu=dot(n,l);vec3 k=c*(.58+.6*max(0.,lu)+.14*lu+.32*al)+vec3(1.,.88,.74)*max(0.,lu)*max(0.,.35+al)*.20;
    gl_FragColor=vec4(k,a*(1.-smoothstep(.36,1.,r))*(.45+.8*b));\n#include <colorspace_fragment>\n}` });
// Poussières emportées par l'ascendance : elles montent en spirale et rendent le volume et la dérive visibles
const matGrains = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: matCol.uniforms.t, vol: matCol.uniforms.vol, px: { value: 800 } },
  vertexShader: `attribute vec3 p1,p2,p3;attribute vec4 g;attribute float acc;uniform float t,vol,px;varying float a;void main(){float e=fract(g.y+t*g.z),w=g.y*97.+e*g.x*0.+e*16.;
    float x1=e-1./3.,x2=e-2./3.,x3=e-1.;vec3 p=position*(-4.5*x1*x2*x3)+p1*(13.5*e*x2*x3)+p2*(-13.5*e*x1*x3)+p3*(4.5*e*x1*x2);float r=g.x*(.25+.75*fract(g.y*7.3))*(.45+.55*smoothstep(0.,.5,e));p.xz+=vec2(cos(w),sin(w))*r;
    vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=clamp(px*mix(.55,.16,vol)/d,1.5,9.);a=smoothstep(0.,.1,e)*(1.-smoothstep(.85,1.,e))*mix(.55,acc*smoothstep(.4,2.,d)*(1.-smoothstep(45.,70.,d)),vol)*g.w;}`,
  fragmentShader: `varying float a;void main(){float r=length(gl_PointCoord-.5);float k=a*(1.-smoothstep(.15,.5,r));if(k<.02)discard;gl_FragColor=vec4(1.,.96,.88,k);\n#include <colorspace_fragment>\n}` });
// Hachures sous le vent et flèches de brise de vallée, à titre indicatif ; bouton « Brises » pour les masquer
let fleches = null, aero = true; try { aero = localStorage.getItem('aero') !== '0'; } catch { }
const matFl = [0xffffff, 0x1565c0].map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, opacity: .95 }));
function poserAero() {
  const A = sol.geometry.attributes.abri; for (let p = 0; p < A.array.length; p++) A.array[p] = aero ? res.aero.abri[p] * 255 : 0; A.needsUpdate = true;
  if (fleches) { monde.remove(fleches); for (const o of fleches.children) o.geometry.dispose(); fleches = null; }
  const B = aero ? res.brises : []; $('cleV').textContent = [aero && res.aero.part > .002 && 'Rayures noires : sous le vent probable. Sans rayures ne veut pas dire sans danger.', B.length && 'Flèches bleues : brise de vallée estimée.'].filter(Boolean).join(' '); $('cleV').hidden = !$('cleV').textContent; if (!B.length) return;
  fleches = new THREE.Group(); matFl.forEach((mat, w) => { const pos = [], e = w ? 0 : .32; for (const b of B) { const z = S.mode === 'vol' ? 1 : 2, L = (2.2 + b.v * .55) * z, l = (.38 + b.v * .05) * z, y = b.sol / K + .9 + w * .12, q = (a, c) => pos.push(b.x / K + b.dx * a - b.dz * c, y, b.z / K + b.dz * a + b.dx * c), t = L * .1;
      q(-L / 2 - e, -l / 2 - e); q(-L / 2 - e, l / 2 + e); q(t, l / 2 + e); q(-L / 2 - e, -l / 2 - e); q(t, l / 2 + e); q(t, -l / 2 - e); q(t - e, -l * 1.7 - e * 1.5); q(t - e, l * 1.7 + e * 1.5); q(L / 2 + e * 1.6, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.Mesh(g, mat); m.renderOrder = w; fleches.add(m); }); monde.add(fleches);
}
const AUTRES = .65; // en vol, présence des thermiques sans étiquette : tous ceux du champ de vision restent visibles
function poserThermiques() {
  for (const o of [col, nuages, plan, marques, grains, volutes]) if (o) { monde.remove(o); o.geometry.dispose(); } col = nuages = plan = marques = grains = volutes = null;
  const pos = [], nor = [], te = [], inf = [], su = [], bo = [], co = [], idx = [], pn = [], cn = [], pm = [], cm = [], gp = [[], [], [], [], [], []], vp = [[], [], [], [], [], []], NV = 64, NA = 24;
  res.th.forEach((t, j) => {
    const c = couleur(t.vario).map(x => Math.pow(x, 2.2)); t.debut = pos.length / 3;
    for (const [M, k, coeur] of [[18, 1, 0], [10, .42, 1]]) { const base = pos.length / 3; // enveloppe puis noyau
      for (let a = 0; a <= NA; a++) { const f = a / NA * 12, i0 = Math.min(11, f | 0), u = f - i0, [x, y, z, r0, , el, an] = t.axe[i0].map((v, i) => i === 6 ? v : v + (t.axe[i0 + 1][i] - v) * u), r = r0 * k;
        for (let i = 0; i <= M; i++) { const q = i / M * 2 * Math.PI, L = Math.cos(q) * r * el, l = Math.sin(q) * r, dx = L * Math.cos(an) - l * Math.sin(an), dz = L * Math.sin(an) + l * Math.cos(an), g = Math.hypot(dx, dz) || 1; pos.push((x + dx) / K, y / K, (z + dz) / K); nor.push(dx / g, 0, dz / g); te.push(...c); su.push(t.kk7 ? 1.1 : .5); bo.push(a / NA); co.push(coeur); inf.push(y - t.sol + j * 71, i / M, .6 + t.vario * .5, AUTRES); if (a < NA && i < M) { const p = base + a * (M + 1) + i; idx.push(p, p + M + 1, p + 1, p + 1, p + M + 1, p + M + 2); } } } }
    t.nb = pos.length / 3 - t.debut; t.g0 = gp[3].length / 4;
    for (let i = 0; i < 26; i++) { for (const [q, l] of [[0, 0], [1, 4], [2, 8], [5, 12]]) gp[q].push(t.axe[l][0] / K, t.axe[l][1] / K, t.axe[l][2] / K); gp[3].push(t.rayon / K * .9, (i * .618 + j * .137) % 1, (.6 + t.vario * .5) * 60 / Math.max(300, t.plafond - t.sol) * .35, t.kk7 ? 1 : .7); }
    for (let i = 0; i < NV; i++) { for (const [q, l] of [[0, 0], [1, 4], [2, 8], [5, 12]]) vp[q].push(t.axe[l][0] / K, t.axe[l][1] / K, t.axe[l][2] / K); vp[3].push(t.axe[8][3] / K, (i / NV + j * .137) % 1, (.6 + t.vario * .5) * 40 / Math.max(300, t.plafond - t.sol) * .35, t.kk7 ? 1 : .6); vp[4].push(...c); }
    pm.push(t.x / K, t.sol / K + .25, t.z / K); cm.push(...c);
    if (t.nuage) { const [x, y, z] = t.axe[12]; for (let i = 0; i < 22; i++) { const a = i * 2.4, r = t.rayon * 1.5 * Math.sqrt(i / 22), h = (1 - i / 24) * 260 * ((i * .618) % 1); pn.push((x + Math.cos(a) * r) / K, (y + 50 + h) / K, (z + Math.sin(a) * r) / K); const b = .62 + .38 * clamp(h / 150, 0, 1); cn.push(b * .97, b * .98, b); } }
  });
  if (!res.th.length) return;
  const g = new THREE.BufferGeometry(), at = (g, n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); at(g, 'position', pos, 3); at(g, 'normal', nor, 3); at(g, 'teinte', te, 3); at(g, 'info', inf, 4); at(g, 'sur', su, 1); at(g, 'bout', bo, 1); at(g, 'coeur', co, 1); g.setIndex(idx); col = new THREE.Mesh(g, matCol); col.frustumCulled = false; col.renderOrder = 2; monde.add(col);
  const gm = new THREE.BufferGeometry(); at(gm, 'position', pm, 3); at(gm, 'color', cm, 3); marques = new THREE.Points(gm, new THREE.PointsMaterial({ size: 2.2, vertexColors: true, map: bouffee, transparent: true, depthWrite: false, opacity: .8 })); marques.renderOrder = 1;
  const gg = new THREE.BufferGeometry(); at(gg, 'position', gp[0], 3); at(gg, 'p1', gp[1], 3); at(gg, 'p2', gp[2], 3); at(gg, 'p3', gp[5], 3); at(gg, 'g', gp[3], 4); at(gg, 'acc', new Array(gp[3].length / 4).fill(AUTRES), 1); grains = new THREE.Points(gg, matGrains); grains.frustumCulled = false; grains.renderOrder = 3; monde.add(grains);
  const gv = new THREE.BufferGeometry(); at(gv, 'position', vp[0], 3); at(gv, 'p1', vp[1], 3); at(gv, 'p2', vp[2], 3); at(gv, 'p3', vp[5], 3); at(gv, 'g', vp[3], 4); at(gv, 'teinte', vp[4], 3); at(gv, 'acc', new Array(vp[3].length / 4).fill(AUTRES), 1); volutes = new THREE.Points(gv, matVolutes); volutes.frustumCulled = false; volutes.renderOrder = 3; monde.add(volutes); marques.visible = !U.soleil.value; monde.add(marques);
  if (pn.length) { const gn = new THREE.BufferGeometry(); at(gn, 'position', pn, 3); at(gn, 'color', cn, 3); nuages = new THREE.Points(gn, new THREE.PointsMaterial({ map: bouffee, vertexColors: true, size: 3.4, transparent: true, depthWrite: false, opacity: .7 })); nuages.renderOrder = 3; monde.add(nuages); }
  const L = T.n * T.cell / K; plan = new THREE.GridHelper(L, 24, 0x14283a, 0x14283a); plan.position.y = res.plafond / K; plan.material.transparent = true; plan.material.opacity = S.mode === 'vol' ? .1 : .22; plan.material.depthWrite = false; plan.visible = !U.soleil.value; monde.add(plan);
}

/* ---------- pilote ---------- */
const voile = new THREE.Group(); { // aile vue de dos : arche fine, caissons, suspentes, pilote
  const f = [], cl = [], N = 28, pt = (i, k) => { const q = (i / N - .5) * 2, a = q * 1.12, c = .013 * Math.sqrt(1 - .75 * q * q); return [Math.sin(a) * .058, Math.cos(a) * .05 - .012 + k * c * .12, k * c]; };
  for (let i = 0; i < N; i++) { const A = pt(i, -1), B = pt(i + 1, -1), C = pt(i, 1), D = pt(i + 1, 1), o = i < 4 || i >= N - 4 ? [.03, .06, .1] : i % 2 ? [.03, .2, .38] : [.05, .26, .46]; f.push(...A, ...B, ...C, ...B, ...D, ...C); for (let k = 0; k < 6; k++) cl.push(...o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); voile.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  const L = []; for (let i = 2; i <= N - 2; i += 4) L.push(...pt(i, 0), i < N / 2 ? -.002 : .002, -.036, 0); const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); voile.add(new THREE.LineSegments(l, new THREE.LineBasicMaterial({ color: 0x14283a, transparent: true, opacity: .8 })));
  const p = new THREE.Mesh(new THREE.SphereGeometry(.0045, 10, 8), new THREE.MeshBasicMaterial({ color: 0x14283a })); p.scale.set(1, 1.25, 1.6); p.position.y = -.04; voile.add(p); voile.visible = false; sc.add(voile);
  // silhouette pleine, sombre bordée de blanc, lisible en plein soleil
  for (const [e, z, c] of [[.0085, -.018, 0xffffff], [.005, -.015, 0x06223f]]) { const h = [], M = 28, q = (i, k) => { const u = (i / M - .5) * 2, a = u * (1.12 + e * 4), l = k * e * (1 - .55 * u * u); return [Math.sin(a) * (.058 + l), Math.cos(a) * (.05 + l) - .012, z]; }; for (let i = 0; i < M; i++) { const A = q(i, -1), B = q(i + 1, -1), C = q(i, 1), D = q(i + 1, 1); h.push(...A, ...B, ...C, ...B, ...D, ...C); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(h, 3)); voile.add(new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }))); }
  voile.scale.setScalar(.8);
}
const capG = new THREE.BufferGeometry(); capG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(61 * 3), 3));
const ligne = new THREE.Line(capG, new THREE.LineBasicMaterial({ color: 0xffffff })); ligne.frustumCulled = false; ligne.visible = false; monde.add(ligne);
// Rejeu d'un vol : REJ.t est l'heure du vol rejoué. Il passe par le même chemin que le GPS, seule l'horloge change
let REJ = null; const horloge = () => REJ ? REJ.t : Date.now(), tempsVol = () => REJ ? REJ.t : performance.now(), allure = () => REJ ? REJ.pause ? 0 : REJ.v : 1, iOS = /iPhone|iPad/.test(navigator.userAgent);
let barre = 0, vit = 1, gps = null, dernier = null, devL = [], finesse = null, verrou = null;

function placerPilote() {
  const t = res.th.slice().sort((a, b) => b.vario - a.vario).find(t => Math.abs(t.x) < 8000 && Math.abs(t.z) < 8000);
  P = { x: 0, z: 0, cap: 0, vs: -1.1, v: 10 }; if (t) { const [tx, tz] = Modele.position(t, (t.sol + t.plafond) / 2); P.x = tx - 1300; P.z = tz + 1900; P.cap = Math.atan2(1300, 1900) / R; }
  P.alt = Math.max(T.alt(P.x, P.z) + 500, t ? t.plafond - 350 : 0); for (let d = 0; d < 2300; d += 100) P.alt = Math.max(P.alt, T.alt(P.x + Math.sin(P.cap * R) * d, P.z - Math.cos(P.cap * R) * d) + 150 + (d / 8));
}
function voler(dt) {
  P.cap = (P.cap + barre * 22 * dt + 360) % 360; const a = P.cap * R; let w = 0;
  for (const t of res.th) { if (P.alt < t.sol || P.alt > t.plafond) continue; const [x, z] = Modele.position(t, P.alt), d = Math.hypot(P.x - x, P.z - z), i = clamp(((P.alt - t.sol) / (t.plafond - t.sol) * 12) | 0, 0, 12), r = t.axe[i][3] * 1.3; if (d < r) w = Math.max(w, t.axe[i][4] * (1 - (d / r) ** 2)); }
  P.vs += ((w - 10 / Modele.reglage.finesse * (barre ? 1.1 : 1)) - P.vs) * Math.min(1, dt); const lim = T.n * T.cell / 2 - 200;
  const vx = Math.sin(a) * 10 + res.vent.u * .7, vz = -Math.cos(a) * 10 - res.vent.v * .7; P.v = Math.hypot(vx, vz);
  P.x = clamp(P.x + vx * dt, -lim, lim); P.z = clamp(P.z + vz * dt, -lim, lim); P.alt = Math.max(P.alt + P.vs * dt, T.alt(P.x, P.z) + 3); P.pose = P.alt < T.alt(P.x, P.z) + 4;
}

/* ---------- GPS ---------- */
// Le téléphone donne la hauteur sur l'ellipsoïde ; dans les Pyrénées elle dépasse l'altitude carte d'environ 50 m.
const GEOIDE = 50;
const versXZ = (la, lo, F = T) => [(lo - F.lon) * F.mx, -(la - F.lat) * F.mz], versLL = (x, z, F = T) => [F.lat - z / F.mz, F.lon + x / F.mx];
async function surFix(p) {
  const c = p.coords; apprendre(p); if (chargement) return; const Mx = massifPour('', c.latitude, c.longitude);
  if (Mx !== MA) { if (Date.now() - essaiRate < 20000) return; chargement = true; try { P.reel = false; dernier = null; await charger(`p${c.latitude.toFixed(2)},${c.longitude.toFixed(2)}`, c.latitude, c.longitude); if (!P) placerPilote(); } catch (e) { console.warn(e); $('att').hidden = true; essaiRate = Date.now(); horsZone = true; info(`GPS reçu, mais la région « ${MASSIFS[Mx].nom} » n’est pas enregistrée et le réseau ne répond pas. La vue reste en simulation.`); return; } finally { chargement = false; } if (gps === null) return; }
  const [cla, clo] = borner(c.latitude, c.longitude), hors = Math.hypot((c.longitude - clo) * 81500, (c.latitude - cla) * 111132);
  if (hors < 10000) { const [x, z] = versXZ(c.latitude, c.longitude); const m = mieuxPlacer(x, z); if (m) { await recentrer(...m); if (gps === null) return; } }
  const [x, z] = versXZ(c.latitude, c.longitude), lim = T.n * T.cell / 2 - 100;
  if (Math.abs(x) > lim || Math.abs(z) > lim) { info(`${natif ? 'GPS reçu. ' : ''}Vous êtes à ${nf(Math.max(1, hors / 1000))} km des cartes internes, la vue reste en simulation.`); P.reel = false; horsZone = true; return; } horsZone = false;
  if (dernier && p.timestamp - dernier.t > 15000) { P.reel = false; dernier = null; } // retour d'une autre appli ou signal revenu : on repart de la position actuelle
  const alt = c.altitude == null ? T.alt(x, z) + 2 : c.altitude - (c.mer || /iPhone|iPad/.test(navigator.userAgent) ? 0 : GEOIDE), t = p.timestamp; let cap = P.cap || 0, sur = false, vs = 0, v = c.speed ?? 0;
  if (dernier && t > dernier.t) { const dt = (t - dernier.t) / 1000, d = Math.hypot(x - dernier.x, z - dernier.z); vs = (alt - dernier.alt) / dt; if (c.speed == null) v = d / dt; if (d > 4) sur = true; if (d > 4) cap = (Math.atan2(x - dernier.x, -(z - dernier.z)) / R + 360) % 360; vs = (P.vs || 0) * .6 + vs * .4; }
  if (c.heading != null && !isNaN(c.heading) && v > 1.5) { cap = c.heading; sur = true; }
  dernier = { x, z, alt, t }; const neuf = !P.reel; if (neuf) P.sansCap = true; P.cible = { x, z, alt, cap }; if (neuf) { Object.assign(P, P.cible); oublierChoix(); } if (P.sansCap && sur) { P.sansCap = false; P.cap = cap; tenu = null; cv.init = false; } if (c.altitude == null) vs = 0; if (baro && Date.now() - baro.t < 3000) { vs = baro.vs; if (baro.cale) P.cible.alt = baro.alt; } Object.assign(P, { v, vs, reel: true, pose: false, recu: tempsVol() });
  P.flou = c.accuracy > 60; info('');
}
// Suivi du vol : trace, spirale en cours, thermiques enroulés comparés aux thermiques prévus. Les prévisions, elles, ne sont pas modifiées (choix de Jean)
const suivi = Vol.analyseur(); let spire = null; try { localStorage.removeItem('trouves'); } catch { }
const enVol = { t: 0 }; // si le téléphone ferme la page en arrière-plan, on revient directement en vol
function apprendre(p) {
  const c = p.coords; if (c.accuracy > 100) return; const br = baro?.cale && Date.now() - baro.t < 3000 ? baro.alt : null; if (!REJ) { if (Date.now() - enVol.t > 10000) { enVol.t = Date.now(); try { localStorage.setItem('envol', enVol.t); } catch { } } Trace.ajouter([p.timestamp, +c.latitude.toFixed(6), +c.longitude.toFixed(6), c.altitude == null ? null : Math.round(c.altitude * 10) / 10, br == null ? null : Math.round(br)]); }
  if (c.altitude == null && br == null) return; const alt = br ?? c.altitude - (c.mer || /iPhone|iPad/.test(navigator.userAgent) ? 0 : GEOIDE), o = suivi.ajouter({ t: p.timestamp / 1000, la: c.latitude, lo: c.longitude, alt }); spire = o.spirale ? { ...o.spirale, recu: tempsVol() } : null; if (!o.fini || !res) return;
  const m = o.fini; m.source = Vol.source(m, (a, b) => { const [x, z] = versXZ(a, b); return T.alt(x, z); }); const [x, z] = versXZ(...m.source); let b = null, e = 800; for (const t of res.th) { const [u, w] = Modele.position(t, m.alt), [xn, zn] = versXZ(m.la, m.lo), d = Math.min(Math.hypot(t.x - x, t.z - z), Math.hypot(u - xn, w - zn)); if (d < e) { e = d; b = t; } }
  m.prevu = b?.modele || 0; m.annonce = !!b && e < 500;
  (REJ ? q => REJ.th.push(q) : Trace.thermique)({ t: m.t0, duree: Math.round(m.t1 - m.t0), gain: Math.round(m.gain), vario: +m.vario.toFixed(2), prevu: +m.prevu.toFixed(2), annonce: m.annonce });
}
// Trace du vol, écrite par paquets dans le téléphone : une coupure ne fait perdre que quelques secondes
const Trace = (() => {
  let pts = [], th = [], id = null, ecrit = 0, db = null; const ouvrir = () => db ||= new Promise((ok, non) => { const q = indexedDB.open('vols', 1); q.onupgradeneeded = () => q.result.createObjectStore('p', { autoIncrement: true }).createIndex('vol', 'vol'); q.onsuccess = () => ok(q.result); q.onerror = () => { db = null; non(q.error); }; });
  const fin = t => new Promise((ok, non) => { t.oncomplete = ok; t.onerror = t.onabort = () => non(t.error); });
  const ecrire = async () => { if (!pts.length && !th.length) return; const o = { vol: id, pts, th }; pts = []; th = []; ecrit = Date.now(); try { const t = (await ouvrir()).transaction('p', 'readwrite'); t.objectStore('p').add(o); await fin(t); } catch (e) { console.warn(e); pts = o.pts.concat(pts); th = o.th.concat(th); } };
  addEventListener('visibilitychange', () => { if (document.hidden) ecrire(); }); addEventListener('pagehide', ecrire);
  return { ecrire, get id() { return id; },
    ajouter(p) { if (!id) { let v = null; try { v = JSON.parse(localStorage.getItem('vol')); } catch { } id = v && Date.now() - v[1] < 9e5 ? v[0] : Date.now(); } pts.push(p); if (Date.now() - ecrit > 10000) { ecrit = Date.now(); try { localStorage.setItem('vol', JSON.stringify([id, Date.now()])); } catch { } ecrire(); } },
    thermique(m) { th.push(m); },
    async garder(o) { const t = (await ouvrir()).transaction('p', 'readwrite'); t.objectStore('p').add({ pts: [], th: [], ...o }); await fin(t); },
    async vols() { await ecrire(); const q = (await ouvrir()).transaction('p').objectStore('p').getAll(); const L = await new Promise((ok, non) => { q.onsuccess = () => ok(q.result); q.onerror = () => non(q.error); }), V = new Map(); for (const o of L) { const v = V.get(o.vol) || { id: o.vol, pts: [], th: [] }; v.pts = v.pts.concat(o.pts); v.th.push(...o.th); for (const k of ['meteo', 'nom', 'mer']) if (o[k] !== undefined) v[k] = o[k]; V.set(o.vol, v); } return [...V.values()].sort((a, b) => b.id - a.id); },
    async effacer(v) { const t = (await ouvrir()).transaction('p', 'readwrite'), q = t.objectStore('p').index('vol').openCursor(IDBKeyRange.only(v)); q.onsuccess = () => { if (q.result) { q.result.delete(); q.result.continue(); } }; await fin(t); } };
})();
async function mesVols() {
  $('vols').hidden = false; $('vp').textContent = ''; let L = []; try { L = await Trace.vols(); } catch (e) { console.warn(e); $('vp').textContent = 'Les vols n’ont pas pu être lus sur ce téléphone.'; }
  const dt = (t, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, ...o }).format(new Date(t)), lignes = [];
  for (const v of L) { v.pts.sort((a, b) => a[0] - b[0]); v.th = Vol.regrouper(v.th); const P = Vol.envol(v.pts), li = document.createElement('li'), t = document.createElement('div'), b = document.createElement('button'), x = document.createElement('button'); if (!P && v.id === Trace.id && gps !== null) continue; const B = Vol.bilan(P || v.pts), m = Math.round(B.duree / 60), n = v.th.length, a = v.th.filter(q => q.annonce).length, N = v.th.filter(q => q.prevu > 0), moy = k => N.reduce((s, q) => s + q[k], 0) / N.length;
    t.innerHTML = '<b></b><span></span><span></span>'; t.children[0].textContent = `${dt(B.debut, { day: 'numeric', month: 'long', ...(new Date(B.debut).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })}, ${dt(B.debut, { hour: 'numeric', minute: '2-digit' })}`;
    t.children[1].textContent = P ? `${v.nom ? 'Fichier importé. ' : ''}${m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min'}, ${nf(B.distance / 1000)} km, ${B.haut > -1e6 ? `${nf(B.haut - (v.nom ? v.mer === false ? GEOIDE : 0 : iOS ? 0 : GEOIDE))} m au plus haut` : 'sans altitude'}` : 'Pas de décollage détecté';
    t.children[2].textContent = !P || v.nom ? '' : n ? `${n} thermique${n > 1 ? 's' : ''}, dont ${a} annoncé${a > 1 ? 's' : ''} à moins de 500 m.${N.length ? ` Force trouvée ${nf(moy('vario'), 1)} m/s, prévue ${nf(moy('prevu'), 1)}.` : ''}` : 'Aucun thermique enroulé.';
    b.textContent = 'Fichier IGC'; b.onclick = () => { const u = URL.createObjectURL(new Blob([Vol.igc(P || v.pts, iOS)], { type: 'application/octet-stream' })), l = document.createElement('a'); l.href = u; l.download = new Date(B.debut).toISOString().slice(0, 16).replace('T', '-').replace(':', 'h') + '-thermaps.igc'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
    x.textContent = 'Effacer'; x.disabled = v.id === Trace.id && gps !== null; x.onclick = async () => { if (x.textContent === 'Effacer') { x.textContent = 'Confirmer'; setTimeout(() => x.textContent = 'Effacer', 4000); return; } await Trace.effacer(v.id); mesVols(); }; const r = document.createElement('button'); r.textContent = 'Rejouer'; r.className = 'rj'; r.disabled = gps !== null; r.onclick = () => rejouer(v, r); b.hidden = !!v.nom; li.append(t, r, b, x); lignes.push(li); }
  $('vl').replaceChildren(...lignes); if (!lignes.length && !$('vp').textContent) $('vp').textContent = 'Aucun vol pour l’instant.';
}
async function importer(F) {
  let ok = 0, non = 0; for (const f of F) { try { if (f.size > 3e7) throw new Error('trop gros'); const r = Vol.lire(await f.text()); if (!r) throw new Error('illisible'); const id = r.pts[0][0]; if ((await Trace.vols()).some(v => v.id === id && v.nom)) await Trace.effacer(id); await Trace.garder({ vol: id, pts: r.pts, nom: f.name, mer: r.mer }); ok++; } catch (e) { console.warn(e); non++; } }
  await mesVols(); $('vp').textContent = non ? (F.length > 1 ? `${non} fichier${non > 1 ? 's' : ''} sur ${F.length} n’${non > 1 ? 'ont' : 'a'} pas pu être lu${non > 1 ? 's' : ''}.` : 'Ce fichier n’est pas un vol IGC lisible.') : '';
}
// Altitudes au-dessus de la mer. Si le fichier ne dit pas sur quoi il se cale, l'attente au décollage, posée sur le relief, tranche
function altitudes(v) {
  const A = v.pts, p0 = A[0], im = A.filter(p => p[0] - p0[0] <= 10000), sol = im.length > 1 && im.every(p => Vol.dist(p, p0) < 15) ? T.alt(...versXZ(p0[1], p0[2])) + 2 : null;
  if (!v.nom) return p => p[4] ?? (p[3] == null ? null : p[3] - (iOS ? 0 : GEOIDE)); const g = A.some(p => p[3] != null), e = sol === null ? 0 : (g ? p0[3] : p0[4]) - sol;
  if (!g) return p => p[4] == null ? null : p[4] - (Math.abs(e) < 400 ? e : 0); const c = v.mer === false || (v.mer === null && e > 28 && e < 75) ? GEOIDE : 0; return p => p[3] == null ? null : p[3] - c;
}
// Météo du jour du vol : neuf points autour de chaque portion du parcours, gardés avec le vol pour le rejouer sans réseau
async function meteoVol(v, P) {
  if (v.meteo) return v.meteo; const j = fmtC.format(new Date(P[0][0])), C = [], age = (Date.now() - P[0][0]) / 864e5, duJour = h => fmtC.format(new Date(h.t)) === j; for (const p of P) if (C.length < 6 && !C.some(c => Vol.dist([0, ...c], p) < 18000)) C.push([p[1], p[2]]);
  let raison = 'reseau'; if (enDirect && j < '2024-01-02') raison = 'archive'; else if (enDirect) { const H = ['historical-forecast-api.open-meteo.com', 'api.open-meteo.com']; if (age < 3) H.reverse(); else if (age > 88) H.pop();
    for (const h of H) try { const centres = []; for (const [la, lo] of C) { const L = PTS({ lat: la, lon: lo }); await quota(L.length * 6.5); const r = await fetch(urlPoints(L, j).replace('api.open-meteo.com', h)); if (!r.ok) { if (r.status === 429) raison = 'quota'; throw new Error('météo ' + r.status); } const q = await r.json(), A = q.filter(x => isFinite(x.elevation)), m = convertir(A, null, new Date().toISOString(), A.map(x => x.elevation / 1000), L.map((_, i) => [.15, .35, .15, .35, 1, .35, .15, .35, .15][i]).filter((_, i) => isFinite(q[i].elevation))); if (m.heures.filter(duJour).length < 6) { raison = 'archive'; throw new Error('jour absent'); } centres.push({ la, lo, heures: m.heures }); }
      const m = { jour: j, centres }; await Trace.garder({ vol: v.id, meteo: m }).catch(e => console.warn(e)); return m; } catch (e) { console.warn(e); } }
  const L = []; if (REG) for (const [la, lo] of C) { const h = REG.grille[grilleProche(la, lo, REG.grille)]; L.push({ la, lo, heures: h.filter(duJour) }); } if (!L.length || L.some(c => c.heures.length < 6)) { L.length = 0; for (const g of gardees()) if (Vol.dist([0, g.lat, g.lon], P[0]) < 40000) L.push({ la: g.lat, lo: g.lon, heures: g.m.heures.filter(duJour) }); }
  const ok = L.filter(c => c.heures.length > 5); return ok.length ? { jour: j, centres: ok } : { jour: j, centres: [], raison };
}
const meteoRejeu = (la, lo) => { let b = null, m = 1e9; for (const c of REJ.meteo.centres) { const d = Vol.dist([0, c.la, c.lo], [0, la, lo]); if (d < m) { m = d; b = c; } } return { run: new Date(REJ.pts[0][0]).toISOString(), rejeu: true, direct: true, heures: b ? b.heures : [] }; };
async function rejouer(v, b) {
  if (gps !== null || REJ || rejouer.occupe) return; const P = Vol.envol(v.pts) || v.pts, [, la, lo] = P[0]; if (!Object.keys(MASSIFS).some(m => dansMassif(m, la, lo))) { $('vp').textContent = 'Ce vol est en dehors des cartes de Thermaps.'; return; }
  rejouer.occupe = true; const V = T, h = $('heure').value; $('vp').textContent = ''; if (b) b.textContent = 'Météo…';
  try {
    const meteo = await meteoVol(v, P); if (gps !== null) return; $('vols').hidden = true; REJ = { t: P[0][0], i: 0, pts: P.map(p => [p[0], p[1], p[2], 0]), v: 1, pause: true, th: [], calc: P[0][0], meteo, heure: h }; gps = 'rejeu'; suivi.vider(); spire = null; dernier = null;
    await charger('rejeu', la, lo, null, nomLieu(la, lo)); const f = altitudes(v); REJ.pts = Vol.densifier(P.map(p => [p[0], p[1], p[2], f(p)]).filter(p => p[3] != null)); if (!REJ.pts.length) REJ.pts = P.map(p => [p[0], p[1], p[2], null]); REJ.fin = REJ.pts[REJ.pts.length - 1][0]; maintenant(); mode('vol'); boutons(); $('filR').max = REJ.fin - REJ.pts[0][0]; allurer(1); if (!S.jour) bref({ quota: 'Quota météo atteint', archive: 'Pas de météo archivée pour ce jour', reseau: 'Météo de ce jour pas reçue' }[meteo.raison || 'archive']); navigator.wakeLock?.request('screen').then(w => verrou = w).catch(() => { });
  } catch (e) { console.warn(e); if (gps === 'rejeu') { REJ = null; gps = null; METEO = { [S.zone]: meteoDe(V.lat, V.lon) }; boutons(); mode('carte'); await charger(`p${V.lat.toFixed(3)},${V.lon.toFixed(3)}`, V.lat, V.lon, null, V.nom).catch(echec); } $('vols').hidden = false; $('vp').textContent = 'Le vol n’a pas pu s’ouvrir : la carte de cette région n’est pas disponible sans réseau.'; } finally { rejouer.occupe = false; if (b) b.textContent = 'Rejouer'; }
}
const heureVol = t => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(t));
function allurer(v) { if (!REJ) return; if (v) { REJ.v = v; REJ.pause = false; } for (const b of document.querySelectorAll('#cmd [data-v]')) b.setAttribute('aria-pressed', +b.dataset.v === REJ.v); $('pause').textContent = REJ.fini ? 'Revoir' : REJ.pause ? 'Lire' : 'Pause'; }
function avancer(ms) {
  const r = REJ; if (!r.glisse) $('filR').value = r.t - r.pts[0][0]; const s = heureVol(r.glisse ? r.pts[0][0] + +$('filR').value : r.t); if ($('filT').textContent !== s) $('filT').textContent = s;
  if (r.pause || r.occupe || chargement) return; r.t = Math.min(r.fin, r.t + ms * r.v); r.occupe = true;
  (async () => {
    for (let p; REJ === r && !r.saut && (p = r.pts[r.i]) && p[0] <= r.t;) { r.i++; await surFix({ timestamp: p[0], coords: { latitude: p[1], longitude: p[2], altitude: p[3], accuracy: 5, speed: null, heading: null, mer: true } }); }
    if (REJ !== r) return; if (Math.abs(r.t - r.calc) > 3e5) { r.calc = r.t; maintenant(); } if (r.i >= r.pts.length && !r.saut) { r.fini = r.pause = true; allurer(); const G = Vol.regrouper(r.th), n = G.length, a = G.filter(q => q.annonce).length; info(n ? `Fin du vol. ${n} thermique${n > 1 ? 's' : ''} enroulé${n > 1 ? 's' : ''}, dont ${a} annoncé${a > 1 ? 's' : ''} à moins de 500 m.` : 'Fin du vol.'); }
  })().catch(echec).finally(() => { r.occupe = false; if (r.saut) sauter(r.saut); });
}
function sauter(t) { const r = REJ; if (!r) return; if (r.occupe) { r.saut = t; return; } r.saut = 0; t = clamp(t, r.pts[0][0], r.fin - 1000); if (t < r.t) { r.th = r.th.filter(q => q.t * 1000 < t); } r.t = t; r.calc = t; r.fini = false; r.i = r.pts.findIndex(p => p[0] >= t); suivi.vider(); spire = null; dernier = null; P.reel = false; info(''); const un = r.pts[r.i]; r.t = Math.max(t, un[0]); maintenant(); const p = r.pause; r.pause = false; avancer(0); r.pause = p; allurer(); }
$('pause').onclick = () => { if (!REJ) return; if (REJ.fini) { REJ.pause = false; sauter(REJ.pts[0][0]); return; } REJ.pause = !REJ.pause; allurer(); }; for (const b of document.querySelectorAll('#cmd [data-v]')) b.onclick = () => { if (!REJ?.fini) allurer(+b.dataset.v); };
$('filR').oninput = () => { if (REJ) REJ.glisse = true; }; $('filR').onchange = () => { if (REJ) { REJ.glisse = false; sauter(REJ.pts[0][0] + +$('filR').value); } };
$('igc').onchange = () => { const F = [...$('igc').files]; $('igc').value = ''; if (F.length) importer(F); }; $('ouvrirI').onclick = () => $('igc').click();
// Capteurs de l'appli Android : baromètre 5 fois par seconde, GPS une fois par seconde
let baro = null, horsZone = false, essaiRate = 0; const natif = window.Capteurs || null;
window.__baro = (alt, vs, cale) => { baro = { alt, vs, cale, t: Date.now() }; if (P?.reel) { P.vs = vs; if (cale && P.cible) P.cible.alt = alt; } $('cap').textContent = `Baromètre : ${cale ? nf(alt) + ' m, ' : ''}${vs >= 0 ? '+' : '−'}${nf(Math.abs(vs), 1)} m/s`; $('cap').hidden = gps === null || (P?.reel && !horsZone); };
window.__gps = p => { if (gps !== null) surFix(p).catch(echec); };
window.__refus = c => { info({ refus: 'Position refusée. Autorisez la position précise dans les réglages de l’appli.', eteint: 'Le GPS du téléphone est éteint. Activez la localisation.', absent: 'Ce téléphone n’a pas de GPS.' }[c]); if (c !== 'eteint') { arretGps(); } };
window.__retour = () => { if (!$('vols').hidden) { $('vols').hidden = true; return true; } if (!$('regions').hidden) { $('regions').hidden = true; return true; } if (!$('chaine').hidden) { $('chaine').hidden = true; return true; } if (!$('ema').hidden) { fermerE(); return true; } if (S.mode === 'vol') { mode('carte'); return true; } return false; };
function arretGps() { const rj = REJ; if (!rj) { enVol.t = 0; try { localStorage.removeItem('envol'); } catch { } } if (rj) { REJ = null; } else if (natif) natif.arreter(); else if (gps !== null) navigator.geolocation.clearWatch(gps); baro = null; horsZone = false; $('cap').hidden = true; alerter.texte = ''; gps = null; dernier = null; spire = null; suivi.vider(); Trace.ecrire(); $('appris').hidden = true; P.reel = false; $('gps').setAttribute('aria-pressed', false); verrou?.release?.().catch(() => { }); verrou = null; boutons(); if (rj && T) { info(''); METEO = { [S.zone]: meteoDe(T.lat, T.lon) }; const a = fmtC.format(new Date()); S.jour = joursDispo().find(x => x >= a) || null; $('mois').value = new Date().getMonth(); $('heure').value = rj.heure; P = null; oublierChoix(); chips(); recalc(); actualiser(S.zone); } }
$('gps').onclick = () => {
  if (gps !== null) { arretGps(); info('Simulation'); return; }
  if (natif) { gps = 'natif'; info(natif.baro() ? 'Recherche de la position…' : 'Pas de baromètre sur ce téléphone, vario calculé par GPS. Recherche de la position…'); $('gps').setAttribute('aria-pressed', true); natif.demarrer(); maintenant(); boutons(); return; }
  if (!navigator.geolocation) return info('Ce navigateur ne donne pas la position.');
  info('Recherche de la position…'); $('gps').setAttribute('aria-pressed', true);
  gps = navigator.geolocation.watchPosition(p => surFix(p).catch(echec), e => { const perdu = e.code !== 1 && P.reel; if (perdu) return; if (e.code === 1) { arretGps(); info('Position refusée. Dans cette page hébergée par Claude, le GPS est bloqué : la vue reste en simulation. Il fonctionnera dans l’appli installée.'); } else info('Pas encore de position GPS.'); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
  navigator.wakeLock?.request('screen').then(v => verrou = v).catch(() => { }); maintenant(); boutons();
};
function maintenant() { const n = new Date(horloge()), j = fmtC.format(n), h = heureLoc(n); if (joursDispo().includes(j)) S.jour = j; else { S.jour = null; $('mois').value = n.getMonth(); } $('heure').value = clamp(h, 8, 20); chips(); recalc(); }
setInterval(() => { if (gps !== null && !REJ) { maintenant(); actualiser(S.zone); } autoPrev(); }, 3e5);
const boutons = () => { document.body.classList.toggle('gps', gps !== null && !REJ); for (const b of ['g', 'd', 'vit']) $(b).hidden = gps !== null; $('gps').hidden = !heberge || !!REJ; $('fil').hidden = $('pause').hidden = !REJ; for (const b of document.querySelectorAll('#cmd [data-v]')) b.hidden = !REJ; };
const heberge = window.top === window, web = !natif && heberge && isSecureContext && !!navigator.serviceWorker && !/claude/.test(location.hostname); $('gps').hidden = !heberge; // GPS bloqué dans une page intégrée
const info = t => { $('info').textContent = t; $('info').hidden = !t; };

/* ---------- interface ---------- */
let CENTRES = {}, NOMS = null, KK7 = [], CLIMAT = {}, GRILLE = {}, IX = null, MA = null, chargement = false; const tuiles = new Map();
// Relief interne : toute la chaîne en tuiles ; on découpe une fenêtre de 24 km autour du point voulu
// Avec un réseau trop faible, on renonce au bout de 15 s au lieu d'attendre sans fin
async function chercherFichier(u) { const a = new AbortController(), h = setTimeout(() => a.abort(), 15000); try { return await fetch(u, { signal: a.signal }); } finally { clearTimeout(h); } }
async function lireGz(u) { const r = await chercherFichier(u); if (!r.ok) throw new Error(u + ' ' + r.status); const b = await r.arrayBuffer(), o = new Uint8Array(b, 0, 2); return o[0] === 31 && o[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(b); }
const borner = (la, lo, X = IX) => { const m = 162, IX = X; return [clamp(la, IX.lat1 - (IX.ny * IX.s - m) * IX.dla, IX.lat1 - m * IX.dla), clamp(lo, IX.lon0 + m * IX.dlo, IX.lon0 + (IX.nx * IX.s - m) * IX.dlo)]; };
async function octets(y, x, L = 'b') {
  const B = L !== 'b' ? 4 : IX.bloc, D = MASSIFS[MA].dos; if (!B) return (await lireGz(`${D}/${y}_${x}.gz`)).arrayBuffer();
  if (IX.blocs && !IX.blocs.includes(`${y / B | 0}_${x / B | 0}`)) return null; const u = `${D}/${L}${y / B | 0}_${x / B | 0}.bin`; let p = tuiles.get(u); tuiles.delete(u); if (!p) { p = chercherFichier(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); }); p.catch(() => tuiles.delete(u)); } tuiles.set(u, p);
  const b = await p, l = new Uint32Array(b, 0, B * B), i = y % B * B + x % B; let d = 4 * B * B; for (let j = 0; j < i; j++) d += l[j]; if (!l[i]) return null; if (L === 'p') return new Uint8Array(b, d, l[i]); return new Response(new Blob([new Uint8Array(b, d, l[i])]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
// Ouvre les données d'un massif ; celles des massifs déjà ouverts restent en mémoire
let LIGNES = [];
async function ouvrirMassif(m) {
  if (MA === m) return; const M = MASSIFS[m], D = M.dos; M.d = M.d || await Promise.all([lireJson(D + '/index.json'), lireJson(D + '/kk7.json'), lireGz(D + '/climat.gz').then(r => r.json()), lireGz(D + '/meteo.gz').then(r => r.json()), lireGz(D + '/noms.gz').then(r => r.json()).catch(() => ({ s: [], c: [], v: [] })), lireGz(D + '/lignes.gz').then(r => r.json()).catch(() => [])]); [IX, KK7, CLIMAT, GRILLE, NOMS, LIGNES] = M.d; MA = m; REG = await lirePrev(m); if (INV) resumer().then(autoPrev);
  $('cimg').src = D + '/carte.jpg'; $('cpts').innerHTML = DECOS.filter(d => dansMassif(m, d[0], d[1])).map(d => { const [x, y] = versXY(d[0], d[1]); return `<i style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%"></i>`; }).join(''); $('cc').classList.toggle('haut', IX.ny > IX.nx); for (const b of $('cm').children) b.setAttribute('aria-pressed', b.value === m);
  $('cle').textContent = KK7.length ? 'Colonne nette : point connu des pilotes, pâle : calcul seul. Rond blanc : décollage. Doré : versants qui chauffent.' : `${M.nom} : calcul seul pour l’instant, sans points connus des pilotes, donc moins fiable. Rond blanc : décollage. Doré : versants qui chauffent.`;
}
// Distance au bord de la carte d'un massif, en km ; on ouvre celui où l'on est le plus à l'intérieur
const auBord = (m, la, lo) => { const e = MASSIFS[m].e, k = 111.32 * Math.cos(la * R); return Math.min((la - e[0]) * 111.13, (e[1] - la) * 111.13, (lo - e[2]) * k, (e[3] - lo) * k); };
const dansMassif = (m, la, lo) => auBord(m, la, lo) > 3;
const massifPour = (z, la, lo) => { const z0 = Object.keys(MASSIFS).find(m => MASSIFS[m].zones.includes(z)); if (z0) return z0; if (MA && auBord(MA, la, lo) > 13) return MA; const m = Object.keys(MASSIFS).reduce((a, b) => auBord(b, la, lo) > auBord(a, la, lo) ? b : a); return auBord(m, la, lo) > 0 ? m : MA; };
function tuile(y, x) { const k = MA + y + '_' + x; let p = tuiles.get(k); tuiles.delete(k); if (!p) { p = octets(y, x).then(b => { if (!b) return { h: new Uint16Array(IX.s ** 2), lc: new Uint8Array(IX.s ** 2).fill(80) }; const o = new Uint8Array(b), s = IX.s, N = s * s, h = new Uint16Array(N); for (let a = 0; a < s; a++) { let v = 0; for (let i = a * s; i < a * s + s; i++) h[i] = v += o[i] | o[N + i] << 8, v &= 65535; } return { h, lc: o.subarray(2 * N) }; }); p.catch(() => tuiles.delete(k)); } tuiles.set(k, p); if (tuiles.size > 60) tuiles.delete(tuiles.keys().next().value); return p; }
// Tuile affichée, deux fois plus fine : relief de 75 m interpolé, plus un écart par pas de 2 m (outils/detail.py) et le sol. Sans ce fichier, on garde le relief de 75 m
function tuileFine(y, x) {
  const k = 'f' + MA + y + '_' + x; let p = tuiles.get(k); tuiles.delete(k); if (!p) { p = Promise.all([tuile(y, x), octets(y, x, 'd').catch(e => { console.warn(e); return false; })]).then(([t, b]) => {
    const s = IX.s, N = 2 * s, h = new Float32Array(N * N), lc = new Uint8Array(N * N), d = b && new Int8Array(b), l = b && new Uint8Array(b, N * N);
    for (let r = 0, q = 0; r < N; r++) { const v = clamp((r + .5) / 2 - .5, 0, s - 1), j = Math.min(v | 0, s - 2), g = v - j; for (let c = 0; c < N; c++, q++) { const u = clamp((c + .5) / 2 - .5, 0, s - 1), i = Math.min(u | 0, s - 2), f = u - i, a = j * s + i; h[q] = (t.h[a] * (1 - f) + t.h[a + 1] * f) * (1 - g) + (t.h[a + s] * (1 - f) + t.h[a + s + 1] * f) * g + (d ? d[q] * 2 : 0); lc[q] = d ? l[q] * 10 : t.lc[(r >> 1) * s + (c >> 1)]; } }
    if (b === false) tuiles.delete(k); return { h, lc }; }); p.catch(() => tuiles.delete(k)); }
  tuiles.set(k, p); return p;
}
// Photo satellite Sentinel-2 (25 m) de la fenêtre ; sans elle, le sol garde ses couleurs calculées
function tuilePhoto(y, x) { const k = 'p' + MA + y + '_' + x; let p = tuiles.get(k); tuiles.delete(k); if (!p) { p = octets(y, x, 'p').then(b => b && createImageBitmap(new Blob([b], { type: 'image/webp' }))); p.catch(() => tuiles.delete(k)); } tuiles.set(k, p); return p; }
async function photographier(r0, c0, n, s) {
  const c = document.createElement('canvas'), J = [], e = 3; c.width = c.height = n * e; const g = c.getContext('2d'); let nb = 0; g.fillStyle = '#16303f'; g.fillRect(0, 0, n * e, n * e);
  for (let y = Math.floor(r0 / s); y <= Math.floor((r0 + n - 1) / s); y++) for (let x = Math.floor(c0 / s); x <= Math.floor((c0 + n - 1) / s); x++) J.push(tuilePhoto(y, x).then(i => { if (i) { g.drawImage(i, (x * s - c0) * e, (y * s - r0) * e, s * e, s * e); nb++; } }));
  try { await Promise.all(J); } catch (e) { console.warn(e); return null; } return nb ? c : null;
}
// Point de grille le plus proche parmi ceux du massif
let REG = null, PREV = null, prevEchec = 0, prevQuota = false; const grilleProche = (la, lo, GR = GRILLE.grille) => { const k = `${(Math.round(la * 4) / 4).toFixed(2)},${(Math.round(lo * 4) / 4).toFixed(2)}`; if (GR[k]) return k; let b = null, m = 1e9; for (const q in GR) { const [a, o] = q.split(',').map(Number), d = Math.hypot(a - la, (o - lo) * .7); if (d < m) { m = d; b = q; } } return b; };
// Prévision de départ d'un endroit : celle enregistrée pour toute la région si elle court encore, sinon celle livrée avec les cartes
const valable = p => !!p && Object.values(p.grille).some(h => Date.parse(h[h.length - 1].t) > Date.now() - 36e5);
const meteoDe = (la, lo) => REJ ? meteoRejeu(la, lo) : valable(REG) ? { run: REG.run, direct: true, region: true, heures: REG.grille[grilleProche(la, lo, REG.grille)] } : { run: GRILLE.run, heures: GRILLE.grille[grilleProche(la, lo)] };
async function fenetre(id, nom, la, lo) {
  [la, lo] = borner(la, lo); const n = 320, s = IX.s, r0 = Math.round((IX.lat1 - la) / IX.dla) - n / 2, c0 = Math.round((lo - IX.lon0) / IX.dlo) - n / 2, h = new Float32Array(n * n), lc = new Uint8Array(n * n), J = [], N = 2 * n, hf = new Float32Array(N * N), lf = new Uint8Array(N * N);
  for (let y = Math.floor(r0 / s); y <= Math.floor((r0 + n - 1) / s); y++) for (let x = Math.floor(c0 / s); x <= Math.floor((c0 + n - 1) / s); x++) J.push(tuile(y, x).then(t => { for (let r = Math.max(r0, y * s); r < Math.min(r0 + n, y * s + s); r++) for (let c = Math.max(c0, x * s); c < Math.min(c0 + n, x * s + s); c++) { const p = (r - r0) * n + c - c0, q = (r - y * s) * s + c - x * s; h[p] = t.h[q]; lc[p] = t.lc[q]; } }), tuileFine(y, x).then(t => { const S = 2 * s; for (let r = Math.max(2 * r0, y * S); r < Math.min(2 * r0 + N, y * S + S); r++) { const a = Math.max(2 * c0, x * S), b = Math.min(2 * c0 + N, x * S + S), p = (r - 2 * r0) * N + a - 2 * c0, q = (r - y * S) * S + a - x * S; hf.set(t.h.subarray(q, q + b - a), p); lf.set(t.lc.subarray(q, q + b - a), p); } }));
  const ph = photographier(r0, c0, n, s); await Promise.all(J); const lat = IX.lat1 - (r0 + n / 2) * IX.dla, lon = IX.lon0 + (c0 + n / 2) * IX.dlo, F = Modele.terrain({ id, nom, lat, lon, n, cell: 75, h, lc }); F.mx = 75 / IX.dlo; F.mz = 75 / IX.dla; F.clim = CLIMAT[grilleProche(lat, lon)]; F.noms = NOMS; F.lignes = LIGNES; F.hf = hf; F.lf = lf; F.photo = await ph;
  const hm = F.hm = new Float32Array(n * n); for (let k = 0, p = 0; k < n; k++) for (let i = 0; i < n; i++, p++) { const q = 2 * k * N + 2 * i; hm[p] = (hf[q] + hf[q + 1] + hf[q + N] + hf[q + N + 1]) / 4; } // relief affiché ; le calcul des thermiques garde celui sur lequel il est réglé
  F.alt = (x, z) => { const u = clamp(x / 75 + n / 2 - .5, 0, n - 1.001), v = clamp(z / 75 + n / 2 - .5, 0, n - 1.001), i = u | 0, k = v | 0, a = u - i, b = v - k, p = k * n + i; return (hm[p] * (1 - a) + hm[p + 1] * a) * (1 - b) + (hm[p + n] * (1 - a) + hm[p + n + 1] * a) * b; };
  F.kk7 = []; for (const [a, b, p] of KK7) { const [x, z] = versXZ(a, b, F); if (Math.abs(x) < 11700 && Math.abs(z) < 11700) F.kk7.push([Math.round(x), Math.round(z), 0, p]); } return F;
}
// La carte suit le pilote : nouvelle fenêtre centrée sur lui, sans interrompre le vol
// Elle est placée en avant du cap tenu, pour garder les thermiques prévus jusqu'à 15 km devant ; la largeur compte aussi, sur l'angle de vue d'un téléphone
const AVANT = 15000, DEMI = 11600; let capRef = null, capDepuis = 0, placeT = -1e9, placeLL = null;
function libre(x, z, cap) { let m = 1e9; for (const e of [-13, 0, 13]) { const a = (cap + e) * R, s = Math.sin(a), c = -Math.cos(a); m = Math.min(m, Math.abs(s) > 1e-6 ? (Math.sign(s) * DEMI - x) / s : 1e9, Math.abs(c) > 1e-6 ? (Math.sign(c) * DEMI - z) / c : 1e9); } return m; }
function mieuxPlacer(x, z) {
  const t = tempsVol(), cap = tenu && Math.hypot(...tenu) > .9 ? Math.atan2(...tenu) / R : null; if (cap === null) capRef = null; else if (capRef === null || Math.abs(((cap - capRef + 900) % 360) - 180) > 30 || t < capDepuis) { capRef = cap; capDepuis = t; }
  const sur = capRef !== null && t - capDepuis > 6000, bord = Math.max(Math.abs(x), Math.abs(z)) > 9800; if (!bord && !(sur && libre(x, z, cap) < AVANT)) return null;
  const [la, lo] = versLL(x, z), bouge = placeLL ? Vol.dist([0, ...placeLL], [0, la, lo]) : 1e9; if (!bord && Math.abs(t - placeT) < 30000 && bouge < 1000) return null;
  const q = sur ? cap * R : null, [a, b] = borner(...versLL(x + (sur ? Math.sin(q) * 6800 : 0), z - (sur ? Math.cos(q) * 6800 : 0))), [u, v] = versXZ(a, b), x1 = x - u, z1 = z - v; placeT = t; placeLL = [la, lo]; // au bord des cartes, ne recharger que si l'on y gagne vraiment
  return (sur && libre(x1, z1, cap) - libre(x, z, cap) > 1500 && Math.max(Math.abs(x1), Math.abs(z1)) < 9800) || (bord && Math.max(Math.abs(x), Math.abs(z)) - Math.max(Math.abs(x1), Math.abs(z1)) > 1500) ? [a, b] : null;
}
async function recentrer(la, lo) { if (chargement) return; const V = T; chargement = true; try { await charger(`p${la.toFixed(2)},${lo.toFixed(2)}`, la, lo, () => { const dx = (T.lon - V.lon) * T.mx, dz = -(T.lat - V.lat) * T.mz; for (const o of [P, P?.cible, dernier]) if (o) { o.x -= dx; o.z -= dz; } }); } finally { chargement = false; } }
const joursDispo = () => { const c = {}; for (const h of METEO[S.zone].heures) { const j = fmtC.format(new Date(h.t)); c[j] = (c[j] || 0) + 1; } return Object.keys(c).filter(j => c[j] > 5); }; // un jour prévu sur quelques heures seulement n'est pas proposé
const dateCourante = () => { const h = +$('heure').value; if (S.jour) return local(S.jour, h); const m = +$('mois').value, a = Math.floor(m), j = 15 + Math.round((m - a) * 30.4), y = new Date().getFullYear(); return local(new Date(Date.UTC(y, a, j)).toISOString().slice(0, 10), h); };
function chips() {
  $('jours').replaceChildren(...[...joursDispo(), null].map(j => { const b = document.createElement('button'); b.textContent = j ? 'Prévision ' + fmtJ.format(local(j, 12)) : 'Saison type'; b.setAttribute('aria-pressed', S.jour === j); b.onclick = () => { S.jour = j; S.choisi = true; chips(); recalc(); }; return b; })); $('lMois').hidden = !!S.jour;
}
function recalc() {
  if (!T) return; let d = dateCourante(), hors = false; const H = METEO[S.zone].heures;
  if (S.jour) { const L = H.filter(h => fmtC.format(new Date(h.t)) === S.jour).map(h => Date.parse(h.t)), a = Math.min(...L), b = Math.max(...L); hors = +d < a || +d > b; d = new Date(clamp(+d, a, b)); if (hors) $('heure').value = heureLoc(d); }
  const zone = T, jr = S.jour, air = q => jr ? Modele.meteoPrevue(H, +q) : Modele.meteoSaison(zone.clim, q), wx = air(d);
  res = Modele.calculer(T, wx, d); res.aero = Modele.sousLeVent(T, wx); res.brises = Modele.brises(T, res, d); poserAero(); res.plusTard = () => { res.plusTard = null; const q = new Date(+d + 12e5); Modele.apres(zone, res, air(q), q); }; S.sel = null; $('fiche').hidden = true;
  teinter(); poserThermiques();
  const h = heureLoc(d); $('vHeure').textContent = `${Math.floor(h + 1e-6)} h ${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`; $('vMois').textContent = MOIS[Math.floor(+$('mois').value)];
  const best = Math.max(0, ...res.th.map(t => t.vario)), kmh = res.vent.ms * 3.6, bloc = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  $('res').innerHTML = bloc(res.plafond ? nf(Math.round(res.plafond / 50) * 50) + ' m' : 'aucun', 'plafond théorique') + bloc(res.th.length ? '+' + nf(best, 1) + ' m/s' : '0', 'meilleur vario') + bloc(nf(kmh) + ' km/h', res.plafond ? `vent ${cdir(res.vent.de)} au plafond` : `vent ${cdir(res.vent.de)} en altitude`);
  const m = []; if (!res.th.length) m.push(res.soleil.el < .05 ? 'Soleil trop bas, pas de thermique.' : wx.nuages > 80 ? 'Ciel trop couvert et air trop stable pour des thermiques exploitables.' : 'Air trop stable pour des thermiques exploitables.'); if (wx.pluie > .3) m.push('Pluie ou neige prévue.'); if (kmh > 30 || wx.rafales > 9) m.push(`Vent fort${wx.rafales > 9 ? `, rafales à ${nf(wx.rafales * 3.6)} km/h` : ''}.`);
  $('msg').textContent = m.join(' ');
  $('ouvrirE').hidden = !S.jour; if (!$('ema').hidden) S.jour ? emagramme() : fermerE();
  $('src').textContent = S.jour ? `Prévision AROME de Météo-France, ${METEO[S.zone].direct ? 'reçue le' : 'calcul du'} ${new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, dateStyle: 'long', timeStyle: 'short' }).format(new Date(METEO[S.zone].run))}${METEO[S.zone].direct ? '.' : enDirect ? (S.erreurMeteo ? ', embarquée : la mise à jour en direct a échoué.' : ', embarquée, mise à jour en cours.') : ', figée à la mise en ligne.'}` : 'Saison type : médianes ERA5 de 2015 à 2021, sur les journées sans pluie et plus ensoleillées que la moyenne du mois.';
  if (S.mode === 'vol' && !P) placerPilote(); alerter();
}
/* AROME en direct (Open-Meteo), dans l'appli et sur un site hébergé : 9 points par zone, gardés pour le vol hors réseau */
const NIV = [950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500], enDirect = !!natif || /^(?!.*claude).*$/.test(location.hostname) && (location.protocol === 'https:' || location.hostname === 'localhost') && window.top === window;
function convertir(rep, T, maintenant, alts, w = rep.map(() => 1)) {
  const W = w.reduce((a, b) => a + b), z = alts || rep.map((_, i) => { const [x, y] = versXZ(...PTS(T)[i], T); let s = 0, c = 0; for (let a = -1300; a <= 1300; a += 325) for (let b = -1300; b <= 1300; b += 325) { s += T.alt(x + a, y + b); c++; } return s / c / 1000; }), zm = z.reduce((a, b, j) => a + b * w[j], 0) / W, zz = z.reduce((a, b, j) => a + w[j] * (b - zm) ** 2, 0), H = rep[0].hourly, out = [];
  const moy = (k, i) => { let s = 0, c = 0; rep.forEach((r, j) => { const v = r.hourly[k]?.[i]; if (v != null) { s += v * w[j]; c += w[j]; } }); return c ? s / c : null; };
  const droite = (k, i) => { const m = moy(k, i); let s = 0; rep.forEach((r, j) => s += w[j] * (z[j] - zm) * (r.hourly[k][i] - m)); let p = zz > .001 ? s / zz : 0; if (alts && k[0] === 't') p = clamp(p, -9.8, 4); return [m - p * zm, p]; };
  const uv = (v, d, i) => { let u = 0, q = 0, c = 0; rep.forEach((r, j) => { const a = r.hourly[v]?.[i], b = r.hourly[d]?.[i]; if (a != null && b != null) { u -= w[j] * a * Math.sin(b * R); q -= w[j] * a * Math.cos(b * R); c += w[j]; } }); return c ? [u / c, q / c] : [null, null]; };
  H.time.forEach((t, i) => { const h = +t.slice(11, 13); if (h < 6 || h > 19 || rep.some(r => r.hourly.temperature_2m[i] == null || r.hourly.temperature_850hPa[i] == null || r.hourly.relative_humidity_2m[i] == null)) return;
    const [t0, tz] = droite('temperature_2m', i), [rh0, rhz] = droite('relative_humidity_2m', i), [u10, v10] = uv('wind_speed_10m', 'wind_direction_10m', i);
    const p = NIV.map(l => [moy(`geopotential_height_${l}hPa`, i), moy(`temperature_${l}hPa`, i), moy(`relative_humidity_${l}hPa`, i), ...uv(`wind_speed_${l}hPa`, `wind_direction_${l}hPa`, i)]); if (p.some(l => l.some(v => v == null))) return;
    out.push({ t: t + 'Z', t0, tz, rh0, rhz, sw: moy('shortwave_radiation', i), cl: moy('cloud_cover_low', i), cm: moy('cloud_cover_mid', i), ch: moy('cloud_cover_high', i), pr: moy('precipitation', i), g: moy('wind_gusts_10m', i), u10, v10, p }); });
  return { run: maintenant, direct: true, heures: out };
}
const PTS = T => { const L = []; for (const a of [-.075, 0, .075]) for (const b of [-.1, 0, .1]) L.push([T.lat + a, T.lon + b]); return L; };
const urlPoints = (p, jours) => { const v = ['temperature_2m', 'relative_humidity_2m', 'shortwave_radiation', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation', 'wind_gusts_10m', 'wind_speed_10m', 'wind_direction_10m']; for (const l of NIV) for (const k of ['temperature', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction']) v.push(`${k}_${l}hPa`); return `https://api.open-meteo.com/v1/forecast?latitude=${p.map(q => q[0].toFixed(3))}&longitude=${p.map(q => q[1].toFixed(3))}&elevation=${p.map(() => 'nan')}&models=meteofrance_arome_france0025&${jours > 0 ? 'forecast_days=' + jours : `start_date=${jours}&end_date=${jours}`}&timezone=GMT&wind_speed_unit=ms&hourly=${v}`; };
const urlMeteo = T => urlPoints(PTS(T), 3);
// Prévisions reçues, gardées dans le téléphone ; on reprend la plus proche quand il n'y a pas de réseau
const gardees = () => { try { return JSON.parse(localStorage.getItem('arome')) || []; } catch { return []; } };
const proche = (F, km) => { let b = null; for (const g of gardees()) { const d = Math.hypot((g.lon - F.lon) * 81.5, (g.lat - F.lat) * 111); if (d < km && Date.parse(g.m.heures[g.m.heures.length - 1].t) > Date.now() - 36e5 && (!b || d + (Date.now() - Date.parse(g.m.run)) / 36e5 * 3 < b[0])) b = [d + (Date.now() - Date.parse(g.m.run)) / 36e5 * 3, g, d]; } return b; };
function poser(z, m) { if (!METEO[z] || REJ) return; if (METEO[z].direct && Date.parse(m.run) <= Date.parse(METEO[z].run)) return; METEO[z] = m; if (S.zone !== z) return; const j = joursDispo(), a = fmtC.format(new Date()); if (gps !== null) return maintenant(); if (S.jour && !j.includes(S.jour)) S.jour = null; if (!S.jour && !S.choisi) S.jour = j.find(x => x >= a) || null; chips(); recalc(); }
async function actualiser(z) {
  if (!enDirect || REJ) return; const T0 = T, pr = proche(T0, 40), c = pr?.[1].m;
  if (gps !== null && METEO[z].region && Date.now() - Date.parse(METEO[z].run) < 144e5) return; // en vol, la prévision de la région suffit et ménage le quota
  if (c?.heures?.length && (pr[2] < 15 || !METEO[z].region)) poser(z, c); if (c && pr[2] < 15 && Date.now() - Date.parse(c.run) < 36e5) return;
  try { const r = await fetch(urlMeteo(T0)); if (!r.ok) throw new Error('météo ' + r.status); const j = await r.json(), m = convertir(Array.isArray(j) ? j : [j], T0, new Date().toISOString()); if (!m.heures.length) throw new Error('prévision vide'); let L = [{ lat: T0.lat, lon: T0.lon, m }, ...gardees().filter(g => Math.hypot((g.lon - T0.lon) * 81.5, (g.lat - T0.lat) * 111) > 5)].slice(0, 20); while (L.length) try { localStorage.setItem('arome', JSON.stringify(L)); break; } catch { L = L.slice(0, L.length >> 1); } poser(z, m); S.erreurMeteo = null; } catch (e) { S.erreurMeteo = String(e); console.warn(e); if (S.zone === z) recalc(); }
}
// Prévision du jour et du lendemain pour toute une région, gardée avec les cartes. Open-Meteo compte 6,5 appels par point et en accepte 600 par minute : on reste sous 540
const clePrev = m => adresse('prevision/' + m + '.json'), lirePrev = async m => { if (!web) return null; try { const r = await (await caches.open('cartes')).match(clePrev(m)); return r ? await r.json() : null; } catch { return null; } };
let filePrev = Promise.resolve(); const appels = []; async function quota(n) { for (; ;) { const t = Date.now(); while (appels.length && t - appels[0][0] > 61000) appels.shift(); if (appels.reduce((a, b) => a + b[1], 0) + n <= 540) { appels.push([t, n]); return; } await new Promise(f => setTimeout(f, 1000)); } }
const dates = () => JSON.parse(localStorage.getItem('previsions') || '{}');
async function enregistrerPrev(m) {
  if (PREV || !web || !enDirect) return; PREV = { m, f: 0 }; const vue = () => { resumer(); if (!$('regions').hidden) listeRegions(); }; vue();
  try {
    let N = Object.keys((m === MA ? GRILLE : await lireGz(MASSIFS[m].dos + '/meteo.gz').then(r => r.json())).grille).map(k => k.split(',').map(Number)), pas = .25; if (N.length > 150) N = N.filter(([a, b]) => Math.abs(Math.round(a * 4) + Math.round(b * 4)) % 2 === 0);
    const run = new Date().toISOString(), brut = new Map(), cle = (a, b) => `${a.toFixed(2)},${b.toFixed(2)}`;
    for (let i = 0; i < N.length; i += 10) { const L = N.slice(i, i + 10); let r; for (let e = 0; ; e++) { await quota(L.length * 6.5); try { r = await fetch(urlPoints(L, 2)); } catch (x) { if (e > 1) throw x; await new Promise(f => setTimeout(f, 3000)); continue; } if (r.ok) break; if (r.status === 429 && /Daily|Hourly/.test(await r.text())) { PREV.quota = true; throw new Error('quota météo'); } if (e > 1) throw new Error('météo ' + r.status); await new Promise(f => setTimeout(f, r.status === 429 ? 61000 : 3000)); }
      const j = await r.json(), A = Array.isArray(j) ? j : [j]; L.forEach((q, k) => brut.set(cle(...q), A[k])); PREV.f = (i + L.length) / N.length; vue(); }
    const grille = {}, net = (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v;
    for (const [a, b] of N) { const V = [], w = []; for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) { const q = brut.get(cle(a + i * pas, b + k * pas)); if (q && isFinite(q.elevation)) { V.push(q); w.push([1, .35, .15][Math.abs(i) + Math.abs(k)]); } } if (!brut.get(cle(a, b))) continue; const h = V.length ? convertir(V, null, run, V.map(q => q.elevation / 1000), w).heures : []; if (h.length) grille[cle(a, b)] = h; }
    if (Object.keys(grille).length < N.length / 2) throw new Error('prévision incomplète');
    const p = { run, grille }, fin = Math.max(...Object.values(grille).map(h => Date.parse(h[h.length - 1].t))); await (await caches.open('cartes')).put(clePrev(m), new Response(JSON.stringify(p, net), { headers: { 'Content-Type': 'application/json' } })); prevEchec = 0; localStorage.setItem('previsions', JSON.stringify({ ...dates(), [m]: [run, fin] }));
    if (m === MA) { REG = p; if (T && METEO[S.zone]) poser(S.zone, meteoDe(T.lat, T.lon)); }
  } catch (e) { console.warn(e); prevEchec = Date.now(); prevQuota = !!PREV.quota; } finally { PREV = null; vue(); }
}
// Région enregistrée : sa prévision se renouvelle toute seule toutes les quatre heures, dès qu'il y a du réseau
async function autoPrev() { if (!INV || !enDirect || PREV || enCours || navigator.onLine === false || Date.now() - prevEchec < 6e5 || (valable(REG) && Date.now() - Date.parse(REG.run) < 144e5)) return; if ((await etatRegion(MA)).complet) enregistrerPrev(MA); }
addEventListener('online', () => { prevEchec = 0; autoPrev(); });
const quand = t => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(t));
// En vol : dire clairement quand les thermiques affichés ne sont pas ceux du jour
function alerter() { const a = Math.round((Date.now() - Date.parse(METEO[S.zone].run)) / 36e5), t = REJ ? S.jour ? '' : { quota: 'Quota météo atteint', archive: 'Pas d’archive météo', reseau: 'Météo pas reçue' }[REJ.meteo.raison || 'archive'] + ', thermiques de saison' : gps === null ? '' : !S.jour ? 'Pas de météo du jour : thermiques de saison.' : a >= 24 ? `Météo ancienne : prévision d’il y a ${a} h.` : ''; alerter.texte = !t ? '' : S.jour ? `Météo de ${a} h` : 'Thermiques de saison'; }
// Message bref, qui s'efface seul : rien ne doit rester devant la vue
function bref(t) { $('appris').textContent = t; $('appris').hidden = !t; clearTimeout(bref.fin); bref.fin = setTimeout(() => $('appris').hidden = true, 5000); }
const couche = () => innerWidth > innerHeight && innerHeight < 560; // téléphone en paysage
async function lireJson(u) { const r = await chercherFichier(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
// Décollages de la fenêtre, en points blancs cerclés sur la carte
let ptsDeco = null; const cercle = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.beginPath(); x.arc(16, 16, 11, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#14283a'; x.stroke(); return new THREE.CanvasTexture(c); })();
function poserDecos() {
  if (ptsDeco) { monde.remove(ptsDeco); ptsDeco.geometry.dispose(); ptsDeco.material.dispose(); ptsDeco = null; } const p = [], l = T.n * T.cell / 2 - 100; for (const d of DECOS) { if (d[6] === 2) continue; const [x, z] = versXZ(d[0], d[1]); if (Math.abs(x) < l && Math.abs(z) < l) p.push(x / K, T.alt(x, z) / K + .12, z / K); }
  if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ptsDeco = new THREE.Points(g, new THREE.PointsMaterial({ size: 15 * Math.min(devicePixelRatio, 1.75), sizeAttenuation: false, map: cercle, alphaTest: .4 })); ptsDeco.renderOrder = 1; ptsDeco.visible = S.mode !== 'vol'; monde.add(ptsDeco);
}
// Décollages connus : chacun peut être mis au centre de sa carte
let DECOS = []; const loin = (d, la, lo) => Math.hypot((d[0] - la) * 111.13, (d[1] - lo) * 111.32 * Math.cos(la * R));
const nomLieu = (la, lo) => { let b = null, m = 3; for (const d of DECOS) { if (d[6] === 2) continue; const k = loin(d, la, lo); if (k < m) { m = k; b = d; } } return b ? (m < .3 ? b[2] : 'Près de ' + b[2]) : 'Autre endroit'; };
const ETAT = ['', 'sur autorisation', 'interdit', 'fermé pour l’instant'], couvert = d => Object.keys(MASSIFS).some(m => dansMassif(m, d[0], d[1]));
const simple = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const allerDeco = d => { $('chaine').hidden = true; if (gps !== null) arretGps(); charger(`p${d[0].toFixed(3)},${d[1].toFixed(3)}`, d[0], d[1], null, d[2]).catch(echec); };
function chercher() {
  const q = simple($('q').value).split(' ').filter(Boolean), L = q.length ? DECOS.filter(d => { const t = d.s || (d.s = simple(d[2] + ' ' + d[3])); return q.every(m => t.includes(m)); }) : [];
  L.sort((a, b) => loin(a, T.lat, T.lon) - loin(b, T.lat, T.lon)); $('qr').hidden = !q.length;
  $('qr').replaceChildren(...(L.length ? L.slice(0, 30).map(d => { const b = document.createElement('button'), i = document.createElement('small'); b.textContent = d[2]; i.textContent = [d[3], d[4] ? nf(d[4]) + ' m' : '', d[5] ? 'vent ' + d[5].replace(/;/g, ', ') : '', ETAT[d[6]], couvert(d) ? '' : 'pas encore dans les cartes'].filter(Boolean).join(' · '); if (d[6] === 2) i.className = 'non'; b.disabled = !couvert(d); b.append(i); b.onclick = () => allerDeco(d); return b; }) : [Object.assign(document.createElement('p'), { textContent: 'Aucun décollage trouvé. Touchez l’endroit sur la carte.' })]));
}
$('q').oninput = chercher;
async function charger(z, la, lo, suivre, nom) {
  if (!suivre) $('att').hidden = false; if (CENTRES[z]) [la, lo] = CENTRES[z]; await ouvrirMassif(massifPour(z, la, lo)); const F = await fenetre(z, ZONES[z] || nom || (gps !== null && !REJ ? 'Ma position' : nomLieu(la, lo)), la, lo);
  T = F; S.zone = z; if (!METEO[z]) { for (const k of Object.keys(METEO)) if (k !== z) delete METEO[k]; METEO[z] = meteoDe(T.lat, T.lon); }
  $('zone').textContent = T.nom; if (gps === null && !suivre) try { localStorage.setItem('lieu', JSON.stringify([T.lat, T.lon, T.nom])); } catch { }
  lieux = null; poserDecos(); if (suivre) suivre(); else { P = null; oublierChoix(); } if (gps !== null) { const n = new Date(horloge()), a = fmtC.format(n); S.jour = joursDispo().includes(a) ? a : null; if (!S.jour) $('mois').value = n.getMonth(); } else if (S.jour && !joursDispo().includes(S.jour)) S.jour = null; poserRelief(); viserAmpli(!suivre || S.mode !== 'vol'); chips(); recalc(); if (!suivre) vueInitiale(); $('att').hidden = true; actualiser(z);
}
// Choix d'un endroit sur la carte de la chaîne
function carteChaine(garder) {
  if (!garder && massifPour(S.zone, T.lat, T.lon) !== MA) { ouvrirMassif(massifPour(S.zone, T.lat, T.lon)).then(() => carteChaine(true)).catch(echec); return; }
  $('chaine').hidden = false; const im = $('cimg'), ici = dansMassif(MA, T.lat, T.lon), [x, y] = ici ? versXY(T.lat, T.lon) : [50, 50]; $('cici').hidden = !ici; $('cici').style.left = x + '%'; $('cici').style.top = y + '%';
  const centrer = () => { $('cz').scrollLeft = x / 100 * im.offsetWidth - $('cz').clientWidth / 2; $('cz').scrollTop = y / 100 * im.offsetHeight - $('cz').clientHeight / 2; }; if (im.complete) centrer(); else im.onload = centrer;
}
const versXY = (la, lo) => [(lo - IX.lon0) / (IX.nx * IX.s * IX.dlo) * 100, (IX.lat1 - la) / (IX.ny * IX.s * IX.dla) * 100];
$('cimg').onclick = e => { const r = $('cimg').getBoundingClientRect(), lo = IX.lon0 + (e.clientX - r.left) / r.width * IX.nx * IX.s * IX.dlo, la = IX.lat1 - (e.clientY - r.top) / r.height * IX.ny * IX.s * IX.dla; const px = r.width / (IX.nx * IX.s * IX.dlo * 111.32 * Math.cos(la * R)); let b = null, m = 18 / px; for (const d of DECOS) { const k = loin(d, la, lo); if (k < m) { m = k; b = d; } } if (b) return allerDeco(b); $('chaine').hidden = true; if (gps !== null) arretGps(); charger(`p${la.toFixed(2)},${lo.toFixed(2)}`, la, lo).catch(echec); };
const plier = p => { $('bas').classList.toggle('plie', p); document.body.classList.toggle('plie', p); if (T) taille(); $('plier').setAttribute('aria-expanded', !p); $('plier').setAttribute('aria-label', p ? 'Afficher les réglages' : 'Plier les réglages'); try { localStorage.setItem('plie', p ? '1' : '0'); } catch { } };
$('plier').onclick = () => plier(!$('bas').classList.contains('plie')); { let p = false; try { p = localStorage.getItem('plie') === '1'; } catch { } plier(p); }
const regler = v => { v = clamp(Math.round((+v || 8) * 2) / 2, 5, 12); Modele.reglage.finesse = v; $('fin').value = v; $('vFin').textContent = `Finesse ${nf(v, v % 1 ? 1 : 0)}`; };
{ let v = 8; try { v = localStorage.getItem('finesse'); } catch { } regler(v); } $('fin').oninput = () => { regler($('fin').value); try { localStorage.setItem('finesse', $('fin').value); } catch { } };
$('brises').setAttribute('aria-pressed', aero); $('brises').onclick = () => { aero = !aero; $('brises').setAttribute('aria-pressed', aero); try { localStorage.setItem('aero', aero ? '1' : '0'); } catch { } if (res) poserAero(); };
$('mesvols').onclick = mesVols; $('vfin').onclick = () => { $('vols').hidden = true; };
$('amp').onclick = () => { reel = !reel; try { localStorage.setItem('reel', reel ? '1' : '0'); } catch { } const a = E; viserAmpli(true); o.y *= E / a; };
$('cfin').onclick = () => { $('chaine').hidden = true; };
function mode(m) { S.mode = m; const v = m === 'vol'; $('mVol').setAttribute('aria-pressed', v); $('mCarte').setAttribute('aria-pressed', !v); $('vol').hidden = !v; $('bas').hidden = v; $('fiche').hidden = true; voile.visible = ligne.visible = v; vise.visible = bord.visible = entrees.visible = noyau.visible = false; if (!v) document.body.classList.remove('spirale'); traj.visible = trajB.visible = v && soleil; ligne.visible = v && !soleil; if (ptsDeco) ptsDeco.visible = !v; if (!v) oublierChoix(); matCol.uniforms.vol.value = v ? 1 : 0; const so = v && soleil ? 1 : 0; document.body.classList.toggle('soleil', !!so); if (so !== U.soleil.value) { U.soleil.value = so; if (res) poserThermiques(); } sc.fog.near = v ? 25 : 300; sc.fog.far = v ? 260 : 900; $('lab').replaceChildren(); if (res) { teinter(); poserAero(); if (plan) { plan.material.opacity = v ? .1 : .22; plan.visible = !so; } } if (v) { if (!P) placerPilote(); clearTimeout(mode.fin); if (gps === null) mode.fin = setTimeout(() => { if (gps === null && !P?.pose) info(''); }, 4000); info(gps === null ? heberge ? 'Simulation : tournez avec ◀ ▶.' : 'Simulation : dirigez la voile.' : ''); cv.init = false; } else if (gps !== null) arretGps(); taille(); }
$('mVol').onclick = () => mode('vol'); $('mCarte').onclick = () => mode('carte');
$('zone').onclick = () => { $('q').value = ''; chercher(); carteChaine(); }; let tr; for (const i of ['heure', 'mois']) $(i).oninput = () => { cancelAnimationFrame(tr); tr = requestAnimationFrame(recalc); };
for (const [b, s] of [['g', -1], ['d', 1]]) { $(b).onpointerdown = e => { barre = s; $(b).setPointerCapture(e.pointerId); }; $(b).onpointerup = $(b).onpointercancel = () => barre = 0; $(b).oncontextmenu = e => e.preventDefault(); $(b).onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') barre = s; }; $(b).onkeyup = () => barre = 0; }
addEventListener('keydown', e => { if (S.mode === 'vol' && gps === null && !/INPUT|SELECT/.test(e.target.tagName)) { if (e.key === 'ArrowLeft') barre = -1; if (e.key === 'ArrowRight') barre = 1; } }); addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) barre = 0; });
$('vit').onclick = () => { vit = { 1: 4, 4: 12, 12: 1 }[vit]; $('vit').textContent = '×' + vit; };

/* ---------- émagramme AROME ---------- */
let depart = null; const NS = 'http://www.w3.org/2000/svg';
function fermerE() { $('ema').hidden = true; $('ouvrirE').focus(); }
$('ouvrirE').onclick = () => { $('ema').hidden = false; depart = null; emagramme(); $('fermerE').focus(); }; $('fermerE').onclick = fermerE;
for (const [b, s] of [['hm', -1], ['hp', 1]]) $(b).onclick = () => { $('heure').value = clamp(Math.round(+$('heure').value) + s, 8, 20); recalc(); };
$('dep').oninput = e => { depart = +e.target.value; emagramme(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('ema').hidden) fermerE(); });
function emagramme() {
  const wx = res.wx, W = $('esvg').clientWidth || 340, Hh = $('esvg').clientHeight || 420, best = res.th.slice().sort((a, b) => b.vario - a.vario)[0];
  const z0 = depart ?? Math.round((best ? best.sol : T.min + (T.max - T.min) * .35) / 50) * 50, dep = $('dep'); dep.min = Math.ceil(T.min / 50) * 50; dep.max = Math.floor(T.max / 50) * 50; dep.value = z0;
  // chaleur moyenne reçue par les pentes proches de cette altitude
  let sH = 0, nH = 0; for (let p = 0; p < T.h.length; p += 3) if (Math.abs(T.h[p] - z0) < 75) { sH += res.fm[p]; nH++; } const H = depart === null && best ? best.H : nH ? sH / nH : 0, pa = Modele.parcelle(wx, depart === null && best ? best.sol : z0, H), zd = depart === null && best ? best.sol : z0;
  const zmin = Math.floor(T.min / 500) * 500, zmax = Math.max(4500, Math.ceil((pa.sommet + 700) / 500) * 500), g = 40, d = 62, h = 20, b = 26, X0 = g, X1 = W - d, Y = z => h + (zmax - z) / (zmax - zmin) * (Hh - h - b);
  const obl = 6.5, env = wx.prof.filter(l => l[0] >= T.min && l[0] <= zmax + 700), pts = [[T.min, wx.ts(T.min), wx.td(T.min)], ...env.filter(l => l[0] > T.min + 60).map(l => [l[0], l[1], Modele.rosee(l[1], l[2])])];
  const red = (t, z) => t + obl * (z - zmin) / 1000, vis = pts.filter((p, i) => p[0] <= zmax || (i && pts[i - 1][0] < zmax)), tous = [...vis.map(p => red(p[1], p[0])), ...vis.map(p => red(p[2], p[0])).map((v, i) => Math.max(v, red(vis[i][1], vis[i][0]) - 22)), red(pa.t0, zd)], a = Math.floor((Math.min(...tous) - 2) / 5) * 5, c = Math.ceil((Math.max(...tous) + 2) / 5) * 5, X = (t, z) => X0 + (red(t, z) - a) / (c - a) * (X1 - X0);
  const ch = (L, cls) => `<polyline class="${cls}" points="${L.map(([z, t]) => X(t, z).toFixed(1) + ',' + Y(z).toFixed(1)).join(' ')}"/>`, tx = (x, y, s, cls = '', an = 'start') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${cls}" text-anchor="${an}">${s}</text>`;
  let o = `<defs><clipPath id="cad"><rect x="${X0}" y="${h}" width="${X1 - X0}" height="${Hh - h - b}"/></clipPath></defs>`;
  for (let z = zmin; z <= zmax; z += 500) o += `<line class="gr" x1="${X0}" x2="${W - 4}" y1="${Y(z)}" y2="${Y(z)}"/>` + (z % 1000 ? '' : tx(X0 - 5, Y(z) + 4, nf(z), 'pt', 'end'));
  let f = ''; for (let t = a - 60; t <= c; t += 10) f += ch([[zmin, t], [zmax, t]], 'iso'); for (let t = a - 10; t <= c + 40; t += 10) f += ch([[zmin, t], [zmax, t - 9.8 * (zmax - zmin) / 1000]], 'ad');
  for (let t = Math.ceil(a / 10) * 10; t <= c; t += 10) o += tx(X(t, zmin), Hh - 8, t + ' °C', 'pt', 'middle');
  const monte = pa.sommet > zd + 100, fin = Math.min(pa.sommet, pa.base); if (monte) f += `<rect class="zone" x="${X0}" width="${X1 - X0}" y="${Y(pa.plafond)}" height="${Math.max(0, Y(zd) - Y(pa.plafond))}"/>`;
  f += ch(vis.map(p => [p[0], p[2]]), 'td') + ch(vis.map(p => [p[0], p[1]]), 'te');
  const par = [[zd, pa.t0]]; let z = zd, t = pa.t0, haut = null; while (z < Math.min(fin, zmax)) { z = Math.min(z + 25, fin); par.push([z, t = pa.t0 - 9.8 * (z - zd) / 1000]); }
  if (pa.base < pa.sommet) { while (z < zmax) { const pr = 1013.25 * Math.pow(1 - z / 44331, 5.2559), es = 6.112 * Math.exp(17.62 * t / (243.12 + t)), r = .622 * es / (pr - es), k = t + 273.15; t -= 25 * 9.81 * (1 + 2.501e6 * r / (287 * k)) / (1005 + 2.501e6 ** 2 * r * .622 / (287 * k * k)); z += 25; if (t <= Modele.lire(wx.prof, z, 1)) { haut = z; break; } par.push([z, t]); } if (haut === null) haut = z; }
  f += ch(par, 'pa'); o += `<g clip-path="url(#cad)">${f}</g>`; const xs = X(pa.t0, zd); o += `<circle cx="${xs}" cy="${Y(zd)}" r="5" class="dp"/>`;
  if (monte && pa.plafond > zd + 50) o += `<line class="pl" x1="${X0}" x2="${X1}" y1="${Y(pa.plafond)}" y2="${Y(pa.plafond)}"/>` + tx(X0 + 6, Y(pa.plafond) - 6, `Plafond ${nf(Math.round(pa.plafond / 50) * 50)} m`, 'gl');
  // vent : au sol puis à chaque niveau AROME, flèche dans le sens où il souffle
  o += tx(W - 2, 13, 'Vent, km/h', 'pt', 'end'); let der = 1e9; for (const [zz, u, v] of [...(isFinite(wx.u10 + wx.v10) ? [[T.min + 10, wx.u10, wx.v10]] : []), ...env.filter(l => l[0] <= zmax && l[0] > T.min + 60).map(l => [l[0], l[3], l[4]])]) { const y = Y(zz); if (der - y < 19) continue; der = y; const k = Math.hypot(u, v) * 3.6, an = Math.atan2(u, v) / R; o += `<path d="M0 -8 L5 6 L0 3 L-5 6Z" class="${k > 30 ? 'vf' : 'vn'}" transform="translate(${X1 + 18} ${y}) rotate(${an.toFixed(0)})"/>` + tx(X1 + 32, y + 5, nf(k), k > 30 ? 'vf' : ''); }
  $('esvg').setAttribute('viewBox', `0 0 ${W} ${Hh}`); $('esvg').innerHTML = o;
  const hl = heureLoc(dateCourante()); $('eT').textContent = T.nom; $('eH').textContent = `${fmtJ.format(dateCourante())}, ${Math.floor(hl + 1e-6)} h ${String(Math.round((hl % 1) * 60) % 60).padStart(2, '0')}`; $('vDep').textContent = `Départ ${nf(Math.round(zd / 10) * 10)} m`;
  $('eR').textContent = (depart === null && best ? 'Départ du meilleur thermique. ' : '') + (!monte || pa.plafond < zd + 200 ? 'Air stable : une bulle partie de cette altitude s’arrête presque aussitôt.' : pa.base <= pa.sec ? `Cumulus dès ${nf(Math.round(pa.base / 50) * 50)} m, sommets vers ${nf(Math.round(haut / 100) * 100)} m${haut - pa.base > 2500 ? ' : risque de surdéveloppement' : ''}.` : `Thermique bleu : condensation à ${nf(Math.round(pa.base / 50) * 50)} m, au-dessus du plafond.`);
  S.ema = { ...pa, zd };
}
new ResizeObserver(() => { if (!$('ema').hidden) emagramme(); }).observe($('esvg'));

/* ---------- caméra ---------- */
const o = { x: 0, y: 14, z: 0, d: 260, a: .5, e: .72 }, cv = { init: false, az: 0, el: 0 }; const doigts = new Map(); let bouge = 0;
function vueInitiale() { o.x = o.z = 0; o.y = (T.min + T.max) / 2 / K * E; o.d = cam.aspect < 1 ? 330 : 230; o.a = .5; o.e = .7; }
function orbiter(dx, dy) { if (S.mode === 'vol') { cv.az = clamp(cv.az - dx * .005, -2.6, 2.6); cv.el = clamp(cv.el + dy * .004, -.3, 1.1); return; } o.a -= dx * .006; o.e = clamp(o.e + dy * .005, .08, 1.5); }
function glisser(dx, dy) { const k = o.d / innerHeight, c = Math.cos(o.a), s = Math.sin(o.a); o.x = clamp(o.x - (dx * c + dy * s) * k, -120, 120); o.z = clamp(o.z - (-dx * s + dy * c) * k, -120, 120); }
const zoom = f => { o.d = clamp(o.d * f, 15, 420); }, C = $('c');
C.onpointerdown = e => { C.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 1) bouge = 0; else bouge = 99; };
C.onpointermove = e => { const a = doigts.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; bouge += Math.abs(dx) + Math.abs(dy); if (doigts.size === 1) (e.shiftKey || e.buttons === 2) && S.mode === 'carte' ? glisser(dx, dy) : orbiter(dx, dy); else if (doigts.size === 2 && S.mode === 'carte') { const b = [...doigts].find(q => q[0] !== e.pointerId)[1], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]), d1 = Math.hypot(e.clientX - b[0], e.clientY - b[1]); zoom(d0 / Math.max(20, d1)); glisser(dx / 2, dy / 2); } doigts.set(e.pointerId, [e.clientX, e.clientY]); };
C.onpointerup = C.onpointercancel = e => { doigts.delete(e.pointerId); if (e.type === 'pointerup' && bouge < 8 && S.mode === 'carte') toucher(e.clientX, e.clientY); };
C.onwheel = e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }; C.oncontextmenu = e => e.preventDefault();
const V = new THREE.Vector3(), ecran = (x, y, z) => { V.set(x / K, y / K * E, z / K).project(cam); return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight, V.z]; };
function toucher(mx, my) {
  let best = null; for (const t of res.th) for (const a of t.axe) { const [x, y, w] = ecran(a[0], a[1], a[2]); if (w > 1) continue; const d = Math.hypot(x - mx, y - my) + w; if (d < 30 && (!best || d < best[1])) best = [t, d]; }
  S.sel = best?.[0] || null; $('fiche').hidden = !best; if (!best) return; const t = best[0];
  $('fiche').innerHTML = `<button aria-label="Fermer">×</button><h2>+${nf(t.vario, 1)} m/s attendus</h2><dl><dt>Déclenchement</dt><dd>${nf(Math.round(t.sol / 10) * 10)} m, ${/crête|fond/.test(t.face) ? t.face : 'face ' + t.face}</dd><dt>Plafond</dt><dd>${nf(Math.round(t.plafond / 50) * 50)} m</dd><dt>Dérive au sommet</dt><dd>${nf(Math.round(t.derive / 50) * 50)} m</dd><dt>Largeur maximale</dt><dd>${nf(Math.round(t.rayon * 2 / 10) * 10)} m</dd>${Modele.abrite(T, res.aero, t.x, t.z, 0) > .35 ? '<dt>Sous le vent</dt><dd>probable</dd>' : ''}<dt>Cumulus</dt><dd>${t.nuage ? 'probable' : 'non, thermique bleu'}</dd><dt>Vols réels (kk7)</dt><dd>${t.kk7 ? `${t.kk7} % à moins de 100 m` : 'pas de point connu ici'}</dd></dl>`;
  $('fiche').firstChild.onclick = () => { $('fiche').hidden = true; S.sel = null; };
}
function taille() { const w = innerWidth, h = innerHeight; document.body.style.setProperty('--hb', $('dev').offsetHeight + 'px'); rd.setSize(w, h, false); cam.aspect = w / h; cam.fov = S.mode === 'vol' ? (w < h ? 72 : 55) : 45; const vol = S.mode === 'vol', b = w < 900 && !couche() ? Math.min($('bas').offsetHeight, h * .55) : 0, lat = couche() && !vol && !$('bas').classList.contains('plie') ? $('bas').offsetWidth / 2 : 0; cam.setViewOffset(w, h, lat, vol ? (w < h ? h * .05 : couche() ? h * .17 : 0) : b * .42, w, h); cam.updateProjectionMatrix(); matVolutes.uniforms.px.value = matGrains.uniforms.px.value = h * rd.getPixelRatio() / 2; }
addEventListener('resize', taille); { const ro = new ResizeObserver(taille); ro.observe($('bas')); ro.observe($('dev')); } 

/* ---------- vue de vol ---------- */
let tHud = 0, barreTuile = false;
// Choix stratégique en cross : trois thermiques atteignables, A, B et C, comparables d'un coup d'œil ; le cap tenu désigne la cible
const slots = [null, null, null], LET = 'ABC'; let cible = null, mieux = null, routeC = null, ancre = null, tChoix = 0, resChoix = null, vuAide = false;
const lignes = slots.map((_, i) => { const li = document.createElement('li'), b = document.createElement('button'); li.append(b); li.hidden = true; $('liste').append(li); return b; });
const vide = document.createElement('li'); vide.className = 'vide'; $('liste').append(vide);
const etiq = slots.map((_, i) => { const e = document.createElement('div'); e.className = 'ch'; return e; });
const viseG = new THREE.BufferGeometry(); viseG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(41 * 6 * 3), 3)); const vise = new THREE.Mesh(viseG, new THREE.MeshBasicMaterial({ color: 0x14283a, side: THREE.DoubleSide, transparent: true, opacity: .9, depthWrite: false })); vise.frustumCulled = false; vise.visible = false; vise.renderOrder = 4; monde.add(vise);
const entG = new THREE.BufferGeometry(); entG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); const entrees = new THREE.Points(entG, new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, color: 0xffffff, map: rond, alphaTest: .5, depthTest: false })); entrees.frustumCulled = false; entrees.visible = false; entrees.renderOrder = 5; monde.add(entrees);
// Cap tenu, lissé sur quelques secondes : en virage ou en spirale sa norme chute, et la cible ne change plus
let tenu = null; function lisser(dt) { const a = P.cap * R; if (!tenu) tenu = [Math.sin(a), Math.cos(a)]; const f = 1 - Math.exp(-dt / 4); tenu[0] += (Math.sin(a) - tenu[0]) * f; tenu[1] += (Math.cos(a) - tenu[1]) * f; }
// Cible déduite du cap, sans toucher l'écran ; elle n'est remplacée que par un thermique nettement mieux placé
function viserAuto(act) {
  const cap = Math.atan2(...tenu) / R; if (Math.hypot(...tenu) < .85 || Math.abs(((P.cap - cap + 900) % 360) - 180) > 15) return act; let m = null, a = null;
  for (const t of res.th) { const d = Modele.atteindre(res, T, P, t), e = Math.abs(((d.cap - cap + 540) % 360) - 180); if (d.dist < 300 || d.dist > 10000 || d.etat === 'bas' || d.va < .1 || e > (t === act ? 45 : 35)) continue; const c = e + d.dist / 500 + (d.etat === 'juste' ? 8 : 0) + (t.kk7 ? 0 : 5) - d.va * 3 + (Modele.abrite(T, res.aero, t.x, t.z, 0) > .35 ? 12 : 0) - (t === act ? 8 : 0); if (!m || c < m.c) m = { t, c }; }
  return m && m.t;
}
function oublierChoix() { slots.fill(null); cible = null; routeC = null; ancre = null; resChoix = null; tenu = null; }
// Couleur d'une colonne selon sa force à l'heure où le pilote l'atteindra
function teindre(t, v) { if (!col || Math.abs(v - (t.teint ?? t.vario)) < .08) return; t.teint = v; const c = couleur(v).map(x => Math.pow(x, 2.2)), A = col.geometry.attributes.teinte, B = volutes.geometry.attributes.teinte, j = res.th.indexOf(t), n = B.count / res.th.length; for (let k = t.debut; k < t.debut + t.nb; k++) A.array.set(c, k * 3); for (let k = j * n; k < j * n + n; k++) B.array.set(c, k * 3); A.needsUpdate = B.needsUpdate = true; }
// Noyau estimé pendant la spirale : colonne verte à l'endroit où ça monte le plus, qui dérive avec le vent mesuré
const noyau = new THREE.Group(); { const c = (r, k, o) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 4, 20, 1, true), new THREE.MeshBasicMaterial({ color: k, side: THREE.DoubleSide, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 6; noyau.add(m); }; c(.16, 0xffffff, .5); c(.11, 0x007a3d, .9); noyau.visible = false; monde.add(noyau); }
function tracerNoyau() {
  const age = spire ? (tempsVol() - spire.recu) / 1000 : 99, on = age < 5 && !!P.reel && spire.vario > 0; noyau.visible = on; document.body.classList.toggle('spirale', on); if (!on) return;
  const [x0, z0] = versXZ(...spire.noyau), x = x0 + spire.vent[0] * age, z = z0 - spire.vent[1] * age, d = Math.hypot(x - P.x, z - P.z); noyau.position.set(x / K, P.alt / K, z / K); const ec = clamp(Math.hypot(x / K - cam.position.x, z / K - cam.position.z) * .35, .12, 1); noyau.scale.set(ec, 1, ec); // fin quand il est tout près
}
function majChoix() {
  // route suivie : direction du déplacement sur 600 m, insensible aux tours dans un thermique
  const [la, lo] = versLL(P.x, P.z); if (!ancre) { ancre = [la, lo]; routeC = P.cap; } const [ax, az] = versXZ(...ancre), dep = Math.hypot(P.x - ax, P.z - az); if (dep > 600) { routeC = (Math.atan2(P.x - ax, -(P.z - az)) / R + 360) % 360; ancre = [la, lo]; }
  if (!tenu) lisser(0); if (Math.hypot(...tenu) > .95) routeC = (Math.atan2(...tenu) / R + 360) % 360;
  const maint = tempsVol(), memes = (s, t) => { const [x, z] = versXZ(s.la, s.lo); return Math.hypot(t.x - x, t.z - z); };
  if (resChoix !== res) for (let i = 0; i < 3; i++) if (slots[i]) { let b = null, m = 400; for (const t of res.th) { const d = memes(slots[i], t); if (d < m) { m = d; b = t; } } if (b) slots[i].t = b; else { slots[i] = null; if (cible === i) cible = null; } }
  const act = cible !== null ? slots[cible].t : null, garde = viserAuto(act);
  if (resChoix !== res || garde !== act || maint - tChoix > 2500) {
    tChoix = maint; resChoix = res; const L = Modele.options(res, T, P, routeC, t => slots.some(s => s?.t === t)); mieux = L[0]?.t || null;
    const C = L.map(d => d.t).filter(t => !garde || (t !== garde && Math.hypot(t.x - garde.x, t.z - garde.z) > 800)); if (garde) C.unshift(garde); C.length = Math.min(3, C.length);
    for (let i = 0; i < 3; i++) if (slots[i] && !C.includes(slots[i].t)) slots[i] = null;
    for (const t of C) if (!slots.some(s => s?.t === t)) { const [a, b] = versLL(t.x, t.z); slots[slots.indexOf(null)] = { t, la: a, lo: b }; }
    cible = garde ? slots.findIndex(s => s?.t === garde) : null;
    for (const s of slots) if (s) { const c = routeC * R, m = T.n * T.cell / 2 - 300, bord = Math.max(Math.abs(s.t.x + Math.sin(c) * 6000), Math.abs(s.t.z - Math.cos(c) * 6000)) > m; s.relais = Modele.relais(res, T, s.t, routeC); if (!s.relais && bord) s.relais = null; s.plus = bord; }
  }
  const E = entG.attributes.position.array; let ne = 0;
  slots.forEach((s, i) => {
    const b = lignes[i], e = etiq[i]; b.parentNode.hidden = !s; if (!s) { e.remove(); return; }
    const d = s.d = Modele.atteindre(res, T, P, s.t); d.ecart = ((d.cap - P.cap + 540) % 360) - 180; const c = `rgb(${couleur(s.t.vario).map(v => v * 255 | 0)})`, ct = s.t.vario > 1.6 ? '#fff' : '#14283a', la = Math.round(d.arrivee / 10) * 10, ici = d.dist < 300, sel = cible === i;
    const mot = ici ? 'vous y êtes' : d.etat === 'bas' ? (d.libre < 30 && d.arrivee > s.t.sol + 60 ? 'relief sur le trajet' : 'trop bas pour l’atteindre') : d.etat === 'haut' ? 'vous arrivez au plafond' : `arrivée ${nf(la)} m${d.etat === 'juste' ? ', c’est juste' : ''}`;
    b.setAttribute('aria-pressed', sel); b.className = !ici && (d.etat === 'bas' || d.etat === 'juste') ? 'al' : '';
    b.innerHTML = `<i style="background:${c};color:${ct}">${LET[i]}</i><svg viewBox="0 0 30 30" aria-hidden="true"><path d="M15 2 L24 26 L15 20 L6 26Z" fill="currentColor" transform="rotate(${d.ecart.toFixed(0)} 15 15)"/></svg><span><b>${nf(d.dist / 1000, 1)} km</b> <em>${mot}</em><small>${s.relais ? `puis ${s.relais}${s.plus ? ' ou plus' : ''} à portée` : s.relais === null ? 'suite pas encore calculée' : 'rien à portée ensuite'}, ${s.t.kk7 ? 'point connu' : 'calcul seul'}</small></span><strong>+${nf(s.t.vario, 1)}<small>m/s</small></strong>`;
    if (U.soleil.value) b.parentNode.hidden = true;
    e.innerHTML = `<b style="background:${c};color:${ct}">${LET[i]}</b>+${nf(s.t.vario, 1)}`; d.sv = Modele.abrite(T, res.aero, s.t.x, s.t.z, 0) > .35; teindre(s.t, d.va); const evol = d.va - s.t.vario; if (U.soleil.value) e.innerHTML = `<span>+${nf(Math.max(0, d.va), 1)}${evol > .15 ? '↗' : evol < -.15 ? '↘' : ''}<small>${ici ? 'vous y êtes' : d.etat === 'bas' ? 'trop bas' : nf(d.dist / 1000, 1) + ' km'}</small>${d.sv ? '<small>sous le vent</small>' : ''}</span>`; e.className = (sel ? 'ch un' : 'ch') + (!ici && d.etat !== 'ok' && d.etat !== 'haut' ? ' ju' : ''); e.l = 0; e.d = d; if (e.parentNode !== $('lab')) $('lab').append(e);
    if (!ici && d.etat !== 'bas') E.set([d.x / K, d.arrivee / K, d.z / K], 3 * ne++);
  });
  entG.setDrawRange(0, ne); entG.attributes.position.needsUpdate = true;
  const n = slots.filter(Boolean).length, pr = n ? null : res.th.map(t => Modele.atteindre(res, T, P, t)).sort((a, b) => a.dist - b.dist)[0];
  vide.hidden = n > 0 || !!U.soleil.value; if (!n) vide.textContent = !res.th.length ? 'Aucun thermique à cette heure' : pr.dist < 300 ? 'Dans un thermique' : `Aucun à portée, le plus proche à ${nf(pr.dist / 1000, 1)} km`;
  const ac = col?.geometry.attributes.info; if (ac) { for (const t of res.th) { const i = slots.findIndex(s => s?.t === t), v = i >= 0 ? (cible === null || cible === i ? 1 : U.soleil.value ? .85 : .6) : AUTRES; for (let k = t.debut; k < t.debut + t.nb; k++) ac.array[k * 4 + 3] = v; const gr = grains.geometry.attributes.acc; gr.array.fill(v, t.g0, t.g0 + 26); gr.needsUpdate = true; } ac.needsUpdate = true; const va = volutes.geometry.attributes.acc; for (let j = 0, N = va.count / res.th.length; j < res.th.length; j++) va.array.fill(ac.array[res.th[j].debut * 4 + 3], j * N, j * N + N); va.needsUpdate = true; }
}
// Cercle vu de dessus, cap en haut. Rouge pâle en pointillés : zone prévue à votre altitude. Trace : ce que l'air a réellement fait. Vert : noyau mesuré en enroulant
const Cercle = (() => {
  const c = $('cercle'), x = c.getContext('2d'); let F = [], ech = 800, but = 800, derive = [0, 0], memo = null, mes = null, montre = -1e9, hl = 0, ts = 0, vu = 0; const ETAPES = [100, 200, 400, 800, 1600];
  const chaud = v => v < .3 ? null : v < 1.1 ? ['#f0a030', 4.5] : v < 2 ? ['#e05a00', 6.5] : v < 3 ? ['#d00018', 8.5] : ['#7a0050', 10.5]; // mouvement de l'air : vario plus la chute propre de la voile
  function tracer(t, dt) {
    hl += dt * 1000 * (P.reel ? allure() : vit); const m = P.reel ? tempsVol() : hl, q = P.reel ? P.cible : P, d = F[F.length - 1];
    if (!d || m - d.t >= 1000 || m < d.t) { const [la, lo] = versLL(q.x, q.z); if (d && (m < d.t || m - d.t > 20000 || Vol.dist([0, d.la, d.lo], [0, la, lo]) > 400)) { F = []; memo = null; } F.push({ t: m, la, lo, alt: q.alt, vs: P.vs }); while (m - F[0].t > 120000) F.shift(); }
    if (t - vu < 90) return; const pas = Math.min(.5, (t - vu) / 1000); vu = t; const actif = spire && tempsVol() - spire.recu < 5000 && P.reel; if (actif && spire.vario > 0) memo = { noyau: spire.noyau, vent: spire.vent, recu: spire.recu, vario: spire.vario }; if (memo && tempsVol() - memo.recu > 90000) memo = null;
    // Vent mesuré en enroulant, lissé, gardé vingt minutes ; rien tant que l'on n'a pas enroulé (choix de Jean : pas de vent prévu dans le cercle)
    if (mes && !(tempsVol() >= mes.t && tempsVol() - mes.t < 12e5)) mes = null; if (actif && spire.recu !== mes?.t) { const g = mes ? 1 - Math.exp(-Math.min(300000, spire.recu - mes.t) / 20000) : 1; mes = { t: spire.recu, v: mes ? mes.v.map((q, i) => q + (spire.vent[i] - q) * g) : spire.vent }; }
    const w = actif ? spire.vent : [0, 0], f = 1 - Math.exp(-pas * 1.5); derive = derive.map((v, i) => v + (w[i] - v) * f); // la trace est ramenée dans la masse d'air pendant la spirale
    // Zones prévues à cette altitude, de la plus proche à la plus lointaine (distance au bord)
    const Z = []; for (const o of res.th) { if (P.alt < o.sol || P.alt > o.plafond) continue; const [a, b] = Modele.position(o, P.alt), g = clamp((P.alt - o.sol) / (o.plafond - o.sol), 0, 1) * 12, i = Math.min(11, g | 0), k = g - i, L = j => o.axe[i][j] + (o.axe[i + 1][j] - o.axe[i][j]) * k, dx = a - P.x, dz = b - P.z, r = L(3), el = L(5), an = o.axe[i][6], l = Math.hypot(dx, dz), u = (dx * Math.cos(an) + dz * Math.sin(an)) / el, v = -dx * Math.sin(an) + dz * Math.cos(an), h = Math.hypot(u, v); Z.push({ o, dx, dz, r, el, an, l, bord: h <= r ? 0 : l * (1 - r / h) }); } Z.sort((a, b) => a.bord - b.bord);
    const z = Z[0], loinN = memo ? (() => { const [a, b] = ouNoyau(); return Math.hypot(a, b); })() : 1e9, voulu = actif ? Math.max(80, loinN * 1.25) : Math.min(memo ? loinN * 1.2 : 1e9, z ? Math.min(z.bord + z.r * .6, 1600) : 1600);
    const e = ETAPES.find(v => v >= voulu) || 1600; if (e > but || voulu < e * .85) but = e; ech += (but - ech) * (1 - Math.exp(-pas * 3));
    const q4 = F.find(q => m - q.t <= 5000), monte = F.length > 5 && q4 && m - q4.t > 2500 ? (F[F.length - 1].alt - q4.alt) / (F[F.length - 1].t - q4.t || 1) * 1000 : 0;
    if (actif || memo || monte > .4 || (z && z.bord < 400)) montre = m; if (montre > m) montre = -1e9; $('bloc').hidden = !(m - montre < 10000); // n'apparaît qu'à l'approche d'un thermique ou quand ça monte
    const T0 = c.clientWidth, p = Math.min(3, devicePixelRatio || 1); if (!T0) return; if (c.width !== Math.round(T0 * p)) c.width = c.height = Math.round(T0 * p); const C = T0 / 2, Ro = C - 3, s = (Ro - 2) / ech, a = -P.cap * R; x.setTransform(p, 0, 0, p, 0, 0); x.clearRect(0, 0, T0, T0); x.translate(C, C);
    x.save(); x.beginPath(); x.arc(0, 0, Ro, 0, 7); x.fillStyle = '#fff'; x.fill(); x.clip(); x.rotate(a);
    for (const q of Z) { if (q.bord > ech * 1.5) break; x.beginPath(); x.ellipse(q.dx * s, q.dz * s, q.r * q.el * s, q.r * s, q.an, 0, 7); x.fillStyle = q.o === z.o && !q.bord ? '#ff8a7a' : '#ffc4ba'; x.fill(); x.lineWidth = 2.5; x.setLineDash([6, 4]); x.strokeStyle = '#a00010'; x.stroke(); x.setLineDash([]); }
    x.strokeStyle = '#8a8a8a'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, Ro / 2, 0, 7); x.stroke();
    const N = F.map(q => { const [u, v] = versXZ(q.la, q.lo), g = (m - q.t) / 1000; return [(u + derive[0] * g - P.x) * s, (v - derive[1] * g - P.z) * s]; }); N.push([0, 0]); x.lineCap = 'round';
    for (const fond of [1, 0]) for (let i = 1; i < N.length; i++) { const u = F[Math.max(0, i - 2)], v = F[Math.min(F.length - 1, i + 2)], g = v.t - u.t > 2500 ? (v.alt - u.alt) / (v.t - u.t) * 1000 : F[i - 1].vs, k = chaud(g + 1.1); if (fond && !k) continue; x.globalAlpha = actif && m - F[i - 1].t > 45000 ? .28 : 1; x.beginPath(); x.moveTo(...N[i - 1]); x.lineTo(...N[i]); x.strokeStyle = fond ? '#000' : k ? k[0] : '#3c5a78'; x.lineWidth = k ? k[1] + (fond ? 2.5 : 0) : 2.5; x.stroke(); }
    x.globalAlpha = 1; let coeur = null; if (memo) { const [u, v] = ouNoyau(); coeur = [u, v]; x.beginPath(); x.arc(u * s, v * s, Math.max(8, 16 * s), 0, 7); x.lineWidth = 4; if (actif) { x.fillStyle = '#007a3d'; x.fill(); x.strokeStyle = '#fff'; x.stroke(); x.beginPath(); x.arc(u * s, v * s, Math.max(8, 16 * s) + 3, 0, 7); x.lineWidth = 2; x.strokeStyle = '#000'; x.stroke(); } else { x.strokeStyle = '#007a3d'; x.stroke(); } }
    x.restore();
    // Zones et noyau hors du cercle : repère au bord
    const repere = (dx, dz, coul, g) => { const b = Math.atan2(dx, -dz) + a; x.save(); x.rotate(b); x.beginPath(); x.moveTo(0, -Ro + 3); x.lineTo(-g, -Ro + 3 + g * 1.5); x.lineTo(g, -Ro + 3 + g * 1.5); x.closePath(); x.fillStyle = coul; x.strokeStyle = '#000'; x.lineWidth = 2; x.stroke(); x.fill(); x.restore(); };
    const cb = cible !== null && slots[cible] && Z.find(q => q.o === slots[cible].t), hors = Z.filter(q => q.bord > ech).slice(0, 2); if (cb && cb.bord > ech && !hors.includes(cb)) hors.push(cb); for (const q of hors) repere(q.dx, q.dz, '#e03020', q === cb ? 8 : 5.5); if (coeur && Math.hypot(...coeur) > ech) repere(...coeur, '#007a3d', 8);
    x.beginPath(); x.arc(0, 0, Ro, 0, 7); x.lineWidth = 4; x.strokeStyle = '#000'; x.stroke(); const bordC = actif ? '#007a3d' : monte > .4 ? '#ff9a1f' : z && !z.bord ? '#d00018' : null; if (bordC) { x.beginPath(); x.arc(0, 0, Ro - 4, 0, 7); x.lineWidth = 5; x.strokeStyle = bordC; x.stroke(); } // l'état se lit à la couleur du bord, sans texte
    const texte = (t, u, v, g, coul) => { x.font = `700 ${g}px Barlow,system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 4; x.strokeStyle = '#fff'; x.lineJoin = 'round'; x.strokeText(t, u, v); x.fillStyle = coul || '#000'; x.fillText(t, u, v); };
    // Flèche au bord, du côté d'où vient le vent : pleine si la mesure a moins de cinq minutes, creuse ensuite. En simulation, c'est le vent de la simulation
    const V = P.reel ? mes?.v : [res.vent.u * .7, res.vent.v * .7], kmh = V ? Math.hypot(...V) * 3.6 : 0, vieux = P.reel && mes && tempsVol() - mes.t > 3e5;
    if (!V) texte('Vent ?', 0, Ro * .72, 14, '#0b57d0'); else if (kmh < 2) texte('Vent 0', 0, Ro * .72, 14, '#0b57d0'); else { const b = Math.atan2(-V[0], -V[1]) + a; x.save(); x.rotate(b); for (const [l, k] of vieux ? [[10, '#fff'], [6.5, '#0b57d0'], [2.5, '#fff']] : [[7.5, '#fff'], [4, '#0b57d0']]) { x.beginPath(); x.moveTo(0, -Ro + 6); x.lineTo(0, -Ro + 25); x.moveTo(-7, -Ro + 17); x.lineTo(0, -Ro + 26); x.lineTo(7, -Ro + 17); x.strokeStyle = k; x.lineWidth = l; x.stroke(); } x.restore(); texte(nf(kmh), Math.sin(b) * (Ro - 37), -Math.cos(b) * (Ro - 37), 16, '#0b57d0'); }
    texte('N', Math.sin(a) * (Ro - 12), -Math.cos(a) * (Ro - 12), 17);
    x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(0, 4.5); x.lineTo(-8, 9); x.closePath(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#000'; x.fill();
    const E = $('etatC'), cote = (dx, dz) => { const e = ((Math.atan2(dx, -dz) / R - P.cap + 540) % 360) - 180; return Math.abs(e) < 25 ? '▲' : Math.abs(e) > 155 ? '▼' : e < 0 ? '◀' : '▶'; }, ar = v => nf(Math.round(v / 10) * 10);
    let tx = '', cl = ''; if (!actif && monte > .4) { tx = `Ça monte +${nf(monte, 1)}`; cl = 'm'; } else if (coeur) { const l = Math.hypot(...coeur); tx = l < 20 ? 'Dans le noyau' : `Noyau ${ar(l)} m ${cote(...coeur)}`; cl = 'n'; } else if (z && !z.bord) { tx = 'Zone prévue'; cl = 'z'; } if (E.textContent !== tx) E.textContent = tx; if (E.className !== cl) E.className = cl; E.hidden = !tx; const em = `${but < 1000 ? but + ' m' : nf(but / 1000, 1) + ' km'}`; if ($('echC').textContent !== em) $('echC').textContent = em;
  }
  const ouNoyau = () => { const [u, v] = versXZ(...memo.noyau), g = (tempsVol() - memo.recu) / 1000; return [u + memo.vent[0] * g - P.x, v - memo.vent[1] * g - P.z]; };
  return { tracer, vider() { F = []; memo = null; } };
})();
// Ruban du pilote à la cible, le long de la descente prévue
const bordG = viseG.clone(), bord = new THREE.Mesh(bordG, vise.material.clone()); bord.frustumCulled = false; bord.visible = false; bord.renderOrder = 4; bord.material.opacity = 1; monde.add(bord); vise.renderOrder = 5;
function tracerCible() {
  const d = cible !== null && slots[cible]?.d; vise.visible = !!d && d.dist > 300; entrees.visible = !U.soleil.value; bord.visible = vise.visible && !!U.soleil.value; if (!vise.visible) return; vise.material.color.set(U.soleil.value ? 0xffffff : d.etat === 'bas' ? 0xb3261e : 0x14283a); bord.material.color.set(0);
  if (bord.visible) ruban(d, bordG, 4.6, .03, 0); ruban(d, viseG, U.soleil.value ? 2.6 : 1, 0, .6);
}
function ruban(d, G, gr, bas, trou) {
  const A = G.attributes.position.array, dx = d.x - P.x, dz = d.z - P.z, l = Math.hypot(dx, dz), y = f => (P.alt + (d.arrivee - P.alt) * f) / K - .03 - bas * .1; let k = 0;
  for (let i = 0; i < 41; i++) { const f = i / 41, g = f + (trou || 1) / 41, w = q => (.5 + q * l / K * .6) * .0026 * gr, p = (q, s) => { A[k++] = (P.x + dx * q) / K - dz / l * w(q) * s; A[k++] = y(q); A[k++] = (P.z + dz * q) / K + dx / l * w(q) * s; }; p(f, -1); p(g, -1); p(f, 1); p(g, -1); p(g, 1); p(f, 1); }
  G.attributes.position.needsUpdate = true;
}
// Trajectoire au cap tenu : ruban plein, noir bordé de blanc, posé sur la descente à la finesse réglée
const ruT = (c, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 18), 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, depthWrite: false })); m.frustumCulled = false; m.visible = false; m.renderOrder = o; monde.add(m); return m; }, trajB = ruT(0xffffff, 6), traj = ruT(0x0b57d0, 7);
function tracerTraj() {
  const L = capG.attributes.position.array, n = capG.drawRange.count, a = P.cap * R, nx = Math.cos(a), nz = Math.sin(a), ox = P.x / K - L[0], oy = P.alt / K - .04 - L[1], oz = P.z / K - L[2];
  for (const [m, g] of [[trajB, .0125], [traj, .0075]]) { const A = m.geometry.attributes.position.array; let k = 0; const p = (i, s) => { const w = (.5 + i * .9) * g, x = L[i * 3] + ox, z = L[i * 3 + 2] + oz; A[k++] = x + nx * w * s; A[k++] = L[i * 3 + 1] + oy; A[k++] = z + nz * w * s; };
    for (let i = 0; i < n - 1; i++) { p(i, -1); p(i + 1, -1); p(i, 1); p(i + 1, -1); p(i + 1, 1); p(i, 1); } m.geometry.setDrawRange(0, k / 3); m.geometry.attributes.position.needsUpdate = true; }
}
// Une seule question : vers où aller. XCTrack reste l'instrument de vol de Jean : ni vario, ni altitude, ni vitesse ici
function bandeau() {
  const s = cible !== null ? slots[cible] : slots.find(q => q && q.t === mieux) || slots.find(Boolean), d = s?.d, pl = `Plafond prévu ${res.plafond ? nf(Math.round(res.plafond / 50) * 50) + ' m' : 'aucun'}`; let h;
  if (!d) h = `<p>${vide.textContent}</p>`; else { const b = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`; h = `<svg viewBox="0 0 30 30" role="img" aria-label="${Math.abs(d.ecart) < 10 ? 'Tout droit' : `Tourner de ${nf(Math.abs(d.ecart))} degrés à ${d.ecart < 0 ? 'gauche' : 'droite'}`}"><path d="M15 1 L26 28 L15 21 L4 28Z" transform="rotate(${Math.round(d.ecart)} 15 15)"/></svg>` + b('+' + nf(Math.max(0, d.va), 1), couche() ? 'm/s' : 'm/s prévus') + (d.dist < 300 ? b('Ici', 'vous y êtes') : b(nf(d.dist / 1000, 1) + ' km', couche() ? '' : 'distance') + b(nf(Math.max(0, Math.round(d.sous / 10) * 10)) + ' m', couche() ? 'sol' : 'sol à l’arrivée')); }
  $('hud').className = d && d.dist >= 300 && (d.etat === 'juste' || d.etat === 'bas') ? 'ju' : d ? '' : 'rien'; const perdu = P.reel && !REJ?.fini && tempsVol() - P.recu > 15000; h += `<em><span>${pl}</span>${[[perdu, 'GPS perdu', 'al'], [!perdu && P.reel && P.flou, 'GPS imprécis', 'al'], [alerter.texte, alerter.texte, 'al'], [bandeau.abri, 'Sous le vent', 'no']].filter(q => q[0]).map(q => `<i class="${q[2]}">${q[1]}</i>`).join('')}</em>`; if (bandeau.h !== h) { bandeau.h = h; $('hud').innerHTML = h; } $('bloc').style.top = $('hud').offsetHeight + 8 + 'px';
}
let villages = [], montres = new Set();
function hud() {
  const ab = Modele.abrite(T, res.aero, P.x, P.z, P.alt) > .35; bandeau.abri = ab; res.plusTard?.(); devL = Modele.devant(res, P);
  majChoix(); bandeau();
  // Repères devant soi : deux sommets et un village ; ceux déjà affichés sont gardés en priorité, pour que les noms ne sautent pas
  const dv = (L, n) => L.map(o => { const d = Math.hypot(o.x - P.x, o.z - P.z), e = ((Math.atan2(o.x - P.x, -(o.z - P.z)) / R - P.cap + 540) % 360) - 180; return { ...o, d, e, o }; }).filter(o => o.d > 400 && o.d < 12000 && Math.abs(o.e) < (innerWidth > innerHeight ? 36 : 21)).map(o => (o.n = o.d / (o.iso + 1) * (montres.has(o.o) ? .6 : 1), o)).sort((a, b) => a.n - b.n).slice(0, n);
  if (hud.T !== T) { hud.T = T; villages = T.noms.v.map(a => { const [x, z] = versXZ(a[0], a[1], T); return { x, z, y: T.alt(x, z), nom: a[2], iso: a[3] * 1.5, v: 1 }; }).filter(a => Math.abs(a.x) < 11800 && Math.abs(a.z) < 11800); for (const q of villages) q.h = q.y; }
  const dl = [...dv(sommets.filter(o => o.nom), 2), ...dv(villages, 1)]; montres = new Set(dl.map(o => o.o));
  for (const e of $('lab').querySelectorAll('.som')) e.remove(); $('lab').append(...dl.map(o => { const e = document.createElement('div'); e.className = 'som' + (o.v ? ' v' : ''); e.textContent = o.v ? o.nom : `▲ ${o.nom} ${nf(o.y)}`; e.p = { x: o.x, y: o.h, z: o.z }; return e; }));
  // Trajectoire à la finesse réglée, vent compris, jusqu'au sol
  const A = capG.attributes.position.array, c = P.cap * R; let y = P.alt, fin = 61, x = P.x, z = P.z; const vv = 10 + (res.vent.u * Math.sin(c) + res.vent.v * Math.cos(c)) * .7, f = Modele.reglage.finesse * Math.max(.25, vv / 10); for (let i = 0; i < 61; i++) { A.set([x / K, y / K - .04, z / K], i * 3); if (y < T.alt(x, z)) { fin = i + 1; break; } x += Math.sin(c) * 150; z -= Math.cos(c) * 150; y -= 150 / f; } capG.setDrawRange(0, fin); capG.attributes.position.needsUpdate = true;
}
// Téléphone lent : la finesse de l'image baisse par paliers tant que l'affichage reste sous 20 images par seconde
let nIm = 0, sIm = 0; function alleger(ms) { if (!(ms > 0)) return; sIm += Math.min(ms, 1000); if (++nIm < 5 || (nIm < 30 && sIm < 3000)) return; const m = sIm / nIm, r = rd.getPixelRatio(); nIm = sIm = 0; if (m > 50 && r > .6) { rd.setPixelRatio(Math.max(.6, r * .75)); taille(); } else if (m > 50) U.leger.value = 1; }
// Vue carte : noms des sommets, cols et localités, les plus marquants d'abord, sans se chevaucher ni passer derrière une montagne
let lieux = null, tRep = 0;
function reperes(t) {
  if (!lieux) { const F = (L, type, poids) => L.map(a => { const [x, z] = versXZ(a[0], a[1], T); return { x, z, y: T.alt(x, z), type, nom: a[2], alt: type === 'v' ? 0 : a[3], poids: poids(a) }; }).filter(a => Math.abs(a.x) < 11700 && Math.abs(a.z) < 11700);
    lieux = [...F(T.noms.s, 's', a => a[4] + a[3] / 4000), ...F(T.noms.c, 'c', () => 2.4), ...F(T.noms.v, 'v', a => a[3] ? 3 + a[3] * 1.5 : 1.5)].sort((a, b) => b.poids - a.poids); $('lab').replaceChildren(); }
  if (t - tRep > 250) { tRep = t; const vus = [], choisis = new Set(), max = innerWidth < 900 ? 9 : 20, bas = $('bas').getBoundingClientRect(), c = cam.position; let essais = 0;
    for (const q of lieux) { if (choisis.size >= max || essais > 160) break; const [x, y, w] = ecran(q.x, q.y, q.z), l = q.nom.length * 7.5 + 40, Y = y - 14; if (w > 1 || x < l / 2 || x > innerWidth - l / 2 || Y < 70 || Y > (innerWidth < 900 ? bas.top : innerHeight) - 14 || vus.some(v => Math.abs(v[0] - x) < (v[2] + l) / 2 + 6 && Math.abs(v[1] - Y) < 26)) continue;
      essais++; let ok = true; for (let i = 1; i < 20 && ok; i++) { const f = 1 - (i / 20) ** 2, X = c.x + (q.x / K - c.x) * f, Z = c.z + (q.z / K - c.z) * f; if (Math.abs(X) < 119 && Math.abs(Z) < 119 && T.alt(X * K, Z * K) > (c.y / E + (q.y / K - c.y / E) * f) * K + 30) ok = false; } if (!ok) continue; choisis.add(q); vus.push([x, Y, l]); }
    for (const e of [...$('lab').children]) if (!choisis.has(e.q)) e.remove(); else choisis.delete(e.q);
    for (const q of choisis) { const e = document.createElement('div'); e.className = 'som ' + q.type; e.q = q; e.textContent = (q.type === 's' ? '▲ ' : q.type === 'c' ? ')( ' : '') + q.nom + (q.alt ? ' ' + nf(q.alt) : ''); $('lab').append(e); } }
  for (const e of $('lab').children) { if (!e.q) continue; const [x, y] = ecran(e.q.x, e.q.y, e.q.z); e.style.transform = `translate(${x}px,${y - 14}px) translate(-50%,-50%)`; }
}
function image(t) {
  requestAnimationFrame(image); if (!res || document.hidden) { image.t = 0; return; } alleger(t - image.t); const dt = Math.min(.1, (t - (image.t || t)) / 1000); image.t = t; if (Math.abs(E - Evise) > .004) etirer(E + (Evise - E) * Math.min(1, dt * 1.5)); matCol.uniforms.t.value = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : t / 1000;
  if (REJ?.fin && S.mode === 'vol') avancer(Math.min(1000, t - (image.l || t)));
  if (S.mode === 'vol' && P) {
    if (P.reel) { const q = P.cible, f = 1 - Math.exp(-dt * 2.5 * allure()); P.x += (q.x - P.x) * f; P.z += (q.z - P.z) * f; P.alt += (q.alt - P.alt) * f; P.cap = (P.cap + (((q.cap - P.cap + 540) % 360) - 180) * f + 360) % 360;  } else if (!P.pose) { for (let i = 0; i < vit; i++) voler(dt); const m = !chargement && !barreTuile && mieuxPlacer(P.x, P.z); if (m) { recentrer(...m).catch(e => { console.warn(e); barreTuile = true; }); } } if (P.pose && !P.reel && gps === null) { info('Posé. Touchez Carte puis Vol pour repartir.'); }
    const a = P.cap * R, rx = P.x / K, ry = P.alt / K * E, rz = P.z / K; voile.position.set(rx, ry, rz); voile.rotation.set(0, -a, barre * -.45);
    if (!cv.init) { cv.init = true; cv.a = a; cv.az = cv.el = 0; } let da = ((a - cv.a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; cv.a += da * Math.min(1, dt * 2.5); if (!doigts.size) { cv.az *= 1 - Math.min(1, dt * .8); cv.el *= 1 - Math.min(1, dt * .8); }
    const b = cv.a + cv.az, D = .5, e = (innerHeight > innerWidth ? .33 : .26) + cv.el; cam.position.set(rx - Math.sin(b) * D * Math.cos(e), ry + D * Math.sin(e) + .02, rz + Math.cos(b) * D * Math.cos(e)); const g = T.alt(cam.position.x * K, cam.position.z * K) / K * E + .12; if (cam.position.y < g) cam.position.y = g; cam.near = .05; cam.lookAt(rx + Math.sin(b) * 2, ry + .22 - 2 * Math.tan(cv.el * .8), rz - Math.cos(b) * 2); cam.updateProjectionMatrix();
    { const q = Math.min(2, (t - (image.l || t)) / 1000); image.l = t; lisser(P.reel ? q * allure() : dt * vit); } if (t - tHud > 400) { tHud = t; hud(); } tracerCible(); tracerTraj(); tracerNoyau(); Cercle.tracer(t, dt);
  } else { cam.near = 1; cam.position.set(o.x + Math.sin(o.a) * Math.cos(o.e) * o.d, o.y + Math.sin(o.e) * o.d, o.z + Math.cos(o.a) * Math.cos(o.e) * o.d); const g = T.alt(cam.position.x * K, cam.position.z * K) / K * E + 2; if (cam.position.y < g) cam.position.y = g; cam.lookAt(o.x, o.y, o.z); cam.updateProjectionMatrix(); }
  voute.position.copy(cam.position); voute.scale.setScalar(cam.far * .5); cam.updateMatrixWorld(); if (S.mode === 'vol') { const vus = []; { const b = $('bloc').getBoundingClientRect(); if (b.width) vus.push([b.left + b.width / 2, b.top + b.height / 2, b.width, b.height]); } for (const e of $('lab').children) {
      const q = e.p ? [e.p.x, e.p.y, e.p.z] : e.d.t.axe[12]; let [x, y, w] = ecran(q[0], q[1], q[2]); if (e.d && U.soleil.value) for (let k = 11; k > 2 && !(w < 1 && x > 34 && x < innerWidth - 34 && y > (couche() ? 70 : 150)); k--) [x, y, w] = ecran(...e.d.t.axe[k]); const l = e.l || (e.l = e.offsetWidth), so = U.soleil.value, h = so ? e.h || (e.h = e.offsetHeight) : e.classList.contains('un') ? 36 : 28;
      let ok = w < 1 && x > 0 && x < innerWidth && (!e.p || (y < innerHeight - ($('cmd').offsetHeight || 60) - 30 && y > $('hud').offsetHeight + 24)); if (e.d && !ok) { ok = true; x = e.d.ecart < 0 ? 0 : innerWidth; y = couche() ? 90 : 190; } if (e.d) e.dataset.b = w < 1 && x > 0 && x < innerWidth ? '' : e.d.ecart < 0 ? 'g' : 'd'; if (e.p && ok) { const c = cam.position; for (let i = 1; i < 12 && ok; i++) { const f = i / 13; if (T.alt((c.x + (q[0] / K - c.x) * f) * K, (c.z + (q[2] / K - c.z) * f) * K) > (c.y / E + (q[1] / K - c.y / E) * f) * K + 25) ok = false; } }
      x = clamp(x, l / 2 + 6 + (e.d && so && innerHeight < 560 && vus[0] ? vus[0][0] + vus[0][2] / 2 : 0), innerWidth - l / 2 - 6); y = e.p ? y - 14 : clamp(y - 18, so ? $('hud').offsetHeight + h / 2 + 10 : 152, couche() ? innerHeight - 78 : innerHeight * (so ? .7 : .5)); const bute = () => vus.some(v => Math.abs(v[0] - x) < (v[2] + l) / 2 + 4 && Math.abs(v[1] - y) < (v[3] + h) / 2 + 2);
      if (e.p) { if (bute()) ok = false; } else for (let i = 0; i < (so ? 26 : 6) && ok && bute(); i++) y += 12; if (ok) vus.push([x, y, l, h]); e.style.visibility = ok ? '' : 'hidden'; e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; } }
  else reperes(t);
  rd.render(sc, cam);
}
const echec = e => { console.error(e); if (T) { $('att').hidden = true; $('chaine').hidden = true; const t = web ? 'Cette région n’est pas enregistrée dans le téléphone et le réseau ne répond pas.' : 'Cette carte n’a pas pu être ouverte. Réessayez.'; if (S.mode === 'vol') info(t); else $('msg').textContent = t; return; } $('att').hidden = false; $('att').textContent = web ? 'Aucune région n’est enregistrée dans le téléphone et le réseau ne répond pas.' : 'Le relief n’a pas pu être chargé. Rechargez la page.'; };
/* ---------- version web : cartes enregistrées dans le téléphone ---------- */
let INV = null, enCours = null; const mo = n => nf(n / 1e6) + ' Mo';
const adresse = f => new URL(f, location.href).href;
// Vérifie chaque fichier : le téléphone peut en effacer
async function etatRegion(m) { const c = await caches.open('cartes'), k = new Set((await c.keys()).map(r => r.url)), n = INV[m].fichiers.filter(f => k.has(adresse(f[0]))).length, v = JSON.parse(localStorage.getItem('regions') || '{}')[m]; return { n, total: INV[m].fichiers.length, complet: n === INV[m].fichiers.length, ancien: n > 0 && !!v && v !== INV[m].v }; }
// L'appli s'appelait « thermiques » : au premier passage à la nouvelle adresse, les cartes et la météo déjà enregistrées sont reprises, fichier par fichier
async function reprendre() {
  const ici = new URL('./', location.href), vieux = new URL('../thermiques/', ici).href; if (!ici.pathname.endsWith('/thermaps/') || !(await caches.has('cartes'))) return;
  const c = await caches.open('cartes'), L = (await c.keys()).filter(r => r.url.startsWith(vieux + 'data/') || r.url.startsWith(vieux + 'prevision/')); let n = 0;
  const file = L.slice(), un = async () => { for (let r; r = file.shift();) { const k = ici.href + r.url.slice(vieux.length); if (!(await c.match(k))) { const v = await c.match(r); if (v) await c.put(k, v); } await c.delete(r); if (++n % 5 === 0) { $('hors').hidden = false; $('hors').textContent = `Reprise de vos cartes : ${Math.round(n / L.length * 100)} %`; } } }; await Promise.all([un(), un(), un(), un(), un(), un(), un(), un()]);
  if (L.length || (await navigator.serviceWorker.getRegistrations()).some(r => r.scope === vieux)) for (const u of [vieux, vieux + 'index.html']) await c.put(u, new Response(`<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${ici.href}"><a href="${ici.href}">Thermaps</a>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })); // l'ancienne icône mène ici
}
async function preparerWeb() {
  await navigator.serviceWorker.register('sw.js'); await reprendre().catch(e => console.warn(e)); INV = await lireJson('cartes.json'); $('hors').hidden = false; $('hors').onclick = () => { $('regions').hidden = false; listeRegions(); }; $('rfin').onclick = () => { $('regions').hidden = true; }; await resumer(); setTimeout(autoPrev, 4000); completer().catch(e => console.warn(e));
}
async function resumer() {
  if (!INV) return; const E = await Promise.all(Object.keys(INV).map(etatRegion)), n = E.filter(e => e.complet).length, k = MA && E[Object.keys(INV).indexOf(MA)]?.complet, nom = MA && MASSIFS[MA].nom;
  $('hors').textContent = k ? PREV?.m === MA ? `${nom} : météo ${Math.round(PREV.f * 100)} %` : valable(REG) ? `${nom} : cartes et météo prêtes` : `${nom} : cartes prêtes, météo à enregistrer` : n ? `Cartes hors réseau : ${n} région${n > 1 ? 's' : ''} sur ${E.length}` : 'Enregistrer des cartes';
}
async function listeRegions() {
  const p = await navigator.storage?.persisted?.().catch(() => false), pret = !!(await caches.keys()).find(k => k.startsWith('appli-')), L = [];
  for (const m in INV) { const e = await etatRegion(m), li = document.createElement('li'), t = document.createElement('div'), b = document.createElement('button'), a = enCours?.m === m; t.innerHTML = `<b>${MASSIFS[m].nom}</b><span></span>`; t.lastChild.textContent = a ? `${Math.round(enCours.fait / INV[m].octets * 100)} % reçu` : e.complet ? (e.ancien ? 'Enregistrée, mise à jour disponible' : 'Enregistrée et vérifiée') : e.n ? `Incomplète : ${e.n} fichiers sur ${e.total}` : mo(INV[m].octets); if (e.complet && !a) t.lastChild.className = 'ok'; else if (e.n && !a) t.lastChild.className = 'non';
    b.textContent = a ? 'Arrêter' : e.complet && !e.ancien ? 'Effacer' : e.n && !e.ancien ? 'Compléter' : e.ancien ? 'Mettre à jour' : 'Enregistrer'; b.disabled = !!enCours && !a; b.onclick = () => a ? enCours.stop.abort() : e.complet && !e.ancien ? effacer(m) : enregistrer(m, e.ancien); li.append(t, b); if (e.complet && !a) { const D = m === MA ? valable(REG) && [REG.run] : (d => d && d[1] > Date.now() - 36e5 && d)(dates()[m]), x = document.createElement('span'), y = document.createElement('button'), ici = PREV?.m === m; x.textContent = ici ? `Météo : ${Math.round(PREV.f * 100)} % reçu` : D ? `Météo enregistrée ${quand(D[0])}` : 'Météo du jour pas enregistrée'; x.className = ici ? '' : D ? 'ok' : 'non'; y.textContent = 'Météo'; y.setAttribute('aria-label', 'Enregistrer la météo, ' + MASSIFS[m].nom); y.disabled = !!PREV; y.onclick = () => enregistrerPrev(m).then(() => { if (prevEchec) $('re').textContent = prevQuota ? 'Le service météo a atteint sa limite de demandes gratuites. Réessayez plus tard.' : 'La météo n’a pas pu être enregistrée. Vérifiez le réseau et réessayez.'; }); li.append(x, y); x.classList.add('pv'); } L.push(li); }
  $('rl').replaceChildren(...L); $('rp').textContent = !pret ? 'L’appli elle-même n’est pas encore enregistrée. Gardez le réseau et rouvrez cette liste dans un instant.' : p ? 'Le téléphone s’est engagé à garder ces cartes.' : 'Le téléphone peut effacer ces cartes s’il manque de place. Rouvrez cette liste avant chaque vol pour vérifier.';
}
// Massif enregistré avant l'ajout des routes et rivières : ce petit fichier est ajouté sans rien demander
async function completer() {
  if (navigator.onLine === false) return; const c = await caches.open('cartes'), k = new Set((await c.keys()).map(r => r.url)); let n = 0;
  for (const m in INV) { const L = INV[m].fichiers, q = L.filter(f => !k.has(adresse(f[0]))); if (q.length !== 1 || L.length < 2 || !q[0][0].endsWith('/lignes.gz')) continue; const r = await fetch(q[0][0] + '?direct=' + INV[m].v); if (!r.ok) continue; const b = await r.arrayBuffer(); if (b.byteLength !== q[0][1]) continue; await c.put(adresse(q[0][0]), new Response(b, { headers: { 'Content-Type': 'application/octet-stream' } })); n++; }
  if (n) await resumer();
}
async function effacer(m) { const c = await caches.open('cartes'); for (const f of INV[m].fichiers) await c.delete(adresse(f[0])); await c.delete(clePrev(m)); if (m === MA) REG = null; const v = JSON.parse(localStorage.getItem('regions') || '{}'); delete v[m]; localStorage.setItem('regions', JSON.stringify(v)); await resumer(); listeRegions(); }
async function enregistrer(m, tout) {
  if (enCours) return; enCours = { m, fait: 0, stop: new AbortController() }; navigator.storage?.persist?.().catch(() => { }); $('re').textContent = ''; listeRegions(); let vu = 0;
  try {
    const c = await caches.open('cartes'), k = new Set((await c.keys()).map(r => r.url)), file = INV[m].fichiers.slice(), un = async () => { for (let f; f = file.shift();) { if (tout || !k.has(adresse(f[0]))) { const r = await fetch(f[0] + '?direct=' + INV[m].v, { signal: enCours.stop.signal }); if (!r.ok) throw new Error(f[0] + ' ' + r.status); const b = await r.arrayBuffer(); if (b.byteLength !== f[1]) throw new Error('fichier incomplet ' + f[0]); await c.put(adresse(f[0]), new Response(b, { headers: { 'Content-Type': f[0].endsWith('.json') ? 'application/json' : f[0].endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream' } })); } enCours.fait += f[1]; if (Date.now() - vu > 700) { vu = Date.now(); listeRegions(); } } };
    await Promise.all([un(), un(), un(), un()]); const v = JSON.parse(localStorage.getItem('regions') || '{}'); v[m] = INV[m].v; localStorage.setItem('regions', JSON.stringify(v));
  } catch (e) { enCours.stop.abort(); if (e.name !== 'AbortError') { console.warn(e); $('re').textContent = e.name === 'QuotaExceededError' ? 'Plus assez de place dans le téléphone.' : 'Téléchargement interrompu. Touchez « Compléter » pour reprendre.'; } }
  enCours = null; await resumer(); listeRegions(); if ((await etatRegion(m)).complet) filePrev = filePrev.then(() => enregistrerPrev(m));
}
(async () => {
  [CENTRES, DECOS] = await Promise.all([lireJson('data/zones.json'), lireJson('data/decos.json')]); for (const m in MASSIFS) { const b = document.createElement('button'); b.value = m; b.textContent = MASSIFS[m].nom; b.onclick = () => ouvrirMassif(m).then(() => carteChaine(true)).catch(echec); $('cm').append(b); }
  let lieu = null; try { lieu = JSON.parse(localStorage.getItem('lieu')); } catch { } if (!Array.isArray(lieu) || !Object.keys(MASSIFS).some(m => dansMassif(m, lieu[0], lieu[1]))) lieu = null;
  // Sans réseau, on ouvre la dernière région vue ou, à défaut, la première enregistrée
  let ouvert = false; for (const m of new Set([lieu ? massifPour('', lieu[0], lieu[1]) : 'pyrenees', ...Object.keys(MASSIFS)])) { try { await ouvrirMassif(m); ouvert = true; if (lieu ? !dansMassif(m, lieu[0], lieu[1]) : m !== 'pyrenees') { const d = DECOS.find(d => dansMassif(m, d[0], d[1]) && auBord(m, d[0], d[1]) > 13); lieu = [d[0], d[1], d[2]]; } break; } catch (e) { console.warn(e); } } if (!ouvert) throw new Error('aucune région');
  METEO = { louron: meteoDe(...(lieu || CENTRES.louron)) };
  const j = joursDispo(), now = new Date(), auj = fmtC.format(now), f = j.filter(x => x > auj || (x === auj && heureLoc(now) < 17)); S.jour = f[0] || null; $('mois').value = now.getMonth();
  taille(); if (lieu) await charger(`p${(+lieu[0]).toFixed(3)},${(+lieu[1]).toFixed(3)}`, +lieu[0], +lieu[1], null, String(lieu[2])); else await charger('louron'); taille(); requestAnimationFrame(image);
  let ev = 0; try { ev = +localStorage.getItem('envol'); } catch { } if (ev && Date.now() - ev < 18e5 && !$('gps').hidden) { mode('vol'); $('gps').click(); }
  if (web) preparerWeb().catch(console.warn);
})().catch(echec);
window.__app = { rd, get DECOS() { return DECOS; }, allerDeco, borner, dansMassif, MASSIFS, recentrer, charger, versLL, convertir, urlMeteo, PTS, get T() { return T; }, get METEO() { return METEO; }, actualiser, S, get P() { return P; }, get res() { return res; }, get dev() { return devL; }, slots, get cible() { return cible; }, get route() { return routeC; }, get spire() { return spire; }, Trace, o, get REJ() { return REJ; }, libre, get tenu() { return tenu; }, get soleilH() { return $('heure').value; } };
}

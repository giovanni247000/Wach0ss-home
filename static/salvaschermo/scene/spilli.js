/* Wach0ss Home - SALVASCHERMO: scena "Spilli" (01/12/2026)
   Una parete di migliaia di spilli d'acciaio lucidato (il giocattolo "pin art") in una stanza buia: una lampada calda
   radente gira piano attorno alla parete, una luce fredda di taglio riempie le ombre. Onde morbide passano fra gli
   spilli come mani che premono da dietro; a ogni giro (un minuto) l'ORA DI CASA emerge in rilievo, spillo dopo spillo,
   resta, poi si ritira e tornano le onde. Quando cambia il minuto si muovono solo gli spilli che servono.
   Tecnica: WebGL puro, tre passate.
   1) ombre: un pixel per spillo; si cammina verso la lampada sopra il campo delle altezze (ombre radenti, occlusione);
   2) la parete: spilli ISTANZIATI (ANGLE_instanced_arrays; piano B: copie a blocchi), altezza calcolata nel vertex
      shader da attributi per istanza (posto, maschere delle cifre vecchia e nuova) e da poche uniform; disegnata in
      una tessitura con la sfocatura voluta nell'alfa;
   3) ritocco: profondita' di campo (nitida attorno all'ora), vignettatura, grana. */
(function () {
  'use strict';

  var FILA = 0.8660254;   // distanza fra due file di spilli (griglia esagonale, passo 1)
  var RAGGIO = 0.42;      // raggio di uno spillo
  var RIPOSO = 1.0;       // di quanto sporge la punta a riposo
  var CIFRE = 5.0;        // di quanto avanzano gli spilli delle cifre
  var CORSA = 9.0;        // corsa massima delle onde
  var CICLO = 60;         // un giro: cifre ferme (0..40), discesa, onde, salita (54..60)
  var CAPO = 14;          // altezza delle cifre, in spilli
  var SPOSTA = [2, 1.2];  // a ogni giro le cifre si spostano un poco (al massimo questo): niente immagine fissa per ore

  function liscio(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }

  // ------------------------------------------------------------------ GLSL: altezza di uno spillo
  // (identica nel vertex shader degli spilli e nella passata delle ombre)
  var GLSL_ALTEZZA = [
    'uniform vec4 uB0; uniform vec4 uB1; uniform vec4 uB2; uniform vec4 uB3;',  // bolle: centro, 1/raggio^2, altezza
    'uniform vec4 uOnda;',     // mareggiata: vettore d'onda, fase, altezza
    'uniform vec4 uOndaE;',    // inviluppo della mareggiata: direzione, centro, 1/larghezza^2
    'uniform vec4 uPassa;',    // brivido che attraversa le cifre ferme: direzione, posizione, altezza
    'uniform vec4 uA0; uniform vec4 uA1; uniform vec4 uA2;',   // anelli che si allargano (gocce): centro, raggio, altezza
    'uniform vec4 uSal; uniform vec4 uSalB;',   // salita delle cifre: origine, direzione | radiale, lentezza, sparpaglio, tempo
    'uniform vec4 uDis; uniform vec4 uDisB;',   // discesa delle cifre: come sopra
    'uniform vec4 uMor;',      // cambio dell'ora: tempo dal cambio, lentezza, x di partenza
    'uniform vec4 uForma;',    // riposo, altezza delle cifre, corsa delle onde
    'float bolla(vec2 p, vec4 b) { vec2 d = p - b.xy; float q = dot(d, d) * b.z; return b.w * exp(-q * q); }',
    // anello doppio (goccia): una cresta e, dietro, una seconda piu' bassa
    'float anello(vec2 p, vec4 a) { float d = length(p - a.xy) - a.z, e = d + 6.0; return a.w * (exp(-d * d * 0.13) + 0.45 * exp(-e * e * 0.13)); }',
    // molla: da 0 a 1 con un piccolo rimbalzo
    'float molla(float x) { x = max(x, 0.0); return 1.0 - exp(-6.0 * x) * (cos(8.5 * x) + 0.706 * sin(8.5 * x)); }',
    'float scendi(float x) { x = clamp(x * 1.25, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }',
    // spinta: il colpetto che passa quando arriva il fronte
    'float spinta(float x) { x = max(x, 0.0) * 3.3; return x * exp(1.0 - x); }',
    'float ritardo(vec2 p, vec4 a, vec4 b, float r) { vec2 d = p - a.xy; return max(mix(dot(d, a.zw), length(d), b.x), 0.0) * b.y + r * b.z; }',
    'float altezza(vec2 p, float mA, float mB, float r) {',
    '  float w = bolla(p, uB0) + bolla(p, uB1) + bolla(p, uB2) + bolla(p, uB3);',
    '  float se = dot(p, uOndaE.xy) - uOndaE.z;',
    '  w += uOnda.w * (0.5 + 0.5 * sin(dot(p, uOnda.xy) - uOnda.z)) * exp(-se * se * uOndaE.w);',
    '  float sp = dot(p, uPassa.xy) - uPassa.z; w += uPassa.w * exp(-sp * sp * 0.06);',
    '  w += anello(p, uA0) + anello(p, uA1) + anello(p, uA2);',
    '  w = uForma.z * (1.0 - exp(-w / uForma.z));',
    '  float tS = uSalB.w - ritardo(p, uSal, uSalB, r);',
    '  float tD = uDisB.w - ritardo(p, uDis, uDisB, r);',
    '  float tM = uMor.x - max(p.x - uMor.z, 0.0) * uMor.y - r * 0.35;',
    '  float m = mix(mA, mB, molla(tM));',
    '  float c = molla(tS) * (1.0 - scendi(tD));',
    // (un filo di irregolarita': nessuno spillo e' perfetto, cosi' le punte prendono la luce in modo diverso)
    '  return uForma.x + w + (uForma.y + (r - 0.5) * 0.35) * c * m + 0.5 * (spinta(tS) + spinta(tD)) + 0.35 * c * spinta(tM) + (r - 0.5) * 0.08;',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------ GLSL: luce, nebbia, sfocatura voluta
  var GLSL_LUCE = [
    '#define R ' + RAGGIO.toFixed(3),
    'uniform vec3 uCam;',
    'uniform vec3 uLuce; uniform vec3 uMira; uniform vec3 uLuceCol; uniform vec4 uLuceK;',  // lampada calda
    'uniform vec3 uRiemp; uniform vec3 uRiempCol;',                                       // luce fredda di taglio
    'uniform vec4 uNeb; uniform vec3 uNebCol;',
    'uniform vec4 uSchermo;',      // larghezza, altezza, misura di un pixel a distanza 1, 1 = disegno diretto sullo schermo
    'uniform vec4 uFuoco;',        // zona nitida sulla parete: centro, 1/semiassi
    'uniform vec4 uForma2;',       // x: quanto le punte seguono la pendenza
    'uniform sampler2D uRum;',
    // quanta luce della lampada arriva in P: cono morbido e calo con la distanza
    'float lampada(vec3 P, out vec3 L) {',
    '  vec3 d = uLuce - P; float d2 = dot(d, d); L = d * inversesqrt(d2);',
    '  return smoothstep(uLuceK.x, uLuceK.y, dot(-L, uMira)) * uLuceK.z / (d2 + uLuceK.w);',
    '}',
    // acciaio lucidato: riflesso GGX (piu' un filo di diffusa)
    'vec3 brilla(vec3 N, vec3 V, vec3 L, float a2) {',
    '  vec3 H = normalize(L + V);',
    '  float NL = max(dot(N, L), 0.0), NV = max(dot(N, V), 0.001), NH = max(dot(N, H), 0.0), VH = max(dot(V, H), 0.0);',
    '  float dd = NH * NH * (a2 - 1.0) + 1.0;',
    '  float k = sqrt(a2) * 0.5;',
    '  float G = 0.25 / ((NL * (1.0 - k) + k) * (NV * (1.0 - k) + k));',
    '  vec3 F = vec3(0.62, 0.6, 0.58) + vec3(0.38, 0.4, 0.42) * pow(1.0 - VH, 5.0);',
    '  return (F * (a2 / (3.14159 * dd * dd) * G) + 0.012) * NL;',
    '}',
    // la stanza buia che si specchia negli spilli
    // (verso la stanza: buio, la lampada e la luce fredda; verso la parete: il campo di spilli illuminato)
    'vec3 ambiente(vec3 Rf, vec3 L, float lum, float lumCampo) {',
    '  vec3 c = vec3(0.006, 0.008, 0.013) * (1.2 + Rf.y);',
    '  float s = max(dot(Rf, L), 0.0);',
    '  c += uLuceCol * lum * (pow(s, 24.0) * 0.6 + s * s * 0.05);',
    '  float f = max(dot(Rf, uRiemp), 0.0); f *= f;',
    '  c += uRiempCol * (f * f * 0.5);',
    // il campo visto in direzione Rf: chiaro se guardo le facce che la lampada illumina, scuro e freddo controluce
    // (riflesso a specchio: una striscia calda netta, il resto quasi nero, una striscia fredda dal lato opposto)
    '  vec2 lh = normalize(L.xy + 1e-4), rh = normalize(-Rf.xy + 1e-4), fh = normalize(uRiemp.xy + 1e-4);',
    '  float fronte = clamp(0.5 + 0.5 * dot(rh, lh), 0.0, 1.0), freddo = clamp(0.5 + 0.5 * dot(rh, fh), 0.0, 1.0);',
    '  float f2 = fronte * fronte, f8 = f2 * f2; f8 *= f8; freddo *= freddo; freddo *= freddo * freddo;',
    '  vec3 campo = uLuceCol * lumCampo * (0.02 + 0.2 * f2 + 0.5 * f8) + uRiempCol * (0.01 + 0.5 * freddo);',
    '  return mix(campo, c, smoothstep(-0.35, 0.25, Rf.z));',
    '}',
    // foschia: uno strato scuro che sfiora la parete (le cifre ne escono) e un velo leggero scaldato dalla lampada
    'vec3 nebbia(vec3 col, vec3 P, float dc, vec3 V, float lum) {',
    '  col *= exp(-uNeb.x * exp(-max(P.z, 0.0) / uNeb.y) / max(V.z, 0.25));',
    '  return mix(col, uNebCol + uLuceCol * (lum * uNeb.w), 1.0 - exp(-uNeb.z * dc));',
    '}',
    // colore finale (curva filmica) e, nell'alfa, quanto sfocare: nitido attorno all'ora, morbido lontano
    'vec4 finale(vec3 c, vec3 P) {',
    '  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);',
    '  c = pow(max(c, vec3(0.0)), vec3(0.4545));',
    '  vec2 e = (P.xy - uFuoco.xy) * uFuoco.zw;',
    '  float sf = clamp((length(e) - 1.0) * 0.75, 0.0, 1.0);',
    '  if (uSchermo.w > 0.5) {',     // senza la passata di ritocco: vignettatura e grana qui
    '    vec2 q = gl_FragCoord.xy / uSchermo.xy - 0.5;',
    '    c *= clamp(1.0 - dot(q, q) * 1.2, 0.0, 1.0);',
    '    c += (texture2D(uRum, gl_FragCoord.xy / 256.0).r - 0.5) / 128.0;',
    '  }',
    '  return vec4(c, sf);',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------ shader
  var VS_SPILLI = [
    'precision highp float;',
    'attribute vec4 aV;      // vertice del modello: direzione (xy), 0 fondo / 1 cupola, quota sulla cupola',
    'attribute vec4 aPin;    // posto sulla parete (xy), texel nella tessitura delle ombre (zw)',
    'attribute vec4 aDati;   // maschera vecchia, maschera nuova, caso, caso2',
    'uniform mat4 uVP;',
    'uniform vec3 uCam; uniform vec3 uLuce; uniform vec3 uMira; uniform vec4 uLuceK; uniform vec4 uNeb;',
    '#define R ' + RAGGIO.toFixed(3),
    GLSL_ALTEZZA,
    'varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec4 vL; varying vec2 vF;',
    'void main() {',
    '  float h = altezza(aPin.xy, aDati.x, aDati.y, aDati.z);',
    '  float zc = h - R;',
    '  float z = mix(-0.4, zc, aV.z) + aV.w * R;',
    '  vec3 P = vec3(aPin.xy + aV.xy * R, z);',
    '  vP = P; vN = vec3(aV.xy * R, z - zc); vT = vec3(aPin.zw, aDati.w);',
    // luce della lampada e foschia cambiano pochissimo dentro uno spillo: si calcolano qui, per vertice
    '  vec3 dl = uLuce - P; float d2 = dot(dl, dl); vec3 L = dl * inversesqrt(d2);',
    '  vL = vec4(L, smoothstep(uLuceK.x, uLuceK.y, dot(-L, uMira)) * uLuceK.z / (d2 + uLuceK.w));',
    '  vec3 Vd = uCam - P; float dc = length(Vd);',
    '  vF = vec2(exp(-uNeb.x * exp(-max(z, 0.0) / uNeb.y) / max(Vd.z / dc, 0.25)), 1.0 - exp(-uNeb.z * dc));',
    '  gl_Position = uVP * vec4(P, 1.0);',
    '}'
  ].join('\n');

  var FS_SPILLI = [
    'precision highp float;',
    GLSL_LUCE,
    'uniform sampler2D uOmbre;',
    'varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec4 vL; varying vec2 vF;',
    'void main() {',
    '  vec4 om = texture2D(uOmbre, vT.xy);',
    // la punta si comporta come se seguisse la pendenza della superficie delle punte: le onde prendono la luce
    '  vec2 g = (om.ba - 0.5) * 8.0;',
    '  vec3 N = normalize(vec3(vN.xy, max(vN.z, 0.0)));',
    '  N = normalize(N + (normalize(vec3(-g, 1.0)) - vec3(0.0, 0.0, 1.0)) * uForma2.x * smoothstep(0.0, 0.25, vN.z));',
    '  vec3 Vd = uCam - vP; float dc = length(Vd); vec3 V = Vd / dc;',
    '  float sh = om.r * 14.0 - 2.0, aoH = om.g * 14.0, z = vP.z;',
    '  float ombra = smoothstep(sh - 0.2, sh + 0.2, z);',
    '  float ao = clamp((z - aoH + 2.2) / 2.5, 0.0, 1.0); ao = 0.08 + 0.92 * ao * ao * (3.0 - 2.0 * ao);',
    '  ao *= smoothstep(-0.4, 0.8, z);',
    // rugosita': un po' piu' morbida quando lo spillo e' piccolo sullo schermo (niente scintillii)
    '  float pf = dc * uSchermo.z / R;',
    '  float a2 = clamp(0.02 + vT.z * 0.012 + pf * pf * 0.25, 0.0, 0.6);',
    '  vec3 L = normalize(vL.xyz); float lum = vL.w;',
    '  vec3 col = brilla(N, V, L, a2) * uLuceCol * (lum * ombra);',
    '  col += brilla(N, V, uRiemp, min(a2 * 4.0 + 0.04, 0.7)) * uRiempCol * ao;',
    '  float NV = max(dot(N, V), 0.0);',
    // il campo illuminato si specchia in cio' che sporge (cifre, creste delle onde): il resto riflette spilli scuri
    '  float esposto = smoothstep(1.5, 4.2, z) * (0.35 + 0.65 * smoothstep(-0.6, 0.8, z - aoH));',
    '  col += ambiente(reflect(-V, N), L, lum * ombra, lum * esposto) * (0.6 + 0.4 * pow(1.0 - NV, 5.0)) * ao;',
    '  col = mix(col * vF.x, uNebCol + uLuceCol * (lum * uNeb.w), vF.y);',
    '  gl_FragColor = finale(col, vP);',
    '}'
  ].join('\n');

  var VS_TRI = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

  // passata delle ombre: un pixel per spillo. Ombra radente: si cammina verso la lampada sopra il campo delle
  // altezze e si cerca la quota del gambo sotto la quale lo spillo e' in ombra. Occlusione: altezza media dei vicini.
  var FS_OMBRE = [
    'precision highp float;',
    'uniform sampler2D uMaschera;',
    'uniform vec4 uGriglia;    // colonne, file, posto del primo spillo',
    'uniform vec3 uLuce;',
    GLSL_ALTEZZA,
    'vec4 maschera(vec2 cr) { return texture2D(uMaschera, (cr + 0.5) / uGriglia.xy); }',
    'float campo(vec2 p) {',
    '  vec4 m = maschera(vec2(p.x - uGriglia.z - 0.25, (p.y - uGriglia.w) / 0.8660254));',
    '  return altezza(p, m.r, m.g, m.b);',
    '}',
    'void main() {',
    '  vec2 cr = floor(gl_FragCoord.xy);',
    '  vec2 p = vec2(uGriglia.z + cr.x + 0.5 * mod(cr.y, 2.0), uGriglia.w + cr.y * 0.8660254);',
    '  vec4 m = maschera(cr);',
    '  float h = altezza(p, m.r, m.g, m.b);',
    '  vec2 dl = uLuce.xy - p; float dist = max(length(dl), 0.01); vec2 dir = dl / dist;',
    '  float tg = (uLuce.z - h) / dist;',
    '  float sh = -2.0, d = 0.8;',
    '  for (int i = 0; i < PASSI; i++) {',
    '    if (d > dist) break;',
    '    sh = max(sh, campo(p + dir * d) - 0.12 - d * tg);',
    '    d += 0.3 + d * 0.11;',
    '  }',
    // i sei vicini: altezza media (occlusione) e pendenza della superficie delle punte
    '  float h1 = campo(p + vec2(1.0, 0.0)), h2 = campo(p - vec2(1.0, 0.0)), h3 = campo(p + vec2(0.5, 0.866));',
    '  float h4 = campo(p - vec2(0.5, 0.866)), h5 = campo(p + vec2(-0.5, 0.866)), h6 = campo(p - vec2(-0.5, 0.866));',
    '  float ao = (h1 + h2 + h3 + h4 + h5 + h6) / 6.0;',
    '  vec2 g = vec2(h1 - h2 + 0.5 * (h3 - h4) - 0.5 * (h5 - h6), 0.866 * (h3 - h4 + h5 - h6)) / 3.0;',
    '  gl_FragColor = vec4(clamp((sh + 2.0) / 14.0, 0.0, 1.0), clamp(ao / 14.0, 0.0, 1.0), clamp(0.5 + g / 8.0, 0.0, 1.0));',
    '}'
  ].join('\n');

  // la lastra forata da cui escono gli spilli (un grande triangolo sul piano z = 0)
  var VS_LASTRA = [
    'attribute vec2 p;',
    'uniform mat4 uVP; uniform vec4 uEstesa;',
    'varying vec3 vP;',
    'void main() { vec3 P = vec3(uEstesa.xy + p * uEstesa.zw, 0.0); vP = P; gl_Position = uVP * vec4(P, 1.0); }'
  ].join('\n');

  var FS_LASTRA = [
    'precision highp float;',
    GLSL_LUCE,
    'uniform sampler2D uOmbre;',
    'uniform vec4 uGriglia;',
    'varying vec3 vP;',
    'void main() {',
    '  vec3 Vd = uCam - vP; float dc = length(Vd); vec3 V = Vd / dc;',
    '  vec3 L; float lum = lampada(vP, L);',
    '  vec2 cr = vec2(vP.x - uGriglia.z - 0.25, (vP.y - uGriglia.w) / 0.8660254);',
    '  vec4 om = texture2D(uOmbre, (cr + 0.5) / uGriglia.xy);',
    '  float sh = om.r * 14.0 - 2.0;',
    '  vec3 col = vec3(0.001, 0.0012, 0.0018) + uLuceCol * lum * 0.006 * smoothstep(sh - 0.3, sh + 0.3, 0.0);',
    '  col = nebbia(col, vP, dc, V, lum);',
    '  gl_FragColor = finale(col, vP);',
    '}'
  ].join('\n');

  // pulviscolo nel fascio della lampada: punti che vagano piano; fuori fuoco diventano dischi morbidi e piu' tenui
  var VS_POLVERE = [
    'precision highp float;',
    'attribute vec4 p;        // posto di base nella scatola (0..1) e fase',
    'attribute vec4 aQ;       // velocita\' intere (cosi\' dopo 600 s si torna al punto di partenza), frequenze dell\'ondeggiare',
    'uniform mat4 uVP;',
    'uniform vec4 uScatola;   // x, y, larghezza, altezza della scatola',
    'uniform vec4 uScatolaZ;  // z minima, spessore, tempo ridotto (0..1), diametro di base in pixel',
    'uniform vec3 uCam; uniform vec3 uLuce; uniform vec3 uMira; uniform vec4 uLuceK; uniform vec3 uLuceCol;',
    'uniform vec2 uFuocoP;    // distanza a fuoco, apertura (pixel)',
    'varying vec3 vCol; varying float vNit;',
    'void main() {',
    '  float ph = uScatolaZ.z * 6.2832;',
    '  vec2 q = fract(p.xy + aQ.xy * uScatolaZ.z + 0.012 * vec2(sin(ph * aQ.z + p.w * 6.28), cos(ph * aQ.w + p.w * 4.0)));',
    '  vec3 P = vec3(uScatola.xy + q * uScatola.zw, uScatolaZ.x + p.z * uScatolaZ.y);',
    '  vec3 d = uLuce - P; float d2 = dot(d, d); vec3 L = d * inversesqrt(d2);',
    '  float lum = smoothstep(uLuceK.x, uLuceK.y, dot(-L, uMira)) * uLuceK.z / (d2 + uLuceK.w);',
    '  vec3 V = normalize(P - uCam);',
    '  float avanti = 0.5 + 1.5 * pow(max(dot(V, L), 0.0), 4.0);',      // controluce brillano di piu'
    '  float bordo = smoothstep(0.0, 0.06, q.x) * smoothstep(1.0, 0.94, q.x) * smoothstep(0.0, 0.06, q.y) * smoothstep(1.0, 0.94, q.y);',
    '  float dc = length(P - uCam);',
    '  float sf = abs(1.0 - uFuocoP.x / dc) * uFuocoP.y;',
    '  float dia = clamp(uScatolaZ.w + 2.0 * sf, 1.0, 40.0);',
    '  gl_PointSize = dia;',
    '  vNit = clamp(1.0 - sf * 0.25, 0.0, 0.8);',
    '  vCol = uLuceCol * (lum * avanti * bordo * 0.55 * (0.3 + 0.7 * fract(p.w * 7.31))) * min(1.0, (uScatolaZ.w * uScatolaZ.w) / (dia * dia) * 2.0);',
    '  gl_Position = uVP * vec4(P, 1.0);',
    '}'
  ].join('\n');
  var FS_POLVERE = [
    'precision highp float;',
    'varying vec3 vCol; varying float vNit;',
    'void main() {',
    '  vec2 c = gl_PointCoord * 2.0 - 1.0; float r2 = dot(c, c);',
    '  if (r2 > 1.0) discard;',
    '  gl_FragColor = vec4(vCol * (1.0 - smoothstep(vNit, 1.0, r2)), 0.0);',
    '}'
  ].join('\n');

  // ritocco: profondita' di campo a raccolta (dischetto di campioni ruotato a caso per pixel), vignettatura, grana
  function fsRitocco(n) {
    var r = ['precision highp float;',
      'uniform sampler2D uScena; uniform sampler2D uRum;',
      'uniform vec4 uPasso;     // 1/larghezza, 1/altezza, raggio massimo in pixel, -',
      'uniform vec2 uRis;',
      'void main() {',
      '  vec2 uv = gl_FragCoord.xy * uPasso.xy;',
      '  vec4 c0 = texture2D(uScena, uv);',
      '  vec3 col = c0.rgb;',
      '  float r = c0.a * uPasso.z;',
      '  if (r > 0.5) {',
      '    float an = texture2D(uRum, gl_FragCoord.xy / 256.0).g * 6.2832;',
      '    vec2 cs = vec2(cos(an), sin(an)) * r;',
      '    mat2 M = mat2(cs.x, cs.y, -cs.y, cs.x);',
      '    vec3 acc = col; float ws = 1.0, w; vec4 s; vec2 sv, dentro;'];
    for (var i = 0; i < n; i++) {
      var rr = Math.sqrt((i + 0.5) / n), a = i * 2.39996323;
      var ox = (Math.cos(a) * rr).toFixed(4), oy = (Math.sin(a) * rr).toFixed(4);
      // il campione conta se la sua sfocatura arriva fin qui (cosi' le zone nitide non sbavano in quelle morbide)
      // (i campioni chiari pesano di piu': i bagliori fuori fuoco diventano dischi, come in fotografia)
      // (i campioni fuori dallo schermo non contano: niente macchie lungo i bordi)
      r.push('    sv = uv + M * vec2(' + ox + ', ' + oy + ') * uPasso.xy; s = texture2D(uScena, sv); dentro = step(vec2(0.0), sv) * step(sv, vec2(1.0));',
        '    w = clamp((s.a * uPasso.z - ' + rr.toFixed(4) + ' * r) + 1.0, 0.0, 1.0) * (1.0 + 6.0 * max(dot(s.rgb, vec3(0.4)) - 0.45, 0.0)) * dentro.x * dentro.y; acc += s.rgb * w; ws += w;');
    }
    r.push('    col = acc / ws;',
      '  }');
    // alone morbido attorno ai bagliori (due anelli di campioni, solo la parte piu' chiara)
    r.push('  vec3 alone = vec3(0.0);');
    for (i = 0; i < 10; i++) {
      var ra = i < 5 ? 4.0 : 10.0, aa = i * 1.2566 + (i < 5 ? 0.0 : 0.63);
      r.push('  alone += max(texture2D(uScena, uv + vec2(' + (Math.cos(aa) * ra).toFixed(3) + ', ' + (Math.sin(aa) * ra).toFixed(3) + ') * uPasso.xy * uPasso.w).rgb - 0.62, 0.0) * ' + (i < 5 ? '1.0' : '0.6') + ';');
    }
    r.push('  col += alone * 0.12;',
      '  vec2 q = gl_FragCoord.xy / uRis - 0.5;',
      '  col *= clamp(1.0 - dot(q, q) * 1.2, 0.0, 1.0);',
      '  col += (texture2D(uRum, gl_FragCoord.xy / 256.0).r - 0.5) / 128.0;',
      '  gl_FragColor = vec4(col, 1.0);',
      '}');
    return r.join('\n');
  }

  // ------------------------------------------------------------------ piccola algebra
  function croce(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norma(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function punto(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  // assi della camera che guarda il bersaglio da (yaw, pitch): f avanti, r destra, s su, dir dal bersaglio alla camera
  function assi(yaw, pitch) {
    var dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    var f = [-dir[0], -dir[1], -dir[2]], r = norma(croce(f, [0, 1, 0])), s = croce(r, f);
    return { f: f, r: r, s: s, dir: dir };
  }
  function matrice(E, a, fovy, asp, vicino, lontano) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (vicino - lontano);
    var P = [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (lontano + vicino) * nf, -1, 0, 0, 2 * lontano * vicino * nf, 0];
    var V = [a.r[0], a.s[0], -a.f[0], 0, a.r[1], a.s[1], -a.f[1], 0, a.r[2], a.s[2], -a.f[2], 0,
      -punto(a.r, E), -punto(a.s, E), punto(a.f, E), 1];
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      var x = 0; for (var k = 0; k < 4; k++) x += P[k * 4 + r] * V[c * 4 + k];
      o[c * 4 + r] = x;
    }
    return o;
  }

  window.whSalvaschermo.scena({
    id: 'spilli',
    three: false,
    nitidezza: 'media',
    crea: function (ctx) {
      var gl = ctx.gl, A = ctx.aiuti, casa = ctx.casa, caso = ctx.casuale;
      var W = ctx.larghezza, H = ctx.altezza, vivo = true;
      var qual = Math.max(0.5, Math.min(1, ctx.qualita || 1));
      var ist = gl.getExtension('ANGLE_instanced_arrays');
      var SEG = qual < 0.8 ? 6 : 8, PASSI = qual < 0.8 ? 16 : 24, RITOCCO = qual >= 0.75;

      // -------------------------------------------------------------- programmi
      function compila(tipo, src) {
        var s = gl.createShader(tipo);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
          var log = gl.getShaderInfoLog(s); gl.deleteShader(s);
          throw new Error('spilli, ' + (tipo === gl.VERTEX_SHADER ? 'vertex' : 'fragment') + ' shader: ' + log);
        }
        return s;
      }
      // il programma degli spilli lo faccio io: l'attributo per vertice deve stare al posto 0 (regola dell'istanziato)
      var progSpilli = gl.createProgram();
      (function () {
        var v = compila(gl.VERTEX_SHADER, VS_SPILLI), f = compila(gl.FRAGMENT_SHADER, FS_SPILLI);
        gl.attachShader(progSpilli, v); gl.attachShader(progSpilli, f);
        gl.bindAttribLocation(progSpilli, 0, 'aV'); gl.bindAttribLocation(progSpilli, 1, 'aPin'); gl.bindAttribLocation(progSpilli, 2, 'aDati');
        gl.linkProgram(progSpilli);
        if (!gl.getProgramParameter(progSpilli, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('spilli, link: ' + gl.getProgramInfoLog(progSpilli));
        gl.detachShader(progSpilli, v); gl.detachShader(progSpilli, f); gl.deleteShader(v); gl.deleteShader(f);
      })();
      var uS = A.uniformi(progSpilli);
      var progOmbre = A.programma(VS_TRI, FS_OMBRE.replace('PASSI', String(PASSI))), uO = A.uniformi(progOmbre);
      var progLastra = A.programma(VS_LASTRA, FS_LASTRA), uL = A.uniformi(progLastra);
      var progRitocco = A.programma(VS_TRI, fsRitocco(qual < 0.9 ? 12 : 18)), uR = A.uniformi(progRitocco);
      var rum = A.rumore(41);
      var progPolvere = A.programma(VS_POLVERE, FS_POLVERE), uP = A.uniformi(progPolvere), locQ = gl.getAttribLocation(progPolvere, 'aQ');
      var NPOLVERE = qual < 0.9 ? 140 : 260, bufPolvere = (function () {
        var r = caso(77), d = new Float32Array(NPOLVERE * 8);
        for (var i = 0; i < NPOLVERE; i++) {
          d[i * 8] = r(); d[i * 8 + 1] = r(); d[i * 8 + 2] = Math.pow(r(), 1.6); d[i * 8 + 3] = r();
          d[i * 8 + 4] = (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 2)); d[i * 8 + 5] = 1 + Math.floor(r() * 2);
          d[i * 8 + 6] = 3 + Math.floor(r() * 5); d[i * 8 + 7] = 2 + Math.floor(r() * 5);
        }
        return A.buffer(d);
      })();

      // -------------------------------------------------------------- il modello di uno spillo
      // gambo (dalla lastra all'inizio della cupola) + cupola: SEG spicchi, 40 triangoli con 8 spicchi
      var VPP = 3 * SEG + 1, mod = [], idx = [];
      (function () {
        var c50 = Math.cos(50 * Math.PI / 180), s50 = Math.sin(50 * Math.PI / 180), k, a;   // anello della cupola a 50 gradi
        for (k = 0; k < SEG; k++) { a = k / SEG * Math.PI * 2; mod.push(Math.cos(a), Math.sin(a), 0, 0); }
        for (k = 0; k < SEG; k++) { a = k / SEG * Math.PI * 2; mod.push(Math.cos(a), Math.sin(a), 1, 0); }
        for (k = 0; k < SEG; k++) { a = (k + 0.5) / SEG * Math.PI * 2; mod.push(Math.cos(a) * c50, Math.sin(a) * c50, 1, s50); }
        mod.push(0, 0, 1, 1);
        for (k = 0; k < SEG; k++) {
          var k1 = (k + 1) % SEG;
          idx.push(k, k1, SEG + k1, k, SEG + k1, SEG + k);                       // gambo
          idx.push(SEG + k, SEG + k1, 2 * SEG + k, 2 * SEG + k, SEG + k1, 2 * SEG + k1);   // fascia della cupola
          idx.push(2 * SEG + k, 2 * SEG + k1, 3 * SEG);                          // punta
        }
      })();
      var NIDX = idx.length;
      var bufModello = A.buffer(new Float32Array(mod)), bufIndici = A.buffer(new Uint16Array(idx), gl.ELEMENT_ARRAY_BUFFER);

      // -------------------------------------------------------------- le cifre (dalla tavolettaTesto)
      var glifi = null, scala = 0.1, centroY = 100, largoCifra = 10, GW = 160, GH = 200;
      function preparaGlifi() {
        glifi = {};
        var alto = 0, basso = 1, largo = 0;
        for (var c = 0; c <= 9; c++) {
          var tav = ctx.tavolettaTesto(String(c), GW, GH, { px: 150, peso: 800 });
          var d = tav.getContext('2d').getImageData(0, 0, GW, GH).data;
          var a = new Uint8Array(GW * GH), x0 = GW, x1 = -1, y0 = GH, y1 = -1;
          for (var y = 0; y < GH; y++) for (var x = 0; x < GW; x++) {
            var v = d[(y * GW + x) * 4]; a[y * GW + x] = v;
            if (v > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          glifi[c] = a;
          if (c === 0) { alto = y0; basso = y1 + 1; }       // lo zero fa da riferimento per l'altezza
          if (x1 >= x0) largo = Math.max(largo, x1 - x0 + 1);
        }
        if (!(basso > alto + 10)) { alto = 40; basso = 150; }
        scala = CAPO / (basso - alto); centroY = (alto + basso) / 2; largoCifra = Math.max(largo, 40) * scala;
        // bordi smussati: la cifra spinta da dietro ha i fianchi in pendenza (si vedono i gambi, la luce li accarezza)
        var rb = Math.max(1, Math.round(0.85 / scala));
        for (c = 0; c <= 9; c++) glifi[c] = sfoca(glifi[c], rb);
      }
      function sfoca(a, rb) {
        var t = new Float32Array(GW * GH), o = new Uint8Array(GW * GH), x, y, k, s;
        for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) {
          s = 0; for (k = -rb; k <= rb; k++) { var xx = Math.min(GW - 1, Math.max(0, x + k)); s += a[y * GW + xx]; }
          t[y * GW + x] = s / (2 * rb + 1);
        }
        for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) {
          s = 0; for (k = -rb; k <= rb; k++) { var yy = Math.min(GH - 1, Math.max(0, y + k)); s += t[yy * GW + x]; }
          o[y * GW + x] = Math.round(s / (2 * rb + 1));
        }
        return o;
      }
      function campionaGlifo(a, px, py) {
        if (px < 0 || py < 0 || px >= GW - 1 || py >= GH - 1) return 0;
        var x = Math.floor(px), y = Math.floor(py), fx = px - x, fy = py - y, i = y * GW + x;
        return ((a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + GW] * (1 - fx) + a[i + GW + 1] * fx) * fy) / 255;
      }

      // -------------------------------------------------------------- tessiture e bersagli di disegno
      function nuovoBuffer(dati, tipo) {
        var b = gl.createBuffer(); gl.bindBuffer(tipo || gl.ARRAY_BUFFER, b); gl.bufferData(tipo || gl.ARRAY_BUFFER, dati, gl.STATIC_DRAW);
        return b;
      }
      function tessituraVuota(w, h, dati) {
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, dati || null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      }
      // la scena intera va in una tessitura (colore + quanto sfocare), poi il ritocco la porta sullo schermo
      var S = null;
      function liberaScena() {
        if (!S) return;
        gl.deleteFramebuffer(S.fbo); gl.deleteTexture(S.tex); gl.deleteRenderbuffer(S.prof); S = null;
      }
      function preparaScena() {
        liberaScena();
        if (!RITOCCO) return;
        var s = { w: W, h: H, tex: tessituraVuota(W, H, null), fbo: gl.createFramebuffer(), prof: gl.createRenderbuffer() };
        gl.bindRenderbuffer(gl.RENDERBUFFER, s.prof);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H);
        gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.tex, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, s.prof);
        var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        S = s;
        if (!ok) { liberaScena(); RITOCCO = false; }      // piano B: si disegna dritto sullo schermo
      }

      // -------------------------------------------------------------- la griglia (dipende dalla forma dello schermo)
      var G = null;
      function liberaGriglia() {
        if (!G) return;
        [G.bufPin, G.bufDati, G.bufV, G.bufI].forEach(function (b) { if (b) gl.deleteBuffer(b); });
        if (G.texM) gl.deleteTexture(G.texM);
        if (G.texO) gl.deleteTexture(G.texO);
        if (G.fbo) gl.deleteFramebuffer(G.fbo);
        G = null;
      }
      function costruisci() {
        liberaGriglia();
        if (!glifi) preparaGlifi();
        var asp = W / H, due = asp < 0.9;
        // celle dei caratteri 'HH:MM' (in verticale due righe: ore sopra, minuti sotto)
        var GAP = CAPO * 0.13, DW = largoCifra + GAP, CW = CAPO * 0.42, celle = [], bw, bh;
        if (!due) {
          bw = 4 * DW + CW; var x = -bw / 2;
          [DW, DW, CW, DW, DW].forEach(function (cw, i) { celle.push({ x: x + cw / 2, y: 0, w: cw, i: i }); x += cw; });
          bh = CAPO;
        } else {
          var lg = CAPO * 0.42; bw = 2 * DW; bh = 2 * CAPO + lg;
          celle.push({ x: -DW / 2, y: (CAPO + lg) / 2, w: DW, i: 0 }, { x: DW / 2, y: (CAPO + lg) / 2, w: DW, i: 1 },
            { x: -DW / 2, y: -(CAPO + lg) / 2, w: DW, i: 3 }, { x: DW / 2, y: -(CAPO + lg) / 2, w: DW, i: 4 });
        }
        // camera: angolazione leggera che oscilla piano, piccolo carrello avanti e indietro; la distanza e' tale che
        // le cifre (anche spostate dal giro) stiano tutte nel quadro in ogni posa
        var C = due ? { fov: 46, yaw: 0.24, yawA: 0.06, pitch: 0.2, pitchA: 0.04, carr: 0.035, fx: 1.0, fy: 0.74, su: 0.05 }
                    : { fov: 36, yaw: 0.42, yawA: 0.11, pitch: 0.17, pitchA: 0.06, carr: 0.04, fx: 0.94, fy: 0.8, su: 0.06 };
        var fovy = C.fov * Math.PI / 180, ty = Math.tan(fovy / 2), tx = ty * asp;
        var zMezzo = RIPOSO + CIFRE * 0.5, bersaglio = [0, -bh * C.su - 1, zMezzo], dist = 0, pose = [];
        [-1, 1].forEach(function (sy) { [-1, 1].forEach(function (sp) { pose.push([C.yaw + sy * C.yawA, C.pitch + sp * C.pitchA]); }); });
        pose.forEach(function (po) {
          var a = assi(po[0], po[1]);
          [-1, 1].forEach(function (ix) { [-1, 1].forEach(function (iy) { [0, RIPOSO + CIFRE + 0.6].forEach(function (z) {
            var c = [ix * (bw / 2 + SPOSTA[0] + 0.5) - bersaglio[0], iy * (bh / 2 + SPOSTA[1] + 0.5) - bersaglio[1], z - bersaglio[2]];
            var cf = punto(c, a.f);
            dist = Math.max(dist, Math.abs(punto(c, a.r)) / (C.fx * tx) - cf, Math.abs(punto(c, a.s)) / (C.fy * ty) - cf);
          }); }); });
        });
        dist /= 1 - C.carr;
        // quanta parete si vede (per tutte le pose, alla distanza massima): raggi degli angoli dello schermo su z = 0
        var xa = 1e9, xb = -1e9, ya = 1e9, yb = -1e9, dmax = dist * (1 + C.carr);
        var matrici = pose.map(function (po) {
          var a = assi(po[0], po[1]), E = [bersaglio[0] + a.dir[0] * dmax, bersaglio[1] + a.dir[1] * dmax, bersaglio[2] + a.dir[2] * dmax];
          [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sy) {
            var r = [a.f[0] + sx * tx * a.r[0] + sy * ty * a.s[0], a.f[1] + sx * tx * a.r[1] + sy * ty * a.s[1], a.f[2] + sx * tx * a.r[2] + sy * ty * a.s[2]];
            var k = r[2] < -0.05 ? -E[2] / r[2] : dmax * 4;
            var px = E[0] + r[0] * k, py = E[1] + r[1] * k;
            xa = Math.min(xa, px); xb = Math.max(xb, px); ya = Math.min(ya, py); yb = Math.max(yb, py);
          }); });
          return matrice(E, a, fovy, asp, dist * 0.4, dist * 3);
        });
        var MARG = 3;
        xa -= MARG; xb += MARG; ya -= MARG; yb += MARG;
        var cols = Math.ceil(xb - xa) + 1, rows = Math.ceil((yb - ya) / FILA) + 1;
        if (rows % 2) rows++;
        var x0 = Math.floor(xa), y0 = ya;
        // si tengono solo gli spilli che almeno una posa della camera puo' vedere
        function visibile(x, y) {
          for (var q = 0; q < matrici.length; q++) for (var z = 0; z <= 8; z += 8) {
            var m = matrici[q], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
            var cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / cw, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / cw;
            if (cw > 0 && Math.abs(cx) < 1.12 && Math.abs(cy) < 1.12) return true;
          }
          return false;
        }
        // spilli: dal piu' vicino alla camera al piu' lontano (cosi' la profondita' scarta subito quelli coperti)
        var a0 = assi(C.yaw, C.pitch), ordine = [], rnd = caso(7);
        for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
          var px = x0 + c + 0.5 * (r & 1), py = y0 + r * FILA, q1 = Math.round(rnd() * 255) / 255, q2 = Math.round(rnd() * 255) / 255;
          if (visibile(px, py)) ordine.push({ c: c, r: r, x: px, y: py, k: px * a0.dir[0] + py * a0.dir[1], q1: q1, q2: q2 });
        }
        ordine.sort(function (p, q) { return q.k - p.k; });
        var n = ordine.length;
        G = { due: due, celle: celle, C: C, fovy: fovy, bersaglio: bersaglio, dist: dist, cols: cols, rows: rows, x0: x0, y0: y0,
              n: n, bw: bw, bh: bh, asp: asp };
        var pin = new Float32Array(n * 4);
        G.texel = new Int32Array(n); G.q1 = new Float32Array(n); G.q2 = new Float32Array(n);
        G.indice = new Int32Array(cols * rows).fill(-1);     // (fila, colonna) -> istanza (-1: spillo mai visibile)
        for (var i = 0; i < n; i++) {
          var o = ordine[i];
          pin[i * 4] = o.x; pin[i * 4 + 1] = o.y; pin[i * 4 + 2] = (o.c + 0.5) / cols; pin[i * 4 + 3] = (o.r + 0.5) / rows;
          G.texel[i] = o.r * cols + o.c; G.indice[o.r * cols + o.c] = i;
          G.q1[i] = o.q1; G.q2[i] = o.q2;
        }
        G.mA = new Float32Array(n); G.mB = new Float32Array(n);
        G.dati = new Float32Array(n * 4);
        G.pixM = new Uint8Array(cols * rows * 4);
        if (ist) {
          G.bufPin = nuovoBuffer(pin);
          G.bufDati = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.bufDati); gl.bufferData(gl.ARRAY_BUFFER, G.dati.byteLength, gl.DYNAMIC_DRAW);
        } else {
          // piano B senza istanze: ogni spillo ha le sue copie dei vertici, disegnate a blocchi (indici a 16 bit)
          G.blocco = Math.floor(65536 / VPP);
          var v = new Float32Array(n * VPP * 4), p2 = new Float32Array(n * VPP * 4);
          for (i = 0; i < n; i++) for (var j = 0; j < VPP; j++) for (var e = 0; e < 4; e++) {
            v[(i * VPP + j) * 4 + e] = mod[j * 4 + e]; p2[(i * VPP + j) * 4 + e] = pin[i * 4 + e];
          }
          G.bufV = nuovoBuffer(v); G.bufPin = nuovoBuffer(p2);
          var ii = new Uint16Array(G.blocco * NIDX);
          for (i = 0; i < G.blocco; i++) for (j = 0; j < NIDX; j++) ii[i * NIDX + j] = idx[j] + i * VPP;
          G.bufI = nuovoBuffer(ii, gl.ELEMENT_ARRAY_BUFFER);
          G.datiV = new Float32Array(n * VPP * 4);
          G.bufDati = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.bufDati); gl.bufferData(gl.ARRAY_BUFFER, G.datiV.byteLength, gl.DYNAMIC_DRAW);
        }
        G.texM = tessituraVuota(cols, rows, null);
        G.texO = tessituraVuota(cols, rows, null);
        G.fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.texO, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        stato.testo = null;     // le maschere si rifanno al prossimo fotogramma
      }

      // -------------------------------------------------------------- maschere delle cifre (per spillo)
      function maschera(testo, ox, oy, out) {
        out.fill(0);
        if (!G || !testo) return;
        var cols = G.cols, rows = G.rows;
        G.celle.forEach(function (ce) {
          var ch = testo.charAt(ce.i), cx = ce.x + ox, cy = ce.y + oy;
          var punti = ch === ':', cifra = ch >= '0' && ch <= '9' ? glifi[+ch] : null;
          if (!punti && !cifra) return;
          var ra = Math.max(0, Math.floor((cy - CAPO / 2 - 2 - G.y0) / FILA)), rb = Math.min(rows - 1, Math.ceil((cy + CAPO / 2 + 2 - G.y0) / FILA));
          for (var r = ra; r <= rb; r++) {
            var y = G.y0 + r * FILA, off = 0.5 * (r & 1);
            var ca = Math.max(0, Math.floor(cx - ce.w / 2 - 2 - G.x0 - off)), cb = Math.min(cols - 1, Math.ceil(cx + ce.w / 2 + 2 - G.x0 - off));
            for (var c = ca; c <= cb; c++) {
              var k = G.indice[r * cols + c];
              if (k < 0) continue;
              var x = G.x0 + c + off, v = 0;
              if (punti) {
                var dx = x - cx, rp = CAPO * 0.11, d1 = Math.sqrt(dx * dx + Math.pow(y - cy - CAPO * 0.2, 2)), d2 = Math.sqrt(dx * dx + Math.pow(y - cy + CAPO * 0.2, 2));
                v = liscio(rp + 0.9, rp - 0.9, Math.min(d1, d2));
              } else {
                // cinque campioni attorno al centro dello spillo, poi la forma del fianco
                var gx = GW / 2 + (x - cx) / scala, gy = centroY - (y - cy) / scala, e = 0.3 / scala;
                v = (campionaGlifo(cifra, gx, gy) * 2 + campionaGlifo(cifra, gx - e, gy) + campionaGlifo(cifra, gx + e, gy) +
                     campionaGlifo(cifra, gx, gy - e) + campionaGlifo(cifra, gx, gy + e)) / 6;
                v = liscio(0.12, 0.88, v);
              }
              if (v > out[k]) out[k] = v;
            }
          }
        });
        for (var i = 0; i < out.length; i++) out[i] = Math.round(out[i] * 255) / 255;
      }
      function caricaMaschere() {
        var n = G.n, d = G.dati, px = G.pixM, i;
        for (i = 0; i < n; i++) {
          d[i * 4] = G.mA[i]; d[i * 4 + 1] = G.mB[i]; d[i * 4 + 2] = G.q1[i]; d[i * 4 + 3] = G.q2[i];
          var t = G.texel[i] * 4;
          px[t] = Math.round(G.mA[i] * 255); px[t + 1] = Math.round(G.mB[i] * 255); px[t + 2] = Math.round(G.q1[i] * 255); px[t + 3] = Math.round(G.q2[i] * 255);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, G.bufDati);
        if (ist) gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
        else {
          var dv = G.datiV;
          for (i = 0; i < n; i++) for (var j = 0; j < VPP; j++) {
            var o = (i * VPP + j) * 4; dv[o] = d[i * 4]; dv[o + 1] = d[i * 4 + 1]; dv[o + 2] = d[i * 4 + 2]; dv[o + 3] = d[i * 4 + 3];
          }
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, dv);
        }
        gl.bindTexture(gl.TEXTURE_2D, G.texM);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, G.cols, G.rows, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }

      // stato delle cifre: testo mostrato, giro (la posizione delle cifre cambia un poco a ogni giro), cambio dell'ora
      var stato = { testo: null, giro: null, tCambio: -1e9, xCambio: 0 };
      function scostamento(giro) {
        var r = caso(9001 + giro * 7919);
        return [(r() * 2 - 1) * SPOSTA[0], (r() * 2 - 1) * SPOSTA[1]];
      }
      function seguiOra(t, u, k) {
        var testo = (casa.ora && casa.ora.testo) || '';
        if (testo.length !== 5) testo = '';
        var giro = u >= 47 ? k : k - 1;
        if (testo === stato.testo && giro === stato.giro) {
          if (t < stato.tCambio) stato.tCambio = -1e9;
          return;
        }
        var giu = u >= 43.5 && u < 54, nuovoGiro = giro !== stato.giro, o = scostamento(giro);
        var vecchio = stato.testo;
        // B diventa A, la nuova maschera va in B
        var tmp = G.mA; G.mA = G.mB; G.mB = tmp;
        maschera(testo, o[0], o[1], G.mB);
        if (vecchio === null || giu || nuovoGiro) { G.mA.set(G.mB); stato.tCambio = -1e9; }
        else {
          // cambio dell'ora con le cifre in vista: si muovono solo gli spilli dei caratteri cambiati, da sinistra
          stato.tCambio = t; stato.xCambio = 1e9;
          G.celle.forEach(function (ce) { if (vecchio.charAt(ce.i) !== testo.charAt(ce.i)) stato.xCambio = Math.min(stato.xCambio, ce.x + o[0] - ce.w / 2); });
          if (stato.xCambio > 1e8) stato.xCambio = 0;
        }
        stato.testo = testo; stato.giro = giro;
        caricaMaschere();
      }

      // il carattere Inter potrebbe arrivare dopo: quando c'e', si rifanno cifre e griglia
      try {
        if (document.fonts && document.fonts.check && !document.fonts.check('800 100px Inter')) {
          document.fonts.load('800 100px Inter').then(function () {
            if (!vivo) return;
            try { glifi = null; costruisci(); } catch (e) { /* si resta con il carattere di riserva */ }
          }, function () {});
        }
      } catch (e) { /* niente document.fonts: va bene il carattere di riserva */ }

      costruisci();
      preparaScena();

      // -------------------------------------------------------------- le scelte di ogni giro
      // salita e discesa: da sinistra, da destra, dal centro, in diagonale, a pioggia
      function fronte(seme, salita) {
        var r = caso(seme), tipo = Math.floor(r() * 5), bw = G.bw, bh = G.bh, o = [0, 0, 1, 0], b = [0, 0, 0, 0];
        var lato = Math.max(bw, bh);
        if (tipo === 0) { o = [-bw / 2 - 2, 0, 1, 0]; b = [0, (salita ? 2.2 : 1.6) / bw, 0.3, 0]; }
        else if (tipo === 1) { o = [bw / 2 + 2, 0, -1, 0]; b = [0, (salita ? 2.2 : 1.6) / bw, 0.3, 0]; }
        else if (tipo === 2) { o = [0, 0, 1, 0]; b = [1, (salita ? 1.7 : 1.3) / (lato * 0.55), 0.25, 0]; }
        else if (tipo === 3) { var dx = 0.8, dy = -0.6; o = [-dx * lato * 0.55, -dy * lato * 0.55, dx, dy]; b = [0, (salita ? 2.0 : 1.5) / lato, 0.3, 0]; }
        else { o = [0, 0, 1, 0]; b = [0, 0, salita ? 2.0 : 1.5, 0]; }
        return { o: o, b: b };
      }

      // -------------------------------------------------------------- uniform di ogni fotogramma
      var U = {};
      function calcola(t) {
        var u = ((t % CICLO) + CICLO) % CICLO, k = Math.floor(t / CICLO);
        seguiOra(t, u, k);
        var o = scostamento(stato.giro);
        // cifre: salita (54..60 e oltre), discesa (40..54)
        var gs = u >= 54 ? k : k - 1, fs = fronte(1000 + gs * 13, true), fd = fronte(5000 + k * 17, false);
        fs.o[0] += o[0]; fs.o[1] += o[1]; fd.o[0] += o[0]; fd.o[1] += o[1];
        fs.b[3] = u >= 54 ? u - 54 : u + 6;
        fd.b[3] = u >= 40 && u < 54 ? u - 40 : -100;
        U.sal = fs.o; U.salB = fs.b; U.dis = fd.o; U.disB = fd.b;
        U.mor = [stato.tCambio > -1e8 && t >= stato.tCambio ? Math.min(t - stato.tCambio, 100) : 100, 0.1, stato.xCambio, 0];
        U.forma = [RIPOSO, CIFRE, CORSA, 0];
        // onde: bolle che vagano (mani che premono da dietro), deboli con le cifre in vista, forti fra 41 e 55
        var fOnde = liscio(41.5, 45, u) * (1 - liscio(52, 55.5, u)), forza = 0.15 + 0.85 * fOnde;
        var ex = G.bw * 0.6 + 6, ey = G.bh * 0.6 + 6;
        U.b = [];
        for (var i = 0; i < 4; i++) {
          var w1 = 0.031 + i * 0.0071, w2 = 0.023 + i * 0.0053, f1 = i * 2.1, f2 = i * 1.37 + 0.5;
          var cx = ex * Math.sin(t * w1 + f1) + ex * 0.3 * Math.sin(t * w2 * 2.3 + f2 * 1.7);
          var cy = ey * Math.sin(t * w2 + f2) + ey * 0.3 * Math.sin(t * w1 * 1.9 + f1 * 0.7);
          var rr = 6.5 + 5 * (0.5 + 0.5 * Math.sin(t * (0.05 + i * 0.013) + i));
          var amp = 4.0 * forza * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (0.11 + i * 0.027) + i * 2.3)));
          U.b.push([cx, cy, 1 / (rr * rr), amp]);
        }
        // mareggiata: un treno di creste che attraversa la parete durante le onde (direzione nuova a ogni giro)
        var rg = caso(3000 + k * 31), ang = rg() * Math.PI * 2, kk = Math.PI * 2 / 19, Lm = Math.max(G.bw, G.bh) * 0.5 + 40;
        var um = Math.max(0, u - 41.5), dxm = Math.cos(ang), dym = Math.sin(ang);
        U.onda = [dxm * kk, dym * kk, (um * 12 * kk) % (Math.PI * 2), 3.4 * liscio(41, 43.5, u) * (1 - liscio(53, 55.5, u))];
        U.ondaE = [dxm, dym, -Lm + um / 13.5 * 2 * Lm, 1 / 300];
        // brivido: con le cifre ferme, ogni 12 secondi un'onda gentile le attraversa (la luce scorre sugli spilli)
        var rp = caso(7000 + k * 13), ap = (rp() - 0.5) * 1.2, Lp = G.bw * 0.5 + 12, fp = (u % 12) / 12;
        U.passa = [Math.cos(ap), Math.sin(ap), -Lp + fp * 2 * Lp, 1.4 * Math.pow(Math.sin(Math.PI * fp), 2) * (1 - liscio(37, 39.5, u))];
        // gocce: la prima nasce dove stavano le cifre appena scese (quelle del giro prima), poi altre tre dentro la
        // zona nitida, in posti nuovi a ogni giro
        var rd = caso(11000 + k * 7), og = scostamento(k - 1), gocce = [[40.6, og[0], og[1], 11, 4.0, 3.6]];
        for (i = 0; i < 3; i++) {
          gocce.push([44.2 + i * 3.1 + rd() * 0.8, (rd() - 0.5) * G.bw * 0.8, (rd() - 0.5) * (G.bh + 6), 8 + rd() * 3, 3.4 + rd() * 0.8, 2.8]);
        }
        U.a = [[0, 0, -100, 0], [0, 0, -100, 0], [0, 0, -100, 0]];
        gocce.forEach(function (g, j) {
          var tg = u - g[0], slot = j % 3;
          if (tg <= 0 || tg > 9.8) return;
          U.a[slot] = [g[1], g[2], tg * g[3], g[4] * Math.exp(-tg / g[5]) * liscio(0, 0.35, tg) * (1 - liscio(8, 9.8, tg))];
        });

        // camera: oscilla piano (due angoli e un piccolo carrello), sempre con le cifre nel quadro
        var C = G.C, yaw = C.yaw + C.yawA * Math.sin(t * (Math.PI * 2 / 150) + 0.4), pitch = C.pitch + C.pitchA * Math.sin(t * (Math.PI * 2 / 110) + 2.1);
        var a = assi(yaw, pitch), b = G.bersaglio, dc = G.dist * (1 + C.carr * Math.sin(t * (Math.PI * 2 / 130) + 1.0));
        var E = [b[0] + a.dir[0] * dc, b[1] + a.dir[1] * dc, b[2] + a.dir[2] * dc];
        U.cam = E; U.distCam = dc;
        U.vp = matrice(E, a, G.fovy, W / H, G.dist * 0.4, G.dist * 3);
        U.pix = 2 * Math.tan(G.fovy / 2) / H;
        U.fuoco = [0, 0, 1 / (G.bw * 0.5 + 6), 1 / (G.bh * 0.5 + 8)];

        // lampada calda: gira piano attorno alla parete, bassa (luce radente); punta verso le cifre
        var al = t * (Math.PI * 2 / 240) + 2.6, rl = Math.max(G.bw, G.bh) * 0.62 + 18;
        U.luce = [Math.cos(al) * rl, Math.sin(al) * rl * 0.8, RIPOSO + CIFRE + rl * 0.17];
        U.mira = norma([-U.luce[0], -U.luce[1], 1.5 - U.luce[2]]);
        var d0 = rl * rl;
        U.luceK = [0.55, 0.96, 1.15 * d0 * 1.1, d0 * 0.1];
        // di giorno la lampada e' un oro piu' chiaro, di sera e di notte ambra
        var fr = casa.ora && casa.ora.frazione >= 0 ? casa.ora.frazione : 0.9, giorno = liscio(0.3, 0.42, fr) * (1 - liscio(0.66, 0.78, fr));
        U.luceCol = [1.0, 0.52 + 0.2 * giorno, 0.2 + 0.26 * giorno].map(function (x) { return x * 2.6; });
        U.riemp = norma([-Math.cos(al) * 0.9, -Math.sin(al) * 0.9, 0.5]);
        U.riempCol = [0.11, 0.2, 0.44];
        U.neb = [0.9, 1.1, 0.0016, 0.035];
        U.nebCol = [0.006, 0.008, 0.013];
      }
      function impostaAltezza(u) {
        gl.uniform4fv(u.uB0, U.b[0]); gl.uniform4fv(u.uB1, U.b[1]); gl.uniform4fv(u.uB2, U.b[2]); gl.uniform4fv(u.uB3, U.b[3]);
        gl.uniform4fv(u.uOnda, U.onda); gl.uniform4fv(u.uOndaE, U.ondaE); gl.uniform4fv(u.uPassa, U.passa);
        gl.uniform4fv(u.uA0, U.a[0]); gl.uniform4fv(u.uA1, U.a[1]); gl.uniform4fv(u.uA2, U.a[2]);
        gl.uniform4fv(u.uSal, U.sal); gl.uniform4fv(u.uSalB, U.salB); gl.uniform4fv(u.uDis, U.dis); gl.uniform4fv(u.uDisB, U.disB);
        gl.uniform4fv(u.uMor, U.mor); gl.uniform4fv(u.uForma, U.forma);
      }
      function impostaLuce(u) {
        gl.uniform3fv(u.uCam, U.cam);
        gl.uniform3fv(u.uLuce, U.luce); gl.uniform3fv(u.uMira, U.mira); gl.uniform3fv(u.uLuceCol, U.luceCol); gl.uniform4fv(u.uLuceK, U.luceK);
        gl.uniform3fv(u.uRiemp, U.riemp); gl.uniform3fv(u.uRiempCol, U.riempCol);
        gl.uniform4fv(u.uNeb, U.neb); gl.uniform3fv(u.uNebCol, U.nebCol);
        gl.uniform4f(u.uSchermo, W, H, U.pix, S ? 0 : 1);
        gl.uniform4fv(u.uFuoco, U.fuoco);
        if (u.uForma2) gl.uniform4f(u.uForma2, 0.85, 0, 0, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(u.uRum, 1);
      }

      function disegnaSpilli() {
        gl.useProgram(progSpilli);
        gl.uniformMatrix4fv(uS.uVP, false, U.vp);
        impostaAltezza(uS); impostaLuce(uS);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.texO); gl.uniform1i(uS.uOmbre, 0);
        if (ist) {
          gl.bindBuffer(gl.ARRAY_BUFFER, bufModello); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, G.bufPin); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
          ist.vertexAttribDivisorANGLE(1, 1);
          gl.bindBuffer(gl.ARRAY_BUFFER, G.bufDati); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
          ist.vertexAttribDivisorANGLE(2, 1);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufIndici);
          ist.drawElementsInstancedANGLE(gl.TRIANGLES, NIDX, gl.UNSIGNED_SHORT, 0, G.n);
          ist.vertexAttribDivisorANGLE(1, 0); ist.vertexAttribDivisorANGLE(2, 0);
        } else {
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.bufI);
          gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
          for (var s = 0; s < G.n; s += G.blocco) {
            var quanti = Math.min(G.blocco, G.n - s), off = s * VPP * 16;
            gl.bindBuffer(gl.ARRAY_BUFFER, G.bufV); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, off);
            gl.bindBuffer(gl.ARRAY_BUFFER, G.bufPin); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, off);
            gl.bindBuffer(gl.ARRAY_BUFFER, G.bufDati); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, off);
            gl.drawElements(gl.TRIANGLES, quanti * NIDX, gl.UNSIGNED_SHORT, 0);
          }
        }
        gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
      }

      function disegnaPolvere(t) {
        gl.useProgram(progPolvere);
        gl.uniformMatrix4fv(uP.uVP, false, U.vp);
        gl.uniform4f(uP.uScatola, G.x0, G.y0, G.cols, G.rows * FILA);
        gl.uniform4f(uP.uScatolaZ, 2.0, 30.0, (t % 600) / 600, 2.8 * Math.max(W, H) / 1024);
        gl.uniform3fv(uP.uCam, U.cam); gl.uniform3fv(uP.uLuce, U.luce); gl.uniform3fv(uP.uMira, U.mira);
        gl.uniform4fv(uP.uLuceK, U.luceK); gl.uniform3fv(uP.uLuceCol, U.luceCol);
        gl.uniform2f(uP.uFuocoP, U.distCam, 26 * Math.max(W, H) / 1024);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufPolvere);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
        if (locQ >= 0) { gl.enableVertexAttribArray(locQ); gl.vertexAttribPointer(locQ, 4, gl.FLOAT, false, 32, 16); }
        gl.depthMask(false);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        gl.drawArrays(gl.POINTS, 0, NPOLVERE);
        gl.disable(gl.BLEND); gl.depthMask(true);
        if (locQ > 0) gl.disableVertexAttribArray(locQ);
      }

      return {
        ridimensiona: function (w, h) {
          var vecchia = W / H; W = w; H = h;
          if (Math.abs(w / h - vecchia) > 0.01 * vecchia) costruisci();
          if (RITOCCO) preparaScena();
        },
        disegna: function (t) {
          if (!G) return;
          calcola(t);
          // 1) ombre e occlusione: un pixel per spillo
          gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
          gl.viewport(0, 0, G.cols, G.rows);
          gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
          gl.useProgram(progOmbre);
          impostaAltezza(uO);
          gl.uniform4f(uO.uGriglia, G.cols, G.rows, G.x0, G.y0); gl.uniform3fv(uO.uLuce, U.luce);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.texM); gl.uniform1i(uO.uMaschera, 0);
          A.triangolo();
          // 2) la parete: spilli e lastra (nella tessitura della scena, o dritto sullo schermo)
          gl.bindFramebuffer(gl.FRAMEBUFFER, S ? S.fbo : null);
          gl.viewport(0, 0, W, H);
          gl.clearColor(0, 0, 0, 1); gl.clearDepth(1);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
          gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
          disegnaSpilli();
          gl.useProgram(progLastra);
          gl.uniformMatrix4fv(uL.uVP, false, U.vp);
          gl.uniform4f(uL.uEstesa, G.x0 + G.cols / 2, G.y0 + G.rows * FILA / 2, G.cols * 0.75 + 20, G.rows * FILA * 0.75 + 20);
          impostaLuce(uL);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.texO); gl.uniform1i(uL.uOmbre, 0);
          gl.uniform4f(uL.uGriglia, G.cols, G.rows, G.x0, G.y0);
          A.triangolo();
          gl.disable(gl.CULL_FACE);
          disegnaPolvere(t);
          gl.disable(gl.DEPTH_TEST);
          // 3) ritocco: profondita' di campo, vignettatura, grana
          if (S) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, W, H);
            gl.useProgram(progRitocco);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.tex); gl.uniform1i(uR.uScena, 0);
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(uR.uRum, 1);
            gl.uniform4f(uR.uPasso, 1 / W, 1 / H, 9 * Math.max(W, H) / 1024, Math.max(W, H) / 1024);
            gl.uniform2f(uR.uRis, W, H);
            A.triangolo();
          }
        },
        distruggi: function () {
          vivo = false;
          liberaGriglia(); liberaScena();
          try { gl.deleteProgram(progSpilli); } catch (e) {}
          A.libera();
        }
      };
    }
  });
})();

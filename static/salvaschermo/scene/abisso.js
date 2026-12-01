/* Wach0ss Home - SALVASCHERMO: scena "Abisso" (01/12/2026)
   L'oceano profondo di notte. Dall'alto, lontanissima, scende la luce in raggi deboli che ondeggiano; nell'acqua
   deriva la "neve marina". Quattro creature di luce: una grande medusa ciano con le braccia a balza e tentacoli
   lunghissimi, una medusa luna viola con le quattro gonadi ad anello, una piccola medusa corona magenta col giro di
   luci sul bordo e uno ctenoforo con le file di ciglia che scompongono la luce in arcobaleno.
   Le meduse pulsano (l'ombrello si chiude e si riapre ogni 3 s circa), salgono a ogni battito e poi ricadono adagio;
   a ogni battito un'onda di luce corre dall'apice al bordo e poi giu' per i tentacoli. Tentacoli e braccia seguono
   con ritardo: la loro forma viene dalla strada fatta dalla medusa nei secondi prima. Lontano, nella foschia, altre
   meduse piu' piccole danno la profondita'.
   La neve marina vicino alle meduse si accende dei loro colori, brilla dentro i raggi e vicino ai tentacoli.
   Momenti rari: ogni 83 s la grande medusa manda un guscio di luce che si allarga, la neve si accende al suo passaggio
   e le altre creature rispondono quando le raggiunge; ogni 6 minuti un sifonoforo (una colonia lunga come una
   collana di luci) attraversa lentamente lo sfondo; ogni 31 s la medusa corona fa girare le luci del bordo.
   Dati di casa: di giorno (sole vero) acqua piu' azzurra e raggi forti; di notte raggi e acqua seguono la fase vera
   della luna (luna nuova: buio profondo, comandano le meduse; luna piena: raggi argentei).
   WebGL puro, tre passate: 1) creature e neve su una tessitura (con margine per le luci forti), 2) la stessa ridotta
   a 1/4 e sfocata (bagliore), 3) sullo schermo: acqua e raggi calcolati qui + creature + bagliore.
   Se le tessiture di disegno non vanno, tutto su schermo in una passata (senza bagliore).
   Tutto e' funzione di t (e della luce di casa, seguita piano). */
(function () {
  'use strict';
  var DUE_PI = Math.PI * 2;
  var K = 20;               // campioni della strada fatta dalla medusa (per tentacoli e braccia)
  var PASSO = 0.16;         // secondi fra due campioni (circa 3 s di memoria)
  var CICLO_NEVE = 2400;    // secondi: dopo un ciclo la neve marina torna identica (nessun salto)
  var NEBBIA = 0.07;        // quanto l'acqua spegne le cose lontane

  // ---------------------------------------------------------------- piccola algebra
  function sott(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function croce(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function scal(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.sqrt(scal(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function liscia(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function fraz(x) { return x - Math.floor(x); }
  function prospettiva(fovy, asp, vicino, lontano) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (vicino - lontano);
    return [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (lontano + vicino) * nf, -1, 0, 0, 2 * lontano * vicino * nf, 0];
  }
  function vista(occhio, bersaglio) {
    var z = norm(sott(occhio, bersaglio)), x = norm(croce([0, 1, 0], z)), y = croce(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -scal(x, occhio), -scal(y, occhio), -scal(z, occhio), 1];
  }
  function per4(a, b) {
    var r = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var i = 0; i < 4; i++)
      r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3];
    return r;
  }

  // ---------------------------------------------------------------- il battito
  // contrazione dell'ombrello lungo un battito (f = fase 0..1): si chiude in fretta, si riapre adagio
  function contr(f) {
    f = fraz(f);
    if (f < 0.22) { var s = Math.sin(1.5707963 * f / 0.22); return s * s; }
    var x = (f - 0.22) / 0.78, y = 1 - x;
    return y * y * y * (1 + 3 * x);
  }
  // quanto e' salita la medusa nel battito (0..1): sale mentre si chiude, poi ricade piano
  function salita(f) { f = fraz(f); return f < 0.4 ? liscia(f / 0.4) : 1 - liscia((f - 0.4) / 0.6); }

  // ---------------------------------------------------------------- le creature
  // giri: [asse (0 x, 1 y, 2 z), ampiezza, periodo in s, fase] = la deriva lenta (somma di onde: resta sempre vicina)
  // forma: [apertura del profilo, altezza, svasatura del bordo, lobi]   yc: abbassa il centro a meta' ombrello
  var MEDUSE = [
    { tipo: 0, R: 1.3, T: 3.3, o: 0.0, base: [0.55, 1.05, 0.0], baseV: [0.3, 1.4, 0.0], bob: 0.30, inclina: 2.4, giro: 97, piega: [0.0, 0.08],
      giri: [[0, 1.0, 143, 0.3], [0, 0.35, 61, 2.0], [1, 0.5, 97, 1.1], [1, 0.18, 37, 0.4], [2, 1.3, 167, 4.0]],
      forma: [1.45, 0.92, 0.11, 16], yc: 0.38, col1: [0.30, 0.95, 1.00], col2: [0.06, 0.40, 0.95], luce: 1.0,
      fili: 26, lung: 5.0, rit: 3.0, larg: 1.5, onda: 0.30, braccia: 4, lungBr: 3.4, ritBr: 0.75, avvita: 1.7, bocca: 0.28 },
    { tipo: 1, R: 1.05, T: 2.9, o: 0.37, base: [-3.3, 2.0, -3.2], baseV: [-1.5, 5.8, -2.5], bob: 0.22, inclina: 2.0, giro: -131, piega: [0.2, 0.85],
      giri: [[0, 1.1, 151, 1.5], [1, 0.6, 113, 2.2], [2, 1.4, 131, 0.7], [0, 0.35, 47, 3.1]],
      forma: [1.15, 0.50, 0.14, 8], yc: 0.10, col1: [0.70, 0.50, 1.00], col2: [0.32, 0.17, 0.80], luce: 1.0,
      fili: 56, lung: 0.42, rit: 0.8, larg: 0.9, onda: 0.15, braccia: 4, lungBr: 0.8, ritBr: 0.3, avvita: 1.0, bocca: 0.15 },
    { tipo: 2, R: 0.78, T: 2.5, o: 0.71, base: [3.7, 0.45, 1.4], baseV: [1.6, -2.6, 1.2], bob: 0.2, inclina: 2.6, giro: 73, piega: [-0.15, 0.35],
      giri: [[0, 0.8, 89, 0.2], [1, 0.7, 127, 4.4], [2, 0.9, 103, 2.9]],
      forma: [1.3, 0.72, 0.1, 20], yc: 0.30, col1: [1.00, 0.36, 0.82], col2: [0.62, 0.06, 0.50], luce: 1.0,
      fili: 14, lung: 1.6, rit: 2.4, larg: 1.3, onda: 0.5, braccia: 0, lungBr: 0, ritBr: 0, avvita: 0, bocca: 0 },
    { tipo: 3, R: 0.58, T: 1, o: 0, base: [2.4, 2.8, -1.3], baseV: [1.6, 4.4, -1.0], bob: 0, inclina: 1.2, giro: 41, piega: [0.0, 0.1],
      giri: [[0, 1.3, 109, 1.0], [1, 0.5, 71, 0.2], [2, 1.0, 139, 5.0]],
      forma: [3.14159, 1.45, 0.0, 0], yc: 0.0, col1: [0.75, 0.92, 1.00], col2: [0.20, 0.42, 0.75], luce: 1.0,
      fili: 0, lung: 0, rit: 0, larg: 0, onda: 0, braccia: 0, lungBr: 0, ritBr: 0, avvita: 0, bocca: 0 },
    // lontane, nella foschia: danno la profondita'
    { tipo: 0, R: 0.9, T: 3.7, o: 0.2, base: [-8.5, 3.2, -19], baseV: [3.8, -1.5, -19], bob: 0.25, inclina: 2.0, giro: 83, piega: [0, 0.1], lontana: true,
      giri: [[0, 5.0, 331, 0.5], [1, 1.4, 173, 1.0], [2, 3.0, 229, 2.0]],
      forma: [1.35, 0.72, 0.2, 16], yc: 0.30, col1: [0.30, 0.85, 1.00], col2: [0.06, 0.35, 0.95], luce: 1.0,
      fili: 12, lung: 3.5, rit: 2.6, larg: 1.2, onda: 0.3, braccia: 0, lungBr: 0, ritBr: 0, avvita: 0, bocca: 0 },
    { tipo: 1, R: 1.1, T: 3.1, o: 0.6, base: [9.5, 1.2, -24], baseV: [-4.2, 1.5, -24], bob: 0.2, inclina: 2.0, giro: -97, piega: [0.1, 0.5], lontana: true,
      giri: [[0, 5.5, 383, 2.5], [1, 1.6, 199, 0.3], [2, 3.0, 263, 1.2]],
      forma: [1.15, 0.50, 0.14, 8], yc: 0.10, col1: [0.62, 0.50, 1.00], col2: [0.30, 0.17, 0.80], luce: 1.0,
      fili: 28, lung: 0.42, rit: 0.8, larg: 0.9, onda: 0.15, braccia: 0, lungBr: 0, ritBr: 0, avvita: 0, bocca: 0 },
    { tipo: 2, R: 0.75, T: 2.7, o: 0.1, base: [3.0, 6.0, -29], baseV: [0.5, 10.5, -29], bob: 0.2, inclina: 2.0, giro: 61, piega: [0, 0.2], lontana: true,
      giri: [[0, 6.0, 353, 4.0], [1, 1.2, 157, 2.0], [2, 2.5, 211, 0.4]],
      forma: [1.3, 0.72, 0.1, 20], yc: 0.30, col1: [1.00, 0.40, 0.85], col2: [0.60, 0.08, 0.50], luce: 1.0,
      fili: 8, lung: 1.6, rit: 2.4, larg: 1.2, onda: 0.5, braccia: 0, lungBr: 0, ritBr: 0, avvita: 0, bocca: 0 },
    { tipo: 0, R: 0.7, T: 3.0, o: 0.85, base: [-2.5, -2.2, -16], baseV: [2.8, -6.5, -16], bob: 0.25, inclina: 2.0, giro: -71, piega: [0, 0.15], lontana: true,
      giri: [[0, 4.0, 277, 3.3], [1, 1.0, 149, 5.1], [2, 2.0, 197, 2.6]],
      forma: [1.35, 0.72, 0.2, 16], yc: 0.30, col1: [0.40, 0.80, 1.00], col2: [0.10, 0.35, 0.95], luce: 1.0,
      fili: 10, lung: 3.0, rit: 2.6, larg: 1.2, onda: 0.3, braccia: 0, lungBr: 0, ritBr: 0, avvita: 0, bocca: 0 }
  ];

  // ---------------------------------------------------------------- shader
  var VS_TRI = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

  // l'acqua: colore secondo la direzione dello sguardo, chiarore verso la superficie e raggi di luce dall'alto
  // i raggi di luce: una somma di onde lungo l'angolo intorno alla direzione della luce (giri interi: nessuna cucitura)
  var GLSL_RAGGI = [
    'float raggi(float ang, vec4 f) {',
    '  float r = 0.5 + 0.20 * sin(6.2831853 * (ang * 9.0 + f.x)) + 0.16 * sin(6.2831853 * (ang * 17.0 - f.y))',
    '    + 0.12 * sin(6.2831853 * (ang * 31.0 + f.z)) + 0.08 * sin(6.2831853 * (ang * 57.0 - f.w))',
    '    + 0.06 * sin(6.2831853 * (ang * 97.0 + f.x + f.z));',
    '  return smoothstep(0.42, 0.95, r);',
    '}'
  ].join('\n');

  var GLSL_ACQUA = [
    'uniform vec2 uRis;',
    'uniform vec3 uDx; uniform vec3 uDy; uniform vec3 uDz;',      // assi della camera (gia' scalati)
    'uniform vec3 uL; uniform vec3 uL1; uniform vec3 uL2;',        // direzione verso la luce e due assi perpendicolari
    'uniform vec4 uAcqua;',                                        // x raggi, y chiarore, z e w fasi lente 0..1
    'uniform vec4 uFasiR;',                                        // fasi lente dei raggi 0..1
    'uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC; uniform vec3 uColR;',  // fondo, mezzo, alto, raggi
    'uniform sampler2D uRum;',
    GLSL_RAGGI,
    'float rumore1(float x, float y) {',
    '  float i = floor(x), f = fract(x);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(texture2D(uRum, vec2((i + 0.5) / 256.0, y)).r, texture2D(uRum, vec2((i + 1.5) / 256.0, y)).r, f);',
    '}',
    'vec3 acqua(vec2 q) {',
    '  vec3 d = normalize(uDz + q.x * uDx + q.y * uDy);',
    '  vec3 col = mix(uColB, uColC, smoothstep(-0.1, 0.8, d.y));',
    '  col = mix(col, uColA, smoothstep(-0.05, -0.7, d.y));',
    '  float cl = dot(d, uL);',
    '  col += uColC * 0.9 * pow(max(cl, 0.0), 5.0) * uAcqua.y;',
    '  float ang = atan(dot(d, uL2), dot(d, uL1)) / 6.2831853;',
    '  float r = raggi(ang, uFasiR);',
    '  float lungo = 0.45 + 0.55 * rumore1(cl * 6.0 + ang * 11.0 + 50.0, fract(uAcqua.z * 2.0));',
    '  col += uColR * (3.8 * r * r * lungo * smoothstep(0.0, 0.9, cl) * uAcqua.x);',
    '  return col;',
    '}'
  ].join('\n');

  // passata unica di riserva: l'acqua disegnata per prima, le creature sopra
  var FS_FONDO = [
    'precision highp float;',
    GLSL_ACQUA,
    'void main() {',
    '  vec2 q = gl_FragCoord.xy / uRis * 2.0 - 1.0;',
    '  vec3 col = acqua(q) * (1.0 - 0.2 * dot(q, q));',
    '  col += (texture2D(uRum, gl_FragCoord.xy / 256.0).b - 0.5) / 160.0;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  // passata 2: la tessitura delle creature ridotta a 1/4 e sfocata, solo cio' che brilla
  var FS_RIDUCI = [
    'precision highp float;',
    'uniform sampler2D uT1; uniform vec2 uPasso1; uniform vec2 uRis2;',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / uRis2;',
    '  vec3 c = vec3(0.0); float sw = 0.0;',
    '  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {',
    '    vec2 o = vec2(float(i) - 1.5, float(j) - 1.5) * 2.0;',
    '    float w = exp(-dot(o, o) * 0.06);',
    '    c += texture2D(uT1, uv + o * uPasso1).rgb * w; sw += w;',
    '  }',
    '  c = c / sw * 2.0;',
    '  c *= smoothstep(0.04, 0.45, max(c.r, max(c.g, c.b)));',
    '  gl_FragColor = vec4(c * 0.5, 1.0);',
    '}'
  ].join('\n');

  // passata 3: acqua + creature + bagliore, luci forti ammorbidite, vignetta, rumore contro le bande
  var FS_FINALE = [
    'precision highp float;',
    GLSL_ACQUA,
    'uniform sampler2D uT1; uniform sampler2D uT2; uniform vec2 uPasso2; uniform float uBagliore;',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / uRis;',
    '  vec2 q = uv * 2.0 - 1.0;',
    '  vec4 s = texture2D(uT1, uv);',
    '  vec3 b = texture2D(uT2, uv).rgb * 0.2;',
    '  b += (texture2D(uT2, uv + vec2(1.6, 0.6) * uPasso2).rgb + texture2D(uT2, uv + vec2(-0.6, 1.6) * uPasso2).rgb',
    '      + texture2D(uT2, uv + vec2(-1.6, -0.6) * uPasso2).rgb + texture2D(uT2, uv + vec2(0.6, -1.6) * uPasso2).rgb) * 0.13;',
    '  b += (texture2D(uT2, uv + vec2(3.2, -2.0) * uPasso2).rgb + texture2D(uT2, uv + vec2(2.0, 3.2) * uPasso2).rgb',
    '      + texture2D(uT2, uv + vec2(-3.2, 2.0) * uPasso2).rgb + texture2D(uT2, uv + vec2(-2.0, -3.2) * uPasso2).rgb) * 0.07;',
    '  vec3 c = s.rgb * 2.0 + b * 2.0 * uBagliore;',
    '  c = vec3(1.0) - exp(-c * 1.1);',
    '  vec3 col = acqua(q) * (1.0 - s.a) + c;',
    '  col *= 1.0 - 0.2 * dot(q, q);',
    '  col += (texture2D(uRum, gl_FragCoord.xy / 256.0).b - 0.5) / 160.0;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  // forma dell'ombrello (comune a ombrello, tentacoli e braccia)
  var GLSL_PROFILO = [
    'uniform float uFase;',    // fase del battito 0..1
    'uniform float uPuls;',    // 1 = pulsa, 0 = non pulsa (ctenoforo)
    'uniform vec4 uForma;',    // apertura del profilo, altezza, svasatura del bordo, lobi del bordo
    'uniform float uYc;',      // abbassamento del centro
    'uniform vec2 uOnde;',     // fasi lente 0..1 delle ondulazioni
    'float contr(float f) {',
    '  f = fract(f);',
    '  if (f < 0.22) { float s = sin(1.5707963 * f / 0.22); return s * s; }',
    '  float x = (f - 0.22) / 0.78; float y = 1.0 - x;',
    '  return y * y * y * (1.0 + 3.0 * x);',
    '}',
    'vec2 profilo(float v, float c) {',
    '  float a = v * uForma.x;',
    '  float r = sin(a), y = cos(a) * uForma.y;',
    '  float b = smoothstep(0.45, 1.0, v);',
    '  r += uForma.z * b * b * (1.0 - 0.8 * c);',
    '  r *= 1.0 - 0.22 * c * v * v;',
    '  y -= 0.20 * c * v * v * uForma.y;',
    '  return vec2(r, y - uYc);',
    '}',
    'vec3 ombrello(float v, float th, float c) {',
    '  vec2 a = profilo(v, c);',
    '  float lobi = 1.0 + 0.045 * cos(uForma.w * th) * smoothstep(0.75, 1.0, v);',
    '  float ond = 1.0 + v * (0.035 * sin(3.0 * th + 6.2831853 * uOnde.x) + 0.02 * sin(5.0 * th - 6.2831853 * uOnde.y));',
    '  float r = a.x * lobi * ond;',
    '  return vec3(r * cos(th), a.y, r * sin(th));',
    '}'
  ].join('\n');

  // la strada fatta dal centro della medusa negli ultimi ~3 s
  var GLSL_STORIA = [
    'uniform vec3 uStoria[' + K + '];',
    'vec3 centro(float u) {',
    '  float f = clamp(u, 0.0, 1.0) * ' + (K - 1) + '.0 * 0.9999;',
    '  float i = floor(f);',
    '  int k = int(i);',
    '  return mix(uStoria[k], uStoria[k + 1], f - i);',
    '}'
  ].join('\n');

  var VS_OMBRELLO = [
    'attribute vec2 p;',
    'uniform mat4 uVP; uniform vec3 uPos; uniform mat3 uRot; uniform float uR; uniform float uStrato;',
    GLSL_PROFILO,
    'varying vec3 vP; varying vec3 vN; varying vec2 vVT; varying float vC;',
    'void main() {',
    '  float v = p.x, th = p.y;',
    '  float c = contr(uFase - 0.09 * v) * uPuls;',
    '  vec3 a = ombrello(v, th, c);',
    // strato interno (sottombrella): piu' stretto e piu' in basso verso l'apice, si unisce all'esterno sul bordo
    '  a.xz *= 1.0 - uStrato * 0.14 * (1.0 - v * v);',
    '  a.y -= uStrato * 0.30 * uForma.y * (1.0 - v * v);',
    '  vec2 d = profilo(min(v + 0.01, 1.0), c) - profilo(max(v - 0.01, 0.0), c);',
    '  vec3 nl = vec3(-d.y * cos(th), d.x, -d.y * sin(th));',
    '  vec3 w = uPos + uRot * (a * uR);',
    '  vP = w; vN = uRot * nl; vVT = p; vC = c;',
    '  gl_Position = uVP * vec4(w, 1.0);',
    '}'
  ].join('\n');

  var FS_OMBRELLO = [
    'precision highp float;',
    'uniform vec3 uCam; uniform vec3 uCol1; uniform vec3 uCol2; uniform float uLobi; uniform float uStrato;',
    'uniform float uLuce; uniform float uRetro; uniform float uTipo; uniform float uGiro; uniform float uNebbia; uniform float uCorona;',
    'uniform sampler2D uRum; uniform float uLampo;',
    'varying vec3 vP; varying vec3 vN; varying vec2 vVT; varying float vC;',
    'vec3 arcobaleno(float x) { return 0.5 + 0.5 * cos(6.2831853 * (x + vec3(0.0, 0.33, 0.67))); }',
    'void main() {',
    '  vec3 V = normalize(uCam - vP), N = normalize(vN);',
    '  float ndv = abs(dot(N, V));',
    '  float v = vVT.x, th = vVT.y;',
    '  float taglio = pow(1.0 - ndv, 2.2) * smoothstep(0.0, 0.25, ndv);',     // luce di taglio, a zero sul contorno
    '  float grana = texture2D(uRum, vec2(th * 0.9549297, v * 0.4)).r;',
    '  float bordoF = 1.0 - smoothstep(0.975, 1.0, v);',
    '  float lobo = 0.5 + 0.5 * cos(uLobi * th);',
    '  vec3 iri = arcobaleno(ndv * 1.6 + v * 0.7 + 0.15);',
    '  vec3 col; float alfa;',
    '  if (uTipo > 2.5) {',
    // ctenoforo: corpo quasi invisibile, otto file di ciglia; onde di luce iridescente corrono lungo le file
    '    float k = fract(th * 1.2732395) - 0.5;',
    '    float r = sin(v * 3.14159);',
    '    float dk = k * 0.785398 * r;',
    '    float fila = (exp(-pow(dk / 0.035, 2.0)) + 0.25 * exp(-pow(dk / 0.12, 2.0))) * smoothstep(0.06, 0.18, v) * smoothstep(0.95, 0.82, v);',
    '    float onda = pow(0.5 + 0.5 * sin(v * 14.0 - 6.2831853 * uGiro * 2.0 + th * 0.5), 3.0);',
    '    float pettini = 0.6 + 0.4 * sin(v * 120.0);',
    '    vec3 ir = arcobaleno(v * 2.2 - uGiro * 3.0 + ndv * 1.5 + k * 4.0);',
    '    col = uCol2 * (0.015 + 0.4 * taglio) + uCol1 * 0.2 * taglio + ir * fila * (0.45 + 4.5 * onda * pettini);',
    '    alfa = 0.04 + 0.2 * taglio;',
    '    bordoF = 1.0;',
    '  } else if (uStrato < 0.5) {',
    // strato esterno: gelatina trasparente, luce di taglio, orlo smerlato acceso
    '    float orlo = exp(-pow((v - 0.962 + 0.012 * lobo) / 0.018, 2.0));',
    '    col = uCol2 * (0.03 + 0.5 * taglio) * (0.85 + 0.3 * grana) + mix(uCol1, iri, 0.2) * (0.3 * taglio + 0.7 * orlo);',
    '    col += mix(uCol1, vec3(1.0), 0.3) * 0.4 * exp(-pow((v - uLampo / 0.6) / 0.08, 2.0)) * (0.4 + taglio);',
    '    alfa = 0.06 + 0.28 * taglio;',
    '    if (uTipo < 0.5) {',
    // ortica: otto ropali (puntini luminosi) sul bordo
    '      col += mix(uCol1, vec3(1.0), 0.5) * exp(-pow(fract(th * 1.2732395) - 0.5, 2.0) * 700.0 - pow((v - 0.93) / 0.022, 2.0)) * 1.4;',
    '    } else if (uTipo > 1.5) {',
    // corona: solco a meta' e giro di luci azzurre sul bordo (ogni tanto ruota)
    '      float k = fract(th * 3.1830989) - 0.5;',
    '      float punto = exp(-(k * k * 50.0 + pow((v - 0.86) / 0.032, 2.0)));',
    '      float giro = pow(0.5 + 0.5 * cos(th - 6.2831853 * uGiro), 6.0) * uCorona;',
    '      col += uCol1 * 0.5 * exp(-pow((v - 0.55) / 0.025, 2.0)) + vec3(0.55, 0.85, 1.0) * punto * (0.8 + 0.8 * uCorona + 5.0 * giro);',
    '    }',
    '  } else {',
    // strato interno: l'anatomia che si vede attraverso la gelatina
    '    alfa = 0.04 + 0.15 * taglio;',
    '    col = uCol2 * (0.02 + 0.3 * taglio);',
    '    if (uTipo < 0.5) {',
    // ortica: anelli muscolari concentrici e larghe strisce radiali
    '      float anelli = pow(0.5 + 0.5 * sin(v * 46.0 + grana * 2.5), 3.0) * smoothstep(0.4, 0.75, v) * smoothstep(1.0, 0.88, v);',
    '      float strisce = smoothstep(0.4, 1.0, 0.5 + 0.5 * cos(16.0 * th + grana * 0.6)) * smoothstep(0.1, 0.5, v);',
    '      float canali = exp(-pow(sin(16.0 * th + 0.196) * 7.0, 2.0)) * smoothstep(0.1, 0.5, v) * (0.6 + 0.4 * grana);',
    '      col += uCol1 * (0.07 * anelli * (1.0 + vC) + 0.10 * strisce + 0.09 * canali) * (0.8 + 0.4 * grana) + uCol2 * 0.35 * exp(-v * v * 10.0);',
    '    } else if (uTipo < 1.5) {',
    // medusa luna: quattro gonadi ad anello, canali radiali ramificati
    '      float s = mod(th + 0.785398, 1.570796) - 0.785398;',
    '      vec2 g = v * vec2(cos(s), sin(s)) - vec2(0.36, 0.0);',
    '      float lg = length(g);',
    '      float apre = 1.0 - smoothstep(0.55, 0.95, -g.x / (lg + 0.0001));',
    '      float anello = exp(-pow((lg - 0.1) / 0.05, 2.0)) * apre * (0.75 + 0.4 * grana) + 0.15 * exp(-lg * lg / 0.012);',
    '      float canali = exp(-pow(sin(16.0 * th) * 12.0, 2.0)) * smoothstep(0.3, 0.75, v) + exp(-pow(sin(32.0 * th) * 14.0, 2.0)) * smoothstep(0.62, 0.9, v) * 0.6;',
    '      col += mix(uCol1, vec3(1.0, 0.75, 0.95), 0.4) * anello * 0.85 + uCol1 * canali * 0.3;',
    '    } else {',
    // corona: stomaco scuro e acceso al centro, lobi spessi
    '      float lobi = smoothstep(0.55, 0.72, v) * (0.4 + 0.6 * lobo);',
    '      col += uCol2 * (0.7 * exp(-v * v * 8.0) + 0.25 * lobi) + uCol1 * 0.15 * lobi;',
    '    }',
    '  }',
    '  if (uRetro > 0.5) { col *= 0.5; alfa *= 0.5; }',
    '  float d = length(uCam - vP);',
    '  float neb = exp(-max(d - 7.0, 0.0) * uNebbia);',
    '  col = mix(vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(0.4, 0.7, 1.0), col, neb) * neb;',
    '  col *= uLuce * bordoF;',
    '  gl_FragColor = vec4(col, alfa * bordoF * neb);',
    '}'
  ].join('\n');

  // tentacoli: nastri sottili sempre rivolti alla camera (spessore in pixel), la forma segue la strada passata
  var VS_FILI = [
    'attribute vec4 p;',       // x: u lungo il filo (0 attacco .. 1 punta), y: lato -1/1, z: angolo, w: caso
    'uniform mat4 uVP; uniform vec2 uRis; uniform vec3 uCam;',
    'uniform mat3 uRot; uniform float uR;',
    'uniform vec4 uFilo;',     // lunghezza, ritardo alla punta (in battiti), fase delle onde 0..1, spessore in pixel
    'uniform vec3 uCol; uniform float uLuce; uniform float uLampo; uniform float uNebbia; uniform float uRitS; uniform float uAmp;',
    GLSL_PROFILO,
    GLSL_STORIA,
    'varying float vLato; varying vec3 vColore; varying float vU;',
    'vec3 filo(float u, float th, float caso) {',
    '  float c = contr(uFase - 0.09 - u * uFilo.y) * uPuls;',
    '  vec3 b = ombrello(0.985, th, c) * uR;',
    '  vec3 asse = uRot[1];',
    '  vec3 rad = uRot * vec3(cos(th), 0.0, sin(th));',
    '  vec3 tg = cross(asse, rad);',
    '  float L = uFilo.x * (0.55 + 0.9 * min(caso, 1.0) + 1.6 * max(caso - 1.0, 0.0));',
    '  vec3 q = centro(u * uRitS) + uRot * b;',
    '  q += rad * uR * (0.9 * u * (1.0 - 0.7 * c) - 0.35 * u * u);',
    '  q -= (asse * (u - 0.5 * u * u) + vec3(0.0, 0.5 * u * u, 0.0)) * L;',
    '  float amp = uAmp * uR * pow(u, 1.2);',
    '  float w1 = 6.2831853 * (1.3 * u - uFilo.z) + 3.0 * th + caso * 6.0;',
    '  float w2 = 6.2831853 * (0.9 * u - 2.0 * uFilo.z) + 2.0 * th + caso * 4.0;',
    '  return q + rad * amp * sin(w1) + tg * amp * cos(w2);',
    '}',
    'void main() {',
    '  float u = p.x;',
    '  vec3 a = filo(u, p.z, p.w), b = filo(u + 0.015, p.z, p.w);',
    '  vec4 ca = uVP * vec4(a, 1.0), cb = uVP * vec4(b, 1.0);',
    '  vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRis;',
    '  float l = length(d);',
    '  d = l > 0.0001 ? d / l : vec2(0.0, 1.0);',
    '  float larg = uFilo.w * mix(1.5, 0.8, u);',
    '  ca.xy += vec2(-d.y, d.x) * p.y * larg / uRis * 2.0 * ca.w;',
    '  gl_Position = ca;',
    '  vLato = p.y; vU = u;',
    '  float neb = exp(-max(length(a - uCam) - 7.0, 0.0) * uNebbia);',
    '  float lum = (0.2 + 0.8 * pow(1.0 - u, 1.5)) * (0.75 + 0.5 * fract(p.w * 13.7)) + 1.4 * exp(-pow((u - uLampo) * 6.0, 2.0)) * (1.0 - 0.7 * u);',
    '  vColore = uCol * uLuce * lum * neb;',
    '}'
  ].join('\n');

  var FS_FILI = [
    'precision highp float;',
    'varying float vLato; varying vec3 vColore; varying float vU;',
    'void main() {',
    '  float g = max(exp(-vLato * vLato * 3.0) - 0.05, 0.0);',
    '  float perle = 0.75 + 0.25 * smoothstep(0.6, 1.0, sin(vU * 140.0));',
    '  gl_FragColor = vec4(vColore * g * perle, 0.0);',
    '}'
  ].join('\n');

  // il sifonoforo: una colonia lunga e sottile che passa lontano. Ogni punto della catena sta dove e' passata la testa
  // u * durata secondi prima (come l'animale vero: tutta la colonia segue la stessa acqua); sotto il fusto una frangia
  // di filamenti, lungo il fusto le "perle" (i nuotatori e i polipi) dove corre piano un'onda di luce
  var GLSL_CATENA = [
    'uniform vec4 uSifA;',     // tempo della testa dall'inizio del passaggio, durata della catena (s), velocita' x, x di partenza
    'uniform vec4 uSifB;',     // y, z, ampiezza delle onde in y e in z
    'vec3 via(float tau) {',
    '  return vec3(uSifA.w + uSifA.z * tau + 0.9 * sin(tau * 0.05 + 1.0),',
    '              uSifB.x + uSifB.z * sin(tau * 0.09) + 0.45 * uSifB.z * sin(tau * 0.23 + 2.0),',
    '              uSifB.y + uSifB.w * sin(tau * 0.07 + 0.5));',
    '}',
    'vec3 catena(float u, float k, float caso) {',
    '  vec3 q = via(uSifA.x - u * uSifA.y);',
    '  q.y += 0.22 * sin(u * 23.0 - uSifA.x * 1.3) * smoothstep(0.0, 0.1, u);',
    '  if (k > 0.5) {',
    '    float v = k - 1.0, L = 0.55 + 0.8 * caso;',
    '    q += vec3(-0.3 * v, -L * v, 0.0) + vec3(0.14, 0.0, 0.12) * v * sin(v * 5.0 - uSifA.x * 1.7 + caso * 6.0);',
    '  }',
    '  return q;',
    '}'
  ].join('\n');
  var VS_CATENA = [
    'attribute vec4 p;',       // x: u lungo la catena (0 testa .. 1 coda), y: lato, z: 0 fusto / 1+v filamento, w: caso
    'uniform mat4 uVP; uniform vec2 uRis; uniform vec3 uCam;',
    'uniform vec3 uCol; uniform float uLarg; uniform float uNebbia;',
    GLSL_CATENA,
    'varying float vLato; varying vec3 vColore; varying float vU;',
    'void main() {',
    '  float k = p.z;',
    '  vec3 a = catena(p.x, k, p.w);',
    '  vec3 b = k > 0.5 ? catena(p.x, k + 0.05, p.w) : catena(p.x + 0.004, k, p.w);',
    '  vec4 ca = uVP * vec4(a, 1.0), cb = uVP * vec4(b, 1.0);',
    '  vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRis;',
    '  float l = length(d);',
    '  d = l > 0.0001 ? d / l : vec2(0.0, 1.0);',
    '  float v = max(k - 1.0, 0.0);',
    '  ca.xy += vec2(-d.y, d.x) * p.y * uLarg * (k > 0.5 ? 0.7 : 1.0) / uRis * 2.0 * ca.w;',
    '  gl_Position = ca;',
    '  vLato = p.y; vU = p.x * 3.0 + v;',
    '  float neb = exp(-max(length(a - uCam) - 7.0, 0.0) * uNebbia);',
    '  float fine = smoothstep(1.0, 0.85, p.x) * smoothstep(0.0, 0.02, p.x);',
    '  vColore = uCol * (k > 0.5 ? 0.7 * (1.0 - v) : 1.0) * fine * neb;',
    '}'
  ].join('\n');
  var VS_PERLE = [
    'attribute vec4 p;',       // x: u lungo la catena, y: grandezza 0..1, z: caso
    'uniform mat4 uVP; uniform vec3 uCam; uniform float uPx; uniform vec3 uCol; uniform vec3 uCol2; uniform float uNebbia;',
    GLSL_CATENA,
    'varying vec3 vCol; varying float vSfoc;',
    'void main() {',
    '  vec3 q = catena(p.x, 0.0, p.z);',
    '  vec4 c = uVP * vec4(q, 1.0);',
    '  float onda = pow(0.5 + 0.5 * sin(p.x * 38.0 - uSifA.x * 1.6), 4.0);',
    '  float testa = smoothstep(0.06, 0.0, p.x);',
    '  gl_PointSize = clamp(uPx * (0.07 + 0.1 * p.y + 0.2 * testa) / max(c.w, 0.1) * (1.0 + 0.4 * onda), 1.5, 26.0);',
    '  float neb = exp(-max(length(q - uCam) - 7.0, 0.0) * uNebbia);',
    '  float fine = smoothstep(1.0, 0.85, p.x);',
    '  vCol = mix(uCol, uCol2, testa) * (0.45 + 1.3 * onda + 0.8 * testa) * neb * fine;',
    '  vSfoc = 0.0;',
    '  gl_Position = c;',
    '}'
  ].join('\n');

  // braccia orali: nastri a balza che si avvitano
  var VS_BRACCIA = [
    'attribute vec4 p;',       // x: u lungo il braccio, y: w attraverso (0 asse .. 1 balza), z: angolo, w: caso
    'uniform mat4 uVP; uniform vec3 uCam;',
    'uniform mat3 uRot; uniform float uR;',
    'uniform vec4 uBr;',       // lunghezza, ritardo (frazione della memoria), fase delle onde 0..1, avvitamento
    'uniform float uBocca; uniform float uNebbia;',
    GLSL_PROFILO,
    GLSL_STORIA,
    'varying vec3 vP; varying vec3 vN; varying vec2 vUW; varying float vNeb;',
    'vec3 braccio(float u, float w, float be, float caso) {',
    '  vec3 asse = uRot[1];',
    '  float tw = be + u * uBr.w + 0.3 * sin(6.2831853 * uBr.z + be * 2.0 + u * 4.0);',
    '  vec3 e = uRot * vec3(cos(tw), 0.0, sin(tw));',
    '  vec3 n = cross(asse, e);',
    '  vec3 base = centro(u * uBr.y) + asse * (uBocca * uR);',
    '  base -= (asse * (u - 0.3 * u * u) + vec3(0.0, 0.3 * u * u, 0.0)) * uBr.x * (0.85 + 0.3 * caso);',
    '  base += e * uR * 0.15 * u;',
    '  float larg = uR * 0.6 * (1.0 - 0.75 * u) * (0.8 + 0.3 * caso) * (0.75 + 0.25 * sin(u * 9.0 + caso * 5.0));',
    '  float fr = 6.2831853 * (u * 3.5 - uBr.z) + caso * 6.0;',
    '  float balza = (sin(fr + w * 2.0) * 0.8 + 0.25 * sin(fr * 2.1 + w * 4.0)) * w * w * larg * 0.55;',
    '  return base + e * (0.06 * uR + w * larg) + n * balza;',
    '}',
    'void main() {',
    '  vec3 a = braccio(p.x, p.y, p.z, p.w);',
    '  vec3 bu = braccio(p.x + 0.01, p.y, p.z, p.w);',
    '  vec3 bw = braccio(p.x, p.y + 0.05, p.z, p.w);',
    '  vN = cross(bu - a, bw - a);',
    '  vP = a; vUW = p.xy;',
    '  vNeb = exp(-max(length(a - uCam) - 7.0, 0.0) * uNebbia);',
    '  gl_Position = uVP * vec4(a, 1.0);',
    '}'
  ].join('\n');

  var FS_BRACCIA = [
    'precision highp float;',
    'uniform vec3 uCam; uniform vec3 uCol1; uniform vec3 uCol2; uniform float uLuce;',
    'varying vec3 vP; varying vec3 vN; varying vec2 vUW; varying float vNeb;',
    'void main() {',
    '  vec3 V = normalize(uCam - vP), N = normalize(vN);',
    '  float ndv = abs(dot(N, V));',
    '  float taglio = pow(1.0 - ndv, 2.0) * smoothstep(0.0, 0.3, ndv);',
    '  float u = vUW.x, w = vUW.y;',
    '  float orlo = exp(-pow((w - 0.84) / 0.09, 2.0));',
    '  float fine = (1.0 - smoothstep(0.85, 1.0, u)) * (1.0 - smoothstep(0.92, 1.0, w)) * smoothstep(0.0, 0.06, u);',
    '  vec3 chiaro = mix(uCol1, vec3(1.0), 0.35);',
    '  vec3 col = (uCol2 * (0.1 + 0.5 * taglio) + chiaro * (0.55 * orlo + 0.42 * taglio)) * uLuce * fine * (1.0 - 0.5 * u) * vNeb;',
    '  gl_FragColor = vec4(col, (0.05 + 0.1 * taglio) * fine * vNeb);',
    '}'
  ].join('\n');

  // alone: la luce della medusa diffusa nell'acqua
  var VS_ALONE = [
    'attribute vec2 p;',
    'uniform mat4 uVP; uniform vec3 uCentro; uniform vec3 uDx; uniform vec3 uDy;',
    'varying vec2 vQ;',
    'void main() { vQ = p; gl_Position = uVP * vec4(uCentro + uDx * p.x + uDy * p.y, 1.0); }'
  ].join('\n');
  var FS_ALONE = [
    'precision highp float;',
    'uniform vec3 uCol; uniform float uAnello;',
    'varying vec2 vQ;',
    'void main() {',
    '  float r2 = dot(vQ, vQ);',
    // il quadrato e' 0.82 del raggio della luce: oltre, la luce sarebbe sotto 1/255 (meno pixel da riempire)
    '  float h2 = r2 * 0.6724;',
    '  float a = (0.5 * exp(-h2 * 22.0) + 0.38 * exp(-h2 * 5.5) + 0.12 / (1.0 + h2 * 40.0)) * (1.0 - smoothstep(0.45, 0.6724, h2));',
    '  if (uAnello > 0.5) {',
    '    float r = sqrt(r2), an = r > 0.3 ? atan(vQ.y, vQ.x) : 0.0;',
    '    float irr = 0.55 + 0.25 * sin(an * 5.0 + uAnello * 3.0) + 0.2 * sin(an * 11.0 - uAnello * 5.0);',
    '    a = (exp(-pow((r - 0.86) / 0.1, 2.0)) * irr + 0.1 * r2) * (1.0 - smoothstep(0.9, 1.0, r));',
    '  }',
    '  float dit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;',
    '  gl_FragColor = vec4(uCol * a + dit * 0.006, 0.0);',
    '}'
  ].join('\n');

  // neve marina: punti che cadono piano in una scatola che si ripete; vicino alle meduse prendono la loro luce
  var VS_NEVE = [
    'attribute vec4 p;',       // xyz posizione di partenza (0..1 nella scatola), w grandezza 0..1
    'attribute vec4 q;',       // x giri di caduta nel ciclo (intero), y giri di ondeggio (intero), z fase, w tipo
    'uniform mat4 uVP; uniform mat4 uV;',
    'uniform vec3 uCentro; uniform vec3 uScatola; uniform float uCiclo;',
    'uniform vec3 uFuoco;',    // distanza a fuoco, pixel di sfocatura, pixel per unita' a distanza 1
    'uniform vec4 uMed[4]; uniform vec3 uMedCol[4]; uniform vec4 uCoda[4];',
    'uniform vec3 uCam; uniform vec3 uL; uniform vec3 uL1; uniform vec3 uL2; uniform vec4 uFasiR; uniform float uRaggiI;',
    'uniform vec4 uOnda; uniform vec3 uOndaCol;',      // centro e raggio del guscio di luce, colore (gia' per l'intensita')
    GLSL_RAGGI,
    'uniform float uMax; uniform float uNebbia;',
    'varying vec3 vCol; varying float vSfoc;',
    'void main() {',
    '  float a = 6.2831853 * uCiclo;',
    '  vec3 pos = p.xyz * uScatola;',
    '  pos.y -= q.x * uScatola.y * uCiclo;',
    '  pos.x += 0.4 * sin(a * q.y + q.z * 6.2831853) + 0.12 * sin(a * (q.y * 5.0 + 3.0) + q.z * 30.0);',
    '  pos.z += 0.4 * sin(a * (q.y + 3.0) + q.z * 12.0) + 0.12 * sin(a * (q.y * 4.0 + 1.0) + q.z * 50.0);',
    '  pos.y += 0.25 * sin(a * (q.y + 7.0) + q.z * 20.0);',
    '  vec3 rel = mod(pos - uCentro + 0.5 * uScatola, uScatola) - 0.5 * uScatola;',
    '  vec3 w = uCentro + rel;',
    '  vec3 e = abs(rel) / (0.5 * uScatola);',
    '  float bordo = 1.0 - smoothstep(0.8, 1.0, max(max(e.x, e.y), e.z));',
    '  float z = max(-(uV * vec4(w, 1.0)).z, 0.05);',
    '  float dim = uFuoco.z * mix(0.014, 0.06, p.w) / z;',
    '  float coc = uFuoco.y * abs(z - uFuoco.x) / z;',
    '  float s = min(max(max(dim, coc), 1.6), uMax);',
    '  vSfoc = smoothstep(2.0, 7.0, coc - dim);',
    '  float energia = max(dim, 1.0) * max(dim, 1.0) / (s * s);',
    '  vec3 luce = vec3(0.10, 0.14, 0.18) * (0.45 + 0.55 * smoothstep(-6.0, 7.0, w.y));',
    '  vec3 dc = normalize(w - uCam);',
    '  float fascio = raggi(atan(dot(dc, uL2), dot(dc, uL1)) / 6.2831853, uFasiR);',
    '  luce += vec3(0.30, 0.62, 0.78) * fascio * fascio * smoothstep(0.0, 0.9, dot(dc, uL)) * uRaggiI * 1.3;',
    '  float pl = smoothstep(0.86, 0.92, q.w);',
    '  float acceso = 0.5 + 0.5 * sin(6.2831853 * uCiclo * (q.y * 9.0 + 100.0) + q.z * 40.0);',
    '  luce += vec3(0.15, 0.55, 0.9) * pl * pow(acceso, 6.0) * (1.0 - vSfoc) * 1.1;',
    '  float sc = smoothstep(0.55, 0.6, q.w) * (1.0 - pl) * (1.0 - vSfoc) * pow(0.5 + 0.5 * sin(6.2831853 * uCiclo * (q.y * 13.0 + 120.0) + q.z * 70.0), 4.0);',
    '  for (int i = 0; i < 4; i++) {',
    '    vec3 d = w - uMed[i].xyz;',
    '    float k = dot(d, d) / (uMed[i].w * uMed[i].w);',
    '    luce += uMedCol[i] / (1.0 + 3.0 * k);',
    // la zona dei tentacoli: un segmento dal bordo alla punta
    '    vec3 ab = uCoda[i].xyz - uMed[i].xyz;',
    '    float h = clamp(dot(d, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);',
    '    vec3 e2 = d - ab * h;',
    '    luce += (vec3(0.35, 0.75, 1.0) + uMedCol[i]) * sc * exp(-dot(e2, e2) / (uCoda[i].w * uCoda[i].w)) * (1.0 - 0.6 * h) * 1.4;',
    '  }',
    '  float dg = length(w - uOnda.xyz) - uOnda.w;',
    '  luce += uOndaCol * exp(-dg * dg * 1.6) * (1.0 - 0.8 * vSfoc);',
    '  float neb = exp(-max(z - 8.0, 0.0) * uNebbia);',
    '  vCol = min(luce, vec3(1.2)) * (0.6 + 0.8 * fract(q.z * 7.13)) * max(energia, 0.007) * bordo * neb * smoothstep(0.4, 1.5, z) * 3.2;',
    '  gl_PointSize = s;',
    '  gl_Position = uVP * vec4(w, 1.0);',
    '}'
  ].join('\n');
  var FS_NEVE = [
    'precision highp float;',
    'varying vec3 vCol; varying float vSfoc;',
    'void main() {',
    '  vec2 c = gl_PointCoord * 2.0 - 1.0;',
    '  float r2 = dot(c, c);',
    '  float nitida = exp(-r2 * 4.5) * (1.0 - r2);',
    '  float disco = smoothstep(1.0, 0.55, r2) * (0.8 + 0.2 * smoothstep(0.3, 0.85, r2));',
    '  float a = mix(nitida, disco, vSfoc);',
    '  gl_FragColor = vec4(vCol * max(a, 0.0), 0.0);',
    '}'
  ].join('\n');

  window.whSalvaschermo.scena({
    id: 'abisso',
    three: false,
    nitidezza: 'media',
    crea: function (ctx) {
      var gl = ctx.gl, A = ctx.aiuti, casa = ctx.casa || {};
      var Q = Math.max(0.5, Math.min(1, ctx.qualita || 1));
      var leggera = Q < 0.75;     // dispositivo in affanno: meno neve e niente meduse lontane
      var W = ctx.larghezza, H = ctx.altezza;
      var rnd = ctx.casuale(20261201);
      var rum = A.rumore(11);
      var i, j;

      var pFondo = A.programma(VS_TRI, FS_FONDO), uF = A.uniformi(pFondo);
      var pRid = A.programma(VS_TRI, FS_RIDUCI), uR2 = A.uniformi(pRid);
      var pFin = A.programma(VS_TRI, FS_FINALE), uFin = A.uniformi(pFin);
      var pOmb = A.programma(VS_OMBRELLO, FS_OMBRELLO), uO = A.uniformi(pOmb);
      var pFili = A.programma(VS_FILI, FS_FILI), uT = A.uniformi(pFili);
      var pBr = A.programma(VS_BRACCIA, FS_BRACCIA), uB = A.uniformi(pBr);
      var pAl = A.programma(VS_ALONE, FS_ALONE), uA = A.uniformi(pAl);
      var pNeve = A.programma(VS_NEVE, FS_NEVE), uN = A.uniformi(pNeve);
      var locQ = gl.getAttribLocation(pNeve, 'q');
      var pCat = A.programma(VS_CATENA, FS_FILI), uC = A.uniformi(pCat);
      var pPer = A.programma(VS_PERLE, FS_NEVE), uP = A.uniformi(pPer);

      // ------------------------------------------------------------ geometrie
      function indici(arr) { return A.buffer(new Uint16Array(arr), gl.ELEMENT_ARRAY_BUFFER); }
      // ombrello: griglia (v, theta); i triangoli girano in modo che l'esterno sia la faccia "davanti"
      var NV = 30, NT = 80, vo = [], io = [];
      for (i = 0; i <= NV; i++) for (j = 0; j <= NT; j++) vo.push(i / NV, j / NT * DUE_PI);
      for (i = 0; i < NV; i++) for (j = 0; j < NT; j++) {
        var a0 = i * (NT + 1) + j, b0 = a0 + NT + 1;
        io.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
      var gOmb = { vb: A.buffer(new Float32Array(vo)), ib: indici(io), n: io.length };

      var SEG = 40;
      function creaFili(m) {
        if (!m.fili) return null;
        var v = [], ind = [], n = m.fili;
        for (var f = 0; f < n; f++) {
          var th = (f + 0.25 + 0.5 * rnd()) / n * DUE_PI, caso = rnd();
          if (m.tipo === 2 && f === 0) caso = 2.0;        // la medusa corona ha un tentacolo lunghissimo
          for (var s = 0; s <= SEG; s++) { var u = s / SEG; v.push(u, -1, th, caso, u, 1, th, caso); }
          var base = f * (SEG + 1) * 2;
          for (s = 0; s < SEG; s++) { var a = base + s * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        return { vb: A.buffer(new Float32Array(v)), ib: indici(ind), n: ind.length };
      }
      var UB = 80, WB = 5;
      function creaBraccia(m) {
        if (!m.braccia) return null;
        var v = [], ind = [];
        for (var b = 0; b < m.braccia; b++) {
          var be = (b + 0.5) / m.braccia * DUE_PI, caso = rnd(), base = v.length / 4;
          for (var x = 0; x <= UB; x++) for (var y = 0; y <= WB; y++) v.push(x / UB, y / WB, be, caso);
          for (x = 0; x < UB; x++) for (y = 0; y < WB; y++) {
            var a = base + x * (WB + 1) + y, c = a + WB + 1;
            ind.push(a, a + 1, c, a + 1, c + 1, c);
          }
        }
        return { vb: A.buffer(new Float32Array(v)), ib: indici(ind), n: ind.length };
      }
      var stati = MEDUSE.map(function (m, n) {
        return { m: m, spinta: n > 0 && !m.lontana ? MEDUSE[0].R * 1.2 + m.R * 1.4 : 0, gFili: creaFili(m), gBr: creaBraccia(m), pos: [0, 0, 0], rot: new Float32Array(9), b: [0, 0, 0],
          fase: 0, c: 0, storia: new Float32Array(K * 3), prof: 0, onde: [0, 0], giro: 0, corona: 0, lampo: 0, extra: 0 };
      });

      // neve marina
      var NNEVE = Math.round(5000 * Q), dn = new Float32Array(NNEVE * 8);
      for (i = 0; i < NNEVE; i++) {
        dn[i * 8] = rnd(); dn[i * 8 + 1] = rnd(); dn[i * 8 + 2] = rnd(); dn[i * 8 + 3] = Math.pow(rnd(), 3);
        dn[i * 8 + 4] = 4 + Math.floor(rnd() * 10); dn[i * 8 + 5] = 5 + Math.floor(rnd() * 30);
        dn[i * 8 + 6] = rnd(); dn[i * 8 + 7] = rnd();
      }
      var bNeve = A.buffer(dn);
      var bQuad = A.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));

      // sifonoforo: fusto, frangia di filamenti, perle
      var gCat = (function () {
        var v = [], ind = [], S = 160, NF = 70, SF = 8, x, y, a;
        for (x = 0; x <= S; x++) v.push(x / S, -1, 0, 0, x / S, 1, 0, 0);
        for (x = 0; x < S; x++) { a = x * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        for (var f = 0; f < NF; f++) {
          var u = (f + 0.3 + 0.4 * rnd()) / NF, caso = rnd(), base = v.length / 4;
          for (y = 0; y <= SF; y++) v.push(u, -1, 1 + y / SF, caso, u, 1, 1 + y / SF, caso);
          for (y = 0; y < SF; y++) { a = base + y * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        var perle = [], NP = 96;
        for (x = 0; x < NP; x++) perle.push(Math.pow((x + 0.5) / NP, 1.15), rnd(), rnd(), 0);
        return { vb: A.buffer(new Float32Array(v)), ib: indici(ind), n: ind.length, pb: A.buffer(new Float32Array(perle)), np: NP };
      })();

      // ------------------------------------------------------------ tessiture di disegno (creature e bagliore)
      var tx1 = null, tx2 = null, fb1 = null, fb2 = null, W2 = 1, H2 = 1, bagliore = true;
      function tessituraVuota(w, h) {
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      }
      function liberaBersagli() {
        if (fb1) gl.deleteFramebuffer(fb1);
        if (fb2) gl.deleteFramebuffer(fb2);
        if (tx1) gl.deleteTexture(tx1);
        if (tx2) gl.deleteTexture(tx2);
        fb1 = fb2 = tx1 = tx2 = null;
      }
      function creaBersagli() {
        liberaBersagli();
        if (!bagliore) return;
        W2 = Math.max(1, Math.round(W / 4)); H2 = Math.max(1, Math.round(H / 4));
        tx1 = tessituraVuota(W, H); tx2 = tessituraVuota(W2, H2);
        fb1 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb1);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx1, 0);
        var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        fb2 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb2);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx2, 0);
        ok = ok && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (!ok && !gl.isContextLost()) { bagliore = false; liberaBersagli(); }
      }

      // ------------------------------------------------------------ impaginazione (orizzontale / verticale)
      var asp = 1, fov = 0.8, tfV = 0.4, dist = 11, sx = 1, sy = 1;
      var SCATOLA = [26, 18, 30];
      function impagina(w, h) {
        W = w; H = h; asp = w / h;
        fov = (asp < 1 ? 52 : 45) * Math.PI / 180;
        var tf = Math.tan(fov / 2);
        tfV = tf;
        dist = Math.max(4.6 / tf, 3.6 / (tf * asp));
        sx = Math.max(0.4, Math.min(1.15, tf * asp * dist / 5.8));
        sy = 1 + (1 - Math.min(asp, 1)) * 1.4;
        // in verticale le creature si mettono una sopra l'altra
        var fv = Math.max(0, Math.min(1, (1.25 - asp) / 0.75));
        stati.forEach(function (s) {
          var m = s.m;
          for (var k = 0; k < 3; k++) {
            var o = m.base[k] * (k === 0 ? sx : k === 1 ? sy : 1);
            s.b[k] = m.baseV ? o + (m.baseV[k] - o) * fv : o;
          }
        });
      }
      impagina(W, H);
      creaBersagli();

      // ------------------------------------------------------------ dati della casa (luce dall'alto)
      function luceCasa() {
        var s = casa.sole, l = casa.luna;
        var g = s && typeof s.luce === 'number' && isFinite(s.luce) ? Math.max(0, Math.min(1, s.luce)) : 0;
        var f = l && typeof l.fase === 'number' && isFinite(l.fase) ? l.fase : 0.5;
        return { giorno: g, luna: 0.5 - 0.5 * Math.cos(DUE_PI * f) };
      }
      var lc = luceCasa(), giornoS = lc.giorno, lunaS = lc.luna, primo = true;

      // ------------------------------------------------------------ dove sta una medusa al tempo t
      function grezza(s, t, out) {
        var m = s.m, x = 0, y = 0, z = 0;
        for (var g = 0; g < m.giri.length; g++) {
          var gi = m.giri[g], val = gi[1] * Math.sin(DUE_PI * t / gi[2] + gi[3]);
          if (gi[0] === 0) x += val; else if (gi[0] === 1) y += val; else z += val;
        }
        y += m.bob * salita(t / m.T + m.o);
        out[0] = s.b[0] + x * sx; out[1] = s.b[1] + y * sy; out[2] = s.b[2] + z;
        return out;
      }
      // le compagne si scostano dalla campana della grande medusa (sullo schermo: non le passano sopra);
      // distanza d -> (d^4 + minimo^4)^(1/4): continua e liscia, sempre funzione del solo t.
      // Poi restano dentro l'inquadratura: uguale al centro, frenate dolcemente (tanh) verso i bordi
      var tmpE = [0, 0, 0];
      function morbido(x, L) {
        var a = 0.7 * L, ax = Math.abs(x);
        if (ax <= a || L <= 0) return x;
        var y = a + (L - a) * Math.tanh((ax - a) / (L - a));
        return x < 0 ? -y : y;
      }
      function posizione(s, t, out) {
        grezza(s, t, out);
        if (!s.spinta) return out;
        grezza(stati[0], t, tmpE);
        var dx = out[0] - tmpE[0], dy = out[1] - tmpE[1] - 0.2, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 1e-4) { dx = 0; dy = 1e-4; d = 1e-4; }
        var k = Math.pow(d * d * d * d + Math.pow(s.spinta, 4), 0.25) / d;
        out[0] = tmpE[0] + dx * k; out[1] = tmpE[1] + 0.2 + dy * k;
        var dz = dist - out[2], R = s.m.R;
        out[0] = morbido(out[0], dz * tfV * asp * 0.85 - R * 1.3);
        out[1] = 0.55 + morbido(out[1] - 0.55, dz * tfV * 0.88 - R * 1.2);
        return out;
      }
      function velocita(m, t) {
        var v = [0, 0, 0];
        for (var g = 0; g < m.giri.length; g++) {
          var gi = m.giri[g], w = DUE_PI / gi[2];
          v[gi[0]] += gi[1] * w * Math.cos(w * t + gi[3]);
        }
        return v;
      }
      var tmp = [0, 0, 0];
      function aggiornaMedusa(s, t, occhio, avanti) {
        var m = s.m;
        s.fase = fraz(t / m.T + m.o);
        s.c = m.tipo === 3 ? 0 : contr(s.fase);
        posizione(s, t, s.pos);
        for (var k = 0; k < K; k++) {
          posizione(s, t - k * PASSO, tmp);
          s.storia[k * 3] = tmp[0]; s.storia[k * 3 + 1] = tmp[1]; s.storia[k * 3 + 2] = tmp[2];
        }
        // l'ombrello si inclina verso dove va, con un piccolo dondolio
        var v = velocita(m, t);
        var asse = norm([v[0] * m.inclina * sx + 0.07 * Math.sin(DUE_PI * t / 23 + m.o * 9) + m.piega[0],
          1, v[2] * m.inclina + 0.07 * Math.sin(DUE_PI * t / 29 + m.o * 5) + m.piega[1]]);
        var X = norm(croce(asse, [0, 0, 1])), Z = croce(X, asse);
        var g = DUE_PI * fraz(t / m.giro), cg = Math.cos(g), sg = Math.sin(g);
        var X2 = [X[0] * cg + Z[0] * sg, X[1] * cg + Z[1] * sg, X[2] * cg + Z[2] * sg];
        var Z2 = croce(X2, asse);
        s.rot[0] = X2[0]; s.rot[1] = X2[1]; s.rot[2] = X2[2];
        s.rot[3] = asse[0]; s.rot[4] = asse[1]; s.rot[5] = asse[2];
        s.rot[6] = Z2[0]; s.rot[7] = Z2[1]; s.rot[8] = Z2[2];
        s.prof = scal(sott(s.pos, occhio), avanti);
        s.onde[0] = fraz(t / (7.3 + m.o * 3)); s.onde[1] = fraz(t / (11.1 + m.o * 2));
        s.giro = fraz(t / (m.tipo === 3 ? 2.8 : 2.4));
        // medusa corona: ogni 31 s il giro di luci si accende per qualche secondo
        var fc = fraz(t / 31 + 0.3);
        s.corona = m.tipo === 2 ? liscia(fc / 0.06) * (1 - liscia((fc - 0.12) / 0.14)) : 0;
        s.lampo = m.tipo === 3 ? -9 : s.fase * m.T;     // secondi dall'inizio del battito
      }

      // ------------------------------------------------------------ disegno
      function uniformiProfilo(u, s) {
        var m = s.m;
        gl.uniform1f(u.uFase, s.fase); gl.uniform1f(u.uPuls, m.tipo === 3 ? 0 : 1);
        gl.uniform4f(u.uForma, m.forma[0], m.forma[1], m.forma[2], m.forma[3]);
        gl.uniform1f(u.uYc, m.yc); gl.uniform2f(u.uOnde, s.onde[0], s.onde[1]);
        gl.uniformMatrix3fv(u.uRot, false, s.rot); gl.uniform1f(u.uR, m.R);
      }
      function attributo4(b) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      }
      var L = norm([0.28, 1, -0.32]), L1 = norm(croce(L, [1, 0, 0])), L2 = croce(L, L1);
      function uniformiAcqua(u, t, destra, su, avanti, tf) {
        var g = giornoS, notte = 1 - g;
        gl.uniform2f(u.uRis, W, H);
        gl.uniform3f(u.uDx, destra[0] * tf * asp, destra[1] * tf * asp, destra[2] * tf * asp);
        gl.uniform3f(u.uDy, su[0] * tf, su[1] * tf, su[2] * tf);
        gl.uniform3f(u.uDz, avanti[0], avanti[1], avanti[2]);
        gl.uniform3f(u.uL, L[0], L[1], L[2]); gl.uniform3f(u.uL1, L1[0], L1[1], L1[2]); gl.uniform3f(u.uL2, L2[0], L2[1], L2[2]);
        // di notte la luna vera: luna nuova = acqua piu' cupa (comandano le meduse), luna piena = piu' azzurra
        var kl = notte * (0.72 + 0.42 * lunaS) + g;
        gl.uniform4f(u.uAcqua, intensitaRaggi(), (0.45 + 0.35 * lunaS) * notte + 1.2 * g, fraz(t / 260), fraz(t / 170 + 0.5));
        gl.uniform4f(u.uFasiR, fasiR[0], fasiR[1], fasiR[2], fasiR[3]);
        gl.uniform3f(u.uColA, 0.003, 0.009, 0.022);
        gl.uniform3f(u.uColB, (0.010 + 0.012 * g) * kl, (0.036 + 0.035 * g) * kl, (0.072 + 0.05 * g) * kl);
        gl.uniform3f(u.uColC, (0.030 + 0.03 * g) * kl, (0.105 + 0.08 * g) * kl, (0.170 + 0.08 * g) * kl);
        gl.uniform3f(u.uColR, 0.06 + 0.04 * g, 0.17 + 0.08 * g, 0.23 + 0.06 * g);
        gl.uniform1i(u.uRum, 0);
      }

      var med = new Float32Array(16), mcol = new Float32Array(12), coda = new Float32Array(16), fasiR = [0, 0, 0, 0];
      // l'onda di luce: ogni ONDA_P secondi la grande medusa manda un guscio di luce che si allarga piano;
      // la neve marina si accende al suo passaggio e le altre creature rispondono quando le raggiunge
      var ONDA_P = 83, ONDA_V = 2.4, onda = { c: [0, 0, 0], r: 0, i: 0, tau: 99 }, tmpO = [0, 0, 0];
      function calcolaOnda(t) {
        var t0 = Math.floor((t - 20) / ONDA_P) * ONDA_P + 20, tau = t - t0;
        posizione(stati[0], t0, tmpO);
        onda.c[0] = tmpO[0]; onda.c[1] = tmpO[1] - 0.3; onda.c[2] = tmpO[2];
        onda.tau = tau; onda.r = ONDA_V * tau;
        onda.i = tau < 7 ? liscia(tau / 0.35) * Math.exp(-tau / 2.2) : 0;
      }
      // il sifonoforo passa ogni SIF.periodo secondi, da sinistra a destra, lontano (entra ed esce fuori dallo schermo)
      var SIF = { periodo: 360, inizio: 150, v: 0.38, durata: 30, z: -11, y: 3.4 };
      function sifonoforo(t, occhio, tf) {
        var tl = (((t - SIF.inizio) % SIF.periodo) + SIF.periodo) % SIF.periodo;
        var mezza = (occhio[2] - SIF.z) * tf * Math.max(asp, 0.4) + 3;
        var passa = (2 * mezza + 2) / SIF.v + SIF.durata + 2;
        return tl < passa ? { tl: tl, x0: -mezza - 1 } : null;
      }
      // quanto si accende una creatura per l'onda (la sorgente subito, le altre quando il guscio le raggiunge)
      function rispostaOnda(s, n) {
        if (onda.i <= 0) return 0;
        if (n === 0) return 0.7 * liscia(onda.tau / 0.3) * Math.exp(-onda.tau / 1.1);
        var d = Math.sqrt(Math.pow(s.pos[0] - onda.c[0], 2) + Math.pow(s.pos[1] - onda.c[1], 2) + Math.pow(s.pos[2] - onda.c[2], 2));
        var tj = onda.tau - d / ONDA_V;
        return tj > 0 ? 0.8 * liscia(tj / 0.4) * Math.exp(-tj / 1.6) * Math.min(1, 2.5 * onda.i + 0.3) : 0;
      }
      function intensitaRaggi() { return (0.45 + 0.55 * lunaS) * (1 - giornoS) + 1.2 * giornoS; }
      function disegna(t, dt) {
        dt = dt || 0;
        // luce dall'alto: segue piano i dati della casa
        // (al primo fotogramma si parte gia' dal valore giusto: l'ospite calcola il sole subito prima di disegnare)
        var l = luceCasa(), kk = primo ? 1 : 1 - Math.exp(-dt / 2.5);
        giornoS += (l.giorno - giornoS) * kk; lunaS += (l.luna - lunaS) * kk;
        primo = false;

        // camera: deriva lenta intorno al centro della scena
        var yaw = 0.20 * Math.sin(DUE_PI * t / 173 + 0.6) + 0.08 * Math.sin(DUE_PI * t / 71 + 2.1);
        var pitch = 0.05 + 0.05 * Math.sin(DUE_PI * t / 127 + 1.3);
        var D = dist * (1 + 0.04 * Math.sin(DUE_PI * t / 89));
        var bers = [0.25 * Math.sin(DUE_PI * t / 113), 0.55 + 0.2 * Math.sin(DUE_PI * t / 83 + 1.0), 0];
        var occhio = [bers[0] + D * Math.sin(yaw) * Math.cos(pitch), bers[1] + D * Math.sin(pitch), bers[2] + D * Math.cos(yaw) * Math.cos(pitch)];
        var V = vista(occhio, bers), P = prospettiva(fov, asp, 0.1, 80), VP = per4(P, V);
        var tf = Math.tan(fov / 2);
        var destra = [V[0], V[4], V[8]], su = [V[1], V[5], V[9]], avanti = [-V[2], -V[6], -V[10]];

        fasiR[0] = fraz(t / 290); fasiR[1] = fraz(t / 230 + 0.3); fasiR[2] = fraz(t / 170 + 0.6); fasiR[3] = fraz(t / 130 + 0.1);
        for (var i = 0; i < stati.length; i++) aggiornaMedusa(stati[i], t, occhio, avanti);
        calcolaOnda(t);
        for (i = 0; i < stati.length; i++) stati[i].extra = rispostaOnda(stati[i], i);
        var ordine = stati.slice().sort(function (a, b) { return b.prof - a.prof; });

        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rum);
        if (bagliore) {
          // 1) creature e neve su una tessitura nera e trasparente, a meta' luce (margine per le luci forti)
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb1);
          gl.viewport(0, 0, W, H);
          gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.enable(gl.BLEND);
          gl.blendColor(0.5, 0.5, 0.5, 1);
          gl.blendFuncSeparate(gl.CONSTANT_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        } else {
          gl.viewport(0, 0, W, H);
          gl.useProgram(pFondo);
          uniformiAcqua(uF, t, destra, su, avanti, tf);
          A.triangolo();
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }

        var sif = sifonoforo(t, occhio, tf);
        if (sif) {
          gl.useProgram(pCat);
          gl.uniformMatrix4fv(uC.uVP, false, VP); gl.uniform2f(uC.uRis, W, H);
          gl.uniform3f(uC.uCam, occhio[0], occhio[1], occhio[2]);
          gl.uniform4f(uC.uSifA, sif.tl, SIF.durata, SIF.v, sif.x0);
          gl.uniform4f(uC.uSifB, SIF.y * sy, SIF.z, 1.3 * sy, 2.0);
          gl.uniform3f(uC.uCol, 0.42, 0.78, 0.92); gl.uniform1f(uC.uLarg, 1.4 * H / 768); gl.uniform1f(uC.uNebbia, 0.03);
          attributo4(gCat.vb);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gCat.ib);
          gl.drawElements(gl.TRIANGLES, gCat.n, gl.UNSIGNED_SHORT, 0);
          gl.useProgram(pPer);
          gl.uniformMatrix4fv(uP.uVP, false, VP); gl.uniform3f(uP.uCam, occhio[0], occhio[1], occhio[2]);
          gl.uniform4f(uP.uSifA, sif.tl, SIF.durata, SIF.v, sif.x0);
          gl.uniform4f(uP.uSifB, SIF.y * sy, SIF.z, 1.3 * sy, 2.0);
          gl.uniform1f(uP.uPx, H / (2 * tf)); gl.uniform1f(uP.uNebbia, 0.03);
          gl.uniform3f(uP.uCol, 1.0, 0.70, 0.45); gl.uniform3f(uP.uCol2, 1.0, 0.85, 0.7);
          attributo4(gCat.pb);
          gl.drawArrays(gl.POINTS, 0, gCat.np);
        }
        if (onda.i > 0.01 && onda.r < 10) {
          gl.useProgram(pAl);
          gl.uniformMatrix4fv(uA.uVP, false, VP);
          var ro = onda.r * 1.05, ko = onda.i * 0.16 * (1 - liscia((onda.r - 6) / 4));
          gl.uniform3f(uA.uCentro, onda.c[0], onda.c[1], onda.c[2]);
          gl.uniform3f(uA.uDx, destra[0] * ro, destra[1] * ro, destra[2] * ro);
          gl.uniform3f(uA.uDy, su[0] * ro, su[1] * ro, su[2] * ro);
          gl.uniform3f(uA.uCol, MEDUSE[0].col1[0] * ko, MEDUSE[0].col1[1] * ko, MEDUSE[0].col1[2] * ko);
          gl.uniform1f(uA.uAnello, 1 + fraz(Math.floor((t - 20) / ONDA_P) * 0.618));
          gl.bindBuffer(gl.ARRAY_BUFFER, bQuad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        for (var n = 0; n < ordine.length; n++) {
          var s = ordine[n], m = s.m, luce = m.luce * (1 + 0.35 * s.c) * (1 + s.extra);
          if (leggera && m.lontana) continue;
          // alone
          gl.useProgram(pAl);
          gl.uniformMatrix4fv(uA.uVP, false, VP);
          var rr = m.R * (m.tipo === 3 ? 6.0 : 4.6) * 0.82;
          gl.uniform3f(uA.uCentro, s.pos[0] - s.rot[3] * m.R * 0.3, s.pos[1] - s.rot[4] * m.R * 0.3, s.pos[2] - s.rot[5] * m.R * 0.3);
          gl.uniform3f(uA.uDx, destra[0] * rr, destra[1] * rr, destra[2] * rr);
          gl.uniform3f(uA.uDy, su[0] * rr * 1.15, su[1] * rr * 1.15, su[2] * rr * 1.15);
          var ka = 0.2 * luce;
          gl.uniform3f(uA.uCol, m.col1[0] * ka, m.col1[1] * ka, m.col1[2] * ka); gl.uniform1f(uA.uAnello, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, bQuad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // tentacoli
          if (s.gFili) {
            gl.useProgram(pFili);
            gl.uniformMatrix4fv(uT.uVP, false, VP); gl.uniform2f(uT.uRis, W, H);
            gl.uniform3f(uT.uCam, occhio[0], occhio[1], occhio[2]);
            uniformiProfilo(uT, s);
            gl.uniform3fv(uT.uStoria, s.storia);
            gl.uniform4f(uT.uFilo, m.lung * sy, m.rit / m.T, fraz(t / 6.5 + m.o), m.larg * H / 768);
            gl.uniform1f(uT.uRitS, Math.min(1, m.rit / ((K - 1) * PASSO))); gl.uniform1f(uT.uAmp, m.onda);
            gl.uniform3f(uT.uCol, m.col1[0], m.col1[1], m.col1[2]);
            gl.uniform1f(uT.uLuce, luce * 0.85); gl.uniform1f(uT.uLampo, (s.lampo - 0.5) / 1.6); gl.uniform1f(uT.uNebbia, NEBBIA);
            attributo4(s.gFili.vb);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.gFili.ib);
            gl.drawElements(gl.TRIANGLES, s.gFili.n, gl.UNSIGNED_SHORT, 0);
          }
          // braccia
          if (s.gBr) {
            gl.useProgram(pBr);
            gl.uniformMatrix4fv(uB.uVP, false, VP);
            gl.uniform3f(uB.uCam, occhio[0], occhio[1], occhio[2]);
            uniformiProfilo(uB, s);
            gl.uniform3fv(uB.uStoria, s.storia);
            gl.uniform4f(uB.uBr, m.lungBr * sy, m.ritBr, fraz(t / 9.0 + m.o), m.avvita);
            gl.uniform1f(uB.uBocca, m.bocca); gl.uniform1f(uB.uNebbia, NEBBIA);
            gl.uniform3f(uB.uCol1, m.col1[0], m.col1[1], m.col1[2]); gl.uniform3f(uB.uCol2, m.col2[0], m.col2[1], m.col2[2]);
            gl.uniform1f(uB.uLuce, luce);
            attributo4(s.gBr.vb);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.gBr.ib);
            gl.drawElements(gl.TRIANGLES, s.gBr.n, gl.UNSIGNED_SHORT, 0);
          }
          // ombrello: prima l'interno (facce di dietro), poi l'esterno
          gl.useProgram(pOmb);
          gl.uniformMatrix4fv(uO.uVP, false, VP);
          gl.uniform3f(uO.uPos, s.pos[0], s.pos[1], s.pos[2]);
          uniformiProfilo(uO, s);
          gl.uniform3f(uO.uCam, occhio[0], occhio[1], occhio[2]);
          gl.uniform3f(uO.uCol1, m.col1[0], m.col1[1], m.col1[2]); gl.uniform3f(uO.uCol2, m.col2[0], m.col2[1], m.col2[2]);
          gl.uniform1f(uO.uLuce, luce); gl.uniform1f(uO.uTipo, m.tipo); gl.uniform1f(uO.uGiro, s.giro);
          gl.uniform1f(uO.uNebbia, NEBBIA); gl.uniform1f(uO.uCorona, s.corona); gl.uniform1i(uO.uRum, 0);
          gl.uniform1f(uO.uLobi, m.forma[3]); gl.uniform1f(uO.uLampo, s.lampo);
          gl.bindBuffer(gl.ARRAY_BUFFER, gOmb.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gOmb.ib);
          gl.enable(gl.CULL_FACE);
          for (var strato = m.tipo === 3 ? 0 : 1; strato >= 0; strato--) {
            gl.uniform1f(uO.uStrato, strato);
            gl.cullFace(gl.FRONT); gl.uniform1f(uO.uRetro, 1);
            gl.drawElements(gl.TRIANGLES, gOmb.n, gl.UNSIGNED_SHORT, 0);
            gl.cullFace(gl.BACK); gl.uniform1f(uO.uRetro, 0);
            gl.drawElements(gl.TRIANGLES, gOmb.n, gl.UNSIGNED_SHORT, 0);
          }
          gl.disable(gl.CULL_FACE);
        }

        // ---- neve marina
        gl.useProgram(pNeve);
        gl.uniformMatrix4fv(uN.uVP, false, VP); gl.uniformMatrix4fv(uN.uV, false, new Float32Array(V));
        gl.uniform3f(uN.uCentro, bers[0] * 0.3, bers[1] * 0.3, 2.0);
        gl.uniform3f(uN.uScatola, SCATOLA[0], SCATOLA[1], SCATOLA[2]);
        gl.uniform1f(uN.uCiclo, fraz(t / CICLO_NEVE));
        gl.uniform3f(uN.uFuoco, D, 14 * H / 768, H / (2 * tf));
        gl.uniform1f(uN.uMax, 36 * H / 768); gl.uniform1f(uN.uNebbia, NEBBIA);
        for (i = 0; i < 4; i++) {
          var si = stati[i], mi = si.m, li = mi.luce * (1 + 0.35 * si.c) * (1 + si.extra) * 0.9;
          med[i * 4] = si.pos[0] - si.rot[3] * mi.R; med[i * 4 + 1] = si.pos[1] - si.rot[4] * mi.R; med[i * 4 + 2] = si.pos[2] - si.rot[5] * mi.R;
          med[i * 4 + 3] = mi.R * 1.6;
          mcol[i * 3] = mi.col1[0] * li; mcol[i * 3 + 1] = mi.col1[1] * li; mcol[i * 3 + 2] = mi.col1[2] * li;
          var lc2 = (mi.lung || 0.5) * sy * 0.8;
          coda[i * 4] = med[i * 4] - si.rot[3] * lc2; coda[i * 4 + 1] = med[i * 4 + 1] - Math.max(si.rot[4], 0.6) * lc2; coda[i * 4 + 2] = med[i * 4 + 2] - si.rot[5] * lc2;
          coda[i * 4 + 3] = mi.R * 0.9;
        }
        gl.uniform3f(uN.uCam, occhio[0], occhio[1], occhio[2]);
        gl.uniform3f(uN.uL, L[0], L[1], L[2]); gl.uniform3f(uN.uL1, L1[0], L1[1], L1[2]); gl.uniform3f(uN.uL2, L2[0], L2[1], L2[2]);
        gl.uniform4f(uN.uFasiR, fasiR[0], fasiR[1], fasiR[2], fasiR[3]); gl.uniform1f(uN.uRaggiI, intensitaRaggi());
        var oi = onda.i * 2.6;
        gl.uniform4f(uN.uOnda, onda.c[0], onda.c[1], onda.c[2], onda.r);
        gl.uniform3f(uN.uOndaCol, MEDUSE[0].col1[0] * oi, MEDUSE[0].col1[1] * oi, MEDUSE[0].col1[2] * oi);
        gl.uniform4fv(uN.uMed, med); gl.uniform3fv(uN.uMedCol, mcol); gl.uniform4fv(uN.uCoda, coda);
        gl.bindBuffer(gl.ARRAY_BUFFER, bNeve);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(locQ); gl.vertexAttribPointer(locQ, 4, gl.FLOAT, false, 32, 16);
        gl.drawArrays(gl.POINTS, 0, NNEVE);
        gl.disableVertexAttribArray(locQ);
        gl.disable(gl.BLEND);

        if (bagliore) {
          // 2) bagliore: ridotto a 1/4 e sfocato
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb2);
          gl.viewport(0, 0, W2, H2);
          gl.useProgram(pRid);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx1);
          gl.uniform1i(uR2.uT1, 1); gl.uniform2f(uR2.uPasso1, 1 / W, 1 / H); gl.uniform2f(uR2.uRis2, W2, H2);
          A.triangolo();
          // 3) sullo schermo: acqua + creature + bagliore
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, W, H);
          gl.useProgram(pFin);
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tx2);
          gl.activeTexture(gl.TEXTURE0);
          uniformiAcqua(uFin, t, destra, su, avanti, tf);
          gl.uniform1i(uFin.uT1, 1); gl.uniform1i(uFin.uT2, 2);
          gl.uniform2f(uFin.uPasso2, 1 / W2, 1 / H2); gl.uniform1f(uFin.uBagliore, 0.9);
          A.triangolo();
        }
      }

      return {
        ridimensiona: function (w, h) { impagina(w, h); creaBersagli(); },
        disegna: disegna,
        distruggi: function () {
          try { gl.disableVertexAttribArray(locQ); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } catch (e) {}
          liberaBersagli(); A.libera();
        }
      };
    }
  });
})();

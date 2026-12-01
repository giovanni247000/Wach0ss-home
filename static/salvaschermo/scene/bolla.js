/* Wach0ss Home - SALVASCHERMO: scena "Bolla" (01/12/2026)
   Un'unica, enorme bolla di sapone sospesa in uno spazio di velluto scuro, con poche luci sfocate sul fondo.
   La pellicola mostra l'interferenza del film sottile calcolata sullo spettro vero (tabella preparata in JS),
   lo spessore scorre e vortica come olio e cala verso l'alto (drenaggio): in alto oro e quasi nero, in basso
   bande piu' sature. Due superfici: quella davanti riflette lo studio dritto, quella dietro (vista da dentro)
   lo riflette capovolto. Dietro, un anello di luce disegna il contorno con un filo iridescente.
   Ogni tanto passano vicino alcune bollicine e ogni due minuti e mezzo un soffio d'aria la fa ondeggiare di piu'.
   WebGL puro, bolla analitica (ellissoide che ondeggia + normale increspata). Tre passate: la scena su una
   tessitura, la stessa ridotta a 1/4 (solo cio' che brilla) e la somma sullo schermo col bagliore. */
(function () {
  'use strict';
  var DUE_PI = Math.PI * 2;
  var DCAM = 4.5;                 // distanza della camera dal centro della bolla (raggio 1)
  var OPD_MAX = 4096;             // nanometri di cammino ottico coperti dalla tabella dei colori
  var LATO_TAB = 1024;

  // ---------------------------------------------------------------- piccola algebra (matrici 3x3 per colonne)
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; }
  function rotZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; }
  function per(A, B) {
    var r = new Array(9);
    for (var c = 0; c < 3; c++) for (var i = 0; i < 3; i++) r[c * 3 + i] = A[i] * B[c * 3] + A[3 + i] * B[c * 3 + 1] + A[6 + i] * B[c * 3 + 2];
    return r;
  }
  function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function croce(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function num(x) { return (Math.round(x * 100000) / 100000).toFixed(5); }
  function v2(a, b) { return 'vec2(' + num(a) + ',' + num(b) + ')'; }
  function v3(a) { return 'vec3(' + num(a[0]) + ',' + num(a[1]) + ',' + num(a[2]) + ')'; }
  function onda(t, periodo, fase) { return Math.sin(DUE_PI * (t / periodo) + (fase || 0)); }
  function fase(t, periodo) { var x = (t / periodo) % 1; if (x < 0) x += 1; return x * DUE_PI; }
  function giro256(x) { x = x % 256; return x < 0 ? x + 256 : x; }
  function liscia(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

  // un soffio d'aria ogni tanto (ogni PERIODO_SOFFIO secondi): sale in 4 s e si spegne piano in una ventina.
  // soffio(t) va da 0 a 1; soffioSomma(t) e' il suo integrale esatto (serve a far correre di piu' la pellicola
  // senza memoria: tutto resta una funzione del solo t)
  var PERIODO_SOFFIO = 151;
  function soffio(t) {
    var x = ((t % PERIODO_SOFFIO) + PERIODO_SOFFIO) % PERIODO_SOFFIO;
    return x < 4 ? liscia(x / 4) : Math.exp(-(x - 4) / 9);
  }
  function sommaDentro(x) {
    if (x < 4) { var s = x / 4; return 4 * (s * s * s - s * s * s * s / 2); }
    return 2 + 9 * (1 - Math.exp(-(x - 4) / 9));
  }
  function soffioSomma(t) {
    var k = Math.floor(t / PERIODO_SOFFIO);
    return k * sommaDentro(PERIODO_SOFFIO) + sommaDentro(t - k * PERIODO_SOFFIO);
  }

  // ---------------------------------------------------------------- tabella dei colori del film sottile
  // Per ogni differenza di cammino ottico (0..OPD_MAX nm) la riflettanza relativa sin^2(pi*opd/lambda),
  // sommata sullo spettro visibile con le funzioni colorimetriche CIE 1931 (approssimazione a lobi gaussiani),
  // portata in RGB lineare e bilanciata sul bianco. Si salva la radice (piu' precisione nei toni scuri).
  function tabellaPellicola() {
    function g(x, m, s1, s2) { var u = (x - m) / (x < m ? s1 : s2); return Math.exp(-0.5 * u * u); }
    var L = [], X = [], Y = [], Z = [], i, k;
    for (var l = 380; l <= 780; l += 4) {
      L.push(l);
      X.push(1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2));
      Y.push(0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1));
      Z.push(1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8));
    }
    function rgb(x, y, z) { return [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.2040 * y + 1.0570 * z]; }
    var xw = 0, yw = 0, zw = 0;
    for (i = 0; i < L.length; i++) { xw += X[i]; yw += Y[i]; zw += Z[i]; }
    var W = rgb(xw, yw, zw), val = new Float32Array(LATO_TAB * 3), massimo = 0;
    for (k = 0; k < LATO_TAB; k++) {
      var opd = k / (LATO_TAB - 1) * OPD_MAX, x = 0, y = 0, z = 0;
      for (i = 0; i < L.length; i++) { var s = Math.sin(Math.PI * opd / L[i]); s *= s; x += X[i] * s; y += Y[i] * s; z += Z[i] * s; }
      var c = rgb(x, y, z);
      var r = c[0] / W[0], gg = c[1] / W[1], b = c[2] / W[2];
      // un filo di saturazione in piu' (come una buona pellicola fotografica)
      var lum = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
      r = lum + (r - lum) * 1.25; gg = lum + (gg - lum) * 1.25; b = lum + (b - lum) * 1.25;
      val[k * 3] = Math.max(0, r); val[k * 3 + 1] = Math.max(0, gg); val[k * 3 + 2] = Math.max(0, b);
      massimo = Math.max(massimo, val[k * 3], val[k * 3 + 1], val[k * 3 + 2]);
    }
    var px = new Uint8Array(LATO_TAB * 4);
    for (k = 0; k < LATO_TAB; k++) {
      for (i = 0; i < 3; i++) px[k * 4 + i] = Math.round(255 * Math.sqrt(val[k * 3 + i] / massimo));
      px[k * 4 + 3] = 255;
    }
    return { px: px, massimo: massimo };
  }

  // tessitura di rumore per il rumore 3D: G = R spostato di (37,17), A = B spostato di (37,17)
  // (cosi' una sola lettura da' due "fette" vicine di due rumori indipendenti)
  function tessituraRumore(casuale) {
    var lato = 256, r = new Uint8Array(lato * lato), b = new Uint8Array(lato * lato), px = new Uint8Array(lato * lato * 4), i, x, y;
    for (i = 0; i < r.length; i++) { r[i] = Math.floor(casuale() * 256); b[i] = Math.floor(casuale() * 256); }
    for (y = 0; y < lato; y++) for (x = 0; x < lato; x++) {
      var j = y * lato + x, s = ((y + 17) & 255) * lato + ((x + 37) & 255);
      px[j * 4] = r[j]; px[j * 4 + 1] = r[s]; px[j * 4 + 2] = b[j]; px[j * 4 + 3] = b[s];
    }
    return px;
  }

  // ---------------------------------------------------------------- lo studio (luci che si riflettono nella bolla)
  // direzioni nel mondo: la camera guarda verso +z, quindi -z e' "dalla parte di chi guarda"
  function base(dir) {
    var c = norm(dir), u = norm(croce([0, 1, 0], c)), v = croce(c, u);
    return { c: c, u: u, v: v };
  }
  var KEY = base([-0.60, 0.56, -0.58]);      // softbox grande, in alto a sinistra, davanti
  var STRIP = base([0.86, 0.12, 0.50]);      // striscia alta e stretta, a destra dietro (luce di bordo)
  var FILL = base([0.36, -0.60, -0.72]);     // softbox piccola, in basso a destra, davanti
  var FIN = base([0.50, 0.40, -0.77]);       // la finestra, in alto a destra, davanti
  var TOP = base([0.05, 0.97, -0.24]);       // striscia sopra la bolla (fa brillare la calotta d'oro)
  var SOFF = { c: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] };   // pannello del soffitto
  var LAMP = base([-0.40, -0.10, -0.91]);    // paralume acceso, alle spalle di chi guarda
  var PORTA = base([0.30, -0.08, -0.95]);    // una porta scura nella parete dietro

  function codiceSoftbox(nome, b) {
    return 'const vec3 ' + nome + 'C = ' + v3(b.c) + '; const vec3 ' + nome + 'U = ' + v3(b.u) + '; const vec3 ' + nome + 'V = ' + v3(b.v) + ';';
  }

  // ---------------------------------------------------------------- le luci sfocate del fondo (bokeh)
  // disposte a mano (coordinate di schermo -1..1), scritte direttamente nel codice dello shader
  // [x, y, raggio, tinta, forza, profondita']
  var TINTE = {
    ambra: [1.0, 0.42, 0.08], oro: [1.0, 0.66, 0.20], rosa: [1.0, 0.25, 0.38], acqua: [0.10, 0.65, 0.75],
    viola: [0.40, 0.28, 1.0], magenta: [0.80, 0.15, 0.70], caldo: [1.0, 0.80, 0.55]
  };
  var BOKEH = [
    // un grappolo caldo in alto a sinistra (lampade lontane)
    [-0.74, 0.50, 0.080, 'ambra', 0.040, 0.55], [-0.56, 0.64, 0.034, 'oro', 0.085, 0.85], [-0.86, 0.30, 0.022, 'caldo', 0.110, 1.0],
    // a destra, a meta' altezza
    [0.80, 0.22, 0.058, 'magenta', 0.030, 0.6], [0.90, 0.58, 0.040, 'acqua', 0.050, 0.75],
    // in basso a destra, grande e tenue
    [0.62, -0.62, 0.105, 'ambra', 0.020, 0.4],
    // dietro il bordo della bolla (meta' si vede attraverso la pellicola)
    [0.44, 0.47, 0.046, 'ambra', 0.036, 0.7],
    // piccole e lontane
    [0.30, 0.90, 0.020, 'oro', 0.090, 0.95], [-0.22, -0.80, 0.036, 'rosa', 0.040, 0.7], [0.97, -0.18, 0.018, 'caldo', 0.100, 1.0],
    [-0.95, -0.55, 0.060, 'viola', 0.024, 0.5]
  ];
  function codiceBokeh(quante) {
    var righe = [];
    for (var i = 0; i < Math.min(quante, BOKEH.length); i++) {
      var k = BOKEH[i], t = TINTE[k[3]], f = k[4];
      righe.push('  col += bk(uv, vec2(' + num(k[0] * 0.5) + ' * uAsp, ' + num(k[1] * 0.5) + ') + uDeriva * ' + num(k[5]) + ', ' + num(k[2]) +
        ' * uScala, ' + v3([t[0] * f, t[1] * f, t[2] * f]) + ' * (0.82 + 0.18 * sin(uRespiro + ' + num(i * 2.399) + ')));');
    }
    return righe.join('\n');
  }

  var VS = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

  // ---------------------------------------------------------------- il bagliore (come la luce che "sbava" in foto)
  // seconda passata: la scena ridotta a 1/4 (media esatta di 4x4 pixel), solo le parti luminose
  var FS_RIDUCI = [
    'precision highp float;',
    'uniform sampler2D uScena; uniform vec2 uRisR; uniform vec2 uPx;',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / uRisR;',
    '  vec4 a = texture2D(uScena, uv + vec2(-1.0, -1.0) * uPx), b = texture2D(uScena, uv + vec2(1.0, -1.0) * uPx);',
    '  vec4 c = texture2D(uScena, uv + vec2(-1.0, 1.0) * uPx), d = texture2D(uScena, uv + vec2(1.0, 1.0) * uPx);',
    '  gl_FragColor = vec4((a.rgb * a.a + b.rgb * b.a + c.rgb * c.a + d.rgb * d.a) * 0.25, 1.0);',
    '}'
  ].join('\n');
  // terza passata: la scena + il bagliore sfocato (dodici letture su un disco, scritte qui come costanti)
  function codiceFinale() {
    var righe = [], tot = 0.22, i;
    for (i = 0; i < 12; i++) {
      var r = Math.sqrt((i + 0.5) / 12) * 4.6, a = i * 2.39996 + 0.4, wt = Math.exp(-r * r * 0.09);
      tot += wt;
      righe.push('  g += texture2D(uBagl, uv + ' + v2(Math.cos(a) * r, Math.sin(a) * r) + ' * uPxB).rgb * ' + num(wt) + ';');
    }
    return [
      'precision highp float;',
      'uniform sampler2D uScena; uniform sampler2D uBagl; uniform sampler2D uRum;',
      'uniform vec2 uRis; uniform vec2 uPxB; uniform float uForza;',
      'void main() {',
      '  vec2 uv = gl_FragCoord.xy / uRis;',
      '  vec3 c = texture2D(uScena, uv).rgb;',
      '  vec3 g = texture2D(uBagl, uv).rgb * 0.22;',
      righe.join('\n'),
      '  g *= ' + num(1 / tot) + ' * uForza;',
      '  c = 1.0 - (1.0 - c) * (1.0 - g);',
      '  c += (texture2D(uRum, gl_FragCoord.xy / 256.0 + 0.37).g - 0.5) / 255.0;',
      '  gl_FragColor = vec4(c, 1.0);',
      '}'
    ].join('\n');
  }

  function codiceFS(leggera) {
    var K1 = norm([0.6, 0.3, -0.74]), K2 = norm([-0.3, 0.8, 0.5]), K3 = norm([0.2, -0.5, 0.84]);
    return [
      'precision highp float;',
      'uniform vec2 uRis;',
      'uniform vec4 uVista;          // xy: centro della bolla sullo schermo, z: zoom, w: pixel per raggio',
      'uniform vec3 uCentro;',
      'uniform mat3 uAssi;',
      'uniform vec3 uSemi;',
      'uniform mat3 uGiro;',
      'uniform mat3 uStudio;',
      'uniform vec3 uF1; uniform vec3 uF2; uniform vec3 uF3;',
      'uniform vec4 uV1; uniform vec4 uV2; uniform vec4 uV3; uniform vec4 uV4; uniform vec4 uV5; uniform vec4 uV6; uniform vec2 uOcchi;',
      'uniform vec4 uOnde;',
      'uniform float uDren;',
      'uniform vec3 uLuceK; uniform vec3 uLuceS; uniform vec3 uLuceF; uniform vec3 uFinA; uniform vec3 uFinB; uniform vec3 uCupola; uniform vec3 uParete;',
      'uniform vec2 uDeriva; uniform float uRespiro; uniform float uAsp; uniform float uScala;',
      'uniform vec4 uP1; uniform vec4 uP2; uniform vec4 uP3;',
      'uniform vec3 uQ1; uniform vec3 uQ2; uniform vec3 uQ3;',
      'uniform sampler2D uRum; uniform sampler2D uTab; uniform float uTabMax;',
      'const float DCAM = ' + num(DCAM) + ';',
      'const float OPD_MAX = ' + num(OPD_MAX) + ';',
      codiceSoftbox('KEY', KEY), codiceSoftbox('STR', STRIP), codiceSoftbox('FIL', FILL), codiceSoftbox('FIN', FIN), codiceSoftbox('TOP', TOP), codiceSoftbox('SOF', SOFF), codiceSoftbox('LAMP', LAMP), codiceSoftbox('POR', PORTA),
      'const vec3 LUC1 = ' + v3(norm([-0.42, 0.30, 0.86])) + '; const vec3 LUC2 = ' + v3(norm([0.46, -0.20, 0.86])) + '; const vec3 LUC3 = ' + v3(norm([0.20, 0.50, 0.84])) + ';',
      'const vec3 K1 = ' + v3(K1) + '; const vec3 K2 = ' + v3(K2) + '; const vec3 K3 = ' + v3(K3) + ';',
      '',
      '// rumore 3D da tessitura: due rumori indipendenti con una sola lettura',
      'vec2 rum2(vec3 x) {',
      '  vec3 i = floor(x); vec3 f = fract(x);',
      '  f = f * f * (3.0 - 2.0 * f);',
      '  vec2 uv = mod(i.xy + vec2(37.0, 17.0) * i.z, 256.0) + f.xy;',
      '  vec4 c = texture2D(uRum, (uv + 0.5) / 256.0);',
      '  return mix(c.xz, c.yw, f.z);',
      '}',
      '',
      '// vortice: ruota il punto attorno all\'asse v.xyz, tanto piu\' quanto piu\' e\' vicino al centro (k: stretto)',
      'vec3 vortice(vec3 p, vec4 v, float k) {',
      '  float c = dot(p, v.xyz);',
      '  float a = v.w * exp((c - 1.0) * k);',
      '  float s = sin(a), co = cos(a);',
      '  return p * co + cross(v.xyz, p) * s + v.xyz * (c * (1.0 - co));',
      '}',
      '',
      '// spessore della pellicola (nanometri) nella direzione n (dal centro, nel mondo)',
      '// la gravita\' fa scendere il liquido (sottile in alto, spesso in basso); i moti della pellicola piegano',
      '// le bande orizzontali in riccioli e filamenti (spostamenti del dominio a tre scale + vortici);',
      '// nel cuore di due vortici la pellicola e\' piu\' spessa o piu\' sottile: anelli di colore che girano',
      'float spessore(vec3 n) {',
      '  vec3 p = uGiro * n;',
      '  p = vortice(p, uV1, 4.0); p = vortice(p, uV2, 4.0); p = vortice(p, uV3, 11.0); p = vortice(p, uV4, 11.0);',
      '  p = vortice(p, uV5, 20.0); p = vortice(p, uV6, 20.0);',
      '  vec2 a = rum2(p * 1.3 + uF1) - 0.5;',
      '  vec2 b = rum2(p * 1.3 + uF1 + vec3(17.3, 9.1, 3.7)) - 0.5;',
      '  vec3 q = p + vec3(a.x, b.x, a.y) * 0.46;',
      '  vec2 c = rum2(q * 4.2 + uF2) - 0.5;',
      '  vec2 e = rum2(q * 4.2 + uF2 + vec3(5.7, 31.3, 11.9)) - 0.5;',
      '  q += vec3(c.x, e.x, c.y) * 0.36;',
      leggera ? "  vec2 f = vec2(0.0);" : "  vec2 f = rum2(q * 10.0 + uF3) - 0.5;",
      '  q += vec3(f.x, f.y, -f.x) * 0.05;',
      '  float h = clamp(0.5 - 0.5 * q.y, 0.0, 1.0);          // 0 in alto, 1 in basso',
      '  float d = 20.0 + 780.0 * pow(h, uDren);',
      '  d *= 1.0 + 0.18 * b.y + 0.10 * e.y;',
      '  // occhi dei vortici (calcolati sul dominio gia\' piegato: anelli irregolari)',
      '  d += uOcchi.x * exp((dot(q, uV3.xyz) - 1.0) * 14.0) + uOcchi.y * exp((dot(q, uV4.xyz) - 1.0) * 14.0);',
      '  // pellicola nera: sotto una soglia lo spessore crolla di colpo (bordo netto, poi subito oro)',
      '  d = mix(9.0, max(d, 134.0), smoothstep(108.0, 120.0, d));',
      '  return d;',
      '}',
      '',
      '// riflettanza del film sottile (per R, G, B) con lo spessore d e il coseno di incidenza ci',
      'vec3 pellicola(float d, float ci) {',
      '  float st2 = (1.0 - ci * ci) * 0.5628;',
      '  float opd = 2.666 * d * sqrt(1.0 - st2);',
      '  vec3 s = texture2D(uTab, vec2(opd / OPD_MAX, 0.5)).rgb;',
      '  s = s * s * uTabMax;',
      '  float m = 1.0 - ci;',
      '  float F = 0.0204 + 0.9796 * m * m * m * m * m;',
      '  vec3 k = 4.0 * F * s;',
      '  return k / ((1.0 - F) * (1.0 - F) + k);',
      '}',
      '',
      '// softbox: rettangolo arrotondato visto nella direzione d (c: verso la luce, u e v: i suoi assi);',
      '// il diffusore e\' piu\' acceso al centro e intorno c\'e\' un poco di luce che si spande',
      'float softbox(vec3 d, vec3 c, vec3 u, vec3 v, vec2 hs, float r, float s) {',
      '  float k = dot(d, c);',
      '  if (k <= 0.05) return 0.0;',
      '  vec2 q = vec2(dot(d, u), dot(d, v)) / k;',
      '  vec2 e = abs(q) - hs + r;',
      '  float sd = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - r;',
      '  vec2 w = q / hs;',
      '  float dentro = (1.0 - smoothstep(-s, s, sd)) * (1.0 - 0.42 * dot(w, w));',
      '  return dentro + 0.05 * exp(-max(sd, 0.0) * 9.0);',
      '}',
      '',
      '// finestra con le traverse; di giorno cielo chiaro, di notte blu scuro con un riverbero caldo in basso',
      'vec3 finestra(vec3 d, float sf) {',
      '  float k = dot(d, FINC);',
      '  if (k <= 0.05) return vec3(0.0);',
      '  vec2 q = vec2(dot(d, FINU), dot(d, FINV)) / k;',
      '  vec2 e = abs(q) - vec2(0.26, 0.42);',
      '  float m = 1.0 - smoothstep(-0.008 - sf, 0.008 + sf, max(e.x, e.y));',
      '  float tr = min(abs(q.x), abs(q.y - 0.10));',
      '  m *= smoothstep(0.010, 0.020 + sf, tr);',
      '  return mix(uFinB, uFinA, smoothstep(-0.42, 0.42, q.y)) * m;',
      '}',
      '',
      '// tutto lo studio visto in una direzione (sf: morbidezza in piu\', per le bollicine sfocate)',
      'vec3 ambiente(vec3 d, float sf) {',
      '  d = uStudio * d;',
      '  vec3 col = mix(vec3(0.003, 0.0025, 0.004), vec3(0.010, 0.008, 0.013), smoothstep(-0.6, 0.9, d.y));',
      '  col += vec3(0.05, 0.03, 0.08) * smoothstep(0.25, 1.0, d.z);                        // velluto dietro',
      '  // un anello di luce tenue dietro la bolla: disegna il contorno con un filo iridescente',
      '  col += vec3(0.55, 0.50, 0.62) * smoothstep(0.70, 0.80, d.z) * (1.0 - smoothstep(0.86, 0.93, d.z)) * (0.7 + 0.3 * d.y);',
      '  // un grande pannello luminoso sul soffitto, dai bordi morbidi',
      '  col += uCupola * softbox(d, SOFC, SOFU, SOFV, vec2(0.95, 0.60), 0.30, 0.16 + sf);',
      '  // la parete alle spalle di chi guarda, illuminata dalla lampada (piu\' chiara vicino), con una porta scura',
      '  vec3 lp = d - LAMPC;',
      '  float vicino = exp(-dot(lp, lp) * 5.0);',
      '  float porta = softbox(d, PORC, PORU, PORV, vec2(0.17, 0.42), 0.02, 0.02 + sf);',
      '  col += uParete * smoothstep(0.10, 0.70, -d.z) * (0.25 + 0.75 * vicino) * (1.0 - 0.75 * min(porta, 1.0));',
      '  // la lampada a globo accesa (calda: si vede dritta davanti e capovolta da dentro)',
      '  col += uParete * 9.0 * smoothstep(0.996 - sf * 0.02, 0.9985, dot(d, LAMPC));',
      '  col += uLuceK * softbox(d, KEYC, KEYU, KEYV, vec2(0.70, 0.50), 0.18, 0.030 + sf);',
      '  col += uLuceS * softbox(d, STRC, STRU, STRV, vec2(0.06, 0.85), 0.05, 0.020 + sf);',
      '  col += uLuceF * softbox(d, FILC, FILU, FILV, vec2(0.34, 0.22), 0.10, 0.030 + sf);',
      '  col += uLuceK * 0.30 * softbox(d, TOPC, TOPU, TOPV, vec2(0.90, 0.10), 0.08, 0.030 + sf);',
      '  col += finestra(d, sf);',
      '  // lucine lontane dietro la bolla (le stesse del fondo): vicino al bordo diventano piccole scintille',
      '  col += vec3(1.0, 0.55, 0.20) * 2.2 * smoothstep(0.9990 - sf * 0.05, 0.9997, dot(d, LUC1));',
      '  col += vec3(1.0, 0.72, 0.35) * 2.2 * smoothstep(0.9990 - sf * 0.05, 0.9997, dot(d, LUC2));',
      '  col += vec3(0.30, 0.80, 0.90) * 1.8 * smoothstep(0.9990 - sf * 0.05, 0.9997, dot(d, LUC3));',
      '  return col;',
      '}',
      '',
      '// piccole onde sulla superficie: increspano i riflessi',
      'vec3 increspa(vec3 n) {',
      '  vec3 g = K1 * cos(dot(K1, n) * 3.0 + uOnde.x) + K2 * cos(dot(K2, n) * 3.6 + uOnde.y) + K3 * cos(dot(K3, n) * 2.6 + uOnde.z);',
      '  return normalize(n + 0.035 * (g - n * dot(n, g)));',
      '}',
      '',
      '// una luce sfocata del fondo: disco morbido, bordo appena piu\' acceso, frangia colorata, alone tenue',
      '// e un poco di "occhio di gatto" verso i bordi dello schermo',
      'vec3 bk(vec2 p, vec2 c, float r, vec3 col) {',
      '  vec2 d = p - c;',
      '  float l = length(d) / r;',
      '  if (l > 2.2) return vec3(0.0);',
      '  float l2 = length(d + c * r * 0.45) / (r * 1.04);',
      '  float m = max(l, l2);',
      '  vec3 k = 1.0 - vec3(smoothstep(0.92, 1.0, m / 1.015), smoothstep(0.92, 1.0, m), smoothstep(0.92, 1.0, m / 0.985));',
      '  float alone = exp(-3.0 * max(l - 0.9, 0.0)) * 0.06;',
      '  return col * (k * (0.80 + 0.30 * smoothstep(0.55, 0.97, m)) + alone);',
      '}',
      '',
      '// il fondo di velluto con le luci sfocate (in coordinate di schermo)',
      'vec3 fondo(vec2 uv) {',
      '  vec2 c = (uv - uVista.xy * 0.8) / uScala;',
      '  float r2 = dot(c * vec2(0.8, 1.0), c * vec2(0.8, 1.0));',
      '  vec3 col = mix(vec3(0.0050, 0.0030, 0.0075), vec3(0.0010, 0.0007, 0.0015), smoothstep(0.0, 0.70, r2));',
      '  col *= 0.88 + 0.12 * sin(uv.x * 5.0 + 1.4 * sin(uv.y * 1.6 + uv.x * 2.1));',
      codiceBokeh(leggera ? 7 : 11),
      '  return col;',
      '}',
      '',
      '// una bollicina (p: centro e raggio, q: pixel per raggio, sfocatura, seme) sopra il colore "sotto";',
      '// se e\' sfocata la sfera si stringe un poco dentro un disco dal bordo morbido (niente righe sul bordo)',
      'vec3 bollicina(vec3 ro, vec3 rd, vec4 p, vec3 q, vec3 sotto) {',
      '  if (p.w <= 0.0) return sotto;',
      '  vec3 o = (ro - p.xyz) / p.w;',
      '  float b = dot(o, rd);',
      '  vec3 perp = o - rd * b;',
      '  float dist = length(perp);',
      '  float w = max(1.0 / q.x, q.y);',
      '  float cov = 1.0 - smoothstep(1.0 - w, 1.0 + w, dist);',
      '  if (cov <= 0.0) return sotto;',
      '  float dl = min(dist * (1.0 - 0.9 * q.y), 1.0);',
      '  perp *= dl / max(dist, 1e-4);',
      '  float sq = sqrt(max(1.0 - dl * dl, 0.0));',
      '  vec3 n1 = perp - rd * sq, n2 = perp + rd * sq;',
      '  vec2 a1 = rum2(n1 * 1.6 + vec3(q.z, uF1.y, q.z * 0.7)) - 0.5;',
      '  vec2 a2 = rum2(n2 * 1.6 + vec3(q.z, uF1.y, q.z * 0.7)) - 0.5;',
      '  float d1 = 150.0 + 650.0 * clamp(0.5 - 0.5 * (n1.y + 0.9 * a1.x), 0.0, 1.0) * (1.0 + 0.3 * a1.y);',
      '  float d2 = 150.0 + 650.0 * clamp(0.5 - 0.5 * (n2.y + 0.9 * a2.x), 0.0, 1.0) * (1.0 + 0.3 * a2.y);',
      '  vec3 R1 = pellicola(d1, clamp(-dot(rd, n1), 0.0, 1.0));',
      '  vec3 R2 = pellicola(d2, clamp(dot(rd, n2), 0.0, 1.0));',
      '  vec3 T1 = 1.0 - R1;',
      '  float sf = q.y * 3.0;',
      '  vec3 col = ambiente(reflect(rd, n1), sf) * R1 + T1 * (sotto * (1.0 - R2) + ambiente(reflect(rd, -n2), sf) * R2 * T1);',
      '  return mix(sotto, col, cov);',
      '}',
      '',
      '// la bolla grande',
      'vec3 bolla(vec3 ro, vec3 rd, vec3 dietro) {',
      '  vec3 o = ((ro - uCentro) * uAssi) / uSemi;',
      '  vec3 d = (rd * uAssi) / uSemi;',
      '  float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.0;',
      '  float dist = length(o - d * (b / a));',
      '  float cov = clamp((1.0 - dist) * uVista.w + 0.5, 0.0, 1.0);',
      '  if (cov <= 0.0) return dietro;',
      '  float sq = sqrt(max(b * b - a * c, 0.0));',
      '  vec3 q1 = o + d * ((-b - sq) / a), q2 = o + d * ((-b + sq) / a);',
      '  vec3 n1 = increspa(normalize(uAssi * (q1 / uSemi)));',
      '  vec3 n2 = increspa(normalize(uAssi * (q2 / uSemi)));',
      '  vec3 w1 = normalize(uAssi * (q1 * uSemi)), w2 = normalize(uAssi * (q2 * uSemi));',
      '  float c1 = clamp(-dot(rd, n1), 0.0, 1.0), c2 = clamp(dot(rd, n2), 0.0, 1.0);',
      '  vec3 R1 = pellicola(spessore(w1), c1);',
      '  vec3 R2 = pellicola(spessore(w2), c2);',
      '  vec3 T1 = 1.0 - R1, T2 = 1.0 - R2;',
      '  vec3 col = ambiente(reflect(rd, n1), 0.0) * R1;',
      '  col += T1 * (dietro * T2 + ambiente(reflect(rd, -n2), 0.0) * R2 * T1);',
      '  return mix(dietro, col, cov);',
      '}',
      '',
      'void main() {',
      '  vec2 uv = (gl_FragCoord.xy - 0.5 * uRis) / uRis.y;',
      '  vec3 ro = vec3(0.0, 0.0, -DCAM);',
      '  vec3 rd = normalize(vec3((uv - uVista.xy) * uVista.z, 1.0));',
      '  vec3 col = fondo(uv);',
      '  col = bollicina(ro, rd, uP1, uQ1, col);',
      '  col = bollicina(ro, rd, uP3, uQ3, col);',
      '  col = bolla(ro, rd, col);',
      '  col = bollicina(ro, rd, uP2, uQ2, col);',
      '  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));',
      '  col = 1.0 - exp(-col * 1.15);',
      '  col = pow(col, vec3(0.4545));',
      '  col = mix(col, col * col * (3.0 - 2.0 * col), 0.35);           // un poco di contrasto, come in fotografia',
      '  col += (texture2D(uRum, gl_FragCoord.xy / 256.0).b - 0.5) / 255.0;',
      '  gl_FragColor = vec4(col, smoothstep(0.10, 0.9, lum));          // alfa: quanto brilla (per il bagliore)',
      '}'
    ].join('\n');
  }

  // ---------------------------------------------------------------- le bollicine che passano
  // percorso in coordinate di schermo normalizzate (-1..1), profondita' z nel mondo, raggio, durata del passaggio,
  // periodo del ciclo e ritardo: sono quasi sempre fuori scena, ogni tanto attraversano
  var BOLLICINE = [
    { z: 2.6, r: 0.13, da: [-1.35, -0.55], a: [1.35, 0.35], dura: 34, ciclo: 71, rit: 8, sf: 0.0, seme: 11.3 },      // dietro
    { z: -2.3, r: 0.20, da: [1.35, -0.95], a: [-0.30, 1.35], dura: 26, ciclo: 103, rit: 52, sf: 0.035, seme: 47.1 }, // davanti, appena sfocata
    { z: 1.4, r: 0.085, da: [1.30, 0.80], a: [-1.30, 0.05], dura: 30, ciclo: 83, rit: 37, sf: 0.0, seme: 83.9 }      // dietro
  ];

  window.whSalvaschermo.scena({
    id: 'bolla',
    three: false,
    nitidezza: 'media',
    crea: function (ctx) {
      var gl = ctx.gl, A = ctx.aiuti, casa = ctx.casa;
      var leggera = (ctx.qualita || 1) < 0.75;
      var prog = A.programma(VS, codiceFS(leggera));
      var u = A.uniformi(prog);

      // tessiture tutte nostre (dati esatti, niente passaggio da una tela 2D)
      var tab = tabellaPellicola();
      var texTab = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texTab);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LATO_TAB, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, tab.px);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var texRum = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texRum);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, tessituraRumore(ctx.casuale(777)));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

      var w = ctx.larghezza, h = ctx.altezza;
      var luceS = null;            // luce del giorno, seguita morbidamente (parte dal valore giusto al primo disegno)

      // bagliore: la scena si disegna su una tessitura, poi ridotta e sfocata (si salta se la qualita' e' bassa)
      var conBagliore = !leggera, progR = null, progF = null, uR = null, uF = null;
      var texScena = null, texBagl = null, fbScena = null, fbBagl = null, wr = 1, hr = 1;
      if (conBagliore) {
        progR = A.programma(VS, FS_RIDUCI); uR = A.uniformi(progR);
        progF = A.programma(VS, codiceFinale()); uF = A.uniformi(progF);
      }
      function nuovaTessitura(W, H) {
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      }
      function nuovoQuadro(t) {
        var f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return f;
      }
      function liberaTele() {
        try {
          if (fbScena) gl.deleteFramebuffer(fbScena); if (fbBagl) gl.deleteFramebuffer(fbBagl);
          if (texScena) gl.deleteTexture(texScena); if (texBagl) gl.deleteTexture(texBagl);
        } catch (e) {}
        fbScena = fbBagl = texScena = texBagl = null;
      }
      function preparaTele() {
        liberaTele();
        if (!conBagliore) return;
        wr = Math.max(1, Math.ceil(w / 4)); hr = Math.max(1, Math.ceil(h / 4));
        texScena = nuovaTessitura(w, h); fbScena = nuovoQuadro(texScena);
        var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        texBagl = nuovaTessitura(wr, hr); fbBagl = nuovoQuadro(texBagl);
        ok = ok && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (!ok) { liberaTele(); conBagliore = false; }     // piano B: una sola passata, senza bagliore
      }
      preparaTele();

      function luceDelGiorno() {
        var s = casa && casa.sole;
        var l = s && typeof s.luce === 'number' && isFinite(s.luce) ? s.luce : 0;
        return Math.max(0, Math.min(1, l));
      }

      function disegna(t, dt) {
        var luce = luceDelGiorno();
        if (luceS === null) luceS = luce;
        else luceS += (luce - luceS) * Math.min(1, (dt || 0) / 2.5);
        var sera = 1 - liscia(luceS * 1.6);          // 1 di sera e di notte, 0 di giorno

        // inquadratura: la bolla e' ~64% dell'altezza (in verticale ~77% della larghezza), poco sopra il centro
        var asp = w / h;
        var rSchermo = Math.min(0.32, 0.385 * asp);
        var tanA = 1 / Math.sqrt(DCAM * DCAM - 1);
        var zoom = tanA / rSchermo;
        var cx = asp >= 1 ? 0.045 * Math.min(asp, 1.8) : 0.0, cy = asp >= 1 ? 0.035 : 0.07;

        // deriva lenta e ondeggiamento (tutto calcolato qui, in doppia precisione); il soffio la spinge un poco
        var sf = soffio(t), tf = t + 1.6 * soffioSomma(t);       // tf: il "tempo" della pellicola, corre di piu' col soffio
        var centro = [0.10 * onda(t, 97, 0.3) + 0.03 * onda(t, 41, 2.0) + 0.05 * sf, 0.08 * onda(t, 73, 1.1) + 0.02 * onda(t, 29, 0.5) + 0.02 * sf, 0.10 * onda(t, 113, 2.4)];
        var amp = 0.018 + 0.007 * onda(t, 37, 0.7) + 0.020 * sf;
        var fo = fase(t, 5.3);
        var semi = [1 + amp * Math.cos(fo), 1 + amp * Math.cos(fo + 2.094), 1 + amp * Math.cos(fo + 4.189)];
        var assi = per(rotY(fase(t, 61)), per(rotX(0.6 + 0.4 * onda(t, 47)), rotZ(fase(t, 89))));
        var giro = per(rotY(fase(tf, 210)), rotX(0.12 * onda(t, 140, 0.4)));
        // lo studio gira piano attorno alla bolla: i riflessi scivolano e mostrano sempre un'altra parte della pellicola
        var studio = per(rotY(0.50 * onda(t, 380, 0.2) + 0.14 * onda(t, 150, 1.0)), rotX(0.12 * onda(t, 470, 2.0) + 0.05 * onda(t, 133, 0.3)));

        gl.bindFramebuffer(gl.FRAMEBUFFER, conBagliore ? fbScena : null);
        gl.viewport(0, 0, w, h);
        gl.useProgram(prog);
        gl.uniform2f(u.uRis, w, h);
        gl.uniform4f(u.uVista, cx, cy, zoom, h / (DCAM * zoom));
        gl.uniform3f(u.uCentro, centro[0], centro[1], centro[2]);
        gl.uniformMatrix3fv(u.uAssi, false, new Float32Array(assi));
        gl.uniform3f(u.uSemi, semi[0], semi[1], semi[2]);
        gl.uniformMatrix3fv(u.uGiro, false, new Float32Array(giro));
        gl.uniformMatrix3fv(u.uStudio, false, new Float32Array(studio));
        // la pellicola scorre: verso l'alto in grande, piu' svelta nei dettagli (offset ridotti a 256: il rumore si ripete)
        gl.uniform3f(u.uF1, giro256(tf * 0.010), giro256(-tf * 0.017), giro256(tf * 0.007));
        gl.uniform3f(u.uF2, giro256(-tf * 0.015), giro256(-tf * 0.027), giro256(tf * 0.012));
        gl.uniform3f(u.uF3, giro256(tf * 0.020), giro256(-tf * 0.044), giro256(-tf * 0.017));
        // sei vortici che si spostano piano e respirano (due grandi, due medi, due piccoli)
        function vort(loc, p1, p2, f1, f2, forza) {
          var a = fase(tf, p1) + f1, b = 0.5 * onda(tf, p2, f2);
          var c = Math.cos(b);
          gl.uniform4f(loc, Math.cos(a) * c, Math.sin(b), Math.sin(a) * c, forza * (1 + 0.30 * sf));
        }
        vort(u.uV1, 190, 77, 0.0, 0.0, 2.6 + 1.2 * onda(t, 53, 0.0));
        vort(u.uV2, 230, 91, 3.1, 1.3, -(2.4 + 1.1 * onda(t, 61, 1.7)));
        vort(u.uV3, 170, 67, 1.6, 2.6, 3.4 + 1.4 * onda(t, 47, 3.1));
        vort(u.uV4, 210, 83, 4.6, 0.9, -(3.2 + 1.3 * onda(t, 43, 0.6)));
        vort(u.uV5, 150, 59, 0.8, 2.0, 4.2 + 1.6 * onda(t, 39, 1.2));
        vort(u.uV6, 250, 97, 3.9, 0.3, -(4.0 + 1.5 * onda(t, 51, 2.8)));
        gl.uniform2f(u.uOcchi, 260 + 90 * onda(t, 57, 0.4), -(200 + 80 * onda(t, 71, 2.2)));
        gl.uniform4f(u.uOnde, fase(t, 7.1), fase(t, 9.7), fase(t, 12.3), 0);
        gl.uniform1f(u.uDren, 0.84 + 0.10 * onda(t, 300, 0.0));
        // luci: la sera un poco piu' calde
        var kc = [1.0, 0.93 - 0.10 * sera, 0.86 - 0.22 * sera];
        gl.uniform3f(u.uLuceK, 7.0 * kc[0], 7.0 * kc[1], 7.0 * kc[2]);
        gl.uniform3f(u.uLuceS, 1.9 * (0.80 + 0.12 * sera), 1.9 * 0.88, 1.9 * (1.0 - 0.10 * sera));
        gl.uniform3f(u.uLuceF, 1.7 * kc[0], 1.7 * kc[1] * 0.97, 1.7 * kc[2] * 0.92);
        gl.uniform3f(u.uCupola, 0.85 * kc[0], 0.85 * kc[1], 0.85 * kc[2]);
        gl.uniform3f(u.uParete, 0.30, 0.215 - 0.02 * sera, 0.14 - 0.04 * sera);
        var g = luceS;
        gl.uniform3f(u.uFinA, 0.04 + 1.6 * g, 0.06 + 2.1 * g, 0.16 + 2.8 * g);
        gl.uniform3f(u.uFinB, 0.22 + 2.0 * g, 0.12 + 2.3 * g, 0.08 + 2.6 * g);
        // fondo
        gl.uniform2f(u.uDeriva, 0.05 * onda(t, 310, 0.0) + 0.02 * onda(t, 131, 1.0), 0.035 * onda(t, 270, 1.3));
        gl.uniform1f(u.uRespiro, fase(t, 23));
        gl.uniform1f(u.uAsp, asp);
        gl.uniform1f(u.uScala, rSchermo / 0.30);
        // bollicine
        var locP = [u.uP1, u.uP2, u.uP3], locQ = [u.uQ1, u.uQ2, u.uQ3];
        for (var i = 0; i < BOLLICINE.length; i++) {
          var B = BOLLICINE[i], x = (((t + B.rit) % B.ciclo + B.ciclo) % B.ciclo) / B.dura;
          if (x < 0 || x > 1) { gl.uniform4f(locP[i], 0, 0, 0, 0); gl.uniform3f(locQ[i], 1, 0, B.seme); continue; }
          var e = x;
          var sx = B.da[0] + (B.a[0] - B.da[0]) * e + 0.05 * Math.sin(e * 7.0 + B.seme);
          var sy = B.da[1] + (B.a[1] - B.da[1]) * e + 0.04 * Math.sin(e * 5.0 + B.seme * 2.0);
          var prof = B.z + DCAM;
          var px = (sx * 0.5 * asp - cx) * zoom * prof, py = (sy * 0.5 - cy) * zoom * prof;
          gl.uniform4f(locP[i], px, py, B.z, B.r);
          gl.uniform3f(locQ[i], B.r * h / (prof * zoom), B.sf, B.seme);
        }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texRum); gl.uniform1i(u.uRum, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texTab); gl.uniform1i(u.uTab, 1);
        gl.uniform1f(u.uTabMax, tab.massimo);
        A.triangolo();
        if (conBagliore) {
          // la scena ridotta (solo cio' che brilla)
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbBagl);
          gl.viewport(0, 0, wr, hr);
          gl.useProgram(progR);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texScena); gl.uniform1i(uR.uScena, 0);
          gl.uniform2f(uR.uRisR, wr, hr); gl.uniform2f(uR.uPx, 1 / w, 1 / h);
          A.triangolo();
          // sullo schermo: scena + bagliore
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, w, h);
          gl.useProgram(progF);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texScena); gl.uniform1i(uF.uScena, 0);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texBagl); gl.uniform1i(uF.uBagl, 1);
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texRum); gl.uniform1i(uF.uRum, 2);
          gl.uniform2f(uF.uRis, w, h); gl.uniform2f(uF.uPxB, 1 / wr, 1 / hr); gl.uniform1f(uF.uForza, 0.9);
          A.triangolo();
        }
        gl.activeTexture(gl.TEXTURE0);
      }

      return {
        ridimensiona: function (W, H) { w = W; h = H; preparaTele(); },
        disegna: disegna,
        distruggi: function () {
          liberaTele();
          try { gl.deleteTexture(texTab); gl.deleteTexture(texRum); } catch (e) {}
          A.libera();
        }
      };
    }
  });
})();

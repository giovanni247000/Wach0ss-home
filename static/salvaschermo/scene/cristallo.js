/* Wach0ss Home - SALVASCHERMO: scena "Cristallo" (01/12/2026, seconda versione)
   Come in uno spot di gioielleria: un grande diamante a taglio brillante galleggia al centro sopra un pavimento nero
   lucido, ripreso un po' dal basso, e gira piano su se stesso con la tavola rivolta verso chi guarda. Tre fasci di luce
   scendono dall'alto e si incrociano su di lui: si vedono nell'aria, col pulviscolo che brilla dentro. Il diamante li
   scompone in ventagli d'arcobaleno che attraversano l'aria e dipingono il pavimento e il fondale. Lui scintilla:
   corpo luminoso (le faccette interne rimandano la luce bianca dello studio), "fuoco" colorato che si accende e si
   spegne mentre gira, stelline sui lampi piu' forti. Sul fondo nero respira piano un'ombra di colore.
   Come e' fatta (WebGL puro, 3 passate):
   1) risoluzione piena: il diamante nitido. E' un poliedro convesso (tavola, cintura e 7 piani "modello" ripetuti negli
      8 spicchi del taglio brillante = 57 faccette); per ogni pixel riflessione esterna e fino a 3 rimbalzi interni con
      indici diversi per rosso, verde e viola. Le luci grandi dello studio (strisce e pannelli) danno il bianco; le
      luci piccole (le sorgenti dei fasci e tante lucine sparse, trovate su una griglia di direzioni senza cicli),
      viste attraverso il diamante, diventano righe di spettro fra l'uscita del rosso e quella del viola: il fuoco.
      Qui anche il diamante riflesso nel pavimento, nitido. Sopra, il pulviscolo: granelli che vivono dentro i fasci
      e granelli sparsi nell'aria che si accendono solo dove passa la luce (lontani dal fuoco: dischetti morbidi).
   2) meta' risoluzione: la luce morbida. I fasci volumetrici, i ventagli, il fondale con il colore che respira, il
      pavimento (macchie d'arcobaleno e riflesso lucido di fasci, ventagli e fondale).
   3) sullo schermo: le due passate insieme, le stelline a croce sui lampi del diamante, vignetta e grana.
   Il percorso VERO dei fasci dentro il diamante lo calcola JavaScript a ogni fotogramma con la stessa geometria
   (pochi raggi sottili per fascio, in tre istanti vicini per sfumare i cambi): ogni uscita e' un ventaglio dal rosso
   al viola. Tutto dipende solo da t (fasi ridotte in JavaScript: resta perfetta anche dopo giorni). Nessun dato
   della casa. */
(function () {
  'use strict';
  var RAD = Math.PI / 180, DUEPI = Math.PI * 2;

  // ------------------------------------------------------------------ piccola algebra (vettori [x, y, z], matrici 3x3 per righe)
  function piu(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function meno(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function per(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function ps(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vett(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function unit(a) { var l = Math.sqrt(ps(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function rifletti(d, n) { return meno(d, per(n, 2 * ps(d, n))); }
  function liscio(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  // rotazione di 'a' radianti attorno all'asse unitario 'ax'
  function rot(ax, a) {
    var c = Math.cos(a), s = Math.sin(a), C = 1 - c, x = ax[0], y = ax[1], z = ax[2];
    return [c + x * x * C, x * y * C - z * s, x * z * C + y * s,
            y * x * C + z * s, c + y * y * C, y * z * C - x * s,
            z * x * C - y * s, z * y * C + x * s, c + z * z * C];
  }
  function mm(A, B) {
    var R = [], i, j;
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) R[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
    return R;
  }
  function mv(M, v) { return [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]]; }
  function mtv(M, v) { return [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]]; }
  // fase in [0, 2pi) di un ciclo lungo 'periodo' secondi (resta precisa anche con t enorme)
  function fase(t, periodo) { var x = (t / periodo) % 1; if (x < 0) x += 1; return x * DUEPI; }
  // frazione [0, 1) di un ciclo lungo 'periodo' secondi
  function giroDi(t, periodo) { var x = (t / periodo) % 1; return x < 0 ? x + 1 : x; }

  // ------------------------------------------------------------------ il diamante: taglio brillante (57 faccette)
  // Spazio del diamante: raggio della cintura 1, cintura attorno a y = 0, corona in alto, padiglione in basso.
  // Ogni piano e' [nx, ny, nz, d]: dentro il diamante n.p <= d (n verso fuori).
  function faccette() {
    var P = [], g2 = 0.02, beta = 34.5 * RAD, alfa = 40.75 * RAD, k, f, s, f2;
    var wt = 0.535, rt = wt / Math.cos(22.5 * RAD);           // tavola: mezza larghezza e raggio degli spigoli
    var yt = g2 + (1 - rt) * Math.tan(beta);                  // altezza della tavola
    function tre(a, b, c) {                                   // piano per tre punti, normale verso fuori
      var n = unit(vett(meno(b, a), meno(c, a))), d = ps(n, a);
      if (d < 0) { n = per(n, -1); d = -d; }
      P.push([n[0], n[1], n[2], d]);
    }
    P.push([0, 1, 0, yt]);                                                         // tavola
    for (k = 0; k < 8; k++) {                                                      // 8 faccette di corona (aquiloni)
      f = k * 45 * RAD;
      P.push([Math.sin(beta) * Math.cos(f), Math.cos(beta), Math.sin(beta) * Math.sin(f), Math.sin(beta) + Math.cos(beta) * g2]);
    }
    var rs = wt + 0.5 * (1 - wt), ys = g2 + Math.tan(beta) * (1 - rs * Math.cos(22.5 * RAD));
    var gam = Math.atan((yt - ys) / (rs - wt));
    for (k = 0; k < 8; k++) {                                                      // 8 stelle attorno alla tavola
      s = (22.5 + k * 45) * RAD;
      P.push([Math.sin(gam) * Math.cos(s), Math.cos(gam), Math.sin(gam) * Math.sin(s), Math.sin(gam) * wt + Math.cos(gam) * yt]);
    }
    for (k = 0; k < 8; k++) {                                                      // 16 faccette alte della cintura
      f = k * 45 * RAD; s = f + 22.5 * RAD; f2 = f + 45 * RAD;
      var S = [rs * Math.cos(s), ys, rs * Math.sin(s)];
      tre(S, [Math.cos(f), g2, Math.sin(f)], [Math.cos(s), g2, Math.sin(s)]);
      tre(S, [Math.cos(s), g2, Math.sin(s)], [Math.cos(f2), g2, Math.sin(f2)]);
    }
    for (k = 0; k < 8; k++) {                                                      // 8 faccette principali del padiglione
      f = k * 45 * RAD;
      P.push([Math.sin(alfa) * Math.cos(f), -Math.cos(alfa), Math.sin(alfa) * Math.sin(f), Math.sin(alfa) + Math.cos(alfa) * g2]);
    }
    var rL = 0.24, yL = Math.tan(alfa) * (rL * Math.cos(22.5 * RAD) - 1) - g2;
    for (k = 0; k < 8; k++) {                                                      // 16 faccette basse della cintura
      f = k * 45 * RAD; s = f + 22.5 * RAD; f2 = f + 45 * RAD;
      var L = [rL * Math.cos(s), yL, rL * Math.sin(s)];
      tre(L, [Math.cos(f), -g2, Math.sin(f)], [Math.cos(s), -g2, Math.sin(s)]);
      tre(L, [Math.cos(s), -g2, Math.sin(s)], [Math.cos(f2), -g2, Math.sin(f2)]);
    }
    return P;
  }
  var PIANI = faccette(), NP = PIANI.length;
  var CEN = [0, -0.28, 0];          // centro di rotazione nello spazio del diamante (circa il baricentro)
  var RD = 12;                      // raggio della cupola del fondale (centrata nell'origine, a livello del pavimento)
  var NV = 7;                       // ventagli d'arcobaleno al massimo
  var NF = 3;                       // fasci di luce
  var IOR_R = 2.36, IOR_G = 2.43, IOR_V = 2.54;   // indici per i ventagli (dispersione esagerata: piu' arcobaleno)
  var APRI = 3.6;                   // i ventagli si aprono un po' piu' del vero (si vede meglio l'arcobaleno)
  var BORDO = 0.05;                 // vicino a uno spigolo il ventaglio sfuma (niente salti quando cambia faccetta)
  var R_FASCIO = 0.16;              // raggio (morbido) dei fasci vicino al diamante
  var B_TR = 0.14;                  // raggio entro cui si seguono i raggi sottili dentro il diamante
  var LUNGO = 10;                   // distanza delle sorgenti dei fasci dal diamante
  // i raggi sottili dentro un fascio: il centro e un anello
  var SOTTO = [[0, 0]];
  for (var kk = 0; kk < 4; kk++) SOTTO.push([0.7 * Math.cos(kk * 90 * RAD + 0.4), 0.7 * Math.sin(kk * 90 * RAD + 0.4)]);
  var CAMPIONI = [-0.35, 0, 0.35];

  // ------------------------------------------------------------------ lo stesso diamante in JavaScript (per i fasci)
  function entraJS(ro, rd) {
    var tE = -1e9, tX = 1e9, iE = -1, i, p, dn, di, t;
    for (i = 0; i < NP; i++) {
      p = PIANI[i];
      dn = p[0] * rd[0] + p[1] * rd[1] + p[2] * rd[2];
      di = p[3] - (p[0] * ro[0] + p[1] * ro[1] + p[2] * ro[2]);
      if (Math.abs(dn) < 1e-12) { if (di < 0) return null; continue; }
      t = di / dn;
      if (dn < 0) { if (t > tE) { tE = t; iE = i; } } else if (t < tX) tX = t;
    }
    var a = rd[0] * rd[0] + rd[2] * rd[2], b = ro[0] * rd[0] + ro[2] * rd[2], c = ro[0] * ro[0] + ro[2] * ro[2] - 1;
    if (a > 1e-12) {
      var h = b * b - a * c;
      if (h < 0) return null;
      h = Math.sqrt(h);
      t = (-b - h) / a; if (t > tE) { tE = t; iE = NP; }
      t = (-b + h) / a; if (t < tX) tX = t;
    } else if (c > 0) return null;
    if (!(tE < tX) || tE <= 0) return null;
    return { t: tE, i: iE };
  }
  function esceJS(ro, rd) {
    var tX = 1e9, iX = -1, i, p, dn, t;
    for (i = 0; i < NP; i++) {
      p = PIANI[i];
      dn = p[0] * rd[0] + p[1] * rd[1] + p[2] * rd[2];
      if (dn <= 1e-12) continue;
      t = (p[3] - (p[0] * ro[0] + p[1] * ro[1] + p[2] * ro[2])) / dn;
      if (t < tX) { tX = t; iX = i; }
    }
    var a = rd[0] * rd[0] + rd[2] * rd[2];
    if (a > 1e-12) {
      var b = ro[0] * rd[0] + ro[2] * rd[2], c = ro[0] * ro[0] + ro[2] * ro[2] - 1;
      t = (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a;
      if (t < tX) { tX = t; iX = NP; }
    }
    return { t: tX, i: iX };
  }
  function normaleJS(i, p) { return i === NP ? unit([p[0], 0, p[2]]) : [PIANI[i][0], PIANI[i][1], PIANI[i][2]]; }
  // distanza (circa) del punto p dal bordo della faccetta i
  function margineJS(i, p) {
    var ni = normaleJS(i, p), m = 1e9, j, q, c;
    for (j = 0; j < NP; j++) {
      if (j === i) continue;
      q = PIANI[j];
      c = q[0] * ni[0] + q[1] * ni[1] + q[2] * ni[2];
      m = Math.min(m, (q[3] - (q[0] * p[0] + q[1] * p[1] + q[2] * p[2])) / Math.sqrt(Math.max(1e-4, 1 - c * c)));
    }
    if (i !== NP) {
      var r = Math.sqrt(p[0] * p[0] + p[2] * p[2]) || 1e-9;
      c = (p[0] * ni[0] + p[2] * ni[2]) / r;
      m = Math.min(m, (1 - r) / Math.sqrt(Math.max(1e-4, 1 - c * c)));
    }
    return Math.max(0, m);
  }
  function fresnelJS(c) { var m = 1 - c, m2 = m * m; return 0.17 + 0.83 * m2 * m2 * m; }
  function dentroJS(d, n, ior) {                    // rifrazione entrando (n verso fuori)
    var ci = -ps(d, n), eta = 1 / ior, k = 1 - eta * eta * (1 - ci * ci);
    return unit(piu(per(d, eta), per(n, eta * ci - Math.sqrt(Math.max(0, k)))));
  }
  function fuoriJS(d, n, ior) {                     // uscita: direzione e parte riflessa (1 = riflessione totale)
    var c = Math.max(0, ps(d, n)), k = 1 - ior * ior * (1 - c * c);
    if (k <= 0) return { d: unit(meno(d, per(n, c))), R: 1 };   // oltre l'angolo limite: radente
    var ct = Math.sqrt(k);
    return { d: unit(meno(per(d, ior), per(n, ior * c - ct))), R: fresnelJS(ct) };
  }

  // ------------------------------------------------------------------ codice GLSL
  function num(x) { return (Math.abs(x) < 5e-7 ? 0 : x).toFixed(6); }
  function v3(n) { return 'vec3(' + num(n[0]) + ', ' + num(n[1]) + ', ' + num(n[2]) + ')'; }
  // ingresso e uscita dal poliedro. Il taglio brillante ha 8 spicchi uguali: bastano la tavola, la cintura e i
  // 7 piani "modello" del primo spicchio, provati 8 volte ruotando il raggio di 45 gradi (codice corto: lo shader
  // resta piccolo e veloce). Niente uniform e niente indici: i piani sono costanti.
  var MODELLI = [1, 9, 17, 18, 33, 41, 42];
  function glslGemma() {
    var C = 'const float YT = ' + num(PIANI[0][3]) + ';\nconst float C45 = 0.70710678;\n';
    MODELLI.forEach(function (j, i) { C += 'const vec4 P' + i + ' = vec4(' + PIANI[j].map(num).join(', ') + ');\n'; });
    var ingresso = MODELLI.map(function (j, i) { return '    entraP(P' + i + ', o, r, c, s, tE, tX, nE);'; }).join('\n');
    var uscita = MODELLI.map(function (j, i) { return '    esceP(P' + i + ', o, r, c, s, tX, nX);'; }).join('\n');
    return C + [
      '// un piano (normale xyz, distanza w) nello spicchio ruotato di (c, s): la normale si riporta indietro',
      'void entraP(vec4 P, vec3 o, vec3 r, float c, float s, inout float tE, inout float tX, inout vec3 nE) {',
      '  float dn = dot(P.xyz, r), t = (P.w - dot(P.xyz, o)) / dn;',
      '  if (dn < 0.0) { if (t > tE) { tE = t; nE = vec3(P.x * c - P.z * s, P.y, P.x * s + P.z * c); } } else { tX = min(tX, t); }',
      '}',
      'void esceP(vec4 P, vec3 o, vec3 r, float c, float s, inout float tX, inout vec3 nX) {',
      '  float dn = dot(P.xyz, r);',
      '  if (dn > 0.0) { float t = (P.w - dot(P.xyz, o)) / dn; if (t < tX) { tX = t; nX = vec3(P.x * c - P.z * s, P.y, P.x * s + P.z * c); } }',
      '}',
      'float entra(vec3 ro, vec3 rd, out vec3 nE, out float tX) {',
      '  float tE = -1e9; tX = 1e9; nE = vec3(0.0, 1.0, 0.0);',
      '  // la cintura (cilindro di raggio 1) e la tavola: se il raggio li manca, ha mancato il diamante',
      '  float a = max(dot(rd.xz, rd.xz), 1e-8), b = dot(ro.xz, rd.xz), h = b * b - a * (dot(ro.xz, ro.xz) - 1.0);',
      '  if (h < 0.0) return -1.0;',
      '  h = sqrt(h);',
      '  float t = (-b - h) / a;',
      '  if (t > tE) { tE = t; vec2 q = ro.xz + rd.xz * t; nE = normalize(vec3(q.x, 0.0, q.y)); }',
      '  tX = (-b + h) / a;',
      '  t = (YT - ro.y) / rd.y;',
      '  if (rd.y < 0.0) { if (t > tE) { tE = t; nE = vec3(0.0, 1.0, 0.0); } } else { tX = min(tX, t); }',
      '  if (tE >= tX || tX <= 0.0) return -1.0;',
      '  vec3 o = ro, r = rd; float c = 1.0, s = 0.0;',
      '  for (int k = 0; k < 8; k++) {',
      ingresso,
      '    o.xz = vec2(o.x + o.z, o.z - o.x) * C45; r.xz = vec2(r.x + r.z, r.z - r.x) * C45;',
      '    float c2 = (c - s) * C45; s = (s + c) * C45; c = c2;',
      '  }',
      '  return (tE < tX && tE > 0.0) ? tE : -1.0;',
      '}',
      'float esce(vec3 ro, vec3 rd, out vec3 nX) {',
      '  float tX = 1e9; nX = vec3(0.0, 1.0, 0.0);',
      '  if (rd.y > 0.0) tX = (YT - ro.y) / rd.y;',
      '  float a = max(dot(rd.xz, rd.xz), 1e-8), b = dot(ro.xz, rd.xz);',
      '  float t = (-b + sqrt(max(b * b - a * (dot(ro.xz, ro.xz) - 1.0), 0.0))) / a;',
      '  if (t < tX) { tX = t; vec2 q = ro.xz + rd.xz * t; nX = normalize(vec3(q.x, 0.0, q.y)); }',
      '  vec3 o = ro, r = rd; float c = 1.0, s = 0.0;',
      '  for (int k = 0; k < 8; k++) {',
      uscita,
      '    o.xz = vec2(o.x + o.z, o.z - o.x) * C45; r.xz = vec2(r.x + r.z, r.z - r.x) * C45;',
      '    float c2 = (c - s) * C45; s = (s + c) * C45; c = c2;',
      '  }',
      '  return tX;',
      '}'
    ].join('\n') + '\n';
  }

  // le luci piccole: le sorgenti dei fasci (viste dal diamante) e le lucine sparse dello studio
  var SIG_F = 0.008;                // raggio delle sorgenti dei fasci viste dal diamante
  var SIG_L = 0.007, I_L = 44, NL = 7;   // le lucine dello studio: raggio, forza, celle per lato di ogni faccia del cubo
  var QUOTA_FASCI = 0.3;            // parte del pulviscolo che vive dentro i fasci (il resto e' sparso nell'aria)

  var VS = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

  // in comune: lo spettro e i dati dei ventagli. Un ventaglio i (uniform): uFo = origine + intensita',
  // uFd = direzione + (lunghezza e asimmetria insieme), uFs = apertura (vettore dal centro al viola, lungo quanto la
  // tangente del mezzo angolo) + mezzo spessore all'origine. Un fascio i: uBs = sorgente + intensita',
  // uBd = direzione + raggio vicino al diamante, uBc = colore + lunghezza fino al diamante.
  var COMUNE = [
    'const float RD = ' + num(RD) + ';',
    'const float NV = ' + num(NV) + ';',
    '// colori dello spettro: x = 0 rosso ... 1 viola (in media quasi bianco: x 2 fa circa 1)',
    'vec3 spettro(float x) {',
    '  float h = clamp(x, 0.0, 1.0) * 4.0;',
    '  return clamp(vec3(1.6 - abs(h - 0.7), 1.55 - abs(h - 2.1), 1.5 - abs(h - 3.3)), 0.0, 1.0) + vec3(clamp(h * 1.25 - 4.2, 0.0, 0.6), 0.0, 0.0);',
    '}',
    'float lunghezza(float x) { return floor(x) / 64.0; }',
    'float asimmetria(float x) { return (fract(x) - 0.5) / 0.45; }',
    '// mezzo spessore di un ventaglio a distanza s dall\'origine (si allarga: sembra un fascio vero)',
    'float spessore(float w0, float s) { return w0 + s * 0.04; }'
  ].join('\n');

  // il diamante e la camera: in comune fra la passata nitida (1) e quella morbida (2)
  function glslDiamante() {
    return [
      'uniform vec3 uRis;                    // misura del disegno (xy), angolo di un pixel (z)',
      'uniform vec3 uCam, uCx, uCy, uCz;     // camera: posizione e assi (gia\' scalati per il campo visivo)',
      'uniform mat3 uGm;                     // rotazione del diamante (diamante -> mondo)',
      'uniform vec3 uGp;                     // centro del diamante',
      'const vec3 CEN = vec3(0.0, -0.28, 0.0);',
      'const float RB = 1.07;               // sfera che contiene il diamante',
      '// indici per rosso, verde e viola: poco diversi (il corpo resta bianco); il fuoco delle luci piccole',
      '// usa una dispersione esagerata (FUOCO volte), che pero\' non cambia la strada della luce',
      'const vec3 NIOR = vec3(2.405, 2.43, 2.462);',
      'const float FUOCO = 3.2;',
      'const float R0 = 0.17;',
      glslGemma(),
      'float fresnel(float c) { float m = 1.0 - c, m2 = m * m; return R0 + (1.0 - R0) * m2 * m2 * m; }',
      '// lo studio del gioielliere, visto dal diamante: file di strisce luminose tutt\'attorno con spazi neri in',
      '// mezzo (danno il disegno chiaro/scuro delle faccette), un pannello grande in alto, il pavimento lucido sotto.',
      '// Tre direzioni insieme, una per colore (a per il rosso, b per il verde, e per il viola): codice corto.',
      'vec3 studio(vec3 a, vec3 b, vec3 e) {',
      '  vec3 y0 = vec3(a.y, b.y, e.y), y = abs(y0);',
      '  a.y = y.x; b.y = y.y; e.y = y.z;          // sotto l\'orizzonte: il riflesso nel pavimento lucido',
      '  vec3 ix = inversesqrt(max(vec3(dot(a.xz, a.xz), dot(b.xz, b.xz), dot(e.xz, e.xz)), 1e-6));',
      '  vec3 cz = vec3(a.z, b.z, e.z) * ix, z2 = cz * cz;',
      '  vec3 c6 = ((32.0 * z2 - 48.0) * z2 + 18.0) * z2 - 1.0;   // cos(6 azimut)',
      '  vec3 c = vec3(0.025, 0.026, 0.032) * (0.4 + y);',
      '  vec3 f1 = smoothstep(0.02, 0.07, y) * (1.0 - smoothstep(0.40, 0.47, y));',
      '  c += 1.9 * f1 * smoothstep(0.05, 0.3, c6) * (0.7 + 0.3 * smoothstep(0.75, 1.0, c6));',
      '  vec3 f2 = smoothstep(0.5, 0.55, y) * (1.0 - smoothstep(0.8, 0.85, y));',
      '  c += 1.5 * f2 * smoothstep(-0.05, 0.2, -c6);',
      '  vec3 T = ' + v3(unit([0.0, 1.0, 0.3])) + ';',
      '  vec3 k = vec3(dot(a, T), dot(b, T), dot(e, T));',
      '  c += 1.0 * smoothstep(0.86, 0.9, k) * (0.7 + 0.3 * smoothstep(0.95, 0.99, k));',
      '  vec3 m = 1.0 - y, m2 = m * m;',
      '  return c * mix(vec3(1.0), 0.05 + 0.5 * m2 * m2 * m, step(y0, vec3(0.0)));',
      '}',
      '// il raggio della camera per questo pixel',
      'vec3 raggio() {',
      '  vec2 uv = (gl_FragCoord.xy - 0.5 * uRis.xy) / (0.5 * uRis.y);',
      '  return normalize(uCz + uv.x * uCx + uv.y * uCy);',
      '}',
      '// il diamante lungo un raggio del mondo: distanza (-1 se mancato), punto e direzione nello spazio del diamante,',
      '// normale della faccetta e copertura (bordo morbido)',
      'float tocca(vec3 ro, vec3 rd, out vec3 o, out vec3 d, out vec3 n, out float cop) {',
      '  cop = 0.0; o = vec3(0.0); d = rd; n = vec3(0.0, 1.0, 0.0);',
      '  vec3 oc = ro - uGp; float b = dot(oc, rd), h = b * b - dot(oc, oc) + RB * RB;',
      '  if (h <= 0.0 || sqrt(h) - b <= 0.0) return -1.0;',
      '  o = oc * uGm + CEN; d = rd * uGm;',
      '  float tx, te = entra(o, d, n, tx);',
      '  if (te > 0.0) cop = clamp((tx - te) / (uRis.z * te * 2.0 + 0.002), 0.0, 1.0);',
      '  return te;',
      '}'
    ].join('\n');
  }

  // PASSATA 1 (risoluzione piena): solo il diamante, nitido. Alfa: quanto scintilla (per le stelline).
  function fsNitida() {
    return [
      'precision highp float;',
      'uniform float uNr;                    // rimbalzi interni',
      'uniform sampler2D uRum;',
      'const float NL = ' + num(NL) + ';',
      'uniform vec4 uLs[' + NF + '];               // le sorgenti dei fasci viste dal diamante: direzione + intensita\'',
      'uniform vec3 uLc[' + NF + '];               // e il loro colore',
      'uniform vec4 uEn[' + NF + '];               // punto d\'ingresso dei fasci + bagliore',
      COMUNE,
      glslDiamante(),
      '// una luce piccola vista attraverso il diamante. Il fuoco: la sua immagine e\' una riga di spettro fra',
      '// la direzione d\'uscita del rosso (a) e quella del viola (a + v); x = punto della riga piu\' vicino alla luce.',
      '// Se la riga e\' corta (poca dispersione) la luce resta bianca; lunga, ogni punto ha il suo colore.',
      'void luce(vec3 l, float s2, vec3 C, vec3 a, vec3 v, float iv, float sp, vec3 T, inout vec3 S, inout float G) {',
      '  vec3 w = l - a;',
      '  float x = clamp(dot(w, v) * iv, 0.0, 1.0);',
      '  vec3 dd = w - v * x;',
      '  float d2 = dot(dd, dd);',
      '  if (d2 < s2 * 9.0) {',
      '    float sg = sqrt(s2), en = min(1.0, 3.5 * sg / (sp + 1e-4));',
      '    vec3 c = mix(vec3(1.0), spettro(x) * 2.2, smoothstep(0.4 * sg, 1.8 * sg, sp));',
      '    float k = en * exp(-d2 / s2);',
      '    S += C * c * T * k;',
      '    G += (C.r + C.g + C.b) * (T.r + T.g + T.b) * en * exp(-d2 / (s2 * 1.6 + 2e-5));',
      '  }',
      '}',
      '// le lucine dello studio: tante luci piccolissime sparse tutt\'attorno (una al massimo per cella di una griglia',
      '// sulle sei facce di un cubo di direzioni, in un punto a caso della cella). Per la direzione e: la luce della',
      '// sua cella (direzione e forza; forza 0 = cella vuota). Il caso viene dalla tessitura di rumore.',
      'vec4 lucina(vec3 e) {',
      '  vec3 m = abs(e), f, u, w;',
      '  if (m.x > m.y && m.x > m.z) { f = vec3(sign(e.x), 0.0, 0.0); u = vec3(0.0, 1.0, 0.0); w = vec3(0.0, 0.0, 1.0); }',
      '  else if (m.y > m.z) { f = vec3(0.0, sign(e.y), 0.0); u = vec3(1.0, 0.0, 0.0); w = vec3(0.0, 0.0, 1.0); }',
      '  else { f = vec3(0.0, 0.0, sign(e.z)); u = vec3(1.0, 0.0, 0.0); w = vec3(0.0, 1.0, 0.0); }',
      '  float k = 1.0 / dot(e, f);',
      '  vec2 c = floor((vec2(dot(e, u), dot(e, w)) * k * 0.5 + 0.5) * NL);',
      '  vec4 h = texture2D(uRum, (c + vec2(dot(f, vec3(5.0, 11.0, 17.0)), dot(f, vec3(23.0, 31.0, 41.0))) + 0.5) / 256.0);',
      '  vec2 p = (c + 0.15 + 0.7 * h.xy) / NL * 2.0 - 1.0;',
      '  vec3 l = normalize(f + u * p.x + w * p.y);',
      '  return vec4(l, step(0.42, h.z) * (0.25 + 0.75 * h.w * h.w) * smoothstep(-0.25, 0.15, l.y));',
      '}',
      'vec3 scintille(vec3 a, vec3 v, vec3 T, inout float G) {',
      '  float vv = dot(v, v), iv = 1.0 / max(vv, 1e-9), sp = sqrt(vv);',
      '  vec3 S = vec3(0.0);',
      '  // la riga di spettro tocca al massimo due celle: si cercano le loro luci da un quarto e da tre quarti',
      '  vec4 l1 = lucina(a + v * 0.25), l2 = lucina(a + v * 0.75);',
      '  if (l1.w > 0.0) luce(l1.xyz, ' + num(SIG_L * SIG_L) + ', vec3(' + num(I_L) + ' * l1.w), a, v, iv, sp, T, S, G);',
      '  if (l2.w > 0.0 && dot(l1.xyz, l2.xyz) < 0.99999) luce(l2.xyz, ' + num(SIG_L * SIG_L) + ', vec3(' + num(I_L) + ' * l2.w), a, v, iv, sp, T, S, G);',
      '  for (int i = 0; i < ' + NF + '; i++) luce(uLs[i].xyz, ' + num(SIG_F * SIG_F) + ', uLc[i] * uLs[i].w, a, v, iv, sp, T, S, G);',
      '  return S;',
      '}',
      '// il diamante visto da un raggio che entra in p (spazio del diamante) con direzione d, faccetta di normale n:',
      '// riflesso esterno + per rosso, verde e viola la luce che esce a ogni rimbalzo interno (il resto si riflette)',
      'vec3 diamante(vec3 p, vec3 d, vec3 n, float nr, inout float G) {',
      '  float F = fresnel(max(-dot(d, n), 0.0));',
      '  vec3 r = uGm * reflect(d, n);',
      '  vec3 col = F * (studio(r, r, r) + scintille(r, vec3(0.0), vec3(1.0), G));',
      '  vec3 dr = refract(d, n, 1.0 / NIOR.r), dg = refract(d, n, 1.0 / NIOR.g), db = refract(d, n, 1.0 / NIOR.b);',
      '  vec3 th = vec3(1.0 - F), q = p - n * 0.002;',
      '  for (int i = 0; i < 5; i++) {',
      '    if (float(i) >= nr) break;',
      '    vec3 nx; float t = esce(q, dg, nx);',
      '    q += dg * t;',
      '    // per ogni colore: oltre l\'angolo limite si riflette tutto, altrimenti una parte esce (rifratta)',
      '    vec3 c = max(vec3(dot(dr, nx), dot(dg, nx), dot(db, nx)), 0.0);',
      '    vec3 k = 1.0 - NIOR * NIOR * (1.0 - c * c), ok = step(0.0, k);',
      '    k = sqrt(max(k, 0.0));',
      '    vec3 m = 1.0 - k, m2 = m * m, R = mix(vec3(1.0), R0 + (1.0 - R0) * m2 * m2 * m, ok);',
      '    vec3 T = th * (1.0 - R);',
      '    if (T.r + T.g + T.b > 0.003) {',
      '      // (oltre l\'angolo limite la direzione d\'uscita non esiste: si usa quella interna, tanto il suo peso e\' zero)',
      '      vec3 er = uGm * mix(dr, NIOR.r * dr - (NIOR.r * c.r - k.r) * nx, ok.r);',
      '      vec3 eg = uGm * mix(dg, NIOR.g * dg - (NIOR.g * c.g - k.g) * nx, ok.g);',
      '      vec3 eb = uGm * mix(db, NIOR.b * db - (NIOR.b * c.b - k.b) * nx, ok.b);',
      '      // le luci grandi con poca dispersione (bordi appena iridescenti), quelle piccole con tutta: il fuoco',
      '      col += T * studio(mix(eg, er, 0.5), eg, mix(eg, eb, 0.5)) + scintille(eg + (er - eg) * FUOCO, (eb - er) * FUOCO, T, G);',
      '    }',
      '    th *= R;',
      '    dr = reflect(dr, nx); dg = reflect(dg, nx); db = reflect(db, nx);',
      '    q -= nx * 0.002;',
      '    if (th.r + th.g + th.b < 0.1) break;',
      '  }',
      '  return col + th * vec3(0.03, 0.032, 0.04);',
      '}',
      '// il diamante semplice (riflesso nel pavimento): una uscita, un solo colore, solo lo studio',
      'vec3 diamanteRiflesso(vec3 p, vec3 d, vec3 n) {',
      '  float F = fresnel(max(-dot(d, n), 0.0));',
      '  vec3 r = uGm * reflect(d, n), col = F * studio(r, r, r);',
      '  vec3 dg = refract(d, n, 1.0 / NIOR.g), q = p - n * 0.002;',
      '  float th = 1.0 - F;',
      '  for (int i = 0; i < 1; i++) {',
      '    vec3 nx; q += dg * esce(q, dg, nx);',
      '    float c = max(dot(dg, nx), 0.0), k = 1.0 - NIOR.g * NIOR.g * (1.0 - c * c);',
      '    if (k > 0.0) {',
      '      k = sqrt(k); float m = 1.0 - k, m2 = m * m, R = R0 + (1.0 - R0) * m2 * m2 * m;',
      '      vec3 e = uGm * (NIOR.g * dg - (NIOR.g * c - k) * nx);',
      '      col += th * (1.0 - R) * studio(e, e, e);',
      '      th *= R;',
      '    }',
      '    dg = reflect(dg, nx); q -= nx * 0.002;',
      '  }',
      '  return col;',
      '}',
      'void main() {',
      '  vec3 rd = raggio(), col = vec3(0.0), o, d, n; float cop, G = 0.0;',
      '  float te = tocca(uCam, rd, o, d, n, cop);',
      '  if (te > 0.0) col = diamante(o + d * te, d, n, uNr, G) * cop;',
      '  // il diamante riflesso nel pavimento nero lucido: sfuma man mano che ci si allontana dal punto in cui quasi',
      '  // tocca il pavimento, e il pavimento riflette di piu\' quando lo si guarda di sbieco',
      '  float tF = rd.y < -0.0001 ? -uCam.y / rd.y : -1.0;',
      '  if (cop < 1.0 && tF > 0.0) {',
      '    vec3 X = uCam + rd * tF, r = vec3(rd.x, -rd.y, rd.z); float cop2;',
      '    float t2 = dot(X.xz, X.xz) < RD * RD ? tocca(X, r, o, d, n, cop2) : -1.0;',
      '    if (t2 > 0.0) {',
      '      float m = 1.0 + rd.y, m2 = m * m;',
      '      col += diamanteRiflesso(o + d * t2, d, n) * ((1.0 - cop) * cop2 * (0.04 + 0.6 * m2 * m2 * m) * 0.55 * exp(-t2 * 0.45));',
      '    }',
      '  }',
      '  // dove i fasci entrano nel diamante: un punto di luce sulla faccetta',
      '  for (int i = 0; i < ' + NF + '; i++) {',
      '    vec3 w = uEn[i].xyz - uCam; float tp = dot(w, rd), d2 = max(dot(w, w) - tp * tp, 0.0);',
      '    col += vec3(1.0, 0.97, 0.92) * (uEn[i].w * (exp(-d2 / 0.0004) * 1.2 + exp(-d2 / 0.006) * 0.05));',
      '    G += uEn[i].w * exp(-d2 / 0.002) * 60.0;',
      '  }',
      '  gl_FragColor = vec4(sqrt(1.0 - exp(-col)), clamp((G * cop * 0.004 - 0.12) * 1.5, 0.0, 1.0));',
      '}'
    ].join('\n');
  }

  // PASSATA 2 (meta' risoluzione): la luce morbida. I fasci e i ventagli nel pulviscolo, il fondale col colore che
  // respira, il pavimento (macchie d'arcobaleno e riflesso lucido). In alfa: le scintille della passata 1, sfumate.
  function fsMorbida() {
    return [
      'precision highp float;',
      'uniform vec4 uBs[' + NF + '], uBd[' + NF + '], uBc[' + NF + '];',
      'uniform vec4 uFo[' + NV + '], uFd[' + NV + '], uFs[' + NV + '];',
      'uniform vec4 uTm;                     // fasi lente (pulviscolo dei fasci, filamenti dei ventagli)',
      'uniform vec2 uTl;                     // fasi lentissime (filamenti dei fasci)',
      'uniform vec4 uC1, uC2;                // il colore che respira sul fondale: colore + direzione (due macchie)',
      'uniform vec4 uD1, uD2;',
      'uniform sampler2D uRum, uA;',
      'uniform vec2 uPa;                     // 1 / misura della passata 1',
      COMUNE,
      glslDiamante(),
      '// un fascio di luce (morbido, piu\' largo in alto, stretto sul diamante) visto lungo il raggio (ro, rd) fino a tm',
      'vec3 fascio(vec3 ro, vec3 rd, float tm, vec4 B, vec4 D, vec4 C) {',
      '  vec3 w0 = ro - B.xyz;',
      '  float b = dot(rd, D.xyz), e = dot(D.xyz, w0), den = max(1.0 - b * b, 0.0025);',
      '  float tv = clamp((b * e - dot(rd, w0)) / den, 0.0, tm);',
      '  float s = clamp(e + b * tv, 0.0, C.w);',
      '  vec3 dl = w0 + rd * tv - D.xyz * s;',
      '  // il fascio converge sul diamante: largo e tenue in alto, stretto e pieno vicino a lui',
      '  float r = D.w * (1.35 - 0.35 * s / C.w), r2 = dot(dl, dl) / (r * r);',
      '  den = max(den, 0.12);',
      '  if (r2 > 9.0) return vec3(0.0);',
      '  vec3 P = B.xyz + D.xyz * s, cr = cross(D.xyz, rd);',
      '  float lat = dot(dl, cr) * inversesqrt(max(dot(cr, cr), 1e-6)) / r;',
      '  // pulviscolo: densita\' che cambia piano nello spazio e filamenti sottili lungo il fascio',
      '  float n1 = texture2D(uRum, P.xz * 0.011 + P.y * 0.008 + uTm.xy).r;',
      '  float n2 = texture2D(uRum, vec2(lat * 0.014 + B.x * 0.1, s * 0.0015) + uTl).g;',
      '  float ph = 0.45 + 1.1 * pow(max(-dot(rd, D.xyz), 0.0), 2.0);     // la luce che viene verso chi guarda si vede di piu\'',
      '  float g = (exp(-r2) * (0.7 + 0.6 * n2 * n2) + 0.04 * exp(-r2 * 0.25)) / (r * sqrt(den));',
      '  // nasce piano dall\'alto (la sorgente e\' lontana, fuori dall\'inquadratura) e finisce sul diamante',
      '  g *= (0.7 + 0.6 * n1) * ph * smoothstep(1.0, 7.5, s) * smoothstep(0.0, 0.5, C.w - s + 0.2);',
      '  return C.rgb * (B.w * g);',
      '}',
      '// un fascio sottile bianco (per i ventagli visti di taglio)',
      'float filo(vec3 ro, vec3 rd, float tm, vec3 o, vec3 d, float bw, float len) {',
      '  vec3 w0 = ro - o;',
      '  float b = dot(rd, d), e = dot(d, w0), den = max(1.0 - b * b, 0.0004);',
      '  float tv = clamp((b * e - dot(rd, w0)) / den, 0.0, tm);',
      '  float s = clamp(e + b * tv, 0.0, len);',
      '  vec3 dl = w0 + rd * tv - d * s;',
      '  float w = spessore(bw, s), r2 = dot(dl, dl) / (w * w);',
      '  return r2 > 12.0 ? 0.0 : exp(-r2) / max(sqrt(den), 0.45) * 0.2 / (1.0 + s * 0.3);',
      '}',
      '// i ventagli d\'arcobaleno lungo il raggio: un velo che si apre dal rosso al viola. Si guarda dove il raggio',
      '// lo attraversa (posizione nello spettro) e quanto lo attraversa di sbieco; di taglio e\' una riga chiara.',
      'vec3 ventagli(vec3 ro, vec3 rd, float tm, float quanti) {',
      '  vec3 v = vec3(0.0);',
      '  for (int i = 0; i < ' + NV + '; i++) {',
      '    vec4 fo = uFo[i], fd = uFd[i], fs = uFs[i];',
      '    if (fo.w <= 0.0 || float(i) >= quanti) break;',
      '    float sl = length(fs.xyz), len = lunghezza(fd.w);',
      '    vec3 Sh = fs.xyz / max(sl, 1e-5), N = cross(fd.xyz, Sh), w0 = ro - fo.xyz;',
      '    float den = dot(rd, N), bl = 1.0 - smoothstep(0.06, 0.22, abs(den));',
      '    if (bl > 0.0) v += vec3(filo(ro, rd, tm, fo.xyz, fd.xyz, fs.w, len) * fo.w * bl);',
      '    if (bl >= 1.0) continue;',
      '    float tp = -dot(w0, N) / (abs(den) < 1e-4 ? 1e-4 : den);',
      '    if (tp < 0.0 || tp > tm) continue;',
      '    vec3 q = w0 + rd * tp;',
      '    float s = dot(q, fd.xyz);',
      '    if (s < 0.0 || s > len) continue;',
      '    float hw = s * sl + fs.w, u = dot(q, Sh) / hw;',
      '    if (abs(u) >= 1.0) continue;',
      '    float g = (1.0 - smoothstep(0.55, 1.0, abs(u))) * fo.w * max(1.0 + asimmetria(fd.w) * u, 0.0);',
      '    // (i ventagli cortissimi, che vanno subito sul pavimento, nell\'aria quasi non si vedono: restano le macchie)',
      '    g = min(g * (0.09 / max(hw, 0.12)) / max(abs(den), 0.3), 1.2) * (1.0 - bl) * smoothstep(0.0, 0.7, s) * (1.0 - smoothstep(len * 0.55, len, s)) * smoothstep(0.6, 2.4, len);',
      '    // filamenti lungo il ventaglio',
      '    float st = texture2D(uRum, vec2(u * 0.22 + fo.x * 0.37, s * 0.012) + uTm.zw).b;',
      '    g *= 0.3 + 1.4 * st * st;',
      '    v += mix(vec3(1.0), spettro(0.5 + 0.5 * u) * 2.1, smoothstep(0.0, 1.2 * fs.w, s * sl)) * g;',
      '  }',
      '  return v;',
      '}',
      '// le macchie d\'arcobaleno che i ventagli lasciano su una superficie (pavimento o fondale) nel punto X',
      'vec3 macchie(vec3 X, vec3 nS) {',
      '  vec3 m = vec3(0.0);',
      '  for (int i = 0; i < ' + NV + '; i++) {',
      '    vec4 fo = uFo[i], fd = uFd[i], fs = uFs[i];',
      '    if (fo.w <= 0.0) break;',
      '    vec3 q = X - fo.xyz;',
      '    float s = dot(q, fd.xyz);',
      '    if (s <= 0.0) continue;',
      '    float sl = length(fs.xyz), hw = s * sl + fs.w, th = spessore(fs.w, s) * 1.3;',
      '    float ds = dot(q, fs.xyz) / max(sl, 1e-5);',
      '    float dn2 = dot(q, q) - s * s - ds * ds;',
      '    if (dn2 > 9.0 * th * th || abs(ds) > hw) continue;',
      '    float u = ds / hw;',
      '    float g = exp(-dn2 / (th * th)) * (1.0 - smoothstep(0.55, 1.0, abs(u))) * (0.22 / (hw * (0.6 + th * 4.0))) * fo.w * max(1.0 + asimmetria(fd.w) * u, 0.0);',
      '    g *= 0.3 + 0.7 * abs(dot(nS, fd.xyz));',
      '    m += mix(vec3(1.0), spettro(0.5 + 0.5 * u) * 2.1, smoothstep(0.0, 1.2 * fs.w, s * sl)) * g;',
      '  }',
      '  return m;',
      '}',
      'vec3 aria(vec3 ro, vec3 rd, float tm, float quanti) {',
      '  vec3 v = vec3(0.0);',
      '  for (int i = 0; i < ' + NF + '; i++) v += fascio(ro, rd, tm, uBs[i], uBd[i], uBc[i]);',
      '  return v + ventagli(ro, rd, tm, quanti);',
      '}',
      '// l\'ombra di colore che respira sul fondale nel punto X (due macchie morbide)',
      'vec3 respiro(vec3 X) {',
      '  vec3 dX = normalize(X - vec3(0.0, 0.8, 0.0));',
      '  return uC1.rgb * exp((dot(dX, uD1.xyz) - 1.0) * uD1.w) + uC2.rgb * exp((dot(dX, uD2.xyz) - 1.0) * uD2.w);',
      '}',
      '// il fondale nel punto X della cupola: nero, con l\'ombra di colore e le macchie dei ventagli',
      'vec3 fondale(vec3 X) { return respiro(X) + macchie(X, -normalize(X)) * 2.2; }',
      '// il pavimento nero lucido nel punto X (rd: raggio che arriva)',
      'vec3 pavimento(vec3 X, vec3 rd) {',
      '  // l\'ombra di colore del fondale rischiara appena il pavimento lontano (niente stacco all\'orizzonte)',
      '  vec3 c = macchie(X, vec3(0.0, 1.0, 0.0)) + respiro(X + vec3(0.0, 0.6, 0.0)) * (0.55 * smoothstep(4.0, 11.5, length(X.xz)));',
      '  // riflesso: la lacca non e\' uno specchio perfetto (onde lievi) e riflette di piu\' quando la si guarda di sbieco',
      '  vec2 o2 = texture2D(uRum, X.xz * 0.9 + 0.31).rg - 0.5;',
      '  vec3 nrm = normalize(vec3(o2.x * 0.005, 1.0, o2.y * 0.005));',
      '  vec3 r = reflect(rd, nrm); r.y = abs(r.y);',
      '  float cs = clamp(-rd.y, 0.0, 1.0), m = 1.0 - cs, m2 = m * m;',
      '  float fr = 0.04 + 0.6 * m2 * m2 * m;',
      '  // (il diamante riflesso lo disegna la passata 1, nitido)',
      '  vec3 Xr = X + vec3(0.0, 0.002, 0.0);',
      '  float bb = dot(Xr, r), tD = -bb + sqrt(max(bb * bb - dot(Xr, Xr) + RD * RD, 0.0));',
      '  vec3 rif = aria(Xr, r, tD, 2.0) + respiro(Xr + r * tD) * 0.8;',
      '  return c + rif * fr;',
      '}',
      'void main() {',
      '  vec3 ro = uCam, rd = raggio(), col = vec3(0.0), o, d, n; float cop;',
      '  float tG = tocca(ro, rd, o, d, n, cop);',
      '  float tF = rd.y < -0.0001 ? -ro.y / rd.y : 1e9;',
      '  float bb = dot(ro, rd), tD = -bb + sqrt(max(bb * bb - dot(ro, ro) + RD * RD, 0.0));',
      '  float tS = min(tF, tD);',
      '  col += aria(ro, rd, cop > 0.5 ? tG : tS, NV);',
      '  float libero = 1.0 - cop;              // quanto si vede di quello che sta dietro al diamante',
      '  if (libero > 0.0) {',
      '    vec3 X = ro + rd * tS;',
      '    if (tF < tD) col += libero * pavimento(X, rd);',
      '    else col += libero * fondale(X);',
      '  }',
      '  // il diamante irradia un poco di luce attorno (le faccette chiare, sfumate): sembra piu\' luminoso',
      '  vec2 u1 = gl_FragCoord.xy * 2.0 * uPa, e3 = vec2(7.0, 7.0) * uPa, e4 = vec2(7.0, -7.0) * uPa;',
      '  vec3 al = (texture2D(uA, u1 + e3).rgb + texture2D(uA, u1 - e3).rgb + texture2D(uA, u1 + e4).rgb + texture2D(uA, u1 - e4).rgb) * 0.25;',
      '  col += al * al * 0.22;',
      '  // le scintille della passata 1, sfumate (servono alle stelline)',
      '  float ga = texture2D(uA, u1).a * 0.4 + 0.15 * (texture2D(uA, u1 + vec2(2.0, 1.0) * uPa).a + texture2D(uA, u1 + vec2(-1.0, 2.0) * uPa).a',
      '           + texture2D(uA, u1 + vec2(-2.0, -1.0) * uPa).a + texture2D(uA, u1 + vec2(1.0, -2.0) * uPa).a);',
      '  gl_FragColor = vec4(sqrt(1.0 - exp(-col)), ga);',
      '}'
    ].join('\n');
  }

  // PULVISCOLO: granelli sparsi nell'aria attorno al diamante, che si spostano piano (e ricompaiono dall'altra parte
  // della scatola). Ognuno guarda quanta luce lo colpisce (fasci e ventagli): fuori dalla luce non si disegna.
  // Lontani dal fuoco (il diamante) diventano dischetti morbidi, come in una ripresa vera.
  var VS_POLVERE = [
    'attribute vec4 p;                     // posizione a caso nella scatola (0..1) e un numero a caso',
    'uniform vec3 uCam, uPx, uPy, uPz, uGp;',
    'uniform vec4 uBs[' + NF + '], uBd[' + NF + '], uBc[' + NF + '];',
    'uniform vec4 uFo[' + NV + '], uFd[' + NV + '], uFs[' + NV + '];',
    'uniform vec4 uDr;                     // deriva (fasi 0..1 per x, y, z) e fase lenta',
    'uniform vec3 uAlt;                    // altezza del disegno in pixel, distanza di fuoco, fase dello scintillio',
    'varying vec3 vC; varying float vB;',
    COMUNE,
    'void nascondi() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vC = vec3(0.0); vB = 0.0; }',
    'void main() {',
    '  float a = p.w * 6.2831853;',
    '  float k1 = floor(8.0 + fract(p.w * 7.31) * 16.0), k2 = floor(18.0 + fract(p.w * 3.77) * 26.0);',
    '  vec3 P;',
    '  if (p.w < ' + num(QUOTA_FASCI) + ') {',
    '    // un granello dentro un fascio: scivola piano lungo il fascio e gli gira attorno',
    '    vec4 B = uBs[0], D = uBd[0], C = uBc[0];',
    '    if (p.x > 0.667) { B = uBs[2]; D = uBd[2]; C = uBc[2]; } else if (p.x > 0.333) { B = uBs[1]; D = uBd[1]; C = uBc[1]; }',
    '    float s = C.w - 0.2 - 7.0 * fract(p.y + uDr.w * 2.0 * (1.0 + floor(fract(p.w * 5.3) * 2.0)));',
    '    vec3 U = normalize(cross(D.xyz, vec3(0.0, 0.0, 1.0))), V = cross(D.xyz, U);',
    '    float r = D.w * (1.35 - 0.35 * s / C.w) * 1.3 * sqrt(p.z), f = a * 7.0 + uDr.w * 6.2831853 * floor(k1 * 0.25);',
    '    P = B.xyz + D.xyz * s + (U * cos(f) + V * sin(f)) * r;',
    '  } else {',
    '    // un granello sparso nell\'aria (si accende solo dentro i ventagli o i fasci)',
    '    vec3 u = fract(p.xyz + uDr.xyz) * 2.0 - 1.0;',
    '    u = sign(u) * pow(abs(u), vec3(1.3));    // piu\' fitti vicino al diamante',
    '    P = vec3(u.x * 6.0, 3.2 + u.y * 3.2, -0.6 + u.z * 4.6);',
    '    P += vec3(sin(k1 * uDr.w * 6.2831853 + a), sin(floor(k1 * 0.5) * uDr.w * 6.2831853 + a * 1.7), cos(k1 * uDr.w * 6.2831853 + a * 2.3)) * 0.1;',
    '  }',
    '  vec3 L = vec3(0.0);',
    '  for (int i = 0; i < ' + NF + '; i++) {',
    '    vec3 q = P - uBs[i].xyz; float s = dot(q, uBd[i].xyz);',
    '    if (s > 0.0 && s < uBc[i].w) {',
    '      float r = uBd[i].w * (1.35 - 0.35 * s / uBc[i].w);',
    '      vec3 dl = q - uBd[i].xyz * s;',
    '      L += uBc[i].rgb * (uBs[i].w * exp(-dot(dl, dl) / (r * r)) / (r * 3.0));',
    '    }',
    '  }',
    '  for (int i = 0; i < ' + NV + '; i++) {',
    '    vec4 fo = uFo[i], fd = uFd[i], fs = uFs[i];',
    '    if (fo.w <= 0.0) break;',
    '    vec3 q = P - fo.xyz; float s = dot(q, fd.xyz), len = lunghezza(fd.w);',
    '    if (s <= 0.05 || s > len) continue;',
    '    float sl = length(fs.xyz), hw = s * sl + fs.w, th = spessore(fs.w, s);',
    '    vec3 Sh = fs.xyz / max(sl, 1e-5), N = cross(fd.xyz, Sh);',
    '    float uu = dot(q, Sh) / hw, vv = dot(q, N) / th;',
    '    if (abs(uu) >= 1.0 || abs(vv) > 3.0) continue;',
    '    float g = fo.w * exp(-vv * vv - s * 0.3) * (1.0 - smoothstep(0.55, 1.0, abs(uu))) * (0.05 / (hw * th + 0.02)) * max(1.0 + asimmetria(fd.w) * uu, 0.0);',
    '    L += mix(vec3(1.0), spettro(0.5 + 0.5 * uu) * 2.1, smoothstep(0.0, 1.2 * fs.w, s * sl)) * g;',
    '  }',
    '  // scintillio: ogni granello ogni tanto gira la faccia verso la luce',
    '  float tw = 0.5 + 0.5 * sin(k2 * uAlt.z * 6.2831853 + a * 3.1); tw *= tw; tw = 0.25 + 0.75 * tw * tw * tw;',
    '  // si vede solo dove la luce e\' fitta (dentro i fasci e vicino al diamante), non nell\'aria quasi buia',
    '  float lm = max(L.r, max(L.g, L.b));',
    '  L *= tw * smoothstep(0.04, 0.12, lm);',
    '  // nascosto dal diamante, per chi guarda? (basta la sua parte interna: dal bordo si vede ancora)',
    '  vec3 q = P - uCam; float w = dot(q, uPz), lq = length(q);',
    '  vec3 oc = uGp - uCam; float tc = dot(oc, q) / lq;',
    '  if (lm * tw < 0.03 || w < 0.4 || (lq > tc && dot(oc, oc) - tc * tc < 0.62)) { nascondi(); return; }',
    '  gl_Position = vec4(dot(q, uPx), dot(q, uPy), 0.0, w);',
    '  // fuori fuoco: piu\' grande e piu\' tenue (la luce si spande sul dischetto)',
    '  float k = uAlt.x / 768.0, sf = 1.9 * k, bk = abs(1.0 / w - 1.0 / uAlt.y) * 16.0 * k;',
    '  float sz = clamp(sf + bk, 1.5, 12.0 * k);',
    '  gl_PointSize = sz;',
    '  vB = smoothstep(2.5 * k, 6.0 * k, sz);',
    '  vC = L * min(1.6, pow(sf / sz, 1.3) * 1.4) * 20.0;',
    '}'
  ].join('\n');
  var FS_POLVERE = [
    'precision highp float;',
    'varying vec3 vC; varying float vB;',
    'void main() {',
    '  vec2 q = gl_PointCoord - 0.5; float r2 = dot(q, q) * 4.0;',
    '  float f = mix(exp(-r2 * 4.0), (1.0 - smoothstep(0.7, 1.0, r2)) * (0.7 + 0.3 * r2), vB);',
    '  gl_FragColor = vec4(vC * f, (1.0 - vB) * f * 0.08);',
    '}'
  ].join('\n');

  // PASSATA 3: sullo schermo. Diamante nitido + luce morbida (somma "a schermo", niente bianchi bruciati),
  // stelline a croce sulle scintille (bracci lunghi un po' iridescenti, piu' due bracci corti in diagonale),
  // vignetta e grana contro le bande nei neri.
  var FS_COMPONI = [
    'precision highp float;',
    'uniform sampler2D uA, uB, uRum; uniform vec2 uPa, uS1, uS2; uniform vec4 uZona; uniform float uBag;',
    COMUNE,
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy * uPa;',
    '  vec3 a = texture2D(uA, uv).rgb;',
    '  vec4 b = texture2D(uB, uv);',
    '  vec3 c = sqrt(1.0 - (1.0 - a * a) * (1.0 - b.rgb * b.rgb));',
    '  if (abs(uv.x - uZona.x) < uZona.z && abs(uv.y - uZona.y) < uZona.w) {',
    '    vec3 s = vec3(0.0);',
    '    for (int i = 1; i < 7; i++) {',
    '      float f = float(i), w = exp(-f * 0.42);',
    '      float x = texture2D(uB, uv + uS1 * f).a + texture2D(uB, uv - uS1 * f).a + texture2D(uB, uv + uS2 * f).a + texture2D(uB, uv - uS2 * f).a;',
    '      s += mix(vec3(1.0), spettro(f * 0.16) * 2.0, smoothstep(1.5, 5.5, f) * 0.55) * (x * w);',
    '    }',
    '    vec2 d1 = (uS1 + uS2) * 0.72, d2 = (uS1 - uS2) * 0.72;',
    '    float h = 0.0;',
    '    for (int i = 1; i < 3; i++) {',
    '      float f = float(i);',
    '      h += (texture2D(uB, uv + d1 * f).a + texture2D(uB, uv - d1 * f).a + texture2D(uB, uv + d2 * f).a + texture2D(uB, uv - d2 * f).a) * exp(-f * 0.7);',
    '    }',
    '    c += (s * 0.85 + vec3(1.0, 0.97, 0.94) * (h * 0.25 + b.a * 0.18)) * uBag;',
    '  }',
    '  vec2 q = uv - 0.5;',
    '  c *= 1.0 - dot(q, q) * 0.55;',
    '  c += (texture2D(uRum, gl_FragCoord.xy / 256.0).g - 0.5) / 255.0;',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  // i fasci: da dove arrivano (azimut da chi guarda verso destra, elevazione, gradi), colore, intensita', e i
  // periodi lenti con cui la direzione oscilla un poco
  // (mira: dove puntano, rispetto al centro del diamante: quello da sinistra punta al lato destro e incrocia gli altri)
  var FASCI = [
    { az: -140, el: 38, col: [1.0, 0.9, 0.78], I: 1.0, pa: 290, pe: 230, f: 0.0, mira: [0.4, 0.1, 0] },
    { az: 134, el: 34, col: [0.82, 0.9, 1.0], I: 1.0, pa: 350, pe: 270, f: 2.1, mira: [-0.12, 0.05, 0.1] },
    { az: 172, el: 62, col: [1.0, 0.97, 0.93], I: 0.8, pa: 430, pe: 190, f: 4.2, mira: [0.05, 0.1, 0.15] }
  ];

  window.whSalvaschermo.scena({
    id: 'cristallo',
    three: false,
    nitidezza: 'media',
    crea: function (ctx) {
      var gl = ctx.gl, A = ctx.aiuti, w = ctx.larghezza, h = ctx.altezza;
      var qualita = Math.max(0.5, Math.min(1, ctx.qualita || 1));
      var prog1 = A.programma(VS, fsNitida()), u1 = A.uniformi(prog1);
      var prog2 = A.programma(VS, fsMorbida()), u2 = A.uniformi(prog2);
      var progPolvere = A.programma(VS_POLVERE, FS_POLVERE), uP = A.uniformi(progPolvere);
      var prog3 = A.programma(VS, FS_COMPONI), u3 = A.uniformi(prog3);
      var rum = A.rumore(11);

      // il pulviscolo: posizioni a caso nella scatola attorno al diamante
      var NPOL = Math.round(20000 * qualita), cas = ctx.casuale(4242), dati = new Float32Array(NPOL * 4);
      for (var i = 0; i < NPOL; i++) dati.set([cas(), cas(), cas(), cas()], i * 4);
      var bufPolvere = A.buffer(dati);

      // le due tessiture su cui si disegna: T1 la passata nitida (misura piena), T2 la luce morbida (meta')
      var T1 = null, T2 = null;
      function bersaglio(W, H) {
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { tex: tex, fb: fb, w: W, h: H };
      }
      function liberaBersagli() {
        [T1, T2].forEach(function (b) { if (b) { gl.deleteFramebuffer(b.fb); gl.deleteTexture(b.tex); } });
        T1 = T2 = null;
      }
      function rifaiBersagli() {
        liberaBersagli();
        T1 = bersaglio(w, h);
        T2 = bersaglio(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      }
      rifaiBersagli();

      var uFo = new Float32Array(NV * 4), uFd = new Float32Array(NV * 4), uFs = new Float32Array(NV * 4);
      var uBs = new Float32Array(NF * 4), uBd = new Float32Array(NF * 4), uBc = new Float32Array(NF * 4);
      var uLs = new Float32Array(NF * 4), uLc = new Float32Array(NF * 3), uEn = new Float32Array(NF * 4);
      var M = rot([0, 1, 0], 0), Pg = [0, 1, 0], cam = {};

      // ---------------------------------------------------------------- i fasci dentro il diamante (in JavaScript)
      // un raggio sottile del fascio f che entra in T: aggiunge alla mappa 'gruppi' i ventagli che escono
      // (stesso fascio e stesso percorso = stesso ventaglio)
      function traccia(st, L, T, peso, gruppi, nome) {
        var M = st.M, Pg = st.P;
        var ro = piu(mtv(M, meno(meno(T, per(L, 30)), Pg)), CEN), rd = mtv(M, L);
        var hit = entraJS(ro, rd);
        if (!hit) return null;
        var p = piu(ro, per(rd, hit.t)), n = normaleJS(hit.i, p);
        var mondo = function (q) { return piu(mv(M, meno(q, CEN)), Pg); };
        var wgt = peso * liscio(margineJS(hit.i, p) / BORDO);
        var F = fresnelJS(Math.max(0, -ps(rd, n)));
        var rx = mv(M, rifletti(rd, n)), pw = mondo(p), chiave = nome + 'x' + hit.i;
        aggiungi(gruppi, chiave, pw, rx, rx, 0.12 * F * wgt, 0.12 * F * wgt);                   // riflesso bianco sulla faccetta
        var dR = dentroJS(rd, n, IOR_R), dG = dentroJS(rd, n, IOR_G), dV = dentroJS(rd, n, IOR_V);
        var tR = 1 - F, tG = 1 - F, tV = 1 - F, q = meno(p, per(n, 1e-6));
        chiave = nome + 'i' + hit.i;
        for (var k = 0; k < 5; k++) {
          var e = esceJS(q, dG);
          if (e.i < 0 || !(e.t < 1e8)) break;
          var x = piu(q, per(dG, e.t)), nx = normaleJS(e.i, x);
          wgt *= liscio(margineJS(e.i, x) / BORDO);
          if (wgt < 0.0005) break;
          chiave += '-' + e.i;
          var oR = fuoriJS(dR, nx, IOR_R), oG = fuoriJS(dG, nx, IOR_G), oV = fuoriJS(dV, nx, IOR_V);
          var iR = tR * (1 - oR.R) * wgt, iV = tV * (1 - oV.R) * wgt;
          if (iR + iV > 0.001) aggiungi(gruppi, chiave, mondo(x), mv(M, oR.d), mv(M, oV.d), iR, iV);
          dR = rifletti(dR, nx); dG = rifletti(dG, nx); dV = rifletti(dV, nx);
          tR *= oR.R; tG *= oG.R; tV *= oV.R;
          if (tR + tG + tV < 0.003) break;
          q = meno(x, per(nx, 1e-6));
        }
        return { p: pw, n: mv(M, n) };
      }
      function aggiungi(gruppi, chiave, o, r, v, ir, iv) {
        var g = gruppi[chiave], m = ir + iv;
        if (!g) g = gruppi[chiave] = { o: [0, 0, 0], r: [0, 0, 0], v: [0, 0, 0], ir: 0, iv: 0, m: 0, n: 0 };
        g.o = piu(g.o, per(o, m)); g.r = piu(g.r, per(r, m)); g.v = piu(g.v, per(v, m));
        g.ir += ir; g.iv += iv; g.m += m; g.n++;
      }
      function riempiVentagli(gruppi) {
        var lista = [];
        Object.keys(gruppi).forEach(function (k) {
          var g = gruppi[k];
          if (g.m <= 0) return;
          // quanto il ventaglio resta fermo nei tre istanti (1 = fermo): uno che spazza veloce la stanza (vicino
          // all'angolo limite l'uscita gira rapidissima) spande la sua luce ovunque e si vede appena, come nel vero
          var fermo = Math.sqrt(ps(g.r, g.r)) / g.m;
          lista.push({ o: per(g.o, 1 / g.m), r: unit(g.r), v: unit(g.v), ir: g.ir, iv: g.iv, i: (g.ir + g.iv) * 0.5 * liscio((fermo - 0.86) / 0.13), n: g.n, bianco: k.indexOf('x') > 0 });
        });
        // i ventagli che puntano verso chi guarda si vedono come un velo su tutto: si attenuano
        lista.forEach(function (f) {
          var D = unit(piu(f.r, f.v)), vc = unit(meno(cam.pos, f.o));
          f.i *= 1 - 0.9 * liscio((ps(D, vc) - 0.35) / 0.45);
        });
        lista.sort(function (a, b) { return b.i - a.i; });
        var bianchi = 0;
        lista = lista.filter(function (f) { return !f.bianco || ++bianchi <= 2; });
        var soglia = lista.length > NV ? lista[NV].i : 0;
        uFo.fill(0); uFd.fill(0); uFs.fill(0);
        for (var j = 0; j < Math.min(NV, lista.length); j++) {
          var f = lista[j], D = unit(piu(f.r, f.v)), S = per(meno(f.v, f.r), 0.5 * APRI);
          S = meno(S, per(D, ps(S, D)));
          // ogni fascio che esce mostra il suo arcobaleno: apertura minima di circa 5 gradi. (Se esce da una
          // faccetta parallela a quella d'ingresso, come da un vetro di finestra, la dispersione si annulla davvero:
          // allora il ventaglio si apre di traverso, girato verso chi guarda.)
          var lS = Math.sqrt(ps(S, S));
          if (!f.bianco && lS < 0.09) {
            if (lS < 1e-4) { S = vett(D, unit(meno(cam.pos, f.o))); lS = Math.sqrt(ps(S, S)) || 1; }
            S = per(S, 0.09 / lS);
          }
          if (lS > 0.4) S = per(S, 0.4 / lS);
          if (f.bianco) S = per(S, 0);
          // intensita' compressa: anche i ventagli deboli si vedono (l'occhio al buio li vede)
          var I = Math.max(0, f.i - soglia);
          var bb = ps(f.o, D), cc = ps(f.o, f.o) - RD * RD, len = -bb + Math.sqrt(Math.max(0, bb * bb - cc));
          if (D[1] < -1e-4) len = Math.min(len, -f.o[1] / D[1]);
          var asim = Math.max(-1, Math.min(1, (f.iv - f.ir) / (f.iv + f.ir + 1e-6)));
          uFo.set([f.o[0], f.o[1], f.o[2], (f.bianco ? 0.25 : 1.5) * Math.pow(I, 0.55)], j * 4);
          uFd.set([D[0], D[1], D[2], Math.floor(Math.min(len, 60) * 64) + asim * 0.45 + 0.5], j * 4);
          uFs.set([S[0], S[1], S[2], f.bianco ? 0.03 : 0.045 * Math.pow(Math.max(1, f.n / CAMPIONI.length), 0.3)], j * 4);
        }
      }

      // ---------------------------------------------------------------- tutto quello che si muove, dal solo t
      // la camera gira piano attorno al diamante, un po' piu' in basso di lui; il diamante gira su se stesso con la
      // tavola rivolta verso la camera (fra il profilo e i tre quarti); i fasci cambiano piano direzione
      function azCamera(t) { return 0.2 * Math.sin(fase(t, 360)); }
      function stato(t) {
        var giroLuci = 26 * Math.sin(fase(t, 610)) + 12 * Math.sin(fase(t, 1530) + 1.0);
        var spin = fase(t, 84);
        var incl = (32 + 13 * Math.sin(fase(t, 53)) + 5 * Math.sin(fase(t, 23) + 1.0)) * RAD;
        var dirI = azCamera(t) + 0.42 * Math.sin(fase(t, 131)) + 0.16 * Math.sin(fase(t, 41) + 2.0);
        var asse = [Math.cos(dirI), 0, -Math.sin(dirI)];
        var Mx = mm(rot(asse, incl), rot([0, 1, 0], spin));
        var Px = [0, 0.74 + 0.04 * Math.sin(fase(t, 13)), 0];
        var fasci = FASCI.map(function (f, i) {
          var az = (f.az + giroLuci + 10 * Math.sin(fase(t, f.pa) + f.f)) * RAD, el = (f.el + 6 * Math.sin(fase(t, f.pe) + f.f * 1.7)) * RAD;
          var S = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
          var T = piu(piu(Px, f.mira), [0.15 * Math.sin(fase(t, 97 + i * 13) + f.f), 0.08 * Math.sin(fase(t, 71 + i * 7) + 1 + f.f), 0.15 * Math.cos(fase(t, 113 + i * 11) + f.f)]);
          return { L: per(S, -1), T: T };
        });
        return { M: Mx, P: Px, F: fasci };
      }
      function aggiorna(t) {
        var asp = w / h, az = azCamera(t), alt = 0.46 + 0.08 * Math.sin(fase(t, 240) + 1.0);
        var dist = 5.0 + 0.25 * Math.sin(fase(t, 170) + 2.0);
        var pos = [Math.sin(az) * dist, alt, Math.cos(az) * dist];
        var bers = [0, asp < 1 ? 0.62 : 0.72, 0];
        var F = unit(meno(bers, pos)), R = unit(vett(F, [0, 1, 0])), U = vett(R, F);
        var tv = Math.max(0.36, 0.27 / asp);
        cam = { pos: pos, F: F, R: R, U: U, tv: tv, asp: asp };
        var st = stato(t);
        M = st.M; Pg = st.P;
        // i ventagli: ogni fascio (5 raggi sottili) si segue in tre istanti vicini e si fa la media: un ventaglio
        // che nasce o muore (il fascio passa su un'altra faccetta) sfuma in quasi un secondo
        var gruppi = {}, centri = [];
        for (var c = 0; c < CAMPIONI.length; c++) {
          var sc = c === 1 ? st : stato(t + CAMPIONI[c]);
          for (var f = 0; f < NF; f++) {
            var L = sc.F[f].L, u1v = unit(vett(L, [0, 0, 1])), u2v = vett(u1v, L);
            for (var k = 0; k < SOTTO.length; k++) {
              var Tk = piu(sc.F[f].T, piu(per(u1v, SOTTO[k][0] * B_TR), per(u2v, SOTTO[k][1] * B_TR)));
              var r = traccia(sc, L, Tk, FASCI[f].I / (SOTTO.length * CAMPIONI.length), gruppi, 'f' + f);
              if (c === 1 && k === 0) centri[f] = r;
            }
          }
        }
        riempiVentagli(gruppi);
        for (var b = 0; b < NF; b++) {
          var Lb = st.F[b].L, ing = centri[b] ? centri[b].p : st.F[b].T, col = FASCI[b].col;
          var src = meno(ing, per(Lb, LUNGO));
          uBs.set([src[0], src[1], src[2], 0.055 * FASCI[b].I], b * 4);
          uBd.set([Lb[0], Lb[1], Lb[2], R_FASCIO], b * 4);
          uBc.set([col[0], col[1], col[2], LUNGO], b * 4);
          uLs.set([-Lb[0], -Lb[1], -Lb[2], 4.5 * FASCI[b].I], b * 4);
          uLc.set(col, b * 3);
          var vis = centri[b] ? liscio(ps(centri[b].n, unit(meno(pos, ing))) / 0.25) : 0;
          uEn.set([ing[0], ing[1], ing[2], vis * 0.8], b * 4);
        }
      }

      // la camera e il diamante (uniform in comune fra le passate 1 e 2)
      function camDiamante(u, W, H) {
        var c = cam;
        gl.uniform3f(u.uRis, W, H, 2 * c.tv / H);
        gl.uniform3fv(u.uCam, c.pos);
        gl.uniform3fv(u.uCx, per(c.R, c.tv)); gl.uniform3fv(u.uCy, per(c.U, c.tv)); gl.uniform3fv(u.uCz, c.F);
        gl.uniformMatrix3fv(u.uGm, false, [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]);
        gl.uniform3fv(u.uGp, Pg);
      }
      // l'ombra di colore che respira sul fondale: due macchie morbide che cambiano piano colore, posto e forza
      function respiro(t, u) {
        var r1 = 0.55 + 0.45 * Math.sin(fase(t, 23)), r2 = 0.55 + 0.45 * Math.sin(fase(t, 31) + 2.0);
        var h1 = giroDi(t, 170), h2 = (h1 + 0.38 + 0.08 * Math.sin(fase(t, 97))) % 1;
        function tinta(x) { var k = x * 6; return [liscio(Math.abs(k - 3) - 1), liscio(2 - Math.abs(k - 2)), liscio(2 - Math.abs(k - 4))]; }
        var c1 = per(tinta(h1), 0.009 * r1), c2 = per(tinta(h2), 0.008 * r2);
        var a1 = -0.45 + 0.35 * Math.sin(fase(t, 61)), a2 = 0.5 + 0.35 * Math.sin(fase(t, 79) + 1.0);
        var d1 = unit([Math.sin(a1), 0.22 + 0.15 * Math.sin(fase(t, 43)), -Math.cos(a1)]), d2 = unit([Math.sin(a2), 0.12 + 0.15 * Math.sin(fase(t, 53) + 2), -Math.cos(a2)]);
        gl.uniform4f(u.uC1, c1[0], c1[1], c1[2], 0); gl.uniform4f(u.uC2, c2[0], c2[1], c2[2], 0);
        gl.uniform4f(u.uD1, d1[0], d1[1], d1[2], 7.0); gl.uniform4f(u.uD2, d2[0], d2[1], d2[2], 8.0);
      }
      function fasciUniform(u) {
        gl.uniform4fv(u.uBs, uBs); gl.uniform4fv(u.uBd, uBd); gl.uniform4fv(u.uBc, uBc);
        gl.uniform4fv(u.uFo, uFo); gl.uniform4fv(u.uFd, uFd); gl.uniform4fv(u.uFs, uFs);
      }
      function disegna(t) {
        aggiorna(t);
        var c = cam;
        gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
        // 1) il diamante nitido
        gl.bindFramebuffer(gl.FRAMEBUFFER, T1.fb);
        gl.viewport(0, 0, w, h);
        gl.useProgram(prog1);
        camDiamante(u1, w, h);
        gl.uniform1f(u1.uNr, qualita < 0.8 ? 2 : 3);
        gl.uniform4fv(u1.uLs, uLs); gl.uniform3fv(u1.uLc, uLc); gl.uniform4fv(u1.uEn, uEn);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(u1.uRum, 0);
        A.triangolo();
        // il pulviscolo, sommato sopra
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(progPolvere);
        gl.uniform3fv(uP.uCam, c.pos); gl.uniform3fv(uP.uGp, Pg);
        gl.uniform3fv(uP.uPx, per(c.R, 1 / (c.tv * c.asp))); gl.uniform3fv(uP.uPy, per(c.U, 1 / c.tv)); gl.uniform3fv(uP.uPz, c.F);
        fasciUniform(uP);
        gl.uniform4f(uP.uDr, giroDi(t, 900), giroDi(t, 600) * -2, giroDi(t, 1100), giroDi(t, 1200));
        gl.uniform3f(uP.uAlt, h, Math.sqrt(ps(meno(Pg, c.pos), meno(Pg, c.pos))), giroDi(t, 120));
        gl.bindBuffer(gl.ARRAY_BUFFER, bufPolvere); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.POINTS, 0, NPOL);
        gl.disable(gl.BLEND);
        // 2) la luce morbida, a meta' risoluzione
        gl.bindFramebuffer(gl.FRAMEBUFFER, T2.fb);
        gl.viewport(0, 0, T2.w, T2.h);
        gl.useProgram(prog2);
        camDiamante(u2, T2.w, T2.h);
        fasciUniform(u2);
        respiro(t, u2);
        gl.uniform4f(u2.uTm, giroDi(t, 400) * 3, giroDi(t, 700) * 2, giroDi(t, 500), giroDi(t, 300) * -2);
        gl.uniform2f(u2.uTl, giroDi(t, 9000), giroDi(t, 7000));
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(u2.uRum, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T1.tex); gl.uniform1i(u2.uA, 1);
        gl.uniform2f(u2.uPa, 1 / w, 1 / h);
        A.triangolo();
        // 3) sullo schermo
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        gl.useProgram(prog3);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T1.tex); gl.uniform1i(u3.uA, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T2.tex); gl.uniform1i(u3.uB, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(u3.uRum, 2);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform2f(u3.uPa, 1 / w, 1 / h);
        var ang = 22 * RAD, passo = 2.9 * h / 768;
        gl.uniform2f(u3.uS1, Math.cos(ang) * passo / T2.w, Math.sin(ang) * passo / T2.h);
        gl.uniform2f(u3.uS2, -Math.sin(ang) * passo / T2.w, Math.cos(ang) * passo / T2.h);
        // la zona del diamante (piu' i bracci delle stelline): fuori non si cercano scintille
        var q = meno(Pg, c.pos), z = ps(q, c.F);
        var sx = 0.5 + 0.5 * ps(q, c.R) / (z * c.tv * c.asp), sy = 0.5 + 0.5 * ps(q, c.U) / (z * c.tv);
        gl.uniform4f(u3.uZona, sx, sy, 0.55 / (z * c.tv * c.asp) + 7 * passo / T2.w, 0.55 / (z * c.tv) + 7 * passo / T2.h);
        gl.uniform1f(u3.uBag, 1.0);
        A.triangolo();
      }

      return {
        ridimensiona: function (W, H) { w = W; h = H; rifaiBersagli(); },
        disegna: function (t) { disegna(t); },
        distruggi: function () { liberaBersagli(); A.libera(); }
      };
    }
  });
})();

/* Wach0ss Home - SALVASCHERMO, scena "sciame" (Sciame del tempo), 01/12/2026
   Uno stormo di circa 50.000 particelle di luce vola nello spazio nero come gli storni al tramonto: veli sottili e
   vortici che si piegano, si stringono e si allargano, con una scia che mostra il volo. Ogni 30 secondi lo stormo si
   raccoglie in un gorgo e scrive l'ora di casa in grandi cifre 3D "gonfie" fatte di luce (in verticale: ore sopra,
   minuti sotto), con pochi uccelli che girano attorno su un anello; dopo 6 secondi un'onda d'urto parte dal centro,
   le cifre si avvolgono in una galassia a spirale e tornano nello stormo.
   La posizione di ogni particella e' calcolata tutta nel vertex shader (funzione del tempo): niente simulazione.
   Tre passate: particelle (somma di luce) -> bagliore a 1/6 -> composizione (tono, foschia, onda d'urto). */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  // il ciclo (secondi): stormo libero, raccolta a spirale, l'ora resta, esplosione e ritorno nello stormo
  var PERIODO = 30, T_RACCOLTA = 20, DUR_RACCOLTA = 2.5, DUR_TENUTA = 6, DUR_RITORNO = 5;
  var T_ESPLODE = T_RACCOLTA + DUR_RACCOLTA + DUR_TENUTA;      // 28,5
  var ANTICIPO = 9;          // al t=0 siamo gia' a 9 s nel ciclo: la prima ora arriva dopo 11 s
  var ORIGINE = 240;         // il tempo della scena parte da qui (multiplo del ciclo): si apre su una forma elegante
  var V_ONDA = 2.6;          // velocita' dell'onda d'urto (unita' al secondo), uguale nello shader
  var K = 2.0;               // la luce si somma a 1/K nella tela intermedia (8 bit): margine prima del tono
  var SPESS = 0.18;          // spessore delle cifre ai bordi (in altezze di cifra); le facce poi si gonfiano
  var DIST_CIFRE = 3.4;      // distanza delle cifre dalla camera
  var RID = 6;               // il bagliore si calcola a 1/RID della risoluzione
  var FAMIGLIA = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Arial, sans-serif';

  function mod(a, b) { return a - b * Math.floor(a / b); }
  function limita(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function croce(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dir(az, el) { var c = Math.cos(el); return [Math.cos(az) * c, Math.sin(el), Math.sin(az) * c]; }
  // matrici 3x3 per colonne (come le vuole WebGL)
  function per(a, b) {
    var r = [];
    for (var c = 0; c < 3; c++) for (var i = 0; i < 3; i++) r[c * 3 + i] = a[i] * b[c * 3] + a[3 + i] * b[c * 3 + 1] + a[6 + i] * b[c * 3 + 2];
    return r;
  }
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; }
  function rotZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; }
  function casoN(n) { var x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453; return x - Math.floor(x); }

  // ------------------------------------------------------------------ shader delle particelle
  var VS = [
    'precision highp float;',
    'attribute vec4 p;',       // semi: x posto lungo l'anello (ordinato), y traverso, z velo/spessore, w carattere
    'attribute vec4 b;',       // bersaglio nelle cifre: x, y, z (in altezze di cifra), w tipo (0 davanti, 1 dietro, 2 bordo, 3 volume)
    'uniform mat3 uRM;',       // stormo -> vista
    'uniform vec3 uT;',
    'uniform vec4 uProi;',     // x, y: scala del clip; z: focale in px; w: punto massimo in px
    'uniform vec4 uFuoco;',    // x: distanza di fuoco; y: apertura; z: grandezza delle particelle; w: esposizione
    'uniform vec4 uFlusso;',   // x: fase del flusso (0..4pi); y: rollio; z: fase del luccichio (0..2pi, 60 s); w: larghezza del velo
    'uniform vec4 uF1;',       // allungamento, suo angolo, sella, suo angolo
    'uniform vec4 uF2;',       // ondulazione, suo angolo, forza del rollio, suo posto
    'uniform vec4 uF3;',       // posto della strozzatura, distacco dei veli, sua fase, deriva del colore
    'uniform vec4 uF4;',       // scala, onde di densita' (forza, fase), raggio dell'anello
    'uniform vec3 uK1;', 'uniform vec3 uK2;', 'uniform vec3 uK3;',     // onde che piegano lo spazio: vettori d'onda
    'uniform vec3 uA1;', 'uniform vec3 uA2;', 'uniform vec3 uA3;',     // ... e spostamenti
    'uniform vec3 uFasi;',
    'uniform vec4 uTors;',     // asse e forza della torsione
    'uniform vec4 uV1;', 'uniform vec4 uV1a;',   // vortice 1: centro e raggio, asse e forza
    'uniform vec4 uV2;', 'uniform vec4 uV2a;',   // vortice 2
    'uniform vec4 uCiclo;',    // x: raccolta 0..1; y: secondi dall'esplosione (<0 prima); z: cifre attive; w: luce delle cifre
    'uniform vec4 uCicloP;',   // raccolta ed esplosione un attimo prima (per la scia)
    'uniform vec4 uCifre;',    // centro delle cifre (vista) e scala
    'uniform vec4 uRotC;',     // coseno/seno di imbardata e beccheggio delle cifre
    'uniform vec4 uScia;',     // x: passo del flusso per la scia; y: scia massima (px); z: lucentezza dei veli
    'uniform vec3 uLuce;',     // da dove arriva la luce calda (vista)
    'uniform vec3 uAnello;',   // l'anello che gira attorno alle cifre: semiasse, altezza, profondita' (in altezze di cifra)
    'varying vec3 vCol;',
    'varying vec4 vForma;',    // xy: mezza scia (coordinate dello sprite), z: raggio del nucleo, w: sfocatura
    'const float PI2 = 6.2831853;',
    'const float PI = 3.1415927;',
    'vec3 ruota(vec3 v, vec3 a, float ang) {',
    '  float c = cos(ang); float s = sin(ang);',
    '  return v * c + cross(a, v) * s + a * (dot(a, v) * (1.0 - c));',
    '}',
    // vortice: i punti vicini all'asse girano di piu' (il velo si arrotola su se stesso)
    'vec3 vortice(vec3 q, vec4 c, vec4 a) {',
    '  vec3 d = q - c.xyz; vec3 r = d - a.xyz * dot(d, a.xyz);',
    '  return c.xyz + ruota(d, a.xyz, a.w * exp(-dot(r, r) / (c.w * c.w)));',
    '}',
    // ciano elettrico -> viola -> oro rosa (e di nuovo ciano)
    'vec3 tavolozza(float h) {',
    '  h = fract(h) * 3.0;',
    '  vec3 c1 = vec3(0.10, 0.78, 1.00); vec3 c2 = vec3(0.50, 0.20, 1.00); vec3 c3 = vec3(1.00, 0.56, 0.44);',
    '  if (h < 1.0) return mix(c1, c2, smoothstep(0.0, 1.0, h));',
    '  if (h < 2.0) return mix(c2, c3, smoothstep(1.0, 2.0, h));',
    '  return mix(c3, c1, smoothstep(2.0, 3.0, h));',
    '}',
    // lo stormo: un nastro largo e chiuso (con mezzo giro, come Moebius) fatto di cinque veli, che scorre su se stesso;
    // onde di densita' lo percorrono (le particelle si addensano e si diradano come gli storni). Esce in coordinate di vista.
    'vec3 nastro(float th0, float v, float strato, float w) {',
    '  float th = th0 + uF4.y * sin(3.0 * th0 - uF4.z);',
    '  float R = uF4.w * (1.0 + uF1.x * cos(2.0 * th + uF1.y));',
    '  float ct = cos(th); float st = sin(th);',
    '  vec3 q = vec3(ct * R, uF1.z * sin(2.0 * th + uF1.w) + uF2.x * sin(3.0 * th + uF2.y), st * R);',
    '  float psi = uFlusso.y + 0.5 * th + uF2.z * sin(th - uF2.w);',
    '  float cp = cos(psi); float sp = sin(psi);',
    '  float W = uFlusso.w * (0.3 + 0.7 * (0.5 + 0.5 * cos(th - uF3.x)));',
    '  float gap = uF3.y * (0.25 + 0.75 * (0.5 + 0.5 * sin(2.0 * th + uF3.z)));',
    '  q += vec3(cp * ct, sp, cp * st) * (v * W) + vec3(-sp * ct, cp, -sp * st) * (strato * gap + w);',
    // vortici che arrotolano i veli, onde lente che piegano lo spazio, una torsione d'insieme
    '  q = vortice(q, uV1, uV1a);',
    '  q = vortice(q, uV2, uV2a);',
    '  q += uA1 * sin(dot(q, uK1) + uFasi.x);',
    '  q += uA2 * sin(dot(q, uK2) + uFasi.y);',
    '  q += uA3 * sin(dot(q, uK3) + uFasi.z);',
    '  q = ruota(q, uTors.xyz, uTors.w * dot(q, uTors.xyz)) * uF4.x;',
    '  return uRM * q + uT;',
    '}',
    // raccolta: a spirale attorno al centro delle cifre (raggio e angolo separati: un gorgo, non un mucchio)
    'vec3 spirale(vec3 a0, float f0, vec3 a1, float df, float g) {',
    '  float e = g * g * g * (g * (g * 6.0 - 15.0) + 10.0);',
    '  float fi = f0 + df * (1.0 - (1.0 - g) * (1.0 - g));',
    '  float rr = mix(length(a0.xy), length(a1.xy), e) * (1.0 - 0.25 * sin(PI * e));',
    '  return vec3(cos(fi) * rr, sin(fi) * rr, mix(a0.z, a1.z, e));',
    '}',
    // esplosione: l'onda parte dal centro; quando raggiunge una particella la spinge fuori (veloce, poi frena) e la fa
    // girare, le interne piu' svelte delle esterne: le cifre si avvolgono in una galassia a spirale, poi rientrano nello stormo
    'vec3 esplosione(vec3 F, vec3 C, vec3 a1, float r1, float f1, float s, out float pesoC, out float lampo) {',
    '  float si = s - r1 / 2.6;',
    '  pesoC = 1.0; lampo = 0.0;',
    '  if (si <= 0.0) return C + a1;',
    '  float al = 1.0 - exp(-si * 3.0);',
    '  float rE = r1 + (0.32 + 0.38 * p.y) * al;',
    '  float fE = f1 + 0.25 * al + (1.0 - exp(-si * 0.8)) * 3.2 / (0.45 + rE);',
    '  vec3 E = C + vec3(cos(fE) * rE, sin(fE) * rE, a1.z + (p.w - 0.5) * 0.4 * al);',
    '  float r = smoothstep(0.8 + 0.4 * p.z, 3.2 + 0.8 * p.w, si);',
    '  pesoC = 1.0 - r;',
    '  lampo = exp(-si * 4.0) * (1.0 - 0.5 * clamp(r1 * 0.5, 0.0, 1.0));',
    '  return mix(E, F, r) + cross(F - E, vec3(0.0, 0.0, 1.0)) * (sin(PI * r) * 0.3);',
    '}',
    'void main() {',
    '  vec3 P; vec3 Pp; vec3 col; float lum; float pesoC = 0.0; float lampo = 0.0;',
    '  float kk = floor(16.0 + 28.0 * fract(p.w * 7.31 + p.y * 3.1));',
    '  float fase = PI2 * fract(p.z * 5.3 + p.x * 11.0);',
    '  if (p.w < 0.025) {',
    // polvere lontana: un guscio largo attorno a tutto, da' profondita' quando la camera gira
    '    float ph = PI2 * p.x; float ct = p.y * 2.0 - 1.0; float st = sqrt(max(0.0, 1.0 - ct * ct));',
    '    P = uRM * (vec3(cos(ph) * st, ct * 0.7, sin(ph) * st) * (5.5 + 7.0 * p.z)) + uT;',
    '    Pp = P;',
    '    col = mix(vec3(0.32, 0.40, 1.0), vec3(0.80, 0.55, 1.0), fract(p.z * 7.0));',
    '    lum = 1.0 + 1.6 * fract(p.y * 13.0) * fract(p.y * 13.0);',
    '  } else {',
    '    float v = p.y * 2.0 - 1.0;',
    '    float s5 = p.z * 5.0; float strato = floor(s5) - 2.0;',
    '    float sparso = p.w > 0.95 ? 0.5 : 0.0;',
    '    float w = (fract(s5) - 0.5) * (0.022 + sparso);',
    '    float th0 = PI2 * p.x + uFlusso.x;',
    '    vec3 F = nastro(th0, v, strato, w);',
    '    vec3 Fp = nastro(th0 - uScia.x, v, strato, w);',     // un attimo prima, lungo il flusso (la scia)
    '    vec3 Fv = nastro(th0, v + 0.04, strato, w);',        // di fianco: con la scia da' la normale del velo
    '    vec3 nrm = normalize(cross(F - Fp, Fv - F) + vec3(0.0, 0.0, 1e-7));',
    '    vec3 vista = normalize(-F);',
    '    float fr = abs(dot(nrm, vista));',                    // 1 il velo e' di fronte, 0 e' di taglio
    '    float luc = pow(abs(dot(nrm, normalize(uLuce + vista))), 10.0);',
    '    float bordo = 1.0 - v * v;',
    // iridescenza: di taglio il colore scivola verso il successivo; dove il velo prende la luce, un riflesso caldo
    '    col = tavolozza(p.x + uF3.w + 0.05 * v + 0.025 * strato + 0.14 * (1.0 - fr));',
    '    col = mix(col, vec3(1.0, 0.78, 0.62), luc * 0.45 * uScia.z);',
    '    lum = (0.4 + 0.6 * bordo) * (sparso > 0.0 ? 0.55 : 1.0) * (0.8 + 0.2 * fr + 1.3 * luc * uScia.z);',
    '    P = F; Pp = Fp;',
    '    if (uCiclo.z > 0.5) {',
    // il bersaglio nella cifra (per i pochi uccelli sparsi: un posto sull'anello che gira attorno all'ora),
    // girato appena (imbardata e beccheggio) e con un leggero tremolio
    '      vec3 Dl = b.xyz;',
    '      if (sparso > 0.0) {',
    '        float an = PI2 * p.x + 2.0 * uFlusso.z;',
    '        Dl = vec3(uAnello.x * cos(an), -uAnello.y * sin(an), uAnello.z * sin(an)) + (p.yzw - 0.5) * 0.12;',
    '      }',
    '      Dl *= uCifre.w;',
    '      Dl = vec3(Dl.x * uRotC.x + Dl.z * uRotC.y, Dl.y, Dl.z * uRotC.x - Dl.x * uRotC.y);',
    '      Dl = vec3(Dl.x, Dl.y * uRotC.z - Dl.z * uRotC.w, Dl.y * uRotC.w + Dl.z * uRotC.z);',
    '      Dl += uCifre.w * 0.006 * sin(vec3(kk, kk + 3.0, kk + 7.0) * uFlusso.z + vec3(fase, fase * 1.7, fase * 2.3));',
    '      vec3 C = uCifre.xyz;',
    '      float r1 = length(Dl.xy); float f1 = atan(Dl.y, Dl.x + 1e-5);',
    '      if (uCiclo.y < 0.0) {',
    '        float rit = 0.26 * clamp(length(b.xy) / 2.0, 0.0, 1.0) + 0.16 * p.w;',
    '        float g = clamp(uCiclo.x * 1.42 - rit, 0.0, 1.0);',
    '        float gp = clamp(uCicloP.x * 1.42 - rit, 0.0, 1.0);',
    '        vec3 a0 = F - C; vec3 a0p = Fp - C;',
    '        float f0 = atan(a0.y, a0.x + 1e-5);',
    '        float f0p = f0 + mod(atan(a0p.y, a0p.x + 1e-5) - f0 + PI, PI2) - PI;',
    // quanti giri: almeno un quarto, sempre nello stesso verso; lo stesso numero per i due istanti (niente salti nella scia)
    '        float df = f1 - f0 - PI2 * floor((f1 - f0 - 1.5707963) / PI2);',
    '        P = C + spirale(a0, f0, Dl, df, g);',
    '        Pp = C + spirale(a0p, f0p, Dl, df + f0 - f0p, gp);',
    '        pesoC = g * g * g * (g * (g * 6.0 - 15.0) + 10.0);',
    '      } else {',
    '        float pc; float la;',
    '        P = esplosione(F, C, Dl, r1, f1, uCiclo.y, pesoC, lampo);',
    '        Pp = esplosione(Fp, C, Dl, r1, f1, uCicloP.y, pc, la);',
    '        col = mix(col, vec3(1.0, 0.86, 0.72), lampo * 0.2);',
    '      }',
    // nelle cifre: bordi accesi, facce piu' tenui (si leggono meglio), luccichio di faccette che girano
    '      float tipo = floor(b.w); float lc = fract(b.w) / 0.95;',
    '      float fk = tipo < 0.5 ? 0.22 + 0.85 * lc : (tipo < 1.5 ? 0.18 : (tipo < 2.5 ? 0.35 + 0.8 * lc : 0.25));',
    '      if (sparso > 0.0) fk = 0.9;',
    '      vec3 nf = normalize(p.yzw - 0.5 + vec3(0.0, 0.0, 0.35));',
    '      nf = vec3(nf.x * uRotC.x + nf.z * uRotC.y, nf.y, nf.z * uRotC.x - nf.x * uRotC.y);',
    '      float sp = pow(max(dot(nf, vec3(-0.30, 0.40, 0.866)), 0.0), 60.0);',
    '      col = mix(col, col * 0.8 + 0.2, pesoC * 0.25);',
    '      float pas = sparso > 0.0 ? 9.0 : b.x + 0.35 * b.y - uScia.w;',
    '      lum = mix(lum, fk * uCiclo.w * (1.0 + 3.0 * sp + 0.9 * exp(-pas * pas * 9.0)), pesoC);',
    '    }',
    '  }',
    '  float sc = pow(0.5 + 0.5 * sin(kk * uFlusso.z + fase), 24.0);',
    '  lum *= 1.0 + 1.4 * sc + 0.6 * lampo;',
    // proiezione, grandezza, sfocatura (le vicine grandi e morbide, le lontane piccole e nitide) e scia del movimento
    '  float z = -P.z;',
    '  if (z < 0.3) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 1.0; vCol = vec3(0.0); vForma = vec4(0.0, 0.0, 1.0, 0.0); return; }',
    '  vec2 s1 = P.xy / z;',
    '  vec2 dpx = (s1 - Pp.xy / max(-Pp.z, 0.3)) * uProi.z;',
    '  float L = length(dpx);',
    '  float Lc = min(L, uScia.y);',
    '  dpx *= Lc / max(L, 0.001);',
    '  vec2 m = s1 - 0.5 * dpx / uProi.z;',
    '  gl_Position = vec4(m * uProi.xy, 0.0, 1.0);',
    '  float d0 = max(uFuoco.z * uProi.z / z, 2.6);',
    '  float inv = 1.0 / z - 1.0 / uFuoco.x;',
    '  float coc = uFuoco.y * uProi.z * (inv > 0.0 ? inv : -0.25 * inv);',     // davanti al fuoco sfoca, dietro quasi niente
    '  float d = min(d0 + coc, uProi.w);',
    '  float S = min(d + Lc, uProi.w);',
    '  lum *= (d0 * d0) / (d * d) * d / (d + Lc) * clamp(pow(3.4 / z, 1.3), 0.3, 2.0);',
    '  col = mix(col, vec3(0.30, 0.26, 0.85), clamp((z - 4.2) / 7.0, 0.0, 0.55));',     // lontano: si perde nella foschia indaco
    '  vCol = col * lum * uFuoco.w;',
    '  vForma = vec4(dpx.x / S, -dpx.y / S, d / S, clamp(coc / (d0 + coc), 0.0, 1.0));',
    '  gl_PointSize = S;',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'varying vec3 vCol;',
    'varying vec4 vForma;',
    'void main() {',
    '  vec2 q = gl_PointCoord * 2.0 - 1.0;',
    // distanza dalla scia (un segmento), piu' luminosa in testa che in coda
    '  vec2 a = vForma.xy;',
    '  float h = clamp(dot(q, a) / max(dot(a, a), 0.0001), -1.0, 1.0);',
    '  vec2 dq = (q - a * h) / vForma.z;',
    '  float r2 = dot(dq, dq);',
    '  float nitido = exp(-r2 * 7.0) + 0.05 * max(1.0 - r2, 0.0);',                // nucleo e alone
    '  float disco = clamp((1.0 - r2) * 5.0, 0.0, 1.0) * (0.5 + 0.5 * r2 * r2);',  // sfocata: disco col bordo un filo piu' chiaro
    '  float f = mix(nitido, disco * 0.45, vForma.w) * step(r2, 1.0) * (0.45 + 0.55 * (h * 0.5 + 0.5));',
    '  gl_FragColor = vec4(vCol * f, 1.0);',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------ bagliore: la luce ridotta a 1/6 (media esatta di 6x6)
  var FS_B = [
    'precision mediump float;',
    'uniform sampler2D tA;',
    'uniform vec2 uPA;',
    'uniform vec2 uScalaB;',   // da pixel del bagliore a coordinate della luce
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy * uScalaB;',
    '  vec3 c = vec3(0.0);',
    '  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)',
    '    c += texture2D(tA, uv + uPA * vec2(float(i) * 2.0, float(j) * 2.0)).rgb;',
    '  gl_FragColor = vec4(c / 9.0, 1.0);',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------ composizione: onda d'urto, bagliore, foschia, tono
  var FS_C = [
    'precision highp float;',
    'uniform sampler2D tA;',
    'uniform sampler2D tB;',
    'uniform sampler2D tR;',
    'uniform vec2 uRis;',
    'uniform vec2 uPB;',
    'uniform vec4 uOnda;',     // centro (px), raggio (px), forza
    'uniform vec4 uNeb;',      // deriva della foschia, forza, forza del bagliore
    'uniform float uK;',
    'void main() {',
    '  vec2 px = gl_FragCoord.xy;',
    '  vec2 uv = px / uRis;',
    '  vec2 dc = px - uOnda.xy; float dd = length(dc);',
    '  float x = (dd - uOnda.z) / (10.0 + 0.06 * uOnda.z);',
    '  float anello = exp(-x * x) * uOnda.w;',
    '  vec2 uvA = (px - dc / max(dd, 1.0) * anello * 0.012 * uRis.y) / uRis;',
    '  vec3 a = texture2D(tA, uvA).rgb;',
    // bagliore: tenda 3x3 sulla tela ridotta
    '  vec3 g = texture2D(tB, uvA).rgb * 4.0;',
    '  g += (texture2D(tB, uvA + vec2(uPB.x, 0.0)).rgb + texture2D(tB, uvA - vec2(uPB.x, 0.0)).rgb',
    '      + texture2D(tB, uvA + vec2(0.0, uPB.y)).rgb + texture2D(tB, uvA - vec2(0.0, uPB.y)).rgb) * 2.0;',
    '  g += texture2D(tB, uvA + uPB).rgb + texture2D(tB, uvA - uPB).rgb',
    '     + texture2D(tB, uvA + vec2(uPB.x, -uPB.y)).rgb + texture2D(tB, uvA + vec2(-uPB.x, uPB.y)).rgb;',
    '  g /= 16.0;',
    '  vec3 col = (a + g * uNeb.w) * uK;',
    // foschia indaco: due ottave di rumore che derivano piano, accese un poco dalla luce vicina
    '  vec2 nq = px / uRis.y;',
    '  float n = texture2D(tR, nq * 0.025 + uNeb.xy).r * 0.65 + texture2D(tR, nq * 0.06 - uNeb.yx * 1.3).g * 0.35;',
    '  vec3 neb = vec3(0.026, 0.018, 0.070) * (0.35 + 1.1 * n * n) * uNeb.z * (1.0 - 0.6 * length(uv - vec2(0.5, 0.55)));',
    '  col += neb * (1.0 + 6.0 * dot(g, vec3(0.3, 0.4, 0.3)) * uK);',
    '  col += vec3(0.10, 0.20, 0.45) * anello * 0.16;',
    // tono: lineare fino a 0,7 poi una spalla morbida sul canale piu' forte (il colore resta, niente bianco bruciato)
    '  float m = max(max(col.r, col.g), col.b);',
    '  float mm = m < 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));',
    '  col *= mm / max(m, 0.0001);',
    '  vec2 vq = uv - 0.5;',
    '  col *= 1.0 - 0.7 * dot(vq, vq);',
    '  col += (texture2D(tR, px / 256.0).b - 0.5) / 255.0;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var VS_P = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

  window.whSalvaschermo.scena({
    id: 'sciame',
    three: false,
    nitidezza: 'alta',
    crea: function (ctx) {
      var gl = ctx.gl, A = ctx.aiuti, casa = ctx.casa;
      var qualita = limita(ctx.qualita || 1, 0.5, 1);
      var N = Math.round(50000 * qualita);
      var w = ctx.larghezza, h = ctx.altezza;

      var progP = A.programma(VS, FS), uP = A.uniformi(progP), locB = gl.getAttribLocation(progP, 'b');
      var progB = A.programma(VS_P, FS_B), uB = A.uniformi(progB);
      var progC = A.programma(VS_P, FS_C), uC = A.uniformi(progC);
      var rum = A.rumore(11);
      var rangoPunti = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64];

      // semi delle particelle: il primo e' ordinato (posto lungo l'anello), cosi' le cifre si riempiono da sinistra
      var rnd = ctx.casuale(20261201);
      var semi = new Float32Array(N * 4);
      for (var i = 0; i < N; i++) {
        semi[i * 4] = (i + rnd()) / N; semi[i * 4 + 1] = rnd(); semi[i * 4 + 2] = rnd(); semi[i * 4 + 3] = rnd();
      }
      var bufSemi = A.buffer(semi);
      var bers = new Float32Array(N * 4);
      var bufBers = A.buffer(bers);
      var scatola = { w: 3, h: 1 };          // misure delle cifre (in altezze di cifra)
      var matRM = new Float32Array(9);
      var caricato = null, verticaleCaricato = null, tPrec = null;

      // spazi di lavoro per le cifre, preparati una volta sola (niente spazzatura da raccogliere a ogni minuto)
      var CAP = 760 * 240;
      var cMk = new Uint8Array(CAP), cD = new Float32Array(CAP);
      var cX = new Float32Array(CAP), cY = new Float32Array(CAP), cDs = new Float32Array(CAP);
      var cGx = new Float32Array(CAP), cGy = new Float32Array(CAP), cBi = new Int32Array(CAP);

      // distanza dal bordo (in pixel) di ogni punto dentro le cifre: due passate "a scacchiera" (chamfer)
      function distanza(M, D, W, H) {
        var x, y, k, v;
        for (k = 0; k < W * H; k++) D[k] = M[k] ? 1e6 : 0;
        for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) {
          k = y * W + x; if (!M[k]) continue;
          v = D[k];
          if (D[k - 1] + 1 < v) v = D[k - 1] + 1;
          if (D[k - W] + 1 < v) v = D[k - W] + 1;
          if (D[k - W - 1] + 1.4142 < v) v = D[k - W - 1] + 1.4142;
          if (D[k - W + 1] + 1.4142 < v) v = D[k - W + 1] + 1.4142;
          D[k] = v;
        }
        for (y = H - 2; y > 0; y--) for (x = W - 2; x > 0; x--) {
          k = y * W + x; if (!M[k]) continue;
          v = D[k];
          if (D[k + 1] + 1 < v) v = D[k + 1] + 1;
          if (D[k + W] + 1 < v) v = D[k + W] + 1;
          if (D[k + W + 1] + 1.4142 < v) v = D[k + W + 1] + 1.4142;
          if (D[k + W - 1] + 1.4142 < v) v = D[k + W - 1] + 1.4142;
          D[k] = v;
        }
      }

      // l'ora in pixel: punti dentro le cifre (con la distanza dal bordo e la sua direzione) e punti sul bordo,
      // presi colonna per colonna (cosi' le liste vanno da sinistra a destra). Le cifre diventano "gonfie":
      // la faccia davanti si alza verso il centro del tratto, e ogni punto sa quanto guarda verso la luce.
      // Il lavoro e' diviso in passi: quando cambia il minuto si fa un passo per fotogramma (niente scatti nel volo);
      // al primo disegno, dopo un salto nel tempo o se cambia l'orientamento si fa tutto subito.
      var LUCE_C = norm([-0.45, 0.55, 0.70]);
      var lavoro = null;
      function iniziaCifre(testo, verticale) {
        var parti = String(testo || '00:00').split(':');
        lavoro = { testo: testo, verticale: verticale, righe: verticale ? [parti[0] || '00', parti[1] || '00'] : [parti.join(':')],
          TW: verticale ? 380 : 760, TH: 240, PX: 190, passo: 0, r: 0, i: 0,
          n: 0, nb: 0, y0: 1e9, y1: -1e9, x0: 1e9, x1: -1e9, alt: 0, dmax: 1, rr: ctx.casuale(4242) };
      }
      // un passo del lavoro; true quando le cifre nuove sono pronte (e gia' nella scheda grafica)
      function passoCifre() {
        var L = lavoro, TW = L.TW, TH = L.TH, k, x, y;
        if (L.passo === 0) {                                  // la riga in pixel e la distanza dal bordo
          var tela = ctx.tavolettaTesto(L.righe[L.r], TW, TH, { px: L.PX, peso: 700, famiglia: FAMIGLIA });
          var dati = tela.getContext('2d').getImageData(0, 0, TW, TH).data;
          for (k = 0; k < TW * TH; k++) cMk[k] = dati[k * 4] >= 128 ? 1 : 0;
          distanza(cMk, cD, TW, TH);
          L.passo = 1;
          return false;
        }
        if (L.passo === 1) {                                  // i punti della riga, colonna per colonna
          var dy = L.r * L.PX * 0.95, ya = 1e9, yb = -1e9, n = L.n, nb = L.nb;
          for (x = 1; x < TW - 1; x++) {
            for (y = 1; y < TH - 1; y++) {
              k = y * TW + x;
              if (!cMk[k] || n >= CAP) continue;
              var ax = cD[k + 1] - cD[k - 1], ay = cD[k + TW] - cD[k - TW], al = Math.sqrt(ax * ax + ay * ay) || 1;
              if (!cMk[k - 1] || !cMk[k + 1] || !cMk[k - TW] || !cMk[k + TW]) cBi[nb++] = n;
              cX[n] = x; cY[n] = y + dy; cDs[n] = cD[k]; cGx[n] = ax / al; cGy[n] = -ay / al;   // cGy: in su
              n++;
              if (cD[k] > L.dmax) L.dmax = cD[k];
              if (y < ya) ya = y; if (y > yb) yb = y;
              if (x < L.x0) L.x0 = x; if (x > L.x1) L.x1 = x;
            }
          }
          if (ya <= yb) { L.alt = Math.max(L.alt, yb - ya + 1); L.y0 = Math.min(L.y0, ya + dy); L.y1 = Math.max(L.y1, yb + dy); }
          L.n = n; L.nb = nb; L.r++;
          L.passo = L.r < L.righe.length ? 0 : 2;
          if (L.passo === 2) {
            if (!L.n) { cX[0] = cY[0] = 0; cDs[0] = 1; cGx[0] = 0; cGy[0] = 1; L.n = 1; L.x0 = L.x1 = L.y0 = L.y1 = 0; L.alt = 1; }
            if (!L.nb) { cBi[0] = 0; L.nb = 1; }
          }
          return false;
        }
        // i bersagli delle particelle, a blocchi
        var cx = (L.x0 + L.x1) / 2, cy = (L.y0 + L.y1) / 2, alt = L.alt, dmax = L.dmax;
        var BOMBA = 0.07, dmaxU = dmax / alt, L0 = LUCE_C[0], L1 = LUCE_C[1], L2 = LUCE_C[2], rr = L.rr;
        var fine = Math.min(N, L.i + 13000);
        for (var i = L.i; i < fine; i++) {
          // 0 faccia davanti, 1 faccia dietro, 2 pareti (sul bordo), 3 dentro il volume
          var u = rr(), tipo = u < 0.44 ? 2 : (u < 0.80 ? 0 : (u < 0.90 ? 1 : 3));
          var j = Math.floor(limita(semi[i * 4] + (rr() - 0.5) * 0.02, 0, 0.99999) * (tipo === 2 ? L.nb : L.n));
          if (tipo === 2) j = cBi[j];
          var dn = Math.min(cDs[j] / dmax, 1), prof = Math.sqrt(Math.max(0, 1 - (1 - dn) * (1 - dn)));
          var z, luce;
          if (tipo === 2) {
            z = (rr() - 0.5) * SPESS;
            luce = -cGx[j] * L0 - cGy[j] * L1;                            // la parete guarda fuori dal tratto
          } else {
            var pend = BOMBA * (1 - dn) / Math.max(prof, 0.12) / dmaxU;   // pendenza della faccia gonfia
            var nx = -pend * cGx[j], ny = -pend * cGy[j], nl = Math.sqrt(nx * nx + ny * ny + 1);
            z = SPESS * 0.5 + BOMBA * prof;
            if (tipo === 3) z *= (rr() * 2 - 1);
            if (tipo === 1) { z = -z; luce = (nx * L0 + ny * L1 - L2) / nl; }
            else luce = (nx * L0 + ny * L1 + L2) / nl;
          }
          bers[i * 4] = (cX[j] + rr() - 0.5 - cx) / alt;
          bers[i * 4 + 1] = -(cY[j] + rr() - 0.5 - cy) / alt;
          bers[i * 4 + 2] = z;
          bers[i * 4 + 3] = tipo + 0.95 * limita(luce, 0, 1);             // il tipo e quanta luce prende, in un numero solo
        }
        L.i = fine;
        if (L.i < N) return false;
        gl.bindBuffer(gl.ARRAY_BUFFER, bufBers);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, bers);
        scatola = { w: (L.x1 - L.x0 + 1) / alt, h: (L.y1 - L.y0 + 1) / alt };
        caricato = L.testo; verticaleCaricato = L.verticale;
        lavoro = null;
        return true;
      }
      function caricaCifre(testo, verticale) { iniziaCifre(testo, verticale); while (!passoCifre()) { /* tutto subito */ } }

      // tele intermedie: la luce delle particelle (piena) e il bagliore (1/RID)
      var TA = null, TB = null;
      function nuovaTela(tw, th) {
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { t: t, f: f, w: tw, h: th };
      }
      function liberaTela(x) { if (x) { gl.deleteFramebuffer(x.f); gl.deleteTexture(x.t); } }
      function tele() {
        liberaTela(TA); liberaTela(TB);
        TA = nuovaTela(w, h);
        TB = nuovaTela(Math.max(1, Math.ceil(w / RID)), Math.max(1, Math.ceil(h / RID)));
      }
      tele();

      // a che punto del ciclo siamo
      function ciclo(t) {
        var c = mod(t + ANTICIPO, PERIODO), r = { c: c, attivo: 0, G: 0, s: -1, tenuta: 0 };
        if (c >= T_RACCOLTA && c < T_ESPLODE) { r.attivo = 1; r.G = limita((c - T_RACCOLTA) / DUR_RACCOLTA, 0, 1); }
        else if (c >= T_ESPLODE) { r.attivo = 1; r.G = 1; r.s = c - T_ESPLODE; }
        else if (c < DUR_RITORNO - (PERIODO - T_ESPLODE)) { r.attivo = 1; r.G = 1; r.s = c + PERIODO - T_ESPLODE; }
        r.tenuta = (c >= T_RACCOLTA ? c : c + PERIODO) - (T_RACCOLTA + DUR_RACCOLTA);   // secondi dall'inizio della tenuta
        return r;
      }

      // parametri della forma dello stormo al tempo t (gli stessi per lo shader e per la camera):
      // tante frequenze lente che non tornano mai uguali
      function formaDi(t) {
        var S = Math.sin;
        var k1 = dir(t * 0.023 + 0.5, 0.4 * S(t * 0.017)), k2 = dir(-t * 0.019 + 2.1, 0.5 * S(t * 0.021 + 1.0)), k3 = dir(t * 0.031 + 4.0, 0.6 * S(t * 0.015 + 2.0));
        var a1 = norm(croce(k1, dir(t * 0.011, 1.0))), a2 = norm(croce(k2, dir(-t * 0.013 + 1, 0.3))), a3 = norm(croce(k3, [0, 1, 0]));
        var m1 = 0.34 + 0.12 * S(t * 0.05), m2 = 0.18 + 0.07 * S(t * 0.043 + 1), m3 = 0.09 + 0.04 * S(t * 0.061 + 2);
        var asse = dir(t * 0.019 + 2.0, 0.5 * S(t * 0.023 + 1));
        var v1a = dir(t * 0.027 + 1, 0.8 * S(t * 0.019)), v2a = dir(-t * 0.024 + 3, 0.7 * S(t * 0.033 + 2));
        return {
          flusso: [mod(t * TAU / 40, 2 * TAU), mod(t * 0.11, TAU), TAU * mod(t, 60) / 60, 0.62 + 0.22 * S(t * 0.052 + 5)],
          F1: [0.22 + 0.14 * S(t * 0.061 + 0.3), mod(t * 0.043, TAU), 0.30 + 0.22 * S(t * 0.047 + 2.1), mod(0.7 - t * 0.039, TAU)],
          F2: [0.14 + 0.10 * S(t * 0.083 + 4), mod(t * 0.057, TAU), 1.4 + 1.0 * S(t * 0.029 + 1.3), mod(t * 0.033, TAU)],
          F3: [mod(2 - t * 0.051, TAU), 0.07 + 0.05 * S(t * 0.044 + 0.4), mod(t * 0.067, TAU), mod(t * 0.004, 1)],
          F4: [1.0 + 0.12 * S(t * TAU / 23 + 1), 0.16 + 0.08 * S(t * 0.037), mod(t * 0.6, TAU), 0.95],
          K1: [k1[0] * 1.5, k1[1] * 1.5, k1[2] * 1.5], K2: [k2[0] * 2.3, k2[1] * 2.3, k2[2] * 2.3], K3: [k3[0] * 3.2, k3[1] * 3.2, k3[2] * 3.2],
          A1: [a1[0] * m1, a1[1] * m1, a1[2] * m1], A2: [a2[0] * m2, a2[1] * m2, a2[2] * m2], A3: [a3[0] * m3, a3[1] * m3, a3[2] * m3],
          fasi: [mod(t * 0.31, TAU), mod(-t * 0.27, TAU), mod(t * 0.41, TAU)],
          tors: [asse[0], asse[1], asse[2], 0.8 * S(t * 0.026 + 0.8)],
          V1: [0.7 * S(t * 0.037 + 1), 0.4 * S(t * 0.029 + 2), 0.7 * S(t * 0.041 + 3), 0.55], V1a: [v1a[0], v1a[1], v1a[2], 3.4 * S(t * 0.045 + 0.5)],
          V2: [0.8 * S(t * 0.031 + 4), 0.4 * S(t * 0.043 + 5), 0.8 * S(t * 0.023 + 6), 0.45], V2a: [v2a[0], v2a[1], v2a[2], 3.0 * S(t * 0.038 + 2.5)]
        };
      }
      // lo stesso calcolo dello shader, in JavaScript, per pochi punti: serve alla camera per inquadrare lo stormo
      function ruotaV(v, a, ang) {
        var c = Math.cos(ang), s = Math.sin(ang), k = (a[0] * v[0] + a[1] * v[1] + a[2] * v[2]) * (1 - c), x = croce(a, v);
        return [v[0] * c + x[0] * s + a[0] * k, v[1] * c + x[1] * s + a[1] * k, v[2] * c + x[2] * s + a[2] * k];
      }
      function vorticeV(q, c, a) {
        var d = [q[0] - c[0], q[1] - c[1], q[2] - c[2]], k = d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
        var r0 = d[0] - a[0] * k, r1 = d[1] - a[1] * k, r2 = d[2] - a[2] * k;
        var o = ruotaV(d, a, a[3] * Math.exp(-(r0 * r0 + r1 * r1 + r2 * r2) / (c[3] * c[3])));
        return [c[0] + o[0], c[1] + o[1], c[2] + o[2]];
      }
      function ondaV(q, A, Kv, f) {
        var s = Math.sin(Kv[0] * q[0] + Kv[1] * q[1] + Kv[2] * q[2] + f);
        return [q[0] + A[0] * s, q[1] + A[1] * s, q[2] + A[2] * s];
      }
      function puntoStormo(fo, px, py, pz) {
        var th0 = TAU * px + fo.flusso[0], th = th0 + fo.F4[1] * Math.sin(3 * th0 - fo.F4[2]);
        var v = py * 2 - 1, s3 = pz * 5, strato = Math.floor(s3) - 2, ww = s3 - Math.floor(s3) - 0.5;
        var R = fo.F4[3] * (1 + fo.F1[0] * Math.cos(2 * th + fo.F1[1]));
        var ct = Math.cos(th), st = Math.sin(th);
        var psi = fo.flusso[1] + 0.5 * th + fo.F2[2] * Math.sin(th - fo.F2[3]), cp = Math.cos(psi), sp = Math.sin(psi);
        var W = fo.flusso[3] * (0.3 + 0.7 * (0.5 + 0.5 * Math.cos(th - fo.F3[0])));
        var o = strato * fo.F3[1] * (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(2 * th + fo.F3[2]))) + ww * 0.022;
        var q = [ct * R + cp * ct * v * W - sp * ct * o,
                 fo.F1[2] * Math.sin(2 * th + fo.F1[3]) + fo.F2[0] * Math.sin(3 * th + fo.F2[1]) + sp * v * W + cp * o,
                 st * R + cp * st * v * W - sp * st * o];
        q = vorticeV(q, fo.V1, fo.V1a); q = vorticeV(q, fo.V2, fo.V2a);
        q = ondaV(q, fo.A1, fo.K1, fo.fasi[0]); q = ondaV(q, fo.A2, fo.K2, fo.fasi[1]); q = ondaV(q, fo.A3, fo.K3, fo.fasi[2]);
        q = ruotaV(q, fo.tors, fo.tors[3] * (q[0] * fo.tors[0] + q[1] * fo.tors[1] + q[2] * fo.tors[2]));
        return [q[0] * fo.F4[0], q[1] * fo.F4[0], q[2] * fo.F4[0]];
      }

      function disegna(t) {
        var S = Math.sin;
        t += ORIGINE;
        var cy = ciclo(t), cyP = ciclo(t - 0.06);
        var verticale = w / h < 0.8;
        // l'ora nuova si carica solo quando le cifre non si vedono (o al primo disegno, o dopo un salto nel tempo)
        var testo = (casa.ora && casa.ora.testo) || '00:00';
        var salto = tPrec === null || Math.abs(t - tPrec) > 1;
        if (salto || verticale !== verticaleCaricato) {
          if (testo !== caricato || verticale !== verticaleCaricato || lavoro) caricaCifre(testo, verticale);
        } else if (!cy.attivo) {
          // stormo libero: le cifre non si vedono, l'ora nuova si prepara un passo per fotogramma
          if (lavoro && lavoro.testo !== testo) lavoro = null;
          if (!lavoro && testo !== caricato) iniziaCifre(testo, verticale);
          if (lavoro) passoCifre();
        } else if (lavoro) {
          while (!passoCifre()) { /* le cifre servono adesso: si finisce subito */ }
        }
        tPrec = t;
        var fo = formaDi(t);

        // lo stormo si rigira piano su se stesso; la camera gli gira attorno, lo tiene al centro e respira
        var M = per(rotY(mod(t * 0.021, TAU)), per(rotX(0.5 * S(t * 0.017 + 1)), rotZ(0.4 * S(t * 0.013 + 2))));
        var f = 0.5 * Math.min(w, h) / Math.tan(26 * Math.PI / 180);
        var az = mod(t * TAU / 150, TAU) + 0.6, el = 0.12 + 0.22 * S(t * TAU / 53 + 0.8);
        var dO = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
        var pts = [], c0 = 0, c1 = 0, c2 = 0, i, j;
        for (i = 0; i < 16; i++) for (j = 0; j < 3; j++) {
          var q = puntoStormo(fo, (i + 0.5) / 16, 0.15 + 0.35 * j, 0.5);
          var wq = [M[0] * q[0] + M[3] * q[1] + M[6] * q[2], M[1] * q[0] + M[4] * q[1] + M[7] * q[2], M[2] * q[0] + M[5] * q[1] + M[8] * q[2]];
          pts.push(wq); c0 += wq[0]; c1 += wq[1]; c2 += wq[2];
        }
        c0 /= pts.length; c1 /= pts.length; c2 /= pts.length;
        var s2 = 0;
        for (i = 0; i < pts.length; i++) {
          var d0 = pts[i][0] - c0, d1 = pts[i][1] - c1, d2 = pts[i][2] - c2, kd = d0 * dO[0] + d1 * dO[1] + d2 * dO[2];
          d0 -= dO[0] * kd; d1 -= dO[1] * kd; d2 -= dO[2] * kd;
          s2 += d0 * d0 + d1 * d1 + d2 * d2;
        }
        var ampiezza = Math.sqrt(s2 / pts.length);
        var R = limita(3.0 * Math.sqrt(ampiezza / 0.8), 2.5, 4.2) * (1 + 0.05 * S(t * TAU / 12.7));
        var mira = [c0, c1 - 0.1, c2];
        var occhio = [mira[0] + dO[0] * R, mira[1] + dO[1] * R, mira[2] + dO[2] * R];
        var destra = norm(croce([0, 1, 0], dO)), su = croce(dO, destra);
        var Rc = [destra[0], su[0], dO[0], destra[1], su[1], dO[1], destra[2], su[2], dO[2]];
        var RM = per(Rc, M);
        var T = [-(Rc[0] * occhio[0] + Rc[3] * occhio[1] + Rc[6] * occhio[2]),
                 -(Rc[1] * occhio[0] + Rc[4] * occhio[1] + Rc[7] * occhio[2]),
                 -(Rc[2] * occhio[0] + Rc[5] * occhio[1] + Rc[8] * occhio[2])];

        // fuoco: un poco dietro il centro dello stormo; durante l'ora sulle cifre
        var vCifre = cy.attivo ? (cy.s < 0 ? limita(cy.G * 1.3, 0, 1) : 1 - limita((cy.s - 1.0) / 2.4, 0, 1)) : 0;
        vCifre = vCifre * vCifre * (3 - 2 * vCifre);
        var fuoco = (R + 0.3) * (1 - vCifre) + DIST_CIFRE * vCifre;

        // misure e posto delle cifre (vista), appena diversi a ogni giro
        var visW = w / f * DIST_CIFRE, visH = h / f * DIST_CIFRE;
        var sc = verticale ? Math.min(0.78 * visW / scatola.w, 0.50 * visH / scatola.h) : Math.min(0.70 * visW / scatola.w, 0.40 * visH / scatola.h);
        var giro = Math.floor((t + ANTICIPO - 4) / PERIODO);
        var ox = (casoN(giro) - 0.5) * 0.03 * visW, oy = 0.05 * visH + (casoN(giro + 0.37) - 0.5) * 0.03 * visH;
        var yaw = 0.26 * S(TAU * cy.tenuta / 6), pitch = 0.07 * S(TAU * cy.tenuta / 12 + 0.4);

        // ---------------------------------------------------------- 1: particelle -> luce
        gl.bindFramebuffer(gl.FRAMEBUFFER, TA.f);
        gl.viewport(0, 0, TA.w, TA.h);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(progP);
        matRM.set(RM);
        gl.uniformMatrix3fv(uP.uRM, false, matRM);
        gl.uniform3f(uP.uT, T[0], T[1], T[2]);
        gl.uniform4f(uP.uProi, 2 * f / w, 2 * f / h, f, Math.min(rangoPunti[1], Math.round(0.055 * Math.max(w, h))));
        // la luce di ogni particella cresce col quadrato della focale in pixel (la stessa immagine a ogni risoluzione)
        // e cresce se le particelle sono meno (qualita' ridotta)
        var kRis = limita((f / 787) * (f / 787), 0.3, 3), kLuce = kRis * 50000 / N;
        gl.uniform4f(uP.uFuoco, fuoco, 0.035 * (1 - 0.6 * vCifre), 0.0042, 0.46 * kLuce / K);
        gl.uniform4fv(uP.uFlusso, fo.flusso);
        gl.uniform4fv(uP.uF1, fo.F1); gl.uniform4fv(uP.uF2, fo.F2); gl.uniform4fv(uP.uF3, fo.F3); gl.uniform4fv(uP.uF4, fo.F4);
        gl.uniform3fv(uP.uK1, fo.K1); gl.uniform3fv(uP.uK2, fo.K2); gl.uniform3fv(uP.uK3, fo.K3);
        gl.uniform3fv(uP.uA1, fo.A1); gl.uniform3fv(uP.uA2, fo.A2); gl.uniform3fv(uP.uA3, fo.A3);
        gl.uniform3fv(uP.uFasi, fo.fasi);
        gl.uniform4fv(uP.uTors, fo.tors);
        gl.uniform4fv(uP.uV1, fo.V1); gl.uniform4fv(uP.uV1a, fo.V1a); gl.uniform4fv(uP.uV2, fo.V2); gl.uniform4fv(uP.uV2a, fo.V2a);
        // le cifre hanno la loro misura (riempiono lo schermo): la loro luce segue la loro grandezza in pixel
        var pxCifra = sc * f / DIST_CIFRE, kCifre = limita((pxCifra / 238) * (pxCifra / 238), 0.3, 3);
        gl.uniform4f(uP.uCiclo, cy.G, cy.s, cy.attivo, 1.8 * kCifre / kRis);
        gl.uniform4f(uP.uCicloP, cyP.G, cyP.s, 0, 0);
        // la passata di luce sulle cifre: da sinistra a destra fra 1 e 3,5 s di tenuta (fuori campo il resto del tempo)
        var passata = cy.attivo && cy.s < 0 ? -scatola.w * 0.5 - 0.8 + (scatola.w + 1.6) * limita((cy.tenuta - 1) / 2.5, 0, 1) : -50;
        if (passata >= scatola.w * 0.5 + 0.79) passata = -50;
        gl.uniform4f(uP.uScia, TAU / 40 * 0.35, Math.round(0.018 * Math.max(w, h)), 1, passata);
        gl.uniform3f(uP.uLuce, -0.53, 0.62, 0.58);
        // l'anello: in orizzontale incornicia le cifre, in verticale passa fra le ore e i minuti; mai fuori dallo schermo
        gl.uniform3f(uP.uAnello, Math.min(scatola.w * 0.5 + 0.35, 0.92 * visW * 0.5 / sc), verticale ? 0.13 : 0.62, 0.9);
        gl.uniform4f(uP.uCifre, ox, oy, -DIST_CIFRE, sc);
        gl.uniform4f(uP.uRotC, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
        gl.bindBuffer(gl.ARRAY_BUFFER, bufSemi);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufBers);
        gl.enableVertexAttribArray(locB); gl.vertexAttribPointer(locB, 4, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.POINTS, 0, N);
        gl.disableVertexAttribArray(locB);
        gl.disable(gl.BLEND);

        // ---------------------------------------------------------- 2: bagliore ridotto
        gl.bindFramebuffer(gl.FRAMEBUFFER, TB.f);
        gl.viewport(0, 0, TB.w, TB.h);
        gl.useProgram(progB);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, TA.t); gl.uniform1i(uB.tA, 0);
        gl.uniform2f(uB.uPA, 1 / TA.w, 1 / TA.h);
        gl.uniform2f(uB.uScalaB, RID / TA.w, RID / TA.h);
        A.triangolo();

        // ---------------------------------------------------------- 3: composizione sullo schermo
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        gl.useProgram(progC);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, TA.t); gl.uniform1i(uC.tA, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, TB.t); gl.uniform1i(uC.tB, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(uC.tR, 2);
        gl.uniform2f(uC.uRis, w, h);
        gl.uniform2f(uC.uPB, 1 / TB.w, 1 / TB.h);
        var so = cy.attivo && cy.s >= 0 ? cy.s : -1;
        var forzaOnda = so >= 0 ? Math.exp(-1.8 * so) * limita(so / 0.06, 0, 1) : 0;
        gl.uniform4f(uC.uOnda, w / 2 + ox * f / DIST_CIFRE, h / 2 + oy * f / DIST_CIFRE, Math.max(0, so) * V_ONDA * f / DIST_CIFRE, forzaOnda);
        gl.uniform4f(uC.uNeb, mod(t * 0.0021, 1), mod(t * 0.0013, 1), 1, 1.6);
        gl.uniform1f(uC.uK, K);
        A.triangolo();
        gl.activeTexture(gl.TEXTURE0);
      }

      return {
        ridimensiona: function (W, H) { w = W; h = H; tele(); },
        disegna: function (t) { disegna(t); },
        distruggi: function () { liberaTela(TA); liberaTela(TB); TA = TB = null; A.libera(); }
      };
    }
  });
})();

/* Wach0ss Home - SALVASCHERMO, scena "Lanterne" (01/12/2026)
   Un lago di montagna di notte. Centinaia di lanterne di carta si accendono sull'acqua (prima la fiamma, poi la
   carta) e salgono piano verso il cielo stellato; il vento, piu' forte in alto, le porta lontano verso la valle:
   diventano un fiume di luci che sale e rimpicciolisce. Molte partono a gruppi; ogni 320 s una fila si accende
   sul lago da sinistra a destra e poi sale tutta insieme; ogni tanto una passa vicinissima, grande e sfocata.
   La luna ha la fase vera e il suo volto (i mari), le montagne sfumano a strati nella foschia, il lago increspato
   specchia tutto: le lanterne diventano strisce di luce che tremano sull'acqua. Qualche stella cadente, rara.
   Dati della casa: luna (fase), sole (di giorno il cielo diventa un tramonto sfumato), meteo (veli di nuvole
   argentate, nebbia sul lago).
   WebGL puro, tre passate per fotogramma:
     1) il bagliore delle lanterne in una tela piccola (aloni nell'aria umida, riflessi morbidi, luce sull'acqua);
     2) cielo, stelle, luna, montagne, acqua e nebbia in un triangolo a schermo intero;
     3) le lanterne e i loro riflessi, sommati sopra (quadrati rivolti alla telecamera).
   Il tempo arriva agli shader gia' ridotto (resti di divisioni fatti qui in JavaScript): resta perfetta anche dopo ore. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var SUPER = 3840;       // super periodo (s): multiplo esatto dei periodi di tutte le lanterne
  var AZ = 1.22;          // le creste dei monti sono calcolate da -70 a +70 gradi di azimut
  var RIVA = 900;         // distanza della riva lontana (m)
  var VC = 0.22;          // la telecamera avanza piano (m/s)
  var LUNA_AZ = 0.16, LUNA_EL = 0.183;   // la luna sopra la valle (azimut in radianti, tangente dell'elevazione)
  var LUNA_R = 0.026;                    // raggio apparente (rad): un po' piu' grande del vero, come al cinema

  // classi di lanterne: quante (a qualita' 1), distanza minima e massima alla nascita (m), periodo (s, divide SUPER),
  // salita minima e massima (m/s), tempo massimo a galla prima di salire (s)
  var CLASSI = [
    [2, 4.5, 8, 96, 0.50, 0.70, 2],       // rarissime: passano accanto alla telecamera, grandi e sfocate
    [14, 12, 26, 96, 0.55, 0.80, 4],
    [70, 18, 50, 192, 0.55, 0.85, 8],
    [190, 50, 130, 192, 0.60, 0.95, 12],
    [420, 130, 320, 384, 0.65, 1.00, 16]
  ];

  // ------------------------------------------------------------------ pezzi di GLSL in comune
  // normale dell'acqua: due strati di increspature che scorrono (uguale nello sfondo e nei riflessi delle lanterne)
  var GLSL_ACQUA = [
    'uniform sampler2D uOnde;',
    'uniform vec4 uOO;',     // scorrimento dei due strati di onde (gia' ridotto a 0..1)
    'uniform vec4 uOA;',     // pendenze: x e z del primo strato, x e z del secondo
    'vec3 normaleAcqua(vec2 q) {',
    '  vec2 o1 = texture2D(uOnde, q * vec2(0.030, 0.052) + uOO.xy).rg - 0.5;',
    '  vec2 o2 = texture2D(uOnde, q * vec2(0.060, 0.140) + uOO.zw).rg - 0.5;',
    '  vec2 s = o1 * uOA.xy + o2 * uOA.zw;',
    '  return normalize(vec3(-s.x, 1.0, -s.y));',
    '}'
  ].join('\n');
  // nebbia bassa: densita' che cala con la quota (esponenziale), integrata lungo un segmento
  var GLSL_NEBBIA = [
    'uniform vec2 uNeb;',    // densita' al pelo dell'acqua (1/m), altezza di scala (m)
    'float nebbia(float y0, float y1, float dist) {',
    '  float e0 = exp(-max(y0, 0.0) / uNeb.y), e1 = exp(-max(y1, 0.0) / uNeb.y), dy = y1 - y0;',
    '  return uNeb.x * dist * (abs(dy) > 0.05 ? (e0 - e1) * uNeb.y / dy : e0);',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------ le lanterne (vertici)
  // Ogni lanterna e' un quadrato; il buffer ne ha tre copie: 0 diretta, 1 riflessa, 2 luce sull'acqua sotto di lei.
  var VS_LANTERNE = [
    'precision highp float;',
    'attribute vec4 p;',   // angolo del quadrato (x, y), copia, seme del giro (uguale per le lanterne di un gruppo)
    'attribute vec4 a;',   // fase di partenza (0..1), periodo (s), distanza alla nascita (m), posizione laterale (0..1)
    'attribute vec4 b;',   // salita (m/s), tempo a galla (s), due numeri a caso
    'uniform float uT;',   // tempo ridotto: t modulo SUPER
    'uniform float uVc;',  // velocita' della telecamera in avanti (m/s)
    'uniform vec3 uCam;',  // telecamera: x nel mondo, quota, -
    'uniform vec3 uCR, uCU, uCF;',
    'uniform vec2 uTan, uRis;',
    'uniform vec4 uVento;',  // vento al pelo dell'acqua (x, z) e in alto (x, z)
    'uniform float uLum;',   // luminosita' generale delle lanterne
    GLSL_NEBBIA,
    'varying vec2 vQ;', 'varying vec4 vC;', 'varying vec4 vI;', 'varying vec4 vL;',
    'void main() {',
    '  vQ = vec2(0.0); vC = vec4(0.0); vI = vec4(0.0); vL = vec4(0.0);',
    '  float P = a.y;',
    '  float fz = (uT + a.x * P) / P;',
    '  float giro = floor(fz);',
    '  float eta = (fz - giro) * P;',                         // eta' della lanterna (s)
    '  giro = mod(giro, floor(' + SUPER + '.0 / P + 0.5));',  // a ogni giro nasce in un posto un po' diverso
    '  float r1 = b.z, r2 = b.w;',
    '  float r3 = fract(r1 * 17.13 + r2 * 3.71);',
    '  float r4 = fract(r1 * 7.77 + r2 * 13.31 + 0.37);',
    '  float onda = 1.0 - step(0.5, abs(P - 320.0));',        // la fila dell'onda (periodo 320 s): resta in fila
    '  float d = a.z * (0.86 + 0.28 * fract(p.w + giro * 0.7548777));',
    '  float s = fract(a.w + giro * 0.6180340 * (1.0 - onda)) * 2.0 - 1.0;',
    '  float sparsa = step(0.84, r4) * (1.0 - onda);',        // qualcuna lontana dal gruppo
    // le vicine nascono a destra (in basso a sinistra c'e' l'orologio), le lontane un po' a sinistra del centro
    '  float centro = (0.30 + 0.25 * smoothstep(14.0, 6.0, d) - 0.43 * smoothstep(14.0, 45.0, d)) * d;',
    '  float x0 = centro + mix(s * mix(0.30 + 0.70 * s * s, 1.0, sparsa) * mix(0.30 * d + 3.0 * smoothstep(6.0, 20.0, d), 0.85 * d + 4.0, sparsa * smoothstep(25.0, 50.0, d)), s * (0.40 * d + 3.0), onda);',
    // prima a galla, poi sale accelerando piano; il vento cresce mentre sale (30 s per arrivare al vento d'alta quota)
    '  float Tf = b.y;',
    '  float su = max(eta - Tf, 0.0);',
    '  float hq = b.x * (su - 6.0 * (1.0 - exp(-su / 6.0)));',
    '  float sv = su - 30.0 * (1.0 - exp(-su / 30.0));',
    '  float mh = 0.5 * (0.95 + 0.40 * r1);',                 // meta' altezza della lanterna (m)
    '  float galla = min(eta, Tf);',
    '  float osc = smoothstep(0.0, 10.0, su);',
    '  float om = 0.45 + 0.35 * r4;',
    '  float fo = om * eta + r3 * 6.2832;',
    '  float y = mh * 0.95 + hq + 0.03 * sin(eta * (1.3 + r4) + r1 * 6.2832) * (1.0 - osc);',
    '  float x = x0 + uVento.x * su + (uVento.z - uVento.x) * sv * (0.8 + 0.4 * r2) + 0.04 * galla + osc * 0.45 * sin(fo);',
    '  float z = d + uVento.y * su + (uVento.w - uVento.y) * sv * (0.85 + 0.3 * r3) + 0.10 * galla - uVc * eta + osc * 0.30 * sin(0.71 * fo + r1 * 6.2832);',
    // luce: si accende, trema piano, alla fine diventa brace e si spegne
    '  float acc = smoothstep(0.2, 3.0, eta);',
    '  float fine = 1.0 - smoothstep(P * 0.84, P * 0.985, eta);',
    '  float brace = smoothstep(P * 0.70, P * 0.95, eta);',
    '  float trem = 1.0 + 0.06 * sin(eta * (6.5 + 2.5 * r3)) + 0.035 * sin(eta * (11.0 + 3.0 * r4) + 1.7);',
    '  vec3 col = vec3(1.0, 0.50, 0.17);',
    '  col = mix(col, vec3(1.0, 0.64, 0.26), step(0.60, r2));',
    '  col = mix(col, vec3(1.0, 0.46, 0.40), step(0.88, r2));',
    '  col = mix(col, vec3(0.90, 0.24, 0.07), brace);',
    '  float lum0 = fine * (1.0 - 0.45 * brace) * uLum;',
    '  float lum = acc * lum0;',
    '  vec3 rel = vec3(x - uCam.x, y - uCam.y, z);',
    '  vec3 wp = rel;',
    '#ifdef BAGLIORE',
    '  if (p.z > 1.5) wp.y = -uCam.y;',
    '  else if (p.z > 0.5) wp.y = -y - uCam.y;',
    '#endif',
    '#ifdef RIFLESSO',
    '  wp.y = -y - uCam.y;',
    '#endif',
    '  float zc = dot(wp, uCF);',
    '  if (zc < 0.6 || lum0 < 0.003 || eta < 0.15) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }',
    '  float dist = length(wp), dl = length(rel);',
    '  vec2 ndc = vec2(dot(wp, uCR) / uTan.x, dot(wp, uCU) / uTan.y) / zc;',
    '  float pxu = mh / (zc * uTan.y) * uRis.y * 0.5;',      // pixel per unita' (unita' = meta' altezza)
    '  float pxr = uRis.y * 0.5 / uTan.y;',                   // pixel per radiante (al centro)
    '  float veli = exp(-nebbia(uCam.y, y, dl) - dl * 0.0003);',
    '  float kr = uCam.y / (uCam.y + y);',
    '  float vR = exp(-nebbia(uCam.y, 0.0, dist * kr) - nebbia(0.0, y, dist * (1.0 - kr)) - dist * 0.0003);',
    '#ifdef DIRETTA',
    '  float sf = 0.38 * smoothstep(16.0, 4.0, zc);',          // le vicinissime sono sfocate (profondita' di campo)
    '  vec2 est = max(pxu * vec2(1.25 + sf, 1.8 + sf), vec2(3.5));',
    '  vec2 c = p.xy * est;',
    '  vQ = c / pxu;',
    '  float tl = osc * 0.07 * cos(fo);',
    '  float cs = cos(tl), sn = sin(tl);',
    '  gl_Position = vec4(ndc + vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) / (uRis * 0.5), 0.0, 1.0);',
    '  float rb = max(0.85, 1.2 / pxu);',                     // raggio del punto morbido da lontano (unita')
    '  vC = vec4(col, lum0 * veli);',
    '  vI = vec4(pxu, clamp(rel.y / dl, -1.0, 1.0), sf, trem);',
    '  vL = vec4(r3 * 6.2832 + eta * (0.15 + 0.2 * r4), rb, min(1.0, 0.67 / (rb * rb)), acc);',
    '#endif',
    '#ifdef RIFLESSO',
    '  float ang = max(mh / dist, 1.3 / pxr);',
    '  float sa = (uCam.y + y) / dist;',
    '  vec2 est = vec2(max(pxu * 1.1, 2.5) + pxr * 0.035 * sa + 2.0, max(pxu * 1.3, 3.0) + pxr * 0.075);',
    '  gl_Position = vec4(ndc + p.xy * est / (uRis * 0.5), 0.0, 1.0);',
    '  vC = vec4(col * vR, lum * trem);',
    '  vL = vec4(rel, ang);',
    '#endif',
    '#ifdef BAGLIORE',
    '  vec2 est; vec4 ch;',
    '  if (p.z < 0.5) {',
    '    est = vec2(max(pxu * 3.6, 16.0));',
    '    ch = vec4(0.16, 0.0, 0.0, 0.0) * lum * trem * veli * min(pxu * pxu * 13.0 / (est.x * est.x), 1.0);',
    '  } else if (p.z < 1.5) {',
    '    est = vec2(max(pxu * 2.6, 8.0), max(pxu * 5.0, 26.0));',
    '    ch = vec4(0.0, 0.20, 0.0, 0.0) * lum * trem * vR * min(pxu * pxu * 13.0 / (est.x * est.y), 1.0);',
    '  } else {',
    '    float hs = max(y - mh, 0.0);',
    '    float ra = 1.2 + 0.9 * hs;',
    '    est = vec2(ra, ra * uCam.y / dist) * (pxu / mh) + 2.0;',
    '    ch = vec4(0.0, 0.0, 0.30, 0.0) * lum * trem * veli / (1.0 + 0.35 * hs * hs);',
    '  }',
    '  vQ = p.xy;',
    '  vC = ch;',
    '  gl_Position = vec4(ndc + p.xy * est / (uRis * 0.5), 0.0, 1.0);',
    '#endif',
    '}'
  ].join('\n');

  // bagliore: una campana morbida (canale r diretto, g riflesso, b luce sull'acqua)
  var FS_BAGLIORE = [
    'precision highp float;',
    'varying vec2 vQ; varying vec4 vC;',
    'void main() {',
    '  float r2 = dot(vQ, vQ);',
    '  float g = max(1.0 - r2, 0.0);',
    '  gl_FragColor = vC * (g * g * (0.45 * exp(-r2 * 10.0) + 0.55 * exp(-r2 * 3.5)) * 1.8);',   // centro pieno, coda lunga
    '}'
  ].join('\n');

  // la lanterna vista da vicino: carta illuminata da dentro, costole, fiamma, apertura in basso; da lontano un punto
  var FS_DIRETTA = [
    'precision highp float;',
    'varying vec2 vQ; varying vec4 vC; varying vec4 vI; varying vec4 vL;',
    'void main() {',
    '  float s = vI.x;',                       // pixel per unita'
    '  vec2 q = vQ;',
    '  float vs = vI.y;',                      // seno dell'angolo di vista (> 0: la vediamo da sotto)
    '  float sf = vI.z;',                      // sfocatura (unita'), per quelle vicinissime
    '  float aa = 1.0 / s + sf;',
    '  float v = clamp(q.y * 0.5 + 0.5, 0.0, 1.0);',
    '  float w = mix(0.50, 0.63, v);',         // un po' piu' larga in alto
    '  float u = clamp(q.x / w, -1.0, 1.0);',
    '  float cu = sqrt(1.0 - u * u);',
    '  float av = abs(vs);',
    '  float yb = -1.0 - av * 0.50 * cu;',     // il fondo: mezza ellisse dell'apertura
    '  float yt = 1.0 + av * 0.40 * cu;',
    '  float dS = abs(q.x) - w, dT = q.y - yt, dB = yb - q.y;',
    '  float k = 0.32;',                       // spalle arrotondate in alto
    '  float hT = clamp(0.5 + 0.5 * (dS - dT) / k, 0.0, 1.0);',
    '  float dST = mix(dT, dS, hT) + k * hT * (1.0 - hT);',
    '  float cop = clamp(0.5 - max(dST, dB) / aa, 0.0, 1.0);',
    // "calore" della carta: guida insieme luce e colore (rosso scuro ai bordi, oro vicino alla fiamma, quasi bianco al cuore)
    '  float det = smoothstep(5.0, 14.0, s) * clamp(1.0 - sf * 1.6, 0.0, 1.0);',
    // accensione: prima si vede la fiamma, poi la carta si riempie di luce
    '  float acc = vL.w;',
    '  float cal = (0.30 + 0.48 * pow(cu, 0.7)) * (0.55 + 0.50 * exp(-pow((v - 0.30) / 0.40, 2.0))) * smoothstep(0.12, 1.0, acc);',
    '  cal *= 1.0 - 0.45 * smoothstep(0.70, 1.0, v);',
    '  float cost = pow(abs(cos((asin(u) + vL.x) * 2.5)), 20.0);',      // cinque stecche sul giro, girano piano
    '  cal *= 1.0 - 0.32 * det * cost;',
    '  cal *= 1.0 - 0.50 * det * exp(-pow((q.y - yb - 0.07) * s * 0.30, 2.0));',   // l'anello in basso
    '  vec2 fq = (q - vec2(0.0, -0.64)) * vec2(2.6, 1.9);',
    '  cal += exp(-dot(fq, fq)) * 0.75 * vI.w * smoothstep(0.0, 0.25, acc);',
    '  if (vs > 0.03) {',                      // vista da sotto: l'apertura accesa con la fiamma
    '    vec2 eq = vec2(q.x / 0.50, (q.y + 1.0) / (vs * 0.50));',
    '    float er = length(eq);',
    '    float dentro = clamp((1.0 - er) * 0.5 * vs * s + 0.5, 0.0, 1.0) * det;',
    '    cal = mix(cal, (1.05 + 0.75 * exp(-er * er * 6.0) * vI.w) * smoothstep(0.0, 0.6, acc), dentro);',
    '    cal *= 1.0 - 0.45 * det * exp(-pow((er - 0.97) * s * vs * 0.22, 2.0));',
    '  }',
    '  vec3 c = pow(vC.rgb, vec3(mix(2.3, 0.40, clamp(cal / 1.7, 0.0, 1.0)))) * cal * 0.95;',
    '  vec2 hq = q - vec2(0.0, -0.25);',
    '  vec2 nq = abs(q) / max(vec2(1.25 + sf, 1.8 + sf), vec2(3.5 / s));',     // posizione nel quadrato (0 centro, 1 bordo)
    '  float alone = exp(-dot(hq, hq) * 0.85) * 0.20 * (1.0 - smoothstep(0.5, 1.0, nq.x)) * (1.0 - smoothstep(0.5, 1.0, nq.y)) * acc;',
    '  float punto = exp(-dot(q, q) / (vL.y * vL.y) * 1.4) * vL.z * smoothstep(0.0, 0.5, acc);',
    '  float lontano = 1.0 - smoothstep(1.6, 4.0, s);',
    '  vec3 tot = mix(c * cop + vC.rgb * alone, mix(vC.rgb, vec3(1.0, 0.85, 0.6), 0.25) * (punto * 1.2 + alone * 0.5), lontano);',
    // la carta copre quello che c'e' dietro (alfa), l'alone invece si somma: niente macchie bruciate dove si sovrappongono
    '  gl_FragColor = vec4(tot * vC.a, cop * (1.0 - lontano) * clamp(vC.a * 2.0, 0.0, 1.0) * smoothstep(0.0, 0.3, acc) * 0.92);',
    '}'
  ].join('\n');

  // riflesso: per ogni pixel d'acqua si guarda se l'increspatura rimanda verso di noi la luce della lanterna
  var FS_RIFLESSO = [
    'precision highp float;',
    'uniform vec2 uRis, uTan;',
    'uniform vec3 uCam, uCR, uCU, uCF;',
    GLSL_ACQUA,
    'varying vec4 vC; varying vec4 vL;',
    'void main() {',
    '  vec2 ndc = gl_FragCoord.xy / uRis * 2.0 - 1.0;',
    '  vec3 rd = normalize(uCF + uCR * (ndc.x * uTan.x) + uCU * (ndc.y * uTan.y));',
    '  if (rd.y > -0.0005) discard;',
    '  float dist = uCam.y / -rd.y;',
    '  vec3 P = rd * dist;',
    '  vec3 n = normaleAcqua(vec2(P.x + uCam.x, P.z));',
    '  vec3 rr = reflect(rd, n);',
    '  vec3 toL = normalize(vL.xyz - P);',
    '  float dv = max(2.0 - 2.0 * dot(rr, toL), 0.0);',
    '  float s2 = vL.w * vL.w + 0.00010;',
    '  float g = exp(-dv / s2) * (vL.w * vL.w / s2);',
    '  float cosi = max(-dot(rd, n), 0.0);',
    '  float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);',
    '  gl_FragColor = vec4(vC.rgb * (vC.a * g * F * 3.0), 1.0);',
    '}'
  ].join('\n');

  // ------------------------------------------------------------------ lo sfondo: cielo, luna, monti, acqua, nebbia
  var VS_SFONDO = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
  var FS_SFONDO = [
    'precision highp float;',
    'uniform vec2 uRis, uTan;',
    'uniform float uPx, uFase;',
    'uniform vec3 uCam, uCR, uCU, uCF;',
    'uniform vec3 uLD, uLR, uLU, uLS;',   // luna: direzione, assi del disco, da dove la illumina il sole
    'uniform vec4 uLI;',                  // raggio (rad), parte illuminata (0..1), luce sul paesaggio, azimut
    'uniform vec4 uNO;',                  // scorrimento della nebbia
    'uniform vec4 uAmb;',                 // luce del giorno (0..1), nebbia del meteo (0..1), -, -
    'uniform vec4 uMet;',                 // stella cadente: azimut e quota di partenza e di arrivo
    'uniform vec2 uMetI;',                // avanzamento (0..1), accesa
    'uniform vec4 uNuv;',                 // nuvole: scorrimento (x, y), soglia, quantita' (0 = cielo sereno)
    'uniform sampler2D uRum, uMonti, uBagl, uLuna;',
    GLSL_ACQUA,
    GLSL_NEBBIA,
    'const vec3 CALDO = vec3(1.0, 0.36, 0.09);',
    'const float AZM = ' + AZ.toFixed(4) + ';',
    'const float RIVA = ' + RIVA.toFixed(1) + ';',

    // foschia: blu-viola alla luce della luna, calda verso il centro del lago dove salgono le lanterne
    'vec3 coloreNebbia(float az, float el) {',
    '  vec3 n = vec3(0.028, 0.031, 0.062) * (0.50 + 0.50 * uLI.y) * (1.0 + 0.35 * uAmb.y);',
    '  n += CALDO * 0.020 * exp(-(az + 0.08) * (az + 0.08) / 0.30) * exp(-max(el, 0.0) / 0.035);',
    '  return mix(n, vec3(0.30, 0.17, 0.17), uAmb.x);',
    '}',

    'vec3 cielo(float el, float az, float an) {',
    '  float hh = max(el, 0.0);',
    '  vec3 c = mix(vec3(0.0110, 0.0110, 0.0320), vec3(0.0034, 0.0060, 0.0215), smoothstep(0.0, 0.25, hh));',
    '  c = mix(c, vec3(0.0009, 0.0016, 0.0068), smoothstep(0.2, 1.0, hh));',
    '  c *= 0.5 + 0.5 * uLI.y;',
    '  c += vec3(0.020, 0.026, 0.048) * uLI.y * exp(-an / 0.35);',
    '  c += CALDO * 0.012 * exp(-hh / 0.05) * exp(-(az + 0.08) * (az + 0.08) / 0.30);',
    // crepuscolo (di giorno): arancio basso dietro la valle, malva a meta', blu profondo in alto
    '  vec3 t = mix(vec3(0.62, 0.24, 0.10), vec3(0.19, 0.09, 0.20), smoothstep(0.0, 0.22, hh));',
    '  t = mix(t, vec3(0.025, 0.035, 0.105), smoothstep(0.18, 0.95, hh));',
    '  t += vec3(0.75, 0.30, 0.06) * exp(-hh / 0.06) * exp(-pow((az + 0.10) / 0.45, 2.0));',
    '  return mix(c, t, uAmb.x);',
    '}',

    'vec3 luna(vec3 rd, float diretto, float an) {',
    '  float R = uLI.x;',
    // l'alone nasce dalla parte illuminata: il suo centro si sposta verso il lato acceso
    '  vec3 hd = normalize(uLD + (uLR * uLS.x + uLU * uLS.y) * R * 0.45 * (1.0 - uLI.y));',
    '  float ah = sqrt(max(2.0 - 2.0 * dot(rd, hd), 0.0));',
    '  vec3 c = vec3(0.45, 0.52, 0.70) * uLI.y * (0.010 * exp(-an / 0.30) + 0.040 * exp(-ah / 0.07) + 0.09 * exp(-ah / 0.018));',
    '  if (diretto > 0.5) {',
    '    if (an < R * 1.3) {',
    '      vec2 q = vec2(dot(rd, uLR), dot(rd, uLU)) / R;',
    '      float r2 = dot(q, q);',
    '      float disco = clamp((1.0 - sqrt(r2)) * R / uPx + 0.5, 0.0, 1.0);',
    '      vec3 nn = vec3(q, sqrt(max(1.0 - r2, 0.0)));',
    '      float lit = smoothstep(-0.05, 0.12, dot(nn, uLS));',
    '      float alb = texture2D(uLuna, q * 0.5 + 0.5).r;',      // il volto della luna (mari, crateri, Tycho)
    '      float bordo = 0.68 + 0.32 * nn.z;',
    '      float cinerea = 0.03 * (1.0 - uLI.y) * (1.0 - uLI.y) * smoothstep(0.006, 0.04, uLI.y);',   // luce cinerea: solo con la falce sottile
    '      c += vec3(1.0, 0.95, 0.86) * disco * alb * bordo * (lit * 1.9 + cinerea);',
    '    }',
    '  } else {',
    // nell'acqua il disco diventa una macchia morbida: le increspature fini la sfumano in una scia di scintille
    '    float s2 = R * R + 0.00040;',
    '    c += vec3(1.0, 0.95, 0.86) * 3.2 * (0.05 + 0.95 * uLI.y) * exp(-an * an / s2) * (R * R / s2);',
    '  }',
    '  return c;',
    '}',

    'vec3 stella(vec2 c, float cella, vec2 sp, float soglia) {',
    '  vec2 g = c / cella + sp;',
    '  vec2 id = floor(g);',
    '  vec4 r = texture2D(uRum, (id + 0.5) / 256.0);',
    '  vec2 dp = (g - id - 0.2 - 0.6 * r.xy) * (cella / uPx);',
    '  float b = max(r.z - soglia, 0.0) / (1.0 - soglia);',
    '  float tw = 0.75 + 0.25 * sin(6.2832 * (uFase * floor(3.0 + r.w * 9.0) + r.w * 5.0));',
    '  vec3 tinta = mix(vec3(0.70, 0.80, 1.0), vec3(1.0, 0.86, 0.70), r.x);',
    '  return tinta * (exp(-dot(dp, dp) * 1.4) * b * b * tw);',
    '}',
    'vec3 stelle(float az, float el, float vis) {',
    '  vec2 c = vec2(az, el);',
    '  return (stella(c, 0.040, vec2(0.0), 0.86) * 2.4 + stella(c, 0.019, vec2(37.0, 11.0), 0.80) * 0.9',
    '        + stella(c, 0.010, vec2(91.0, 53.0), 0.80) * 0.35) * vis;',
    '}',
    // la Via Lattea (si vede bene solo senza luna): nubi chiare, una stretta corsia di polvere a chiazze, tante stelline
    'vec3 viaLattea(vec3 rd, float vis, float az, float el) {',
    '  vec3 nb = normalize(vec3(0.34, 0.86, -0.39));',          // attraversa il cielo in diagonale, da in alto a sinistra a destra
    '  float d = dot(rd, nb);',
    '  float banda = exp(-d * d / 0.030);',
    '  if (banda < 0.02 || vis < 0.01) return vec3(0.0);',
    '  vec3 ea = normalize(cross(nb, vec3(0.0, 1.0, 0.0)));',
    '  vec3 eb = cross(nb, ea);',
    '  vec2 bc = vec2(atan(dot(rd, ea), dot(rd, eb)) * 2.2, d * 5.0);',
    '  float n1 = texture2D(uOnde, bc * 0.12 + vec2(0.17, 0.41)).a;',
    '  float n2 = texture2D(uOnde, bc * 0.45 + vec2(0.53, 0.07)).a;',
    '  float nuv = banda * smoothstep(0.28, 0.72, n1 * 0.6 + n2 * 0.4);',
    '  float pol = smoothstep(0.50, 0.68, texture2D(uOnde, vec2(bc.x * 0.35, bc.y * 0.6) + vec2(0.77, 0.21)).a);',
    '  nuv *= 1.0 - 0.55 * pol * exp(-(d - 0.03) * (d - 0.03) / 0.0022);',
    '  vec3 fitte = stella(vec2(az, el), 0.0065, vec2(17.0, 71.0), 0.50) * 0.55 * banda;',
    '  return (vec3(0.014, 0.0135, 0.020) * nuv + fitte) * vis;',
    '}',
    // veli di nuvole alte (secondo il meteo): argento vicino alla luna, sui bordi sottili; coprono stelle e luna
    'vec4 nuvole(vec3 rd, float an) {',
    '  if (uNuv.w < 0.01 || rd.y < 0.02) return vec4(0.0);',
    '  vec2 pp = rd.xz / (rd.y + 0.12);',                       // strato curvo: verso l'orizzonte non si schiaccia in righe
    '  vec2 uv = vec2(pp.x * 0.10, pp.y * 0.15) + uNuv.xy;',     // grandi e un po' stirate: veli lunghi
    '  float n = texture2D(uOnde, uv).a * 0.66 + texture2D(uOnde, uv * vec2(2.7, 2.2) + vec2(0.31, 0.77)).a * 0.34;',
    '  float d = smoothstep(uNuv.z, uNuv.z + 0.15, n) * uNuv.w * smoothstep(0.03, 0.16, rd.y);',
    '  float sottile = 1.0 - smoothstep(0.0, 0.8, d);',
    '  vec3 col = vec3(0.014, 0.017, 0.034) * (0.35 + 0.65 * uLI.y) + vec3(0.17, 0.19, 0.25) * uLI.y * exp(-an / 0.12) * (0.30 + 0.70 * sottile);',
    '  col = mix(col, vec3(0.30, 0.14, 0.16), uAmb.x * 0.85);',
    '  return vec4(col, d * 0.88);',
    '}',
    'float meteora(float az, float el) {',
    '  if (uMetI.y < 0.5) return 0.0;',
    '  float pr = uMetI.x;',
    '  vec2 testa = mix(uMet.xy, uMet.zw, pr), coda = mix(uMet.xy, uMet.zw, max(pr - 0.4, 0.0));',
    '  vec2 pa = vec2(az, el) - coda, ba = testa - coda;',
    '  float hh = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);',
    '  float dd = length(pa - ba * hh) / uPx;',
    '  return exp(-dd * dd * 1.5) * hh * hh * sin(3.1416 * pr) * 1.2;',
    '}',

    // quattro strati di monti, dal piu' lontano al piu' vicino; la base di ognuno sfuma nella foschia della valle
    'vec3 montagne(vec3 c, float az, float el, float diretto, vec3 nc) {',
    '  float u = az * (0.5 / AZM) + 0.5;',
    '  vec4 a0 = texture2D(uMonti, vec2(u, 0.125));',
    '  vec4 a1 = texture2D(uMonti, vec2(u, 0.375));',
    '  vec4 hh = vec4(a0.r * 256.0 + a0.g, a0.b * 256.0 + a0.a, a1.r * 256.0 + a1.g, a1.b * 256.0 + a1.a) * (255.0 * 0.30 / 65535.0) - 0.02;',
    '  float aa = uPx * (diretto > 0.5 ? 1.0 : 2.0);',
    '  if (el > max(max(hh.x, hh.y), max(hh.z, hh.w)) + aa) return c;',
    '  vec4 s1 = texture2D(uMonti, vec2(u, 0.875));',
    '  float ill = uLI.z;',
    '  float lato = uLI.w > az ? 1.0 : -1.0;',
    '  float vic = exp(-pow((az - uLI.w) / 0.30, 2.0));',     // vicino alla luna: controluce
    '  vec4 dep = hh - el;',
    '  vec4 m = clamp(dep / aa + 0.5, 0.0, 1.0);',
    '  float eh = max(el, 0.0);',
    // la luna e' dietro i monti: facce in ombra, bordi d'argento sui crinali, neve che brilla piano vicino alle cime
    '  if (m.x > 0.0) {',                       // catena alpina lontana, innevata, velata dall'aria
    '    float ond = texture2D(uOnde, vec2(dep.x * 3.0 + 0.21, az * 2.5)).a - 0.5;',
    '    vec4 sw = texture2D(uMonti, vec2(u + ond * 0.010, 0.625));',          // pendenza letta un po' di lato: spigoli non dritti
    '    float pen = mix(mix(sw.x, sw.y, smoothstep(0.0, 0.010, dep.x)), sw.z, smoothstep(0.010, 0.045, dep.x)) * 6.0 - 3.0;',
    '    float lit = clamp(0.5 - lato * pen * 0.45, 0.0, 1.0) * exp(-dep.x / 0.05);',
    '    float can = 0.78 + 0.22 * texture2D(uOnde, vec2(dep.x * 0.8 + 0.5, az * 5.5)).b;',
    '    float neve = smoothstep(0.055, 0.11, hh.x) * exp(-dep.x / (0.020 + 0.012 * s1.b)) * mix(1.0, can, smoothstep(0.0, 0.006, dep.x));',
    '    vec3 sup = mix(vec3(0.010, 0.012, 0.027), mix(vec3(0.034, 0.041, 0.080), vec3(0.120, 0.130, 0.180), lit), neve) * ill;',
    '    sup += vec3(0.12, 0.13, 0.16) * ill * vic * exp(-dep.x / 0.0022);',
    '    c = mix(c, mix(sup, nc, clamp(0.34 + 0.45 * uAmb.y + 0.62 * exp(-eh / 0.045), 0.0, 1.0)), m.x);',
    '  }',
    '  if (m.y > 0.0) {',                       // monti lontani azzurri
    '    vec3 sup = vec3(0.006, 0.008, 0.020) * (0.5 + 0.5 * ill) + vec3(0.012, 0.014, 0.026) * ill * exp(-dep.y / 0.012);',
    '    sup += vec3(0.08, 0.09, 0.11) * ill * vic * exp(-dep.y / 0.0018);',
    '    c = mix(c, mix(sup, nc, clamp(0.22 + 0.40 * uAmb.y + 0.75 * exp(-eh / 0.030), 0.0, 1.0)), m.y);',
    '  }',
    '  if (m.z > 0.0) {',                       // le grandi montagne scure: crinale netto, base che sparisce nella foschia
    '    vec3 sup = vec3(0.0016, 0.0021, 0.0055) * (0.6 + 0.4 * ill) + vec3(0.004, 0.005, 0.010) * ill * exp(-dep.z / 0.010);',
    '    sup += vec3(0.07, 0.075, 0.095) * ill * (0.25 + 0.75 * vic) * exp(-dep.z / 0.0014);',
    '    c = mix(c, mix(sup, nc, clamp(0.05 + 0.30 * uAmb.y + 0.88 * exp(-eh / 0.026), 0.0, 1.0)), m.z);',
    '  }',
    '  if (m.w > 0.0) {',                       // il bosco sulla riva, quasi nero
    '    c = mix(c, mix(vec3(0.0008, 0.0010, 0.0024), nc, clamp(0.02 + 0.15 * uAmb.y + 0.80 * exp(-eh / 0.009), 0.0, 1.0)), m.w);',
    '  }',
    '  return c;',
    '}',

    'vec3 paesaggio(vec3 rd, float diretto, float az, float el, vec3 nc, float nb) {',
    '  float an = sqrt(max(2.0 - 2.0 * dot(rd, uLD), 0.0));',
    '  vec3 c = cielo(el, az, an);',
    '  float notte = 1.0 - uAmb.x;',
    '  if (diretto > 0.5) {',
    '    float vis = notte * smoothstep(0.0, 0.12, el) * (1.0 - 0.85 * uLI.y * exp(-an / 0.25));',
    '    c += stelle(az, el, vis);',
    '    c += viaLattea(rd, vis * (1.0 - 0.75 * uLI.y) * smoothstep(0.02, 0.2, el), az, el);',
    '    c += vec3(0.85, 0.9, 1.0) * meteora(az, el) * notte;',
    '  }',
    '  c += luna(rd, diretto, an);',
    '  if (diretto > 0.5) { vec4 nv = nuvole(rd, an); c = mix(c, nv.rgb, nv.a); }',
    '  float od = nebbia(uCam.y, uCam.y + 20000.0 * max(el, 0.0), 20000.0) * nb;',
    '  c = mix(nc, c, exp(-od));',
    '  return montagne(c, az, el, diretto, nc);',
    '}',

    'vec3 acqua(vec3 rd, vec2 uv, vec3 nc) {',
    '  float dist = uCam.y / -rd.y;',
    '  vec3 P = rd * dist;',
    '  vec2 q = vec2(P.x + uCam.x, P.z);',
    '  vec3 n = normaleAcqua(q);',
    '  vec3 rr = reflect(rd, n);',
    '  rr.y = max(rr.y, 0.0015);',
    '  rr = normalize(rr);',
    '  float cosi = max(-dot(rd, n), 0.0);',
    '  float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);',
    '  float nb = 0.35 + 1.3 * texture2D(uOnde, q * 0.004 + uNO.xy).a;',
    '  float raz = atan(rr.x, rr.z);',
    '  vec3 rif = paesaggio(rr, 0.0, raz, rr.y / length(rr.xz), coloreNebbia(raz, rr.y), nb);',
    '  vec3 c = vec3(0.0005, 0.0009, 0.0015) * (0.4 + 0.6 * uLI.y) + rif * F;',
    '  vec4 bq = texture2D(uBagl, uv + vec2(n.x * 0.03, n.z * 0.08));',
    '  float onda = texture2D(uOnde, q * vec2(0.060, 0.140) + uOO.zw).b;',
    '  c += CALDO * (bq.g * (0.25 + 0.75 * F) * 0.9 + bq.b * (0.3 + 1.2 * onda) * 0.25);',
    '  float od = nebbia(uCam.y, 0.0, dist) * nb + dist * 0.00005;',
    '  float T = exp(-od);',
    '  return c * T + nc * (1.0 - T);',
    '}',

    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / uRis;',
    '  vec2 ndc = uv * 2.0 - 1.0;',
    '  vec3 rd = normalize(uCF + uCR * (ndc.x * uTan.x) + uCU * (ndc.y * uTan.y));',
    '  vec4 bg = texture2D(uBagl, uv);',
    '  float el = rd.y / length(rd.xz);',
    '  float az = atan(rd.x, rd.z);',
    '  vec3 nc = coloreNebbia(az, el);',
    '  vec3 c;',
    '  if (el < -uCam.y / RIVA) c = acqua(rd, uv, nc);',
    '  else {',
    '    float nb = 0.35 + 1.3 * texture2D(uOnde, vec2(rd.x * 300.0 + uCam.x, rd.z * 300.0) * 0.004 + uNO.xy).a;',
    '    c = paesaggio(rd, 1.0, az, el, nc, nb);',
    '  }',
    '  c += CALDO * bg.r * (0.8 + 1.2 * uAmb.y);',             // nella nebbia la luce delle lanterne si sparge di piu'
    '  c = 1.0 - exp(-c * 1.2);',
    '  c = pow(c, vec3(0.4545));',
    '  vec2 vg = ndc * vec2(0.75, 0.9);',
    '  c *= 1.0 - 0.14 * dot(vg, vg);',
    '  c += (texture2D(uRum, gl_FragCoord.xy / 256.0).r - 0.5) / 255.0;',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  window.whSalvaschermo.scena({
    id: 'lanterne',
    three: false,
    nitidezza: 'media',
    crea: function (ctx) {
      var gl = ctx.gl, A = ctx.aiuti, casa = ctx.casa;
      var w = ctx.larghezza, h = ctx.altezza;
      var qual = Math.max(0.5, Math.min(1, +ctx.qualita || 1));
      var mie = [];          // tessiture fatte qui (A.libera non le conosce)

      function frac(x) { return x - Math.floor(x); }
      function nuovaTex(tw, th, px, ripeti, mip) {
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
        var wr = ripeti ? gl.REPEAT : gl.CLAMP_TO_EDGE;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
        else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        mie.push(t);
        return t;
      }

      // ---------------------------------------------------------------- increspature (256x256, si ripete)
      // somma di onde con un numero intero di cicli per tessera: r,g = pendenze, b = altezza, a = macchie morbide
      function creaOnde() {
        var N = 256, n = N * N, c = ctx.casuale(4242);
        var hh = new Float64Array(n), dx = new Float64Array(n), dz = new Float64Array(n), ff = new Float64Array(n);
        function somma(quante, kMin, kMax, anis, esp, uh, ux, uz) {
          for (var o = 0; o < quante; o++) {
            var kz = Math.round(kMin + (kMax - kMin) * c()) * (c() < 0.5 ? -1 : 1);
            var kx = Math.round((c() * 2 - 1) * Math.abs(kz) * anis);
            var kk = Math.sqrt(kx * kx + kz * kz), amp = Math.pow(kk, -esp) * (0.5 + c()), fase = c() * TAU;
            var ax = TAU * kx / N, az = TAU * kz / N, cx = Math.cos(ax), sx = Math.sin(ax);
            for (var j = 0; j < N; j++) {
              var re = Math.cos(az * j + fase), im = Math.sin(az * j + fase), i = j * N;
              for (var x = 0; x < N; x++, i++) {
                uh[i] += amp * im;
                if (ux) { ux[i] += amp * re * ax; uz[i] += amp * re * az; }
                var tr = re * cx - im * sx; im = re * sx + im * cx; re = tr;
              }
            }
          }
        }
        somma(16, 2, 9, 0.75, 1.0, hh, dx, dz);     // onde lunghe, creste poco inclinate
        somma(30, 9, 40, 1.20, 0.9, hh, dx, dz);    // increspature corte, in tutte le direzioni
        somma(10, 1, 5, 1.0, 1.0, ff, null, null);  // macchie larghe e morbide (nebbia, via lattea)
        var md = 1e-9, mh = 1e-9, mf = 1e-9, i;
        for (i = 0; i < n; i++) { md = Math.max(md, Math.abs(dx[i]), Math.abs(dz[i])); mh = Math.max(mh, Math.abs(hh[i])); mf = Math.max(mf, Math.abs(ff[i])); }
        var px = new Uint8Array(n * 4);
        for (i = 0; i < n; i++) {
          px[i * 4] = Math.round(127.5 + 127 * dx[i] / md);
          px[i * 4 + 1] = Math.round(127.5 + 127 * dz[i] / md);
          px[i * 4 + 2] = Math.round(127.5 + 127 * hh[i] / mh);
          px[i * 4 + 3] = Math.round(127.5 + 127 * ff[i] / mf);
        }
        return nuovaTex(N, N, px, true, true);
      }

      // ---------------------------------------------------------------- creste dei monti (2048 x 4)
      // riga 0: strati 0 e 1 (alto, basso: 16 bit), riga 1: strati 2 e 3, riga 2: pendenze, riga 3: pendenze e neve
      function creaMonti() {
        var L = 2048, c = ctx.casuale(777), da = 2 * AZ / (L - 1), i;
        var g = [];
        for (var k = 0; k < 4; k++) { var gg = new Float64Array(1024); for (i = 0; i < 1024; i++) gg[i] = c() * 2 - 1; g.push(gg); }
        function rum(k, x) {
          var gg = g[k], i0 = Math.floor(x), f = x - i0, a = gg[i0 & 1023], b = gg[(i0 + 1) & 1023], u = f * f * f * (f * (f * 6 - 15) + 10);
          return 2 * (a * f * (1 - u) + b * (f - 1) * u);
        }
        function creste(k, x, ott) {
          var s = 0, amp = 0.55, fr = 1, peso = 1, nn = 0;
          for (var o = 0; o < ott; o++) { var v = 1 - Math.abs(rum(k, x * fr + o * 31.7)); v *= v; s += v * amp * peso; nn += amp; peso = Math.min(1, v * 1.8); fr *= 2.07; amp *= 0.47; }
          return s / nn;
        }
        function fbm(k, x, ott) {
          var s = 0, amp = 0.5, fr = 1, nn = 0;
          for (var o = 0; o < ott; o++) { s += rum(k, x * fr + o * 13.1) * amp; nn += amp; fr *= 2.11; amp *= 0.5; }
          return s / nn;
        }
        function gauss(x, m, s) { var q = (x - m) / s; return Math.exp(-q * q); }
        function sstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
        function cono(x, x0, alt, larg, esp) { var q = 1 - Math.abs(x - x0) / larg; return q > 0 ? alt * Math.pow(q, esp) : 0; }
        var e0 = new Float64Array(L), e1 = new Float64Array(L), e2 = new Float64Array(L), e3 = new Float64Array(L), nv = new Float64Array(L);
        for (i = 0; i < L; i++) {
          var az = (i / (L - 1) * 2 - 1) * AZ;
          // 0: la catena alpina lontana e innevata, alta dentro la valle
          e0[i] = 0.035 + 0.150 * (0.45 + 0.55 * gauss(az, 0.15, 0.22)) * creste(0, az * 6.0 + 2.0, 7);
          // 1: monti lontani azzurri, bassi al centro della valle (si vedono le cime innevate dietro)
          e1[i] = 0.018 + 0.080 * (1.0 - 0.60 * gauss(az, 0.16, 0.15)) * creste(1, az * 8.0 + 5.0, 6);
          // 2: le due grandi montagne scure che aprono la valle (e una terza a sinistra)
          var b2 = Math.max(cono(az, -0.27, 0.175, 0.46, 1.25), cono(az, 0.60, 0.190, 0.46, 1.2), cono(az, -0.88, 0.12, 0.35, 1.2));
          e2[i] = 0.008 + b2 + (0.008 + 0.28 * b2) * (creste(2, az * 9.0 + 1.0, 6) - 0.45);
          // 3: colline vicine con il bosco, piu' alte ai lati
          e3[i] = 0.004 + 0.040 * (0.25 + 1.0 * sstep(-0.30, -0.75, az) + 0.6 * sstep(0.40, 0.85, az)) * (0.55 + 0.45 * fbm(3, az * 9.0 + 7.0, 5));
          nv[i] = 0.5 + 0.5 * fbm(0, az * 11.0 + 40.0, 4);
        }
        // alberi lungo le creste vicine: coni stretti, qualche radura
        function alberi(e, hMin, hMax, lMin, lMax, seme) {
          var r = ctx.casuale(seme), out = new Float64Array(e), pos = -AZ;
          while (pos < AZ) {
            var lg = lMin + (lMax - lMin) * r(), al = hMin + (hMax - hMin) * r();
            if (r() < 0.12) al *= 0.3;
            var ic = Math.round((pos / AZ + 1) / 2 * (L - 1)), base = e[Math.max(0, Math.min(L - 1, ic))];
            var i0 = Math.max(0, Math.floor(ic - lg / da)), i1 = Math.min(L - 1, Math.ceil(ic + lg / da));
            for (var j = i0; j <= i1; j++) {
              var a = (j / (L - 1) * 2 - 1) * AZ, kk = 1 - Math.abs(a - pos) / lg;
              if (kk > 0) out[j] = Math.max(out[j], base - al * 0.15 + al * Math.pow(kk, 1.4));
            }
            pos += lg * (0.6 + 0.9 * r());
          }
          return out;
        }
        e3 = alberi(e3, 0.008, 0.018, 0.0026, 0.0050, 31);
        function pend(e) { var d = new Float64Array(L); for (var j = 0; j < L; j++) d[j] = (e[Math.min(L - 1, j + 1)] - e[Math.max(0, j - 1)]) / (2 * da); return d; }
        function sfoca(d, r) {
          var o = new Float64Array(L), s = new Float64Array(L + 1);
          for (var j = 0; j < L; j++) s[j + 1] = s[j] + d[j];
          for (j = 0; j < L; j++) { var a = Math.max(0, j - r), b = Math.min(L, j + r + 1); o[j] = (s[b] - s[a]) / (b - a); }
          return o;
        }
        var p0 = pend(e0), p1 = pend(e1), p2 = sfoca(pend(e2), 2), p3 = pend(e3), p0m = sfoca(p0, 4), p0g = sfoca(p0, 16);
        var px = new Uint8Array(L * 4 * 4), R = L * 4;
        function alto(v) { return Math.max(0, Math.min(65535, Math.round((v + 0.02) / 0.30 * 65535))); }
        function pp(v) { return Math.max(0, Math.min(255, Math.round(127.5 + v / 3 * 127))); }
        for (i = 0; i < L; i++) {
          var o = i * 4, q0 = alto(e0[i]), q1 = alto(e1[i]), q2 = alto(e2[i]), q3 = alto(e3[i]);
          px[o] = q0 >> 8; px[o + 1] = q0 & 255; px[o + 2] = q1 >> 8; px[o + 3] = q1 & 255;
          px[R + o] = q2 >> 8; px[R + o + 1] = q2 & 255; px[R + o + 2] = q3 >> 8; px[R + o + 3] = q3 & 255;
          px[2 * R + o] = pp(p0[i]); px[2 * R + o + 1] = pp(p0m[i]); px[2 * R + o + 2] = pp(p0g[i]); px[2 * R + o + 3] = pp(p1[i]);
          px[3 * R + o] = pp(p2[i]); px[3 * R + o + 1] = pp(p3[i]); px[3 * R + o + 2] = Math.round(255 * Math.max(0, Math.min(1, nv[i]))); px[3 * R + o + 3] = 0;
        }
        return nuovaTex(L, 4, px, false, false);
      }

      // ---------------------------------------------------------------- il volto della luna (128 x 128)
      // i mari veri, piu' o meno dove sono (nord in alto): chi guarda bene riconosce la luna
      function creaLuna() {
        var N = 128, c = ctx.casuale(99), px = new Uint8Array(N * N * 4), i, j, k;
        var MARI = [   // x, y, raggio x, raggio y, quanto scuro
          [-0.35, 0.36, 0.27, 0.24, 0.42], [-0.62, 0.02, 0.26, 0.42, 0.36], [0.15, 0.38, 0.15, 0.14, 0.40],
          [0.30, 0.10, 0.20, 0.18, 0.42], [0.68, 0.28, 0.10, 0.08, 0.45], [0.55, -0.12, 0.13, 0.17, 0.32],
          [-0.18, -0.38, 0.17, 0.13, 0.30], [-0.48, -0.38, 0.09, 0.09, 0.34], [0.02, 0.70, 0.40, 0.07, 0.25],
          [0.38, -0.30, 0.08, 0.08, 0.30], [-0.05, 0.05, 0.12, 0.10, 0.22]
        ];
        var mac = [];
        for (k = 0; k < 40; k++) mac.push([c() * 2 - 1, c() * 2 - 1, 0.02 + 0.035 * c(), (c() - 0.35) * 0.10]);
        for (j = 0; j < N; j++) {
          for (i = 0; i < N; i++) {
            var x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, a = 1.0;
            var ir = 0.30 * Math.sin(x * 9.1 + 1.3) * Math.sin(y * 7.7 - 0.4) + 0.15 * Math.sin(x * 17.3 - y * 13.1);   // bordi irregolari
            for (k = 0; k < MARI.length; k++) {
              var M = MARI[k], dx = (x - M[0]) / M[2], dy = (y - M[1]) / M[3], d2 = dx * dx + dy * dy + ir;
              a -= M[4] * Math.max(0, Math.min(1, (1.25 - d2) / 0.7));
            }
            for (k = 0; k < mac.length; k++) {                 // crateri e chiazze piccole
              var q = mac[k], e2 = ((x - q[0]) * (x - q[0]) + (y - q[1]) * (y - q[1])) / (q[2] * q[2]);
              a += q[3] * Math.exp(-e2);
            }
            var tx = x + 0.12, ty = y + 0.72, tr = Math.sqrt(tx * tx + ty * ty);   // Tycho e i suoi raggi
            a += 0.35 * Math.exp(-tr * tr / 0.0025) + 0.07 * Math.exp(-tr / 0.35) * Math.pow(Math.abs(Math.cos(Math.atan2(ty, tx) * 7.0)), 12);
            a = Math.max(0.3, Math.min(1.1, a)) / 1.1;
            var o = (j * N + i) * 4;
            px[o] = px[o + 1] = px[o + 2] = px[o + 3] = Math.round(a * 255);
          }
        }
        return nuovaTex(N, N, px, false, true);
      }

      var rum = A.rumore(11);
      var texOnde = creaOnde();
      var texMonti = creaMonti();
      var texLuna = creaLuna();
      var nero = nuovaTex(1, 1, new Uint8Array([0, 0, 0, 0]), false, false);

      // ---------------------------------------------------------------- le lanterne
      // quasi meta' delle lanterne parte a gruppi: accese insieme nello stesso punto del lago, salgono come una nuvola.
      // Le classi vanno nel buffer dalla piu' lontana alla piu' vicina: le vicine, disegnate dopo, coprono le altre.
      var caso = ctx.casuale(1201), lista = [];
      var GRUPPI = [[0, 0, 0], [0, 0, 0], [3, 0.30, 0.16], [7, 0.45, 0.10], [9, 0.45, 0.07]];   // quanti, frazione, larghezza
      CLASSI.slice().reverse().forEach(function (c, ri) {
        var ci = CLASSI.length - 1 - ri, gp = GRUPPI[ci];
        var n = Math.round(c[0] * (0.55 + 0.45 * qual)), ng = gp[0], gruppi = [], g;
        for (g = 0; g < ng; g++) gruppi.push([caso(), 0.10 + 0.80 * caso(), c[1] + (c[2] - c[1]) * caso(), caso(), 1.0 + c[6] * caso()]);
        for (var i = 0; i < n; i++) {
          var off = caso(), lat = (i + caso()) / n, d = c[1] + (c[2] - c[1]) * caso(), seme = caso(), tf = 1.0 + c[6] * caso() * caso();
          if (ng && caso() < gp[1]) {
            var G = gruppi[Math.floor(caso() * ng)];
            off = (G[0] + (caso() - 0.5) * 0.035 + 1) % 1; lat = G[1] + (caso() - 0.5) * gp[2] * 2;
            d = G[2] * (0.90 + 0.20 * caso()); seme = G[3]; tf = G[4] + caso() * 6.0;
          }
          lista.push([off, c[3], d, lat, c[4] + (c[5] - c[4]) * caso(), tf, caso(), caso(), seme]);
        }
        // l'onda: ogni 320 s una fila di lanterne si accende sull'acqua una dopo l'altra, da sinistra a destra,
        // resta a galla qualche secondo e poi sale tutta insieme (a distanza media, fra le classi lontane e le vicine)
        if (ci === 3) {
          var nOnda = Math.round(28 * (0.6 + 0.4 * qual)), baseOnda = caso();
          for (var w = 0; w < nOnda; w++) {
            var f = Math.max(0, Math.min(1, (w + (caso() - 0.5) * 0.6) / (nOnda - 1)));
            // fase piu' grande = accesa prima: la prima a sinistra; la fila fa un arco leggero verso il largo
            lista.push([(baseOnda + (1 - f) * 0.028) % 1, 320, 44 + 14 * Math.sin(f * Math.PI) + 6 * caso(), 0.22 + 0.74 * f,
              0.62 + 0.12 * caso(), 6.0 + 2.0 * caso(), caso(), caso(), 0.5]);
          }
        }
      });
      var N = lista.length;
      var vert = new Float32Array(N * 3 * 4 * 12), ind = new Uint16Array(N * 3 * 6);
      var ANG = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (var copia = 0; copia < 3; copia++) {
        for (var i = 0; i < N; i++) {
          var qd = copia * N + i, L = lista[i];
          for (var k = 0; k < 4; k++) {
            var o = (qd * 4 + k) * 12;
            vert[o] = ANG[k][0]; vert[o + 1] = ANG[k][1]; vert[o + 2] = copia; vert[o + 3] = L[8];
            for (var j = 0; j < 8; j++) vert[o + 4 + j] = L[j];
          }
          var e = qd * 6, v = qd * 4;
          ind[e] = v; ind[e + 1] = v + 1; ind[e + 2] = v + 2; ind[e + 3] = v; ind[e + 4] = v + 2; ind[e + 5] = v + 3;
        }
      }
      var vbo = A.buffer(vert), ibo = A.buffer(ind, gl.ELEMENT_ARRAY_BUFFER);

      // ---------------------------------------------------------------- programmi
      var progB = A.programma('#define BAGLIORE\n' + VS_LANTERNE, FS_BAGLIORE);
      var progD = A.programma('#define DIRETTA\n' + VS_LANTERNE, FS_DIRETTA);
      var progR = A.programma('#define RIFLESSO\n' + VS_LANTERNE, FS_RIFLESSO);
      var progS = A.programma(VS_SFONDO, FS_SFONDO);
      function info(prog) { return { p: prog, u: A.uniformi(prog), a: gl.getAttribLocation(prog, 'a'), b: gl.getAttribLocation(prog, 'b') }; }
      var PB = info(progB), PD = info(progD), PR = info(progR), PS = info(progS);

      // ---------------------------------------------------------------- tela piccola per il bagliore
      var fbo = null, rtTex = null, rtW = 0, rtH = 0, rtOk = false;
      function creaRT() {
        var lungo = 224, asp = w / h;
        var nw = asp >= 1 ? lungo : Math.max(32, Math.round(lungo * asp));
        var nh = asp >= 1 ? Math.max(32, Math.round(lungo / asp)) : lungo;
        if (rtTex && nw === rtW && nh === rtH) return;
        if (rtTex) gl.deleteTexture(rtTex);
        if (fbo) gl.deleteFramebuffer(fbo);
        rtW = nw; rtH = nh;
        rtTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, rtTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, rtW, rtH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rtTex, 0);
        rtOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      creaRT();

      // ---------------------------------------------------------------- dati della casa, seguiti piano
      function num(x, def) { return (typeof x === 'number' && isFinite(x)) ? x : def; }
      function datoLuce() { return Math.max(0, Math.min(1, num(casa.sole && casa.sole.luce, 0))); }
      function datoFase() { var f = num(casa.luna && casa.luna.fase, 0.5); return ((f % 1) + 1) % 1; }
      function datoNebbia() {
        var m = casa.meteo && casa.meteo.tipo;
        return m === 'nebbia' ? 1 : (m === 'pioggia' || m === 'neve' || m === 'temporale') ? 0.45 : (m === 'nuvoloso' ? 0.2 : 0);
      }
      function datoNuvole() {     // soglia del rumore e quantita' delle nuvole
        var m = casa.meteo && casa.meteo.tipo;
        if (m === 'sereno') return [0.70, 0.0];
        if (m === 'poco_nuvoloso') return [0.56, 0.80];
        if (m === 'nuvoloso') return [0.46, 0.95];
        if (m === 'nebbia') return [0.50, 0.70];
        if (m === 'pioggia' || m === 'neve' || m === 'temporale') return [0.42, 1.0];
        return [0.60, 0.55];
      }
      // il primo fotogramma parte dai valori giusti (l'ospite aggiorna sole e luna appena prima di disegnare)
      var st = null;
      function segui(dt) {
        var nv = datoNuvole();
        if (!st) { st = { luce: datoLuce(), fase: datoFase(), nebbia: datoNebbia(), nuvS: nv[0], nuvQ: nv[1] }; return; }
        var k = 1 - Math.exp(-Math.max(0, dt) / 2.5);
        st.luce += (datoLuce() - st.luce) * k;
        st.nebbia += (datoNebbia() - st.nebbia) * k;
        st.nuvS += (nv[0] - st.nuvS) * k;
        st.nuvQ += (nv[1] - st.nuvQ) * k;
        var df = datoFase() - st.fase; df -= Math.round(df);
        st.fase = (((st.fase + df * k) % 1) + 1) % 1;
      }

      // ---------------------------------------------------------------- telecamera
      var cam = { R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, 1], x: 0, y: 2, tanX: 1, tanY: 1 };
      var lun = { D: [0, 0, 1], R: [1, 0, 0], U: [0, 1, 0], az: LUNA_AZ };
      function per(t, p) { return (t % p) / p * TAU; }
      // la luna percorre piano un arco sopra la valle (40 minuti per andare e tornare): mai ferma per ore nello stesso punto
      function aggiornaLuna(t) {
        var f = per(t, 2400), az = LUNA_AZ + 0.09 * Math.sin(f), el = LUNA_EL + 0.012 * Math.cos(f);
        var D = [Math.sin(az), el, Math.cos(az)], l = Math.hypot(D[0], D[1], D[2]);
        D = [D[0] / l, D[1] / l, D[2] / l];
        var lr = Math.hypot(D[2], D[0]), R = [D[2] / lr, 0, -D[0] / lr];
        lun.D = D; lun.R = R; lun.az = az;
        lun.U = [D[1] * R[2] - D[2] * R[1], D[2] * R[0] - D[0] * R[2], D[0] * R[1] - D[1] * R[0]];
      }
      function base(yaw, pitch, roll, o) {
        var cp = Math.cos(pitch), F = [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
        var R0 = [Math.cos(yaw), 0, -Math.sin(yaw)];
        var U0 = [F[1] * R0[2] - F[2] * R0[1], F[2] * R0[0] - F[0] * R0[2], F[0] * R0[1] - F[1] * R0[0]];
        var cr = Math.cos(roll), sr = Math.sin(roll);
        o.R = [R0[0] * cr + U0[0] * sr, R0[1] * cr + U0[1] * sr, R0[2] * cr + U0[2] * sr];
        o.U = [U0[0] * cr - R0[0] * sr, U0[1] * cr - R0[1] * sr, U0[2] * cr - R0[2] * sr];
        o.F = F;
      }
      function aggiornaCamera(t) {
        var asp = w / h, k = Math.max(0, Math.min(1, (1.25 - asp) / 0.75));   // 0 orizzontale .. 1 verticale
        var fov = (46 + 22 * k) * Math.PI / 180;
        cam.tanY = Math.tan(fov / 2); cam.tanX = cam.tanY * asp;
        var orizz = 0.35 + 0.06 * k;                                         // altezza dell'orizzonte sullo schermo
        var p0 = Math.atan((1 - 2 * orizz) * cam.tanY);
        var yaw = 0.10 * k + 0.028 * Math.sin(per(t, 317)) + 0.010 * Math.sin(per(t, 131) + 1.3);
        var pitch = p0 + 0.005 * Math.sin(per(t, 203));
        var roll = 0.0035 * Math.sin(per(t, 97) + 0.4);
        cam.y = 2.1 + 1.3 * (0.5 - 0.5 * Math.cos(per(t, 420)));            // sale e scende lentissima
        cam.x = 1.6 * Math.sin(per(t, 530));
        base(yaw, pitch, roll, cam);
      }

      // ---------------------------------------------------------------- stella cadente (rara, breve)
      function meteora(t) {
        var PER = 89, k = Math.floor(t / PER), loc = t - k * PER;
        var r = ctx.casuale(5501 + k * 7919);
        var quando = 6 + r() * (PER - 14), dur = 0.6 + r() * 0.5, si = r() < 0.8;
        var a0 = -0.45 + r() * 0.75, e0 = 0.30 + r() * 0.25, dir = r() < 0.5 ? -1 : 1, lg = 0.12 + r() * 0.15;
        if (!si || loc < quando || loc > quando + dur) return [0, 0, 0, 0, 0, 0];
        return [a0, e0, a0 + dir * lg * 0.8, e0 - lg * 0.55, (loc - quando) / dur, 1];
      }

      // ---------------------------------------------------------------- uniformi
      function f1(u, n, x) { if (u[n]) gl.uniform1f(u[n], x); }
      function f2(u, n, x, y) { if (u[n]) gl.uniform2f(u[n], x, y); }
      function f3(u, n, v) { if (u[n]) gl.uniform3f(u[n], v[0], v[1], v[2]); }
      function f4(u, n, x, y, z, q) { if (u[n]) gl.uniform4f(u[n], x, y, z, q); }
      function i1(u, n, x) { if (u[n]) gl.uniform1i(u[n], x); }
      var fr = { tS: 0, oo: [0, 0, 0, 0], no: [0, 0, 0, 0], met: [0, 0, 0, 0, 0, 0], ls: [0, 0, 1] };
      var RHO = 0.0035, HF = 4.0;
      function comuni(u) {
        f3(u, 'uCam', [cam.x, cam.y, 0]); f3(u, 'uCR', cam.R); f3(u, 'uCU', cam.U); f3(u, 'uCF', cam.F);
        f2(u, 'uTan', cam.tanX, cam.tanY); f2(u, 'uRis', w, h);
        f2(u, 'uNeb', RHO * (1 + 4.0 * st.nebbia), HF * (1 + 0.8 * st.nebbia));
        f4(u, 'uOO', fr.oo[0], fr.oo[1], fr.oo[2], fr.oo[3]);
        f4(u, 'uOA', 0.10, 0.21, 0.07, 0.12);
        if (u.uOnde) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texOnde); gl.uniform1i(u.uOnde, 1); }
      }
      function lanterne(P, inizio, quadrati) {
        gl.useProgram(P.p);
        var u = P.u;
        comuni(u);
        f1(u, 'uT', fr.tS); f1(u, 'uVc', VC);
        f4(u, 'uVento', 0.05, 0.15, 0.42, 1.15);
        f1(u, 'uLum', 1.0);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 48, 0);
        if (P.a >= 0) { gl.enableVertexAttribArray(P.a); gl.vertexAttribPointer(P.a, 4, gl.FLOAT, false, 48, 16); }
        if (P.b >= 0) { gl.enableVertexAttribArray(P.b); gl.vertexAttribPointer(P.b, 4, gl.FLOAT, false, 48, 32); }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.drawElements(gl.TRIANGLES, quadrati * 6, gl.UNSIGNED_SHORT, inizio * 12);
        if (P.a > 0) gl.disableVertexAttribArray(P.a);
        if (P.b > 0) gl.disableVertexAttribArray(P.b);
      }

      return {
        ridimensiona: function (W2, H2) { w = W2; h = H2; creaRT(); },
        disegna: function (t, dt) {
          segui(dt);
          aggiornaCamera(t);
          aggiornaLuna(t);
          fr.tS = ((t % SUPER) + SUPER) % SUPER;
          var camZ = VC * t;
          fr.oo = [frac(t * 0.0021), frac((camZ + t * 0.10) * 0.052), frac(-t * 0.0043), frac((camZ + t * 0.22) * 0.140)];
          fr.no = [frac(t * 0.0012), frac(camZ * 0.004 + t * 0.0006), 0, 0];
          var fi = st.fase * TAU, ill = 0.5 - 0.5 * Math.cos(fi), inc = -0.45;
          fr.ls = [Math.sin(fi) * Math.cos(inc), Math.sin(fi) * Math.sin(inc), -Math.cos(fi)];
          fr.met = meteora(t);

          gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
          // 1) bagliore nella tela piccola
          if (rtOk) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.viewport(0, 0, rtW, rtH);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
            lanterne(PB, 0, 3 * N);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          }
          // 2) sfondo
          gl.viewport(0, 0, w, h);
          gl.disable(gl.BLEND);
          gl.useProgram(PS.p);
          var u = PS.u;
          comuni(u);
          f1(u, 'uPx', 2 * cam.tanY / h);
          f1(u, 'uFase', (t % 60) / 60);
          f3(u, 'uLD', lun.D); f3(u, 'uLR', lun.R); f3(u, 'uLU', lun.U); f3(u, 'uLS', fr.ls);
          f4(u, 'uLI', LUNA_R, ill, (0.25 + 0.75 * ill) * (1 - 0.5 * st.luce), lun.az);
          f4(u, 'uNO', fr.no[0], fr.no[1], 0, 0);
          f4(u, 'uAmb', st.luce, st.nebbia, 0, 0);
          f4(u, 'uMet', fr.met[0], fr.met[1], fr.met[2], fr.met[3]);
          f2(u, 'uMetI', fr.met[4], fr.met[5]);
          f4(u, 'uNuv', frac(t * 0.0009), frac(t * 0.0004 + 0.37), st.nuvS, st.nuvQ);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rum); i1(u, 'uRum', 0);
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texMonti); i1(u, 'uMonti', 2);
          gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, rtOk ? rtTex : nero); i1(u, 'uBagl', 3);
          gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, texLuna); i1(u, 'uLuna', 4);
          A.triangolo();
          // 3) lanterne e riflessi, sommati
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
          lanterne(PR, N, N);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          lanterne(PD, 0, N);
          gl.disable(gl.BLEND);
          gl.activeTexture(gl.TEXTURE0);
        },
        distruggi: function () {
          try {
            mie.forEach(function (t) { gl.deleteTexture(t); });
            if (rtTex) gl.deleteTexture(rtTex);
            if (fbo) gl.deleteFramebuffer(fbo);
          } catch (e) { /* contesto gia' perso */ }
          mie = []; rtTex = null; fbo = null;
          A.libera();
        }
      };
    }
  });
})();

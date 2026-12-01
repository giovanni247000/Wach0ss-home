/* Wach0ss Home - SALVASCHERMO, scena "Ferrofluido" (seconda versione, 01/12/2026)
   Macro in uno studio nero: una pozza di ferrofluido nero lucidissimo su una piastra a specchio. Il liquido forma una
   cupola coperta di aculei a cono, grassi e fitti, disposti a reticolo esagonale che segue la cupola e uniti al
   liquido con raccordi concavi. Gli aculei si alzano e si abbassano a ondate (anelli, spirale, battito, onde) e ogni
   tanto la massa si trasforma: dalla pozza tornata liscia sale una torre di aculei a spirale; si divide in due picchi
   che battono a turno; si schiaccia in una corona; si calma in una cupola d'ossidiana e poi erutta.
   Luci da studio: softbox lunghe e strette (linee nette sui fianchi degli aculei) e due controluce, uno freddo e uno
   caldo, che disegnano la sagoma. Il consumo della casa (casa.potenza.w) e' l'energia: 0 W calma (aculei bassi,
   luce fredda), 3000 W furiosa (aculei alti e affilati, onde veloci, controluce caldo); senza dato un respiro calmo.
   Tecnica (3 passate): 1) raymarching. La cupola e' un ellissoide; i suoi punti vanno nel piano con la proiezione
   stereografica, dove il reticolo esagonale e' regolare: ogni punto guarda solo i 3 aculei del triangolo del
   reticolo che lo contiene (coni concavi uniti con un minimo morbido, in ordine di distanza). Le altezze degli aculei
   le calcola JavaScript (tessitura 64x32, con i massimi dei vicini per allungare i passi). La torre ha un suo
   reticolo conforme avvolto a spirale. La piastra e' uno specchio: il raggio la attraversa e prosegue nel mondo
   riflesso (y -> |y|). Le linee di luce sono filtrate con la curvatura (dai campioni della normale) e i bordi hanno
   un antialias di copertura: niente scintillii. 2) bagliore a 1/4. 3) composizione: profondita' di campo (la
   sfocatura viaggia in alfa), bagliore, vignettatura, grana. */
(function () {
  'use strict';

  var RET = 0.13;          // passo del reticolo esagonale nel piano stereografico
  var HMAXC = 2.6;         // altezza massima rappresentabile di un aculeo (in passi del reticolo)
  var SALTO = 0.55;        // differenza massima di altezza fra aculei vicini (in passi)
  var DUE_PI = Math.PI * 2;

  var VS = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

  // bagliore: dalla scena a una tessitura a 1/4, solo le parti piu' chiare, sfocate
  var FS_BAGLIORE = [
    'precision highp float;',
    'uniform sampler2D uSc;',
    'uniform vec2 uPxA, uPxB;',
    // (8 prese bilineari a scacchiera su 8 x 8 pixel)
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy * uPxB;',
    '  vec3 s = vec3(0.0);',
    '  for (int i = 0; i < 4; i++) {',
    '    for (int j = 0; j < 2; j++) {',
    '      vec2 o = vec2(float(i), float(j) * 2.0 + mod(float(i), 2.0)) - 1.5;',
    '      vec3 c = texture2D(uSc, uv + o * 2.0 * uPxA).rgb;',
    '      c *= c;',
    '      s += max(c - vec3(0.42), vec3(0.0));',
    '    }',
    '  }',
    '  gl_FragColor = vec4(sqrt(s / 8.0), 1.0);',
    '}'
  ].join('\n');

  // composizione: profondita' di campo (16 prese su un disco grande quanto la sfocatura del punto, in alfa),
  // bagliore, vignettatura, gamma, grana
  var FS_COMPOSIZIONE = [
    'precision highp float;',
    'uniform sampler2D uSc, uBl, uRum;',
    'uniform vec2 uRis, uPxB, uGrana;',
    'uniform float uForza, uRaggio;',
    'vec3 bl(vec2 uv) { vec3 c = texture2D(uBl, uv).rgb; return c * c; }',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / uRis;',
    '  vec4 c0 = texture2D(uSc, uv);',
    '  vec3 acc = c0.rgb * c0.rgb;',
    '  float pes = 1.0;',
    '  float r0 = c0.a * uRaggio;',
    '  if (r0 > 0.7) {',
    '    float ang = texture2D(uRum, gl_FragCoord.xy / 256.0).g * 6.2831853;',
    '    vec2 dir = vec2(cos(ang), sin(ang)) / uRis;',
    '    mat2 rot = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);',
    '    for (int i = 0; i < 16; i++) {',
    '      float rr = sqrt((float(i) + 0.5) / 16.0) * r0;',
    '      vec4 s = texture2D(uSc, uv + dir * rr);',
    '      float w = clamp(s.a * uRaggio - rr + 1.0, 0.0, 1.0);',
    '      acc += s.rgb * s.rgb * w; pes += w;',
    '      dir = rot * dir;',
    '    }',
    '  }',
    '  vec3 c = acc / pes;',
    // bagliore: centro + 8 prese su un cerchio (alone tondo, niente quadrati dall\'ingrandimento)
    '  vec2 o = uPxB * 2.2;',
    '  vec3 b = bl(uv) * 1.6 + bl(uv + vec2(o.x, 0.0)) + bl(uv - vec2(o.x, 0.0)) + bl(uv + vec2(0.0, o.y)) + bl(uv - vec2(0.0, o.y))',
    '         + bl(uv + o * 0.7071) + bl(uv - o * 0.7071) + bl(uv + vec2(o.x, -o.y) * 0.7071) + bl(uv - vec2(o.x, -o.y) * 0.7071);',
    '  c += b * (uForza / 9.6);',
    '  vec2 vq = (gl_FragCoord.xy - 0.5 * uRis) / uRis.y;',
    '  c *= 1.0 - 0.5 * smoothstep(0.4, 1.1, length(vq * vec2(0.8, 1.0)));',
    '  c = pow(c, vec3(0.4545));',
    '  c += (texture2D(uRum, gl_FragCoord.xy / 256.0 + uGrana).r - 0.5) * (2.0 / 255.0);',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  function sorgenteFS(passi) {
    return [
      'precision highp float;',
      '#define PASSI ' + passi,
      'uniform vec2 uRis;',
      'uniform vec3 uCo, uCx, uCy, uCz;',      // camera: posizione e base (destra, su, avanti)
      'uniform float uTf;',                     // tangente del mezzo campo verticale
      'uniform vec4 uDomA, uDomB;',             // le due cupole: centro (x, y, z) e raggio
      'uniform vec4 uFrmA, uFrmB;',             // x: schiacciamento verticale, y: aculeo piu\' alto (mondo), z/w: rotazione del reticolo
      'uniform vec2 uDue;',                     // x: seconda cupola accesa, y: raggio della fusione fra le due
      'uniform vec4 uTorre;',                   // x: quota da cui nascono gli aculei, y: raggio alla base, w: quota della punta (0 = niente torre)
      'uniform vec4 uTorreA;',                  // x: fase dell\'elica, y: altezza degli aculei (celle), z: fusione con la cupola
      'uniform vec4 uLim;',                     // ellissoide limite: x semiasse orizzontale, y verticale, z/w centro (x, z)
      'uniform sampler2D uAlt;',                // altezze degli aculei delle due cupole (64 x 32, 16 bit in RG)
      'uniform sampler2D uRum;',
      'uniform vec4 uCam;',                     // assi orizzontali della camera (destra xy, avanti zw): lo studio gira con lei
      'uniform vec3 uL1, uL2, uL3, uL4, uL5, uL6, uFondo;',
      'uniform vec3 uFuoco;',                   // x: distanza a fuoco, y: sfocatura all\'infinito (pixel), z: sfocatura massima (pixel)
      'uniform float uDiretto, uEsp;',
      'uniform vec2 uGrana;',
      'const float RET = ' + RET.toFixed(4) + ';',
      'const float HMAXC = ' + HMAXC.toFixed(3) + ';',
      'const float PI2 = 6.2831853;',

      'float smin(float a, float b, float k) {',
      '  float h = max(k - abs(a - b), 0.0) / k;',
      '  return min(a, b) - h * h * k * 0.25;',
      '}',
      // unione morbida del corpo (z) con tre aculei, in ordine di distanza: il risultato non dipende da quale
      // vertice del triangolo e' il primo (altrimenti lungo i lati del reticolo si vedrebbero delle pieghe)
      'float unione(float z, float a, float b, float c, float k) {',
      '  float lo = min(a, b), hi = max(a, b);',
      '  float m = max(lo, min(hi, c));',
      '  return smin(smin(smin(z, min(lo, c), k), m, k), max(hi, c), k);',
      '}',
      // altezza (in celle) dell'aculeo della cella v (x), la piu' alta fra lei e le sei vicine (y) e la piu' alta nei
      // due giri di celle intorno (z); off = 0 prima cupola, 0.5 seconda
      'vec3 altezze(vec2 v, float off) {',
      '  vec4 a = texture2D(uAlt, vec2((v.x + 16.5) / 64.0 + off, (v.y + 16.5) / 32.0));',
      '  return vec3((floor(a.r * 255.0 + 0.5) * 256.0 + floor(a.g * 255.0 + 0.5)) * (HMAXC / 65535.0), a.ba * HMAXC);',
      '}',
      // profilo dei picchi di ferrofluido: alla quota z il raggio e' B*a*(al*a + 1-al), a = 1 - z/H (base svasata,
      // fianchi concavi, punta affilata); distanza = scarto dal profilo per il coseno della pendenza
      'float picco(float rho, float z, float H, float B, float al) {',
      '  if (z >= H) return length(vec2(rho, z - H));',
      '  float a = 1.0 - max(z, 0.0) / H;',
      '  float dr = B * (2.0 * al * a + 1.0 - al) / H;',
      '  float d = (rho - B * a * (al * a + 1.0 - al)) * inversesqrt(1.0 + dr * dr);',
      // il picco concavo sta dentro il cono dritto con la stessa base e la stessa punta: non e' mai piu' vicino di
      // lui (cosi' ai piedi dei picchi bassi la distanza non crolla e l'aculeo non disturba i vicini)
      '  if (z > 0.4 * H) return d;',
      '  vec2 pa = vec2(rho - B, z), ba = vec2(-B, H);',
      '  float dc = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));',
      '  if (rho * H + z * B < B * H) dc = -dc;',
      '  return max(d, dc);',
      '}',
      // un aculeo, tutto misurato in celle (passo del reticolo = 1): v cella, u punto nel piano del reticolo, z quota
      // sul corpo, hc altezza. b = coordinata baricentrica del vertice: verso il lato opposto del triangolo l'aculeo
      // perde ogni influenza (cosi' quando il punto passa nel triangolo accanto non c'e' nessun gradino); un aculeo
      // quasi piatto sparisce del tutto (la cupola calma resta una sfera perfetta, senza bozze)
      // (un aculeo piccolo e' anche stretto: nasce dalla superficie liscia come un cono minuscolo, non come una bozza)
      'float aculeo(vec2 v, vec2 u, float z, float hc, float b, float ks) {',
      '  vec2 c = vec2(v.x + 0.5 * v.y, 0.8660254 * v.y);',
      '  float H = max(hc, 0.01);',
      '  return picco(length(c - u) * ks, z, H, 0.55 * min(1.0, 0.3 + 1.4 * H), 0.65) - min(0.025, 0.15 * H)',
      '         + 2.0 - smoothstep(0.0, 0.08, b) - smoothstep(0.02, 0.1, hc);',
      '}',
      // la cupola: ellissoide + aculei del triangolo del reticolo che contiene il punto (proiezione stereografica)
      'float Sloc = 0.2;',
      // passo massimo permesso dalle forme: si applica solo alla fine (dentro un minimo morbido disegnerebbe pieghe)
      'float Lim = 1e9;',
      // (mg: raggio della fusione con le altre forme; piu' lontano basta il limite, piu' vicino serve il valore vero,
      // altrimenti il limite dentro il minimo morbido diventerebbe un guscio finto)
      'float cupola(vec3 p, vec4 dom, vec4 frm, float off, float mg) {',
      '  vec3 q = p - dom.xyz;',
      '  q.y /= frm.x;',
      '  float lq = length(q);',
      '  float z = (lq - dom.w) * min(frm.x, 1.0);',
      '  if (z > frm.y + mg + 0.03) return z - frm.y;',
      '  vec3 dir = q / lq;',
      '  vec2 u = dir.xz / max(1.0 + dir.y, 0.3);',
      '  u = vec2(u.x * frm.z - u.y * frm.w, u.x * frm.w + u.y * frm.z);',
      '  float S = RET * dom.w * 2.0 / (1.0 + dot(u, u));',         // passo del reticolo sulla cupola, qui (mondo)
      // in celle; salendo sul corpo le celle si allargano a ventaglio: le distanze nel piano si riportano alla base
      '  u /= RET;',
      '  vec2 g = vec2(u.x - u.y * 0.5773503, u.y * 1.1547005);',
      '  vec2 g0 = floor(g);',
      '  vec2 f = g - g0;',
      '  float sp = step(1.0, f.x + f.y);',
      '  vec2 v1 = g0 + vec2(1.0, 0.0), v2 = g0 + vec2(0.0, 1.0), v3 = g0 + sp;',
      '  float ks = lq / dom.w, zn = z / S;',
      '  Sloc = S;',
      // sopra tutti gli aculei dei due giri di celle intorno basta il limite (una sola lettura, niente profili);
      // solo se la cupola e' da sola (se si fonde con altre forme serve il valore vero)
      '  vec3 h1 = altezze(v1, off);',
      '  if (mg < 0.001 && zn > h1.z + 0.5) return min(zn - h1.z - 0.08, 1.2) * S;',
      '  vec3 h2 = altezze(v2, off), h3 = altezze(v3, off);',
      '  vec3 b = vec3(mix(f.x, 1.0 - f.y, sp), mix(f.y, 1.0 - f.x, sp), abs(1.0 - f.x - f.y));',
      // raccordi: ampi fra aculei alti, minimi dove gli aculei sono appena nati (media pesata: continua fra i triangoli)
      '  float kr = 0.05 + 0.13 * smoothstep(0.0, 0.6, dot(b, vec3(h1.x, h2.x, h3.x)));',
      '  float d = unione(zn, aculeo(v1, u, zn, h1.x, b.x, ks), aculeo(v2, u, zn, h2.x, b.y, ks),',
      '                      aculeo(v3, u, zn, h3.x, b.z, ks), kr);',
      // un aculeo fuori dal triangolo (o tagliato vicino al lato opposto) dista almeno 0.22 celle, di piu' verso il
      // centro del triangolo; sopra il piu' alto dei vicini del triangolo il passo torna libero
      '  Lim = min(Lim, max(zn - max(max(h1.y, h2.y), h3.y), 0.22 + 0.866 * min(min(b.x, b.y), b.z)) * S);',
      '  return d * S;',
      '}',
      // la torre e' un aculeo gigante (profilo concavo piu' pieno) coperto di aculei. Sul suo fianco, in celle:
      // giro (angolo * GIRO / 2pi) e quota "logaritmica" ln((0.4a + 0.6) / a) / cs (a = 1 - y/Yt), che rendono il
      // reticolo conforme. Il reticolo e' avvolto di sbieco: un giro e' il vettore 11 e1 + 4 e2 (lungo GIRO celle),
      // cosi' gli aculei salgono in file a spirale come in una pigna. Gli aculei nascono solo sopra la cupola
      // (uTorre.x): l'attacco resta un collo di liquido liscio.
      'const float GIRO = 13.4536;',
      'const vec2 SBIECO = vec2(0.96629, 0.25748);',
      'float altezzaT(vec2 v, float cs) {',
      '  vec2 c = vec2(v.x + 0.5 * v.y, 0.8660254 * v.y);',
      '  vec2 s = vec2(c.x * SBIECO.x + c.y * SBIECO.y, c.y * SBIECO.x - c.x * SBIECO.y);',   // di nuovo giro e quota
      '  float E = exp(-s.y * cs);',
      '  float a = 0.6 * E / (1.0 - 0.4 * E);',
      '  float frc = a * (0.4 * a + 0.6);',                         // raggio della torre alla cella / raggio alla base
      '  float onda = 0.55 + 0.45 * sin(PI2 * (s.x * 2.0 / GIRO + s.y * 0.12 - uTorreA.x));',
      '  return uTorreA.y * onda * smoothstep(0.02, 0.08, frc) * smoothstep(uTorre.x, uTorre.x + 0.35, uTorre.w * (1.0 - a));',
      '}',
      'float torre(vec3 p) {',
      '  vec3 q = p;',
      '  float Yt = uTorre.w, Rt = uTorre.y;',
      '  float rr = length(q.xz);',
      '  float z = picco(rr, q.y, Yt, Rt, 0.4);',
      '  float a = clamp(1.0 - q.y / Yt, 0.02, 1.0);',
      '  float S = max(Rt * a * (0.4 * a + 0.6), 0.01) * PI2 / GIRO;', // passo del reticolo sulla torre, qui (mondo)
      '  float hm = uTorreA.y * S * 1.3;',                           // strato degli aculei, qui
      '  if (z > hm + uTorreA.z + 0.03) return z - hm;',
      '  float cs = 0.6 * PI2 * Rt / (GIRO * Yt);',
      '  vec2 s = vec2(atan(q.z, q.x) * GIRO / PI2, log((0.4 * a + 0.6) / a) / cs);',
      '  vec2 u = vec2(s.x * SBIECO.x - s.y * SBIECO.y, s.x * SBIECO.y + s.y * SBIECO.x);',
      '  vec2 g = vec2(u.x - u.y * 0.5773503, u.y * 1.1547005);',
      '  vec2 g0 = floor(g);',
      '  vec2 f = g - g0;',
      '  float sp = step(1.0, f.x + f.y);',
      '  vec2 v1 = g0 + vec2(1.0, 0.0), v2 = g0 + vec2(0.0, 1.0), v3 = g0 + sp;',
      '  float zn = z / S;',
      '  vec3 b = vec3(mix(f.x, 1.0 - f.y, sp), mix(f.y, 1.0 - f.x, sp), abs(1.0 - f.x - f.y));',
      '  float d = unione(zn, aculeo(v1, u, zn, altezzaT(v1, cs), b.x, 1.0), aculeo(v2, u, zn, altezzaT(v2, cs), b.y, 1.0),',
      '                      aculeo(v3, u, zn, altezzaT(v3, cs), b.z, 1.0), 0.18);',
      '  Sloc = min(Sloc, S);',
      '  Lim = min(Lim, max(zn - uTorreA.y, 0.22 + 0.866 * min(min(b.x, b.y), b.z)) * S);',
      '  return d * S;',
      '}',
      'float mappa(vec3 p) {',
      '  Sloc = 0.3; Lim = 1e9;',
      '  float mg = max(uDue.x * uDue.y, step(0.02, uTorre.w) * uTorreA.z);',
      '  float d = cupola(p, uDomA, uFrmA, 0.0, mg);',
      '  if (uDue.x > 0.5) d = smin(d, cupola(p, uDomB, uFrmB, 0.5, uDue.y), uDue.y);',
      '  if (uTorre.w > 0.02) d = smin(d, torre(p), uTorreA.z);',
      '  return min(d, Lim);',
      '}',
      // normale (tetraedro) e laplaciano (somma delle curvature) dagli stessi 4 campioni
      // (un ciclo con una sola chiamata: lo shader resta piu' piccolo)
      'vec3 normale(vec3 p, float e, float d0, out float lap) {',
      '  vec3 g = vec3(0.0);',
      '  float s = 0.0;',
      '  for (int i = 0; i < 4; i++) {',
      '    float fi = float(i);',
      '    float y = fi > 1.5 ? 1.0 : -1.0, z = mod(fi, 2.0) > 0.5 ? 1.0 : -1.0;',
      '    vec3 k = vec3(y * z, y, z);',
      '    float m = mappa(p + k * e);',
      '    g += k * m; s += m;',
      '  }',
      '  lap = (s - 4.0 * d0) / (2.0 * e * e);',
      '  return normalize(g);',
      '}',

      // finestra [x - s, x + s] dentro la banda [-w, w]: una luce sottile filtrata (niente scalini ne\' scintillii)
      'float banda(float x, float w, float s) {',
      '  return clamp(min(x + s, w) - max(x - s, -w), 0.0, 2.0 * s) / (2.0 * s);',
      '}',
      // softbox verticale lunga e stretta: a = direzione orizzontale verso la luce, w mezza larghezza, y01 quote
      // (sfumata in alto e in basso: i suoi capi non si specchiano mai come rettangoli duri)
      'float softbox(vec3 r, vec2 a, float w, vec2 y01, float sf) {',
      '  float lat = r.x * a.y - r.z * a.x;',
      '  float m = banda(lat, w, max(sf, 0.22 * w)) * smoothstep(-0.05, 0.2, r.x * a.x + r.z * a.y);',
      '  return m * smoothstep(y01.x, y01.x + 0.4, r.y) * (1.0 - smoothstep(y01.y - 0.25, y01.y + 0.05, r.y));',
      '}',
      // lo studio (riferimento della camera: x destra, y su, z avanti): due softbox davanti, due controluce dietro,
      // una striscia alta tenue, un pannello basso dietro, il fondale scurissimo
      'vec3 studio(vec3 r, float sf) {',
      '  vec3 c = uL1 * softbox(r, vec2(-0.819, -0.574), 0.11, vec2(0.1, 0.9), sf)',
      '         + uL2 * softbox(r, vec2(0.94, -0.342), 0.075, vec2(0.05, 0.8), sf)',
      '         + uL3 * softbox(r, vec2(-0.342, 0.94), 0.09, vec2(-0.34, 0.6), sf)',
      '         + uL4 * softbox(r, vec2(0.391, 0.921), 0.09, vec2(-0.34, 0.6), sf);',
      '  c += uL5 * banda(r.y - 0.88, 0.025, sf) * smoothstep(-0.1, 0.25, r.z);',
      // pannello basso e largo dietro il soggetto: con il Fresnel radente disegna tutta la sagoma
      '  c += uL6 * banda(r.y - 0.03, 0.035, sf) * smoothstep(0.75, 0.95, r.z);',
      '  c += uFondo * (0.35 + 0.65 * smoothstep(-0.2, 0.6, r.y)) * (1.0 + 3.0 * smoothstep(0.4, 1.0, r.z));',
      '  return c;',
      '}',
      // il liquido: nero lucidissimo, solo riflessi (Fresnel), con l'occlusione delle valli. (Le softbox stanno in
      // piedi sul pavimento: i controluce si vedono anche un po' sotto l'orizzonte; piu' giu' la piastra nera.)
      'vec3 fluido(vec3 n, vec3 rd, float sf, float occ) {',
      '  vec3 r = reflect(rd, n);',
      '  float c = clamp(dot(n, -rd), 0.0, 1.0);',
      '  float fr = 0.045 + 0.955 * pow(1.0 - c, 5.0);',
      '  vec3 rc = vec3(dot(r.xz, uCam.xy), r.y, dot(r.xz, uCam.zw));',
      '  return studio(rc, sf) * fr * occ;',
      '}',
      // colore di un punto della superficie (ps, nel mondo vero) visto lungo rs, da distanza t
      'vec3 superficie(vec3 ps, vec3 rs, float t, float d0, float pa) {',
      '  float fp = pa * t;',
      '  float lap;',
      '  vec3 n = normale(ps, max(fp * 1.2, 0.002), d0, lap);',
      // occlusione dalla curvatura (gratis, dagli stessi campioni): dove la superficie e' concava (valli, piedi degli
      // aculei) il riflesso vede gli aculei vicini, neri; sui fianchi convessi e sulla cupola vede lo studio
      '  float occ = smoothstep(-3.5, 0.6, lap * Sloc);',
      '  float sf = 0.002 + fp * abs(lap);',
      '  return fluido(n, rs, min(sf, 0.6), occ);',
      '}',
      // fondale e piastra dove il raggio non tocca il ferrofluido
      'vec3 sfondo(vec3 rd) {',
      '  vec3 rc = vec3(dot(rd.xz, uCam.xy), abs(rd.y), dot(rd.xz, uCam.zw));',
      '  float alone = exp(-(1.0 - rc.z) * 14.0) * exp(-rc.y * 4.0);',
      '  vec3 c = uFondo * (0.12 + 2.2 * alone);',
      '  if (rd.y < 0.0) c *= (0.04 + 0.96 * pow(1.0 - rc.y, 5.0)) * 0.9;',
      '  return c;',
      '}',

      // tratto del raggio dentro l'ellissoide limite (simmetrico rispetto alla piastra: contiene anche il riflesso)
      'vec2 limite(vec3 ro, vec3 rd) {',
      '  vec3 k = vec3(1.0 / uLim.x, 1.0 / uLim.y, 1.0 / uLim.x);',
      '  vec3 o = (ro - vec3(uLim.z, 0.0, uLim.w)) * k, d = rd * k;',
      '  float a = dot(d, d), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.0);',
      '  if (h < 0.0) return vec2(1e9, -1e9);',
      '  h = sqrt(h);',
      '  return vec2(-b - h, -b + h) / a;',
      '}',

      'void main() {',
      '  vec2 uv = (gl_FragCoord.xy - 0.5 * uRis) / (0.5 * uRis.y);',
      '  vec3 rd = normalize(uCz + (uv.x * uCx + uv.y * uCy) * uTf);',
      '  vec3 ro = uCo;',
      '  float pa = 2.0 * uTf / uRis.y;',
      '  vec2 A = limite(ro, rd);',
      '  float t = max(A.x, 0.0), tFine = A.y;',
      '  float tf = rd.y < 0.0 ? -ro.y / rd.y : 1e9;',             // dove il raggio passa nel mondo riflesso
      // nel riflesso conta solo la parte vicina alla piastra (piu' giu' il riflesso e' gia' sfumato nel nero)
      '  if (rd.y < 0.0) tFine = min(tFine, (ro.y + 0.75) / -rd.y);',
      '  bool colpito = false;',
      '  float d = 1e9, mMin = 1e9, tMin = 0.0, dMin = 0.0;',
      '  if (t < tFine) {',
      '    for (int k = 0; k < PASSI; k++) {',
      '      vec3 p = ro + rd * t;',
      '      p.y = abs(p.y);',
      '      d = mappa(p);',
      // nel riflesso (che e' comunque sfocato) basta una precisione piu' grossa
      '      float px = pa * t * (t > tf ? 6.0 : 1.0);',
      '      if (d < 0.7 * px) { colpito = true; break; }',
      '      float m = d / px;',
      '      if (m < mMin && t < tf) { mMin = m; tMin = t; dMin = d; }',
      '      t += d * 0.9;',
      '      if (t > tFine) break;',
      '    }',
      '  }',
      '  vec3 bg = sfondo(rd);',
      '  vec3 col = bg;',
      '  float prof = colpito ? t : (mMin < 6.0 ? tMin : 1e5);',
      '  if (colpito || mMin < 0.9) {',
      '    float tt = colpito ? t : tMin;',
      '    vec3 p = ro + rd * tt;',
      '    bool spec = p.y < 0.0;',
      '    vec3 ps = vec3(p.x, abs(p.y), p.z);',
      '    vec3 rs = spec ? vec3(rd.x, -rd.y, rd.z) : rd;',
      '    vec3 c = superficie(ps, rs, tt, colpito ? d : dMin, pa);',
      '    if (spec) c *= (0.04 + 0.96 * pow(1.0 - clamp(-rd.y, 0.0, 1.0), 5.0)) * 0.8 * exp(-ps.y * 3.4);',
      '    float cop = colpito ? 1.0 : 1.0 - smoothstep(0.55, 0.9, mMin);',
      '    col = mix(bg, c, cop);',
      '  }',
      // sfocatura (profondita' di campo): una fascia a fuoco che tiene nitido il soggetto, poi sempre piu' morbido
      // (il retro, la piastra lontana); nel riflesso sempre piu' morbido scendendo. Il fondale e' gia' liscio:
      // prende solo la sfocatura della superficie vicina (cosi' i bordi sfocati si allargano, quelli a fuoco no)
      '  float sc = uRis.y / 768.0;',
      '  float coc = max(uFuoco.y * abs(1.0 - uFuoco.x / prof) - 1.4 * sc, 0.0);',
      '  vec3 pp = ro + rd * prof;',
      '  if (pp.y < 0.0) coc += max(-pp.y - 0.08, 0.0) * 7.0 * sc;',
      '  if (!colpito) coc *= 1.0 - smoothstep(0.8, 3.0, mMin);',
      '  col *= uEsp;',
      '  col = vec3(1.0) - exp(-col);',
      '  if (uDiretto > 0.5) {',
      '    vec2 vq = (gl_FragCoord.xy - 0.5 * uRis) / uRis.y;',
      '    col *= 1.0 - 0.5 * smoothstep(0.4, 1.1, length(vq * vec2(0.8, 1.0)));',
      '    col = pow(col, vec3(0.4545));',
      '    col += (texture2D(uRum, gl_FragCoord.xy / 256.0 + uGrana).r - 0.5) * (2.0 / 255.0);',
      '    gl_FragColor = vec4(col, 1.0);',
      '  } else gl_FragColor = vec4(sqrt(col), clamp(coc / uFuoco.z, 0.0, 1.0));',
      '}'
    ].join('\n');
  }

  // ------------------------------------------------------------------ piccoli aiuti numerici
  function liscio(a, b, x) { var k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); }
  function fr(x) { return x - Math.floor(x); }
  function cresta(x) { var c = 0.5 + 0.5 * Math.cos(DUE_PI * x); return c * c * c; }                // cresta periodica
  function colpo(x) { x = fr(x); return liscio(0, 0.045, x) * Math.exp(-Math.max(0, x - 0.045) / 0.1); }  // un battito
  function molla(x) { return x <= 0 ? 0 : 1 - Math.exp(-3.8 * x) * Math.cos(5.6 * x); }               // eruzione con rimbalzo

  // una fase (in giri) che avanza con velocita' v: se v cambia, la fase resta continua (niente salti)
  function Fase() { this.v = null; this.k = 0; }
  Fase.prototype.a = function (t, v) {
    if (this.v === null) this.v = v;
    else if (v !== this.v) { this.k += t * (this.v - v); this.v = v; this.k -= Math.floor(this.k); }
    return fr(t * this.v + this.k);
  };

  // le celle del reticolo (32 x 32 per cupola, coordinate -16..15): centro nel piano, angolo dal polo, azimut
  var CELLE = [], INDICE = {};
  (function () {
    for (var j = -16; j < 16; j++) {
      for (var i = -16; i < 16; i++) {
        var cx = RET * (i + 0.5 * j), cz = RET * 0.8660254 * j, r = Math.sqrt(cx * cx + cz * cz);
        var th = 2 * Math.atan(r);
        if (th > 1.9) continue;
        INDICE[i + ',' + j] = CELLE.length;
        var ps = Math.atan2(cz, cx);
        CELLE.push({ i: i, j: j, th: th, ps: ps, cp: Math.cos(ps), sp: Math.sin(ps), sn: Math.sin(th),
                     lam: 2 / (1 + r * r), px: (j + 16) * 64 + (i + 16), v: [] });
      }
    }
    var VIC = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
    CELLE.forEach(function (c) {
      VIC.forEach(function (o) { var k = INDICE[(c.i + o[0]) + ',' + (c.j + o[1])]; if (k !== undefined) c.v.push(k); });
    });
  })();

  // i movimenti della coreografia (secondi); si sfumano l'uno nell'altro
  var MOVIMENTI = [['anelli', 22], ['spirale', 22], ['torre', 26], ['battito', 20], ['gemelli', 28], ['onde', 20],
                   ['corona', 24], ['quiete', 16]];
  var CICLO = 0, INIZI = [];
  MOVIMENTI.forEach(function (m) { INIZI.push(CICLO); CICLO += m[1]; });
  var SFUMA = 4, T0 = 6;

  window.whSalvaschermo.scena({
    id: 'ferrofluido',
    three: false,
    nitidezza: 'media',
    crea: function (ctx) {
      var gl = ctx.gl, A = ctx.aiuti, casa = ctx.casa;
      var leggera = (ctx.qualita || 1) < 1;
      var prog = A.programma(VS, sorgenteFS(leggera ? 48 : 60));
      var u = A.uniformi(prog);
      var progB = A.programma(VS, FS_BAGLIORE), uB = A.uniformi(progB);
      var progC = A.programma(VS, FS_COMPOSIZIONE), uC = A.uniformi(progC);
      var conPost = !leggera, bersA = null, bersB = null;
      function bersaglio(W, H) {
        var tx = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
        var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { tx: tx, fb: fb, w: W, h: H, ok: ok };
      }
      function liberaBersagli() {
        [bersA, bersB].forEach(function (b) { if (b) { try { gl.deleteFramebuffer(b.fb); gl.deleteTexture(b.tx); } catch (x) {} } });
        bersA = bersB = null;
      }
      function preparaBersagli() {
        liberaBersagli();
        if (!conPost) return;
        bersA = bersaglio(w, h); bersB = bersaglio(Math.max(1, Math.ceil(w / 4)), Math.max(1, Math.ceil(h / 4)));
        if (!bersA.ok || !bersB.ok) { liberaBersagli(); conPost = false; }
      }
      var rum = A.rumore(29);
      var w = ctx.larghezza, h = ctx.altezza;

      // altezze degli aculei: 64 x 32 (a sinistra la prima cupola, a destra la seconda), 16 bit in RG
      var datiAlt = new Uint8Array(64 * 32 * 4);
      var texAlt = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texAlt);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, datiAlt);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      var caso = ctx.casuale(4271), RN = new Float64Array(CELLE.length);
      for (var i = 0; i < CELLE.length; i++) RN[i] = caso();
      var HA = new Float64Array(CELLE.length), HB = new Float64Array(CELLE.length), M1 = new Float64Array(CELLE.length);

      // energia della casa: 0 W calma, ~3000 W furiosa; senza dato un respiro calmo
      function energiaDa(c) {
        var p = c && c.potenza ? c.potenza.w : null;
        if (p === null || p === undefined || isNaN(p)) return { e: 0.3, nulla: 1 };
        return { e: Math.max(0, Math.min(1, Math.log(1 + Math.max(0, p) / 150) / Math.log(21))), nulla: 0 };
      }
      var en = energiaDa(casa), e = en.e, nulla = en.nulla;
      var fasi = { an: new Fase(), sp: new Fase(), bt: new Fase(), on: new Fase(), tr: new Fase(), cr: new Fase(), ag: new Fase() };

      function pesiMovimenti(t) {
        var tc = (((t + T0) % CICLO) + CICLO) % CICLO, p = [], somma = 0;
        for (var m = 0; m < MOVIMENTI.length; m++) {
          var s = INIZI[m], f = s + MOVIMENTI[m][1], best = 0;
          for (var k = -1; k <= 1; k++) {
            var x = tc + k * CICLO;
            var v = liscio(s - SFUMA / 2, s + SFUMA / 2, x) * (1 - liscio(f - SFUMA / 2, f + SFUMA / 2, x));
            if (v > best) best = v;
          }
          p.push(best); somma += best;
        }
        for (m = 0; m < p.length; m++) p[m] /= somma || 1;
        return { p: p, tc: tc };
      }
      // tempo locale di un movimento (anche un po' prima e dopo, durante le sfumature)
      function locale(tc, m) {
        var x = tc - INIZI[m];
        if (x < -CICLO / 2) x += CICLO;
        if (x > CICLO / 2) x -= CICLO;
        return x;
      }

      // forma del momento (la riempie aggiorna): tutto dipende solo da t e dall'energia
      var G = { domA: [0, -0.32, 0, 1], domB: [0, -0.32, 0, 1], sv: 1, due: 0, kdue: 0.01, hmA: 0.3, hmB: 0.3, rot: [1, 0],
                Yt: 0, Rt: 0.66, torreA: 0, attacco: 0.6, ftr: 0, fl: 0, cuore: 0, top: 1, lato: 1.3, largo: 1.2 };

      function aggiorna(t) {
        var pm = pesiMovimenti(t), P = pm.p, tc = pm.tc;
        var fan = fasi.an.a(t, 0.16 + 0.22 * e), fsp = fasi.sp.a(t, 0.1 + 0.14 * e), fbt = fasi.bt.a(t, (42 + 58 * e) / 60);
        var fon = fasi.on.a(t, 0.12 + 0.16 * e), ftr = fasi.tr.a(t, 0.25 + 0.35 * e), fcr = fasi.cr.a(t, 0.05 + 0.08 * e);
        var fag = fasi.ag.a(t, 0.6 + 0.9 * e);
        var hm = 0.72 + 0.88 * e;                                  // cresta degli aculei (in passi)
        var rot = DUE_PI * fr(t / 210);                            // il reticolo gira piano
        var cr = Math.cos(rot), sr = Math.sin(rot);

        // --- trasformazioni (ognuna vale 0 fuori dal suo movimento)
        var tT = locale(tc, 2), tG = locale(tc, 4), tK = locale(tc, 6), tQ = locale(tc, 7);
        // torre: sale con un rimbalzo, resta, crolla; poi uno schizzo ad anello
        var sale = molla(0.5 * (tT - 2.0)), crolla = liscio(18.5, 21.5, tT);
        var tw = Math.max(0, Math.min(1.1, sale)) * (1 - crolla * crolla) * (tT > 0 && tT < 24 ? 1 : 0);
        var Ymax = 1.75 + 0.35 * e;
        // gemelli: la massa si divide in due cupole e torna una
        var split = liscio(2.0, 6.0, tG) * (1 - liscio(21, 25, tG));
        // corona: la cupola si schiaccia e gli aculei salgono in anello
        var fl = liscio(0.5, 4.5, tK) * (1 - liscio(17.5, 21.5, tK));

        var R = 1.0 * (1 - 0.2 * split) * (1 - 0.08 * Math.min(1, tw)) * (1 + 0.2 * fl);
        var sv = 1 - 0.42 * fl;
        var cy = -0.32 - 0.06 * fl;
        var asse = -camAz(t - tG + 4);                             // i due picchi si dividono di traverso alla camera
        var dx = Math.cos(asse) * 0.84 * split, dz = Math.sin(asse) * 0.84 * split;
        var thB = Math.acos(Math.max(-1, Math.min(1, -cy / (sv * R))));   // dove la cupola tocca la piastra

        // --- altezze: somma pesata dei movimenti, per le due cupole
        var gateG = (1 - liscio(0, 1.8, tG)) + molla(tG - 6.4) * (1 - liscio(19.5, 21, tG)) + molla(tG - 25.2);
        var hmaxA = 0, hmaxB = 0;
        for (var b = 0; b < 2; b++) {
          var H = b ? HB : HA;
          if (b && split <= 0) break;
          for (var n = 0; n < CELLE.length; n++) {
            var C = CELLE[n];
            var s = C.th / thB;
            if (s > 1.02) { H[n] = 0; continue; }
            var psw = C.ps - rot, hx = C.sn * (C.cp * cr + C.sp * sr), hz = C.sn * (C.sp * cr - C.cp * sr);
            var v = 0;
            if (P[0] > 0) v += P[0] * (0.45 + 0.7 * cresta(s * 2.1 - fan));
            if (P[1] > 0) v += P[1] * (0.45 + 0.7 * cresta(3 * psw / DUE_PI + s * 1.3 - fsp));
            if (P[2] > 0) {
              var vt = 0.45 + 0.5 * cresta(s * 2.1 - fan);
              vt *= 1 - 0.93 * Math.min(1, tw);                        // la pozza che nutre la torre torna liscia
              var ts = tT - 21.0;
              if (ts > 0) { var xs = ts * 0.75 - s; vt += 1.1 * Math.exp(-xs * xs / 0.012) * (1 - liscio(2.5, 5, ts)); }
              v += P[2] * vt;
            }
            if (P[3] > 0) { var xb = fbt - s * 0.16; v += P[3] * (0.42 + 0.8 * (colpo(xb) + 0.6 * colpo(xb - 0.27))); }
            if (P[4] > 0) {
              var xg = fbt + (b ? 0.5 : 0) - s * 0.12;
              var vg = (split > 0.02 ? 0.3 + 0.85 * colpo(xg) : 0.4 + 0.4 * cresta(s * 2.1 - fan));
              v += P[4] * (0.03 + vg * gateG);
            }
            if (P[5] > 0) { var ka = DUE_PI * fon * 0.25; v += P[5] * (0.45 + 0.7 * cresta((hx * Math.cos(ka) + hz * Math.sin(ka)) * 1.4 - fon)); }
            if (P[6] > 0) {
              // corona: sulla cupola schiacciata un anello di aculei alti e dritti, a punte alternate che girano
              var anello = liscio(0.22, 0.36, s) * (1 - liscio(0.52, 0.66, s));
              var denti = cresta(8 * psw / DUE_PI - fcr);
              var vk = (1 - fl) * (0.45 + 0.7 * cresta(s * 2.1 - fan)) + fl * (anello * (0.55 + 0.6 * denti) + 0.12 * (1 - anello) * liscio(0.45, 0.7, s));
              v += P[6] * vk;
            }
            if (P[7] > 0) {
              var vq;
              if (tQ < 6.5) vq = 0.4 * (1 - liscio(0, 3.2, tQ));
              else vq = 0.95 * molla(tQ - 6.5 - s * 1.4);
              v += P[7] * vq;
            }
            // agitazione: con tanta energia gli aculei fremono un poco
            v += e * 0.1 * Math.sin(DUE_PI * (fag + RN[n])) * Math.min(1, v * 2);
            if (nulla > 0) v = v * (1 - 0.3 * nulla) + nulla * 0.12 * Math.sin(DUE_PI * (t / 9 + s * 0.3));
            var inv = (1 - liscio(0.8, 1.0, s)) * (1 - 0.3 * s);
            H[n] = Math.max(0, hm * inv * v);
          }
          // fra aculei vicini al massimo SALTO di differenza (si alzano i piedi intorno ai picchi)
          for (var giro = 0; giro < 3; giro++) {
            for (n = 0; n < CELLE.length; n++) {
              var mv = H[n], vv = CELLE[n].v;
              for (var k = 0; k < vv.length; k++) { var hv = H[vv[k]] - SALTO; if (hv > mv) mv = hv; }
              H[n] = mv;
            }
          }
          // il piu' alto fra la cella e le sue sei vicine, poi su due giri di celle
          for (n = 0; n < CELLE.length; n++) {
            var hn = H[n], vn = CELLE[n].v;
            for (k = 0; k < vn.length; k++) if (H[vn[k]] > hn) hn = H[vn[k]];
            M1[n] = hn;
          }
          var off = b ? 32 : 0, hmx = 0;
          for (n = 0; n < CELLE.length; n++) {
            var hh = Math.min(HMAXC, H[n]);
            var q16 = Math.round(hh / HMAXC * 65535), o4 = (CELLE[n].px + off) * 4;
            datiAlt[o4] = q16 >> 8; datiAlt[o4 + 1] = q16 & 255;
            // in B il piu' alto fra la cella e le sei vicine, in A il piu' alto nei due giri di celle intorno
            // (arrotondati per eccesso): dicono allo shader dove finisce lo strato degli aculei vicini
            var h2 = M1[n]; vn = CELLE[n].v;
            for (k = 0; k < vn.length; k++) if (M1[vn[k]] > h2) h2 = M1[vn[k]];
            datiAlt[o4 + 2] = Math.min(255, Math.ceil(Math.min(HMAXC, M1[n]) / HMAXC * 255));
            datiAlt[o4 + 3] = Math.min(255, Math.ceil(Math.min(HMAXC, h2) / HMAXC * 255));
            var hw = hh * RET * CELLE[n].lam * R;
            if (hw > hmx) hmx = hw;
          }
          if (b) hmaxB = hmx; else hmaxA = hmx;
        }
        if (split <= 0) hmaxB = hmaxA;
        gl.bindTexture(gl.TEXTURE_2D, texAlt);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 32, gl.RGBA, gl.UNSIGNED_BYTE, datiAlt);

        G.domA = [-dx, cy, -dz, R]; G.domB = [dx, cy, dz, R];
        G.sv = sv; G.due = split > 0.001 ? 1 : 0; G.kdue = Math.max(0.01, 0.45 * liscio(0, 0.25, split));
        G.hmA = hmaxA + 0.06 * RET * 2 * R; G.hmB = hmaxB + 0.06 * RET * 2 * R;
        G.rot = [cr, sr];
        G.Yt = tw * Ymax; G.Rt = 0.66; G.torreA = (0.85 + 0.45 * e) * liscio(0.35, 0.8, tw); G.attacco = cy + sv * R - 0.05; G.ftr = ftr;
        // ingombro (per l'ellissoide limite e per l'inquadratura)
        var topD = cy + sv * R + Math.max(hmaxA, hmaxB) * 1.05 + 0.03;
        var topT = G.Yt > 0.02 ? G.Yt + 0.12 : 0;
        G.top = Math.max(topD, topT);
        G.lato = 0.84 * split + R + Math.max(hmaxA, hmaxB) + 0.05;
        // larghezza vera della sagoma (per l'inquadratura): la cupola sulla piastra e gli aculei del bordo, piu' piccoli
        G.largo = 0.84 * split + R * Math.sin(Math.min(thB, Math.PI / 2)) + 0.6 * Math.max(hmaxA, hmaxB) + 0.05;
        G.cuore = P[3] * (colpo(fbt) + 0.6 * colpo(fbt - 0.27));
        G.fl = fl;
      }

      // camera: arco lento intorno alla scultura
      function camAz(t) { return -DUE_PI * fr(t / 300) + 0.45 * Math.sin(DUE_PI * fr(t / 97)); }

      return {
        ridimensiona: function (W, H) { w = W; h = H; preparaBersagli(); },
        disegna: function (t, dt) {
          // l'energia segue i dati con calma (qualche secondo)
          var ob = energiaDa(casa), k = 1 - Math.exp(-(dt || 0) / 2.5);
          e += (ob.e - e) * k; nulla += (ob.nulla - nulla) * k;
          aggiorna(t);

          // inquadratura: macro, bassa; tutto il soggetto dentro (anche la torre), sotto un po' di riflesso
          // (in verticale conta la larghezza: obiettivo un po' piu' lungo e meno margine, il soggetto riempie lo schermo)
          var asp = w / h, tf = Math.max(0.27, 0.21 / asp), vert = liscio(1.1, 0.6, asp);
          var yLo = -0.36 * G.top, yHi = G.top + 0.08;
          var Dv = (yHi - yLo) / (2 * 0.71 * tf), Dh = G.largo / ((0.84 + 0.21 * vert) * tf * asp);
          var D = Math.max(Dv, Dh) * 1.04 + G.largo * (0.85 - 0.4 * vert);
          var az = camAz(t), el = 0.2 + 0.05 * Math.sin(DUE_PI * fr(t / 131) + 1.0) + 0.16 * G.fl;   // la corona si guarda un po' dall'alto
          var ty = (yLo + yHi) * 0.5 - 0.04 * G.top;
          var cx = D * Math.cos(el) * Math.sin(az), cyy = ty + D * Math.sin(el), cz = D * Math.cos(el) * Math.cos(az);
          var zx = -cx, zy = ty - cyy, zz = -cz, zl = Math.sqrt(zx * zx + zy * zy + zz * zz); zx /= zl; zy /= zl; zz /= zl;
          var xx = -zz, xz = zx, xl = Math.sqrt(xx * xx + xz * xz); xx /= xl; xz /= xl;     // destra = avanti x su
          var yx = -xz * zy, yy = xz * zx - xx * zz, yz = xx * zy;                          // su = destra x avanti
          var fl2 = Math.sqrt(zx * zx + zz * zz);

          if (conPost && !bersA) preparaBersagli();
          var post = conPost && bersA;
          gl.bindFramebuffer(gl.FRAMEBUFFER, post ? bersA.fb : null);
          gl.viewport(0, 0, w, h);
          gl.useProgram(prog);
          gl.uniform1f(u.uDiretto, post ? 0 : 1);
          gl.uniform2f(u.uRis, w, h);
          gl.uniform3f(u.uCo, cx, cyy, cz);
          gl.uniform3f(u.uCx, xx, 0, xz);
          gl.uniform3f(u.uCy, yx, yy, yz);
          gl.uniform3f(u.uCz, zx, zy, zz);
          gl.uniform1f(u.uTf, tf);
          gl.uniform4f(u.uDomA, G.domA[0], G.domA[1], G.domA[2], G.domA[3]);
          gl.uniform4f(u.uDomB, G.domB[0], G.domB[1], G.domB[2], G.domB[3]);
          gl.uniform4f(u.uFrmA, G.sv, G.hmA, G.rot[0], G.rot[1]);
          gl.uniform4f(u.uFrmB, G.sv, G.hmB, G.rot[0], G.rot[1]);
          gl.uniform2f(u.uDue, G.due, G.kdue);
          gl.uniform4f(u.uTorre, G.attacco, G.Rt, 0, G.Yt);
          gl.uniform4f(u.uTorreA, G.ftr, G.torreA, 0.22, 0);
          gl.uniform4f(u.uLim, G.lato + 0.15, G.top + 0.15, 0, 0);
          gl.uniform4f(u.uCam, xx, xz, zx / fl2, zz / fl2);
          var calda = 0.8 + 0.6 * e + 0.25 * G.cuore, fredda = 1.15 - 0.45 * e;
          gl.uniform3f(u.uL1, 26.0 * 1.0, 26.0 * (0.86 - 0.08 * e), 26.0 * (0.7 - 0.15 * e));
          gl.uniform3f(u.uL2, 18.0 * 0.75 * fredda, 18.0 * 0.88 * fredda, 18.0 * 1.0 * fredda);
          gl.uniform3f(u.uL3, 28.0 * 0.25 * fredda, 28.0 * 0.7 * fredda, 28.0 * 1.0 * fredda);
          gl.uniform3f(u.uL4, 26.0 * calda, 26.0 * (0.5 - 0.15 * e) * calda, 26.0 * (0.15 - 0.07 * e) * calda);
          gl.uniform3f(u.uL5, 2.0 * 0.9, 2.0 * 0.9, 2.0 * 1.0);
          gl.uniform3f(u.uL6, 2.4 * 0.55, 2.4 * 0.6, 2.4 * 0.8);
          gl.uniform3f(u.uFondo, 0.004, 0.004, 0.011);
          var scala = h / 768;
          gl.uniform3f(u.uFuoco, D - G.lato * 0.7, 9.0 * scala, 10.0 * scala);
          gl.uniform1f(u.uEsp, 1.2);
          gl.uniform2f(u.uGrana, fr(Math.floor(t * 24) * 0.618), fr(Math.floor(t * 24) * 0.382));
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texAlt); gl.uniform1i(u.uAlt, 0);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(u.uRum, 1);
          A.triangolo();
          if (post) {
            // 2) le parti chiare, sfocate, a un quarto della risoluzione
            gl.bindFramebuffer(gl.FRAMEBUFFER, bersB.fb);
            gl.viewport(0, 0, bersB.w, bersB.h);
            gl.useProgram(progB);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bersA.tx); gl.uniform1i(uB.uSc, 0);
            gl.uniform2f(uB.uPxA, 1 / w, 1 / h); gl.uniform2f(uB.uPxB, 1 / bersB.w, 1 / bersB.h);
            A.triangolo();
            // 3) sullo schermo: profondita' di campo + bagliore
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, w, h);
            gl.useProgram(progC);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bersA.tx); gl.uniform1i(uC.uSc, 0);
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bersB.tx); gl.uniform1i(uC.uBl, 1);
            gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rum); gl.uniform1i(uC.uRum, 2);
            gl.uniform2f(uC.uRis, w, h); gl.uniform2f(uC.uPxB, 1 / bersB.w, 1 / bersB.h);
            gl.uniform2f(uC.uGrana, fr(Math.floor(t * 24) * 0.618), fr(Math.floor(t * 24) * 0.382));
            gl.uniform1f(uC.uForza, 0.5);
            gl.uniform1f(uC.uRaggio, 10.0 * scala);
            A.triangolo();
          }
          gl.activeTexture(gl.TEXTURE0);
        },
        distruggi: function () {
          liberaBersagli();
          try { gl.deleteTexture(texAlt); } catch (x) {}
          A.libera();
        }
      };
    }
  });
})();

/* Wach0ss Home - SALVASCHERMO: l'ospite delle scene (01/12/2026)
   Carica una scena (static/salvaschermo/scene/<id>.js), le da' una tela WebGL tutta sua e la fa girare:
   - risoluzione ridotta e adattiva: se il dispositivo arranca si abbassa da sola, a gradini;
   - al massimo 30 fotogrammi al secondo (meno calore e batteria sui tablet a muro);
   - con la pagina nascosta non disegna (requestAnimationFrame e' fermo); WebGL perso: riprova una volta, poi si arrende;
   - qualsiasi errore della scena ferma solo la scena (suErrore): la pagina dell'app non ne risente.
   Le scene sono funzioni del tempo: disegna(t, dt), t in secondi dall'avvio. I dati della casa (ora di casa, sole,
   meteo, luci...) stanno in un oggetto 'casa' che l'ospite e il motore tengono aggiornato.
   Nessuna richiesta al server oltre ai file delle scene (e a three.js per le scene che lo usano, gia' nel progetto). */
(function () {
  'use strict';
  var SS = window.whSalvaschermo = window.whSalvaschermo || {};
  if (SS.ospite) return;
  var VERSIONE = '2026-12-01a';
  var script = document.currentScript;
  var BASE = (script && script.src ? script.src : '/static/salvaschermo/ospite.js').replace(/[^\/?#]*([?#].*)?$/, '');
  var THREE_URL = BASE + '../vendor/three-r128.min.js';

  // ------------------------------------------------------------------ catalogo delle scene
  // I testi stanno qui (non nei file delle scene): la pagina delle impostazioni li mostra senza caricare le scene.
  // nomi, descrizioni (una riga) ed etichetta della tessera, in italiano e inglese; usa: i dati della casa a cui la scena reagisce;
  // orologio: la scena scrive l'ora da se' (sopra non si mette l'orologio)
  var CATALOGO = [
    { id: "sciame", nome: { it: "Sciame del tempo", en: "Swarm of Time" }, descrizione: { it: "Uno stormo di luce vola tra veli e vortici, poi si raccoglie e scrive l'ora in 3D", en: "A flock of light flies through veils and vortices, then gathers to write the time in 3D" }, etichetta: { it: "Scrive l'ora", en: "Shows the time" }, usa: ["ora"], orologio: true },
    { id: "mondo", nome: { it: "Piccolo mondo", en: "Little World" }, descrizione: { it: "La tua casa su un pianetino col tuo cielo vero: sole, luna, meteo e luci in diretta", en: "Your home on a tiny planet under your real sky: live sun, moon, weather and lights" }, etichetta: { it: "Cielo, meteo e luci veri", en: "Real sky, weather, lights" }, usa: ["ora", "sole", "luna", "meteo", "luci", "musica"], orologio: false },
    { id: "lanterne", nome: { it: "Lanterne sul lago", en: "Lanterns on the Lake" }, descrizione: { it: "Centinaia di lanterne di carta salgono dal lago verso la luna, specchiate nell'acqua", en: "Hundreds of paper lanterns rise from a mountain lake toward the moon, mirrored below" }, etichetta: { it: "Luna vera", en: "Real moon" }, usa: ["luna", "sole", "meteo"], orologio: false },
    { id: "abisso", nome: { it: "Abisso", en: "Abyss" }, descrizione: { it: "Meduse di luce danzano nell'oceano profondo, sotto i raggi veri della luna e del sole", en: "Glowing jellyfish dance in the deep ocean, beneath the real moon and sun rays" }, etichetta: { it: "Luna e sole veri", en: "Real moon and sun" }, usa: ["sole", "luna"], orologio: false },
    { id: "bolla", nome: { it: "Bolla di sapone", en: "Soap Bubble" }, descrizione: { it: "Un'enorme bolla di sapone sospesa nel buio, con i colori della pellicola che vorticano", en: "A huge soap bubble floating in the dark, its film swirling with living rainbow colours" }, etichetta: { it: "Luce del giorno vera", en: "Real daylight" }, usa: ["sole"], orologio: false },
    { id: "spilli", nome: { it: "Spilli", en: "Pin Art" }, descrizione: { it: "Migliaia di spilli d'acciaio formano l'ora in rilievo, tra onde e luce calda radente", en: "Thousands of steel pins push the time out in relief, between waves and warm raking light" }, etichetta: { it: "Scrive l'ora", en: "Shows the time" }, usa: ["ora"], orologio: true },
    { id: "ferrofluido", nome: { it: "Ferrofluido", en: "Ferrofluid" }, descrizione: { it: "Ferrofluido nero che si rizza in aculei, torri e corone al ritmo dei consumi di casa", en: "Glossy black ferrofluid rising into spikes, towers and crowns to your home's power use" }, etichetta: { it: "Segue i consumi", en: "Follows power use" }, usa: ["potenza"], orologio: false },
    { id: "cristallo", nome: { it: "Cristallo", en: "Crystal" }, descrizione: { it: "Un grande diamante scintilla nei fasci di luce e lancia arcobaleni tutt'attorno", en: "A huge diamond sparkles in beams of light and casts rainbows all around" }, etichetta: { it: "Luce e arcobaleni", en: "Light and rainbows" }, usa: [], orologio: false }
  ];
  SS.catalogo = function () { return CATALOGO.filter(function (v) { return !SS.nascoste || SS.nascoste.indexOf(v.id) < 0; }); };
  SS.cataloga = function (voce) {
    for (var i = 0; i < CATALOGO.length; i++) if (CATALOGO[i].id === voce.id) { CATALOGO[i] = voce; return; }
    CATALOGO.push(voce);
  };

  // ------------------------------------------------------------------ registro e caricamento
  var definite = {}, attese = {};
  SS.scena = function (def) {
    if (!def || !def.id || typeof def.crea !== 'function') return;
    definite[def.id] = def;
    if (attese[def.id]) { attese[def.id].ok(def); delete attese[def.id]; }
  };
  function caricaScript(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { ok(); };
      s.onerror = function () { ko(new Error('file non caricato: ' + src)); };
      document.head.appendChild(s);
    });
  }
  var threeInArrivo = null;
  function caricaThree() {
    if (window.THREE && window.THREE.WebGLRenderer) return Promise.resolve(window.THREE);
    if (!threeInArrivo) threeInArrivo = caricaScript(THREE_URL).then(function () {
      if (!window.THREE || !window.THREE.WebGLRenderer) throw new Error('three.js non disponibile');
      return window.THREE;
    }, function (e) { threeInArrivo = null; throw e; });
    return threeInArrivo;
  }
  // la stessa scena chiesta due volte mentre il suo file arriva (anteprima e «Prova adesso», tocchi rapidi): un solo
  // caricamento e una sola attesa per tutti; se non arriva, la volta dopo si riprova
  var inArrivo = {};
  SS.carica = function (id) {
    if (!/^[a-z0-9_]+$/.test(String(id))) return Promise.reject(new Error('scena sconosciuta'));
    var pronta = definite[id] ? Promise.resolve(definite[id]) : inArrivo[id] || (inArrivo[id] = new Promise(function (ok, ko) {
      attese[id] = { ok: ok };
      caricaScript(BASE + 'scene/' + id + '.js?v=' + VERSIONE).then(function () {
        setTimeout(function () { if (attese[id]) { delete attese[id]; ko(new Error('la scena non si e\' registrata: ' + id)); } }, 0);
      }, function (e) { delete attese[id]; ko(e); });
    }).then(function (def) { delete inArrivo[id]; return def; }, function (e) { delete inArrivo[id]; throw e; }));
    return pronta.then(function (def) { return def.three ? caricaThree().then(function () { return def; }) : def; });
  };

  // ------------------------------------------------------------------ dati della casa
  SS.nuovaCasa = function () {
    return {
      ora: { h: 0, m: 0, s: 0, ms: 0, giorno: 1, mese: 1, anno: 2026, settimana: 0, frazione: 0, testo: '00:00' },
      sole: { altezza: -30, azimut: 0, giorno: false, alba: 0.29, tramonto: 0.71, luce: 0 },   // alba/tramonto: frazioni del giorno
      luna: { fase: 0.5 },                         // 0 = nuova, 0.5 = piena
      luogo: { lat: null, lon: null, fuso: '' },
      meteo: { temp: null, codice: null, tipo: null, giorno: true },
      luci: { accese: 0, totali: 0 },
      aperture: { aperte: 0 },
      potenza: { w: null },
      temperatura: { interna: null },
      allarme: null,                               // 'disinserito' | 'inserito' | 'allarme' | null
      musica: false,
      lingua: (document.documentElement.getAttribute('lang') || 'it').slice(0, 2).toLowerCase() === 'en' ? 'en' : 'it'
    };
  };
  // tipo di tempo dal codice WMO di Open-Meteo (quello che usa gia' il riquadro del meteo dell'app)
  SS.tipoMeteo = function (c) {
    if (c === null || c === undefined || isNaN(c)) return null;
    c = +c;
    if (c === 0) return 'sereno';
    if (c === 1 || c === 2) return 'poco_nuvoloso';
    if (c === 3) return 'nuvoloso';
    if (c === 45 || c === 48) return 'nebbia';
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'pioggia';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'neve';
    if (c >= 95) return 'temporale';
    return 'nuvoloso';
  };

  // ora di casa (fuso del luogo dell'impianto, come l'orologio dell'app): differenza col fuso del dispositivo,
  // ricalcolata una volta al minuto (cambio dell'ora legale); ogni fotogramma costa solo un Date
  var fmtFuso = {}, scarto = { fuso: null, valore: 0, quando: -1e12 };
  function scartoFuso(fuso, ms) {
    if (scarto.fuso === fuso && Math.abs(ms - scarto.quando) < 60000) return scarto.valore;
    var v = -new Date(ms).getTimezoneOffset() * 60000;
    if (fuso) {
      try {
        var f = fmtFuso[fuso] || (fmtFuso[fuso] = new Intl.DateTimeFormat('en-US', { timeZone: fuso, hour12: false,
          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        var p = {};
        f.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
        var comeUtc = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
        if (!isNaN(comeUtc)) v = comeUtc - Math.floor(ms / 1000) * 1000;
      } catch (e) { /* fuso sconosciuto al browser: quello del dispositivo */ }
    }
    scarto = { fuso: fuso, valore: v, quando: ms };
    return v;
  }
  SS.aggiornaOra = function (casa, ms) {
    if (!casa.ora) casa.ora = {};
    var d = new Date(ms + scartoFuso((casa.luogo && casa.luogo.fuso) || '', ms)), o = casa.ora;
    o.h = d.getUTCHours(); o.m = d.getUTCMinutes(); o.s = d.getUTCSeconds(); o.ms = d.getUTCMilliseconds();
    o.giorno = d.getUTCDate(); o.mese = d.getUTCMonth() + 1; o.anno = d.getUTCFullYear(); o.settimana = d.getUTCDay();
    o.frazione = (o.h * 3600 + o.m * 60 + o.s + o.ms / 1000) / 86400;
    o.testo = (o.h < 10 ? '0' : '') + o.h + ':' + (o.m < 10 ? '0' : '') + o.m;
    return casa;
  };

  // sole e luna: formule astronomiche semplici (precisione di qualche decimo di grado, piu' che abbastanza)
  var RAD = Math.PI / 180;
  function posizioneSole(ms, lat, lon) {
    var d = ms / 86400000 - 10957.5;                         // giorni da J2000.0
    var g = (357.529 + 0.98560028 * d) * RAD;
    var q = 280.459 + 0.98564736 * d;
    var L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
    var e = (23.439 - 0.00000036 * d) * RAD;
    var ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
    var dec = Math.asin(Math.sin(e) * Math.sin(L));
    var gmst = (18.697374558 + 24.06570982441908 * d) % 24;
    var H = (gmst * 15 + lon) * RAD - ra, phi = lat * RAD;
    var alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
    var az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
    return { altezza: alt / RAD, azimut: (az / RAD + 360) % 360 };
  }
  SS.posizioneSole = posizioneSole;
  var albe = {};
  SS.aggiornaSole = function (casa, ms) {
    if (!casa.sole) casa.sole = {};
    if (!casa.luna) casa.luna = {};
    var L = casa.luogo || {}, s = casa.sole, lat = L.lat === undefined ? null : L.lat, lon = L.lon === undefined ? null : L.lon, fr = (casa.ora && casa.ora.frazione) || 0;
    if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) {
      // senza luogo: un giorno qualunque (alba 7:00, tramonto 17:30, mezzogiorno alle 12:15)
      s.alba = 7 / 24; s.tramonto = 17.5 / 24;
      var x = (fr - s.alba) / (s.tramonto - s.alba);
      s.altezza = x >= 0 && x <= 1 ? Math.sin(x * Math.PI) * 38 : -Math.min(30, 30 * Math.sin(Math.min(1, Math.abs(x < 0 ? -x : x - 1) * 1.5) * Math.PI / 2));
      s.azimut = 90 + x * 180;
    } else {
      var p = posizioneSole(ms, lat, lon);
      s.altezza = p.altezza; s.azimut = p.azimut;
      // alba e tramonto di oggi (ora di casa): cercati una volta al giorno, a passi di 5 minuti
      var chiave = casa.ora.anno + '-' + casa.ora.mese + '-' + casa.ora.giorno + '@' + lat.toFixed(2) + ',' + lon.toFixed(2);
      if (!albe[chiave]) {
        var mezzanotte = ms - fr * 86400000, a = null, t = null, prima = posizioneSole(mezzanotte, lat, lon).altezza;
        for (var k = 1; k <= 288; k++) {
          var h = posizioneSole(mezzanotte + k * 300000, lat, lon).altezza;
          if (prima < -0.833 && h >= -0.833 && a === null) a = (k - 0.5) / 288;
          if (prima >= -0.833 && h < -0.833) t = (k - 0.5) / 288;
          prima = h;
        }
        albe = {}; albe[chiave] = { alba: a === null ? 0.29 : a, tramonto: t === null ? 0.71 : t };
      }
      s.alba = albe[chiave].alba; s.tramonto = albe[chiave].tramonto;
    }
    s.giorno = s.altezza > -0.833;
    // luce del cielo: 0 notte fonda, 1 pieno giorno (crepuscolo morbido fra -12 e +8 gradi)
    s.luce = Math.max(0, Math.min(1, (s.altezza + 12) / 20));
    // fase della luna: giorni dalla luna nuova del 6/1/2000 18:14 UTC
    var f = ((ms / 86400000 - 10962.76) / 29.530588853) % 1;
    casa.luna.fase = f < 0 ? f + 1 : f;
    return casa;
  };

  // ------------------------------------------------------------------ aiuti per le scene in WebGL "puro"
  function aiuti(gl) {
    var tri = null, oggetti = [];
    function shader(tipo, src) {
      var s = gl.createShader(tipo);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        var log = gl.getShaderInfoLog(s); gl.deleteShader(s);
        throw new Error((tipo === gl.VERTEX_SHADER ? 'vertex' : 'fragment') + ' shader: ' + log);
      }
      return s;
    }
    return {
      // programma con l'attributo 'p' al posto 0 (quello del triangolo a schermo intero)
      programma: function (vs, fs) {
        var p = gl.createProgram(), v = shader(gl.VERTEX_SHADER, vs), f = shader(gl.FRAGMENT_SHADER, fs);
        gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(p));
        gl.detachShader(p, v); gl.detachShader(p, f); gl.deleteShader(v); gl.deleteShader(f);
        oggetti.push(['p', p]);
        return p;
      },
      // { nome: posizione } di tutte le uniform del programma ('a[0]' diventa 'a')
      uniformi: function (p) {
        var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (var i = 0; i < n; i++) { var x = gl.getActiveUniform(p, i); u[x.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, x.name); }
        return u;
      },
      // disegna un triangolo che copre tutto lo schermo (attributo 'p', vec2 da -1 a 3)
      triangolo: function () {
        if (!tri) { tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); oggetti.push(['b', tri]); }
        gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      buffer: function (dati, tipo) {
        var b = gl.createBuffer(); gl.bindBuffer(tipo || gl.ARRAY_BUFFER, b); gl.bufferData(tipo || gl.ARRAY_BUFFER, dati, gl.STATIC_DRAW);
        oggetti.push(['b', b]); return b;
      },
      // tessitura di rumore 256x256 (RGBA indipendenti, si ripete): nei fragment shader costa molto meno del rumore calcolato
      rumore: function (seme) {
        var lato = 256, px = new Uint8Array(lato * lato * 4), r = SS.casuale(seme || 7);
        for (var i = 0; i < px.length; i++) px[i] = Math.floor(r() * 256);
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, lato, lato, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        oggetti.push(['t', t]); return t;
      },
      tessitura: function (sorgente, opz) {
        opz = opz || {};
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!opz.capovolgi);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sorgente);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        var f = opz.vicino ? gl.NEAREST : gl.LINEAR;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        oggetti.push(['t', t]); return t;
      },
      libera: function () {
        oggetti.forEach(function (o) { try { if (o[0] === 'p') gl.deleteProgram(o[1]); else if (o[0] === 'b') gl.deleteBuffer(o[1]); else gl.deleteTexture(o[1]); } catch (e) {} });
        oggetti = []; tri = null;
      }
    };
  }
  // numeri casuali ripetibili (mulberry32)
  SS.casuale = function (seme) {
    var a = (seme >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  // una tela 2D col testo bianco su nero (per ricavare forme di cifre, lettere...)
  SS.tavolettaTesto = function (testo, w, h, opz) {
    opz = opz || {};
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    var px = opz.px || Math.floor(h * 0.8);
    x.font = (opz.peso || 700) + ' ' + px + 'px ' + (opz.famiglia || 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif');
    if (opz.spaziatura && 'letterSpacing' in x) x.letterSpacing = opz.spaziatura + 'px';
    x.fillText(testo, w / 2, h / 2 + (opz.alza || 0));
    return c;
  };

  // ------------------------------------------------------------------ l'ospite: avvia una scena in un contenitore
  // livelli di risoluzione (lato lungo del disegno, in pixel); si parte da quello della "nitidezza" della scena
  var LIVELLI = [1920, 1600, 1280, 1024, 880, 760, 640, 540, 460];
  var PARTENZA = { alta: 1, media: 2, bassa: 3 };
  // il livello che ha retto l'ultima volta, per scena: un tablet lento non rifa' ogni volta 20 s di scatti
  var CHIAVE_LIVELLI = 'core_salvaschermo_livelli';
  function livelloRicordato(id) { try { var m = JSON.parse(localStorage.getItem(CHIAVE_LIVELLI) || '{}'); return typeof m[id] === 'number' ? m[id] : null; } catch (e) { return null; } }
  function ricordaLivello(id, l) { try { var m = JSON.parse(localStorage.getItem(CHIAVE_LIVELLI) || '{}'); if (m[id] === l) return; m[id] = l; localStorage.setItem(CHIAVE_LIVELLI, JSON.stringify(m)); } catch (e) {} }
  SS.avviaScena = function (contenitore, id, opz) {
    opz = opz || {};
    var fps = opz.fps || 30, casa = opz.casa || SS.nuovaCasa(), fermo = !!opz.fermo;
    var orologio = opz.orologio || function () { return Date.now(); };
    var suErrore = opz.suErrore || function (e) { if (window.console) console.warn('[salvaschermo]', e); };
    var vivo = true, istanza = null, def = null, tela = null, gl = null, raf = 0, perdite = 0, inizioBuono = 0;
    var t0 = 0, ultimo = 0, tPrec = 0, livello = 3, minimo = LIVELLI.length - 1, massimo = 1, tornata = false, ricorda = false;
    var intervalli = [], sommaIntervalli = 0, ultimoCambio = 0, bloccato = false, salite = 0, lento = 0, fotogrammi = 0, ultimoSole = -1e12;
    // tornati dal secondo piano: il primo intervallo non e' lentezza (si riconosce dall'evento, non dalla durata)
    var suVisibile = function () { if (!document.hidden) { tornata = true; if (vivo && !raf && !fermo && istanza) avanti(); } };
    document.addEventListener('visibilitychange', suVisibile);

    function css() { var r = contenitore.getBoundingClientRect(); return { w: Math.max(1, r.width || contenitore.clientWidth || 1), h: Math.max(1, r.height || contenitore.clientHeight || 1) }; }
    function misure() {
      var c = css(), dpr = Math.min(window.devicePixelRatio || 1, 3), lungo = Math.max(c.w, c.h) * dpr;
      var lato = Math.min(LIVELLI[livello], lungo), k = lato / Math.max(c.w, c.h);
      return { w: Math.max(2, Math.round(c.w * k)), h: Math.max(2, Math.round(c.h * k)) };
    }
    function nuovaTela() {
      var c = document.createElement('canvas');
      c.className = 'ss-tela';
      c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;';
      contenitore.appendChild(c);
      c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); persa(); }, false);
      return c;
    }
    function contestoDi(c) {
      var attr = { alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: !!opz.conservaDisegno, powerPreference: 'default', failIfMajorPerformanceCaveat: false };
      return c.getContext('webgl', attr) || c.getContext('experimental-webgl', attr);
    }
    function crea() {
      tela = nuovaTela();
      var m = misure(); tela.width = m.w; tela.height = m.h;
      gl = null;
      var ctx = { canvas: tela, gl: null, THREE: null, larghezza: m.w, altezza: m.h, qualita: opz.qualita || 1, casa: casa, lingua: casa.lingua, casuale: SS.casuale, tavolettaTesto: SS.tavolettaTesto, aiuti: null };
      if (def.three) ctx.THREE = window.THREE;
      else {
        gl = contestoDi(tela);
        if (!gl) throw new Error('WebGL non disponibile');
        ctx.gl = gl; ctx.aiuti = aiuti(gl);
      }
      istanza = def.crea(ctx) || {};
      if (!gl) gl = tela.getContext('webgl2') || tela.getContext('webgl');    // per le misure: il contesto creato da three.js
      t0 = 0;
    }
    function smonta() {
      if (istanza && istanza.distruggi) { try { istanza.distruggi(); } catch (e) {} }
      istanza = null;
      if (gl) { try { var x = gl.getExtension('WEBGL_lose_context'); if (x && !gl.isContextLost()) x.loseContext(); } catch (e) {} }
      if (tela && tela.parentNode) tela.parentNode.removeChild(tela);
      tela = null; gl = null;
    }
    function errore(e) {
      if (!vivo) return;
      vivo = false; cancelAnimationFrame(raf); raf = 0; smonta();
      window.removeEventListener('resize', suRidim); document.removeEventListener('visibilitychange', suVisibile);
      try { suErrore(e); } catch (x) {}
    }
    function persa() {
      if (!vivo) return;
      cancelAnimationFrame(raf); raf = 0;
      if (inizioBuono && Date.now() - inizioBuono > 300000) perdite = 0;     // dopo 5 minuti senza problemi il conto riparte
      perdite++;
      if (perdite > 2) { errore(new Error('WebGL perso')); return; }
      // si rifa' tutto su una tela nuova (piu' sicuro che aspettare 'webglcontextrestored'), un po' piu' leggera;
      // con la pagina nascosta (tablet bloccato) si aspetta che torni visibile, altrimenti WebGL potrebbe non esserci
      var rifai = function () {
        if (!vivo) return;
        if (document.hidden) { setTimeout(rifai, 1500); return; }
        try { smonta(); livello = Math.min(minimo, livello + 1); crea(); inizioBuono = Date.now(); avanti(); } catch (e) { errore(e); }
      };
      setTimeout(rifai, 600);
    }
    function ridimensiona() {
      if (!tela || !istanza) return;
      var m = misure();
      if (m.w === tela.width && m.h === tela.height) return;
      tela.width = m.w; tela.height = m.h;
      try { if (istanza.ridimensiona) istanza.ridimensiona(m.w, m.h); } catch (e) { errore(e); }
    }
    function disegnaA(t, dt) {
      var ms = orologio();
      SS.aggiornaOra(casa, ms);
      if (Math.abs(ms - ultimoSole) > 30000) { SS.aggiornaSole(casa, ms); ultimoSole = ms; }
      istanza.disegna(t, dt);
      fotogrammi++;
    }
    // il governatore: guarda il tempo fra due fotogrammi disegnati; se il dispositivo non tiene i 30 al secondo
    // (piu' del 35% oltre l'atteso per due controlli di fila) scende di un gradino; se va liscio per 10 s risale
    // (al massimo fino alla partenza, e smette di provarci dopo due risalite finite male)
    // il governatore: guarda il tempo fra due fotogrammi disegnati, a finestre di 30 fotogrammi o di 2,5 secondi (sui
    // dispositivi lentissimi). Se non si tengono i 30 al secondo (oltre il 35% piu' lenti per due finestre di fila) scende
    // di un gradino (di due se e' piu' del triplo); se va liscio per 10 s risale, al massimo fino alla partenza della scena.
    // Al gradino piu' basso, ancora sotto i 15 fotogrammi al secondo: troppoLento() (il motore passa all'orologio).
    function governa(ora, intervallo) {
      if (bloccato || opz.livelloFisso) return;
      intervalli.push(intervallo); sommaIntervalli += intervallo;
      if (intervalli.length < 30 && !(sommaIntervalli >= 2500 && intervalli.length >= 4)) return;
      var media = sommaIntervalli / intervalli.length, atteso = 1000 / fps;
      intervalli.length = 0; sommaIntervalli = 0;
      if (ora - ultimoCambio < 4000) return;
      if (media > atteso * 1.35) {
        lento++;
        if (lento >= 2 || media > atteso * 3) {
          lento = 0;
          if (livello < minimo) {
            livello = Math.min(minimo, livello + (media > atteso * 3 ? 2 : 1)); ultimoCambio = ora; ridimensiona();
            if (ricorda) ricordaLivello(id, livello);
            if (salite > 0) salite++; if (salite > 3) bloccato = true;
          } else if (media > atteso * 2 && opz.troppoLento) { try { opz.troppoLento(); } catch (e) {} bloccato = true; }
        }
      } else {
        lento = 0;
        if (media < atteso * 1.08 && livello > massimo && ora - ultimoCambio > 10000 && salite < 3) {
          livello--; salite++; ultimoCambio = ora; ridimensiona();
          if (ricorda) ricordaLivello(id, livello);
        }
      }
    }
    function giro(ora) {
      raf = 0;
      if (!vivo) return;
      raf = requestAnimationFrame(giro);
      if (!istanza) return;
      if (!t0) { t0 = ora; ultimo = ora - 1000 / fps; tPrec = 0; }
      var passato = ora - ultimo;
      if (passato < 1000 / fps - 3) return;                     // tetto ai fotogrammi al secondo
      if (tornata || passato > 2000) { tornata = false; t0 += passato - 1000 / fps; passato = 1000 / fps; }   // dal secondo piano: il tempo non salta
      else governa(ora, passato);
      ultimo = ora;
      var t = (ora - t0) / 1000 + (opz.inizio || 0), dt = Math.min(0.1, Math.max(0, t - tPrec));
      tPrec = t;
      try { disegnaA(t, dt); } catch (e) { errore(e); }
    }
    function avanti() { if (!fermo && vivo && !raf) raf = requestAnimationFrame(giro); }
    var suRidim = function () { ridimensiona(); };

    var controllo = {
      pronta: null,
      ferma: function () { if (!vivo) return; vivo = false; cancelAnimationFrame(raf); raf = 0; window.removeEventListener('resize', suRidim); document.removeEventListener('visibilitychange', suVisibile); smonta(); },
      // prove: un fotogramma al tempo t (in secondi), subito
      fotogramma: function (t) { if (istanza) disegnaA(t, 1 / fps); },
      // prove: quanti millisecondi costa un fotogramma (n fotogrammi di fila, aspettando ogni volta la scheda grafica)
      misura: function (n, t) {
        if (!istanza || !gl) return null;
        var px = new Uint8Array(4), tt = t || 10;
        disegnaA(tt, 1 / fps); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        var inizio = performance.now();
        for (var i = 0; i < n; i++) { disegnaA(tt + i / fps, 1 / fps); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
        return (performance.now() - inizio) / n;
      },
      stato: function () { return { livello: livello, lato: LIVELLI[livello], larghezza: tela ? tela.width : 0, altezza: tela ? tela.height : 0, fotogrammi: fotogrammi, vivo: vivo }; },
      tela: function () { return tela; }
    };
    controllo.pronta = SS.carica(id).then(function (d) {
      if (!vivo) return controllo;
      def = d;
      livello = opz.livello !== undefined ? opz.livello : PARTENZA[d.nitidezza || 'media'] || 2;
      if (opz.leggera) livello = Math.min(minimo, livello + 2);
      massimo = livello;
      // salvaschermo vero (non anteprima, non prove): si riparte dal livello che ha retto l'ultima volta
      ricorda = opz.livello === undefined && !fermo;
      var r = ricorda ? livelloRicordato(id) : null;
      if (r !== null && r > livello) livello = Math.min(minimo, r);
      crea();
      inizioBuono = Date.now();
      window.addEventListener('resize', suRidim);
      if (fermo) disegnaA(opz.inizio || 0, 1 / fps); else avanti();
      return controllo;
    }).catch(function (e) { errore(e); throw e; });
    return controllo;
  };

  SS.ospite = VERSIONE;
})();

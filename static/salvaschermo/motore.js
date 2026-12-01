/* Wach0ss Home - SALVASCHERMO: il motore (01/12/2026)
   Si carica solo se il salvaschermo e' acceso su questo dispositivo (o quando si apre la sua pagina nelle
   Impostazioni). Le impostazioni valgono per QUESTO dispositivo, come lo sfondo: localStorage 'core_salvaschermo';
   le foto restano sul dispositivo (IndexedDB 'wh_salvaschermo'). Nessuna richiesta al server: i dati della casa
   si leggono da quello che la pagina ha gia' (card, stati del polling, meteo).

   Quando parte:  dopo N minuti senza tocchi | in una fascia oraria | finche' un dispositivo e' in uno stato scelto.
   Quando si spegne: un tocco (che NON arriva ai comandi sotto), un tasto, un dispositivo che va in uno stato scelto
   (es. un sensore di movimento), la fine della fascia oraria o dello stato, un avviso o l'allarme che si aprono.
   Mentre e' acceso a tutto schermo la pagina sotto riposa: telecamere ferme (niente richieste al server), 3D delle
   stanze fermo, animazioni dello sfondo e del meteo in pausa. */
(function () {
  'use strict';
  var SS = window.whSalvaschermo = window.whSalvaschermo || {};
  if (SS.motore) return;
  var VERSIONE = '2026-12-01b';
  var script = document.currentScript;
  var BASE = (script && script.src ? script.src : '/static/salvaschermo/motore.js').replace(/[^\/?#]*([?#].*)?$/, '');
  var CHIAVE = 'core_salvaschermo', CHIAVE_GIRO = 'core_salvaschermo_giro';
  var html = document.documentElement;

  // ------------------------------------------------------------------ lingua (testi propri: non passano da i18n.js)
  var EN = (html.getAttribute('lang') || 'it').slice(0, 2).toLowerCase() === 'en';
  var DIZ = {
    'Soleggiato': 'Sunny', 'Sereno': 'Clear', 'Nuvoloso': 'Cloudy', 'Poco Nuvoloso': 'Partly cloudy', 'Nebbia': 'Fog',
    'Pioggia': 'Rain', 'Neve': 'Snow', 'Temporale': 'Thunderstorm', 'Meteo': 'Weather',
    'Aggiungi le tue foto nelle Impostazioni': 'Add your photos in Settings',
    'Tocca per tornare all\'app': 'Tap to return to the app'
  };
  function T(x) { return EN && DIZ[x] !== undefined ? DIZ[x] : x; }
  SS.T = T; SS.inglese = EN;

  // ------------------------------------------------------------------ impostazioni
  var PREDEFINITE = {
    v: 1,
    attivo: false,
    scena: 'sciame',                                    // id di una scena 3D | 'giro' | 'foto' | 'orologio'
    inattivita: { on: true, minuti: 5 },
    orario: { on: false, da: '23:00', a: '07:00', giorni: [0, 1, 2, 3, 4, 5, 6] },
    quando: { on: false, entita: '', stato: '' },       // parte finche' l'entita' e' in quello stato
    sveglia: { on: false, entita: '', stato: '' },      // si spegne quando l'entita' va in quello stato
    orologio: { stile: 'sottile', data: true, posizione: 'basso' },
    meteo: true,
    info: [],                                           // fino a 6 entita' da mostrare
    foto: { cambio: 30 },
    notte: true,                                        // piu' scuro quando il sole e' tramontato
    sveglio: false,                                     // tiene lo schermo acceso (Wake Lock), se il dispositivo lo permette
    potenza: '',                                        // sensore del consumo per le scene che lo usano ('' = cerca da solo)
    ritorno: 1,                                         // minuti senza tocchi per ripartire dentro la fascia/lo stato
    etichetta: { it: '', en: '' }                       // nome della scelta, per la riga delle Impostazioni (la scrive la pagina)
  };
  function copia(x) { return JSON.parse(JSON.stringify(x)); }
  function unisci(base, sopra) {
    var out = copia(base);
    if (!sopra || typeof sopra !== 'object') return out;
    Object.keys(base).forEach(function (k) {
      var v = sopra[k];
      if (v === undefined || v === null) return;
      if (Array.isArray(base[k])) { if (Array.isArray(v)) out[k] = v.slice(0, 12); return; }
      if (typeof base[k] === 'object') { if (typeof v === 'object' && !Array.isArray(v)) out[k] = unisci(base[k], v); return; }
      if (typeof v === typeof base[k]) out[k] = v;
    });
    return out;
  }
  function leggi() {
    var x = null;
    try { x = JSON.parse(localStorage.getItem(CHIAVE) || 'null'); } catch (e) { x = null; }
    var c = unisci(PREDEFINITE, x);
    c.info = (c.info || []).filter(function (id) { return typeof id === 'string' && /^[a-z0-9_]+\.[A-Za-z0-9_\-.:]+$/.test(id); }).slice(0, 6);
    c.inattivita.minuti = Math.max(1, Math.min(240, Math.round(+c.inattivita.minuti) || 5));
    c.foto.cambio = Math.max(5, Math.min(3600, Math.round(+c.foto.cambio) || 30));
    c.ritorno = Math.max(0.5, Math.min(60, +c.ritorno || 1));
    if (!/^\d{1,2}:\d{2}$/.test(c.orario.da)) c.orario.da = '23:00';
    if (!/^\d{1,2}:\d{2}$/.test(c.orario.a)) c.orario.a = '07:00';
    return c;
  }
  var cfg = leggi();
  SS.PREDEFINITE = copia(PREDEFINITE);
  SS.impostazioni = function () { return copia(cfg); };
  SS.salva = function (nuove) {
    cfg = unisci(PREDEFINITE, nuove);
    try { localStorage.setItem(CHIAVE, JSON.stringify(cfg)); } catch (e) {}
    cfg = leggi();
    sveglio();
    if (attivo && motivo !== 'prova' && !cfg.attivo) ferma('spento');
    if (attivo) { costruisciHud(); aggiornaHud(true); }
    try { window.dispatchEvent(new CustomEvent('wh-salvaschermo', { detail: SS.impostazioni() })); } catch (e) {}
    return SS.impostazioni();
  };

  // ------------------------------------------------------------------ caricamento dell'ospite delle scene
  var ospiteInArrivo = null;
  function ospite() {
    if (SS.ospite) return Promise.resolve();
    if (!ospiteInArrivo) ospiteInArrivo = new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = BASE + 'ospite.js?v=' + VERSIONE; s.async = true;
      s.onload = function () { SS.ospite ? ok() : ko(new Error('ospite mancante')); };
      s.onerror = function () { ospiteInArrivo = null; ko(new Error('ospite non caricato')); };
      document.head.appendChild(s);
    });
    return ospiteInArrivo;
  }
  SS.pronto = function () { return ospite(); };

  // ------------------------------------------------------------------ i dati della casa (dalla pagina, senza richieste)
  var casa = null;
  function nuovaCasa() {
    var c = SS.nuovaCasa ? SS.nuovaCasa() : { ora: {}, sole: {}, luna: {}, luogo: {}, meteo: {}, luci: {}, aperture: {}, potenza: {}, temperatura: {} };
    c.lingua = EN ? 'en' : 'it';
    return c;
  }
  function carte() { try { return (window.whCard && whCard.tutte()) || document.querySelectorAll('.hk-card[data-id]'); } catch (e) { return []; } }
  function primaCarta(id) {
    try { var a = window.whCard && whCard.di(id); if (a && a.length) return a[0]; } catch (e) {}
    try { return document.querySelector('.hk-card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); } catch (e) { return null; }
  }
  function statoGrezzo(id) {
    var s = window.whStatiUltimi && window.whStatiUltimi[id];
    var c = primaCarta(id), dalla = null;
    if (c) {
      if (c.dataset && c.dataset.state) dalla = c.dataset.state;
      else { var m = /\bstate-([A-Za-z0-9_]+)/.exec(c.className || ''); if (m) dalla = m[1]; }
      if (dalla === null) { var v = c.querySelector('.sensor-value'); if (v) dalla = (v.textContent || '').trim(); }
    }
    // la card mostra l'ultimo stato arrivato (polling o WebSocket); senza card, gli stati del polling
    if (dalla !== null && dalla !== '') return String(dalla);
    if (s && s.state !== undefined && s.state !== null) return String(s.state);
    return null;
  }
  SS.statoDi = statoGrezzo;
  function numero(x) { var n = parseFloat(String(x).replace(',', '.')); return isFinite(n) ? n : null; }
  function attributi(id) { var s = window.whStatiUltimi && window.whStatiUltimi[id]; return (s && s.attributes) || {}; }
  function unitaDi(id, c) {
    var a = attributi(id);
    if (a.unit_of_measurement) return String(a.unit_of_measurement);
    var u = c && c.querySelector('.sensor-unit');
    return u ? (u.textContent || '').trim() : '';
  }
  var ultimaCasa = 0;
  function aggiornaCasa(forza) {
    if (!casa) casa = nuovaCasa();
    var ora = Date.now();
    if (!forza && ora - ultimaCasa < 1800) return casa;
    ultimaCasa = ora;
    try {
      var L = window.whLuogo || window.whMeteo || null;
      if (L && L.lat !== undefined && L.lat !== null) { casa.luogo.lat = +L.lat; casa.luogo.lon = +L.lon; }
      casa.luogo.fuso = window.__fusoCasa || (L && L.fuso) || '';
      var M = window.whMeteo;
      if (M) {
        casa.meteo.temp = M.temp === undefined ? null : M.temp;
        casa.meteo.codice = M.codice === undefined ? null : M.codice;
        casa.meteo.tipo = SS.tipoMeteo ? SS.tipoMeteo(M.codice) : null;
        casa.meteo.giorno = M.giorno !== false;
      }
      var tutte = carte(), luciTutte = {}, luciAccese = {}, aperte = {}, musica = false, potenzaMax = null, potenzaId = '', interna = null;
      for (var i = 0; i < tutte.length; i++) {
        var c = tutte[i], id = c.getAttribute('data-id') || '', cl = c.classList;
        if (!id) continue;
        if (id.indexOf('light.') === 0 || id.indexOf('switch.') === 0) { luciTutte[id] = 1; if (cl.contains('state-on')) luciAccese[id] = 1; }
        if (cl.contains('type-cover') && cl.contains('state-open')) aperte[id] = 1;
        if (id.indexOf('binary_sensor.') === 0) {
          var dc = attributi(id).device_class || '';
          if (/^(door|window|garage_door|opening)$/.test(dc) && (cl.contains('state-on') || statoGrezzo(id) === 'on')) aperte[id] = 1;
        }
        if (cl.contains('type-media_player') && cl.contains('state-playing')) musica = true;
        if (id.indexOf('sensor.') === 0 && !cfg.potenza) {
          var u = unitaDi(id, c);
          if (u === 'W' || u === 'kW') {
            var n = numero(statoGrezzo(id));
            if (n !== null) { n = u === 'kW' ? n * 1000 : n; if (potenzaMax === null || n > potenzaMax) { potenzaMax = n; potenzaId = id; } }
          }
        }
        if (interna === null && id.indexOf('sensor.') === 0) {
          var u2 = unitaDi(id, c);
          if (u2 === '°C' || u2 === '° C' || attributi(id).device_class === 'temperature') { var t = numero(statoGrezzo(id)); if (t !== null && t > 5 && t < 40) interna = t; }
        }
      }
      casa.luci.accese = Object.keys(luciAccese).length; casa.luci.totali = Object.keys(luciTutte).length;
      casa.aperture.aperte = Object.keys(aperte).length;
      casa.musica = musica;
      if (cfg.potenza) {
        var up = unitaDi(cfg.potenza, primaCarta(cfg.potenza)), np = numero(statoGrezzo(cfg.potenza));
        casa.potenza.w = np === null ? null : (up === 'kW' ? np * 1000 : np);
      } else casa.potenza.w = potenzaMax;
      casa.temperatura.interna = interna;
      // allarme di Home Assistant (alarm_control_panel), se c'e'
      var stati = window.whStatiUltimi || {}, all = null;
      Object.keys(stati).forEach(function (k) {
        if (k.indexOf('alarm_control_panel.') !== 0 || all === 'allarme') return;
        var st = String(stati[k] && stati[k].state || '');
        if (st === 'triggered') all = 'allarme'; else if (st.indexOf('armed') === 0) all = 'inserito'; else if (st === 'disarmed' && !all) all = 'disinserito';
      });
      casa.allarme = all;
    } catch (e) { /* i dati restano quelli di prima */ }
    return casa;
  }
  SS.casa = function () { var c = aggiornaCasa(true); if (SS.aggiornaOra) SS.aggiornaOra(c, Date.now()); return c; };

  // ------------------------------------------------------------------ elenco dispositivi (per la pagina delle impostazioni)
  SS.entita = function () {
    var out = [], visti = {}, tutte = carte();
    for (var i = 0; i < tutte.length; i++) {
      var c = tutte[i], id = c.getAttribute('data-id') || '';
      if (!id || visti[id] || !/^[a-z0-9_]+\./.test(id)) continue;
      visti[id] = 1;
      var n = c.querySelector('.hk-name'), sez = c.closest && c.closest('.room-section'), tit = sez && sez.querySelector('.section-title');
      out.push({ id: id, nome: (n ? n.textContent : id).replace(/\s+/g, ' ').trim() || id, stanza: tit ? tit.textContent.replace(/\s+/g, ' ').trim() : '', dominio: id.split('.')[0] });
    }
    return out;
  };

  // ------------------------------------------------------------------ testo di una card come lo legge chi guarda l'app
  function testoVisibile(el) {
    if (!el) return '';
    var parti = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 3) { var t = n.textContent.trim(); if (t) parti.push(t); }
      else if (n.nodeType === 1) {
        // solo display:none conta: col salvaschermo acceso tutta la pagina e' in visibility:hidden
        if (window.getComputedStyle(n).display !== 'none') { var x = testoVisibile(n); if (x) parti.push(x); }
      }
    }
    return parti.join(' ').replace(/\s+/g, ' ').trim();
  }
  function voceInfo(id) {
    var c = primaCarta(id), nome = id, valore = '', icona = null;
    if (c) {
      var n = c.querySelector('.hk-name'); if (n) nome = n.textContent.replace(/\s+/g, ' ').trim();
      var vm = null; try { vm = window.whValori ? whValori.riga(c) : null; } catch (e) { vm = null; }
      if (typeof vm === 'string' && vm) valore = vm;
      else {
        var sv = c.querySelector('.sensor-value'), su = c.querySelector('.sensor-unit'), fonte = sv;
        if (sv && c.classList.contains('type-sensor')) valore = (sv.textContent || '').trim() + (su && su.textContent.trim() ? ' ' + su.textContent.trim() : '');
        else { fonte = c.querySelector('.hk-state'); valore = testoVisibile(fonte); }
        // come nell'app: la card scrive "on" con la maiuscola grazie allo stile (text-transform)
        try {
          var tt = fonte ? window.getComputedStyle(fonte).textTransform : 'none';
          if (tt === 'uppercase') valore = valore.toUpperCase();
          else if (tt === 'capitalize') valore = valore.replace(/(^|\s)(\S)/g, function (x, a, b) { return a + b.toUpperCase(); });
        } catch (e) {}
      }
      var w = c.querySelector('.hk-icon-wrapper svg');
      if (w) icona = w.cloneNode(true);
    } else {
      var s = window.whStatiUltimi && window.whStatiUltimi[id];
      if (s) { valore = String(s.state) + (s.attributes && s.attributes.unit_of_measurement ? ' ' + s.attributes.unit_of_measurement : ''); if (s.attributes && s.attributes.friendly_name) nome = String(s.attributes.friendly_name); }
    }
    return { nome: nome, valore: valore || '—', icona: icona };
  }
  SS.voceInfo = voceInfo;

  // ------------------------------------------------------------------ stile
  var STILE = [
    '.wh-ss{position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483000;background:#000;opacity:0;transition:opacity 1.2s ease;overflow:hidden;',
    'touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;cursor:none;contain:strict;color:#fff;',
    'font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}',
    '.wh-ss.ss-dentro{opacity:1}',
    '.wh-ss.ss-fuori{transition:opacity .35s ease;opacity:0}',
    '.wh-ss .ss-strato{position:absolute;left:0;top:0;width:100%;height:100%}',
    '.wh-ss .ss-scena{transition:opacity 1s ease}',
    '.wh-ss .ss-scena.ss-spenta{opacity:0}',
    '.wh-ss .ss-velo{background:#000;opacity:0;transition:opacity 5s ease;pointer-events:none}',
    // solo orologio: un respiro di colore lentissimo, quasi nero (costa pochissimo: si muove soltanto un livello)
    '.wh-ss .ss-fondo{overflow:hidden;background:#020308}',
    // (fermo: niente animazioni continue nella modalita' pensata per costare poco)
    '.wh-ss .ss-fondo i{position:absolute;left:0;top:0;width:100%;height:100%;opacity:.55;',
    'background:radial-gradient(40% 32% at 32% 38%,rgba(64,92,255,.20),transparent 70%),radial-gradient(34% 28% at 70% 62%,rgba(255,120,70,.13),transparent 70%),radial-gradient(42% 34% at 50% 82%,rgba(40,200,190,.10),transparent 70%)}',
    '@keyframes ss-giro{to{transform:rotate(360deg)}}',
    // foto
    '.wh-ss .ss-foto img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.6s ease;will-change:transform,opacity;transform-origin:50% 50%}',
    '.wh-ss .ss-foto img.ss-vista{opacity:1}',
    '.wh-ss .ss-foto::after{content:"";position:absolute;left:0;right:0;bottom:0;height:55%;background:linear-gradient(to top,rgba(0,0,0,.62),rgba(0,0,0,0));pointer-events:none}',
    '.wh-ss .ss-foto-vuota{position:absolute;left:0;right:0;top:42%;text-align:center;font-size:15px;color:rgba(255,255,255,.55);letter-spacing:.02em}',
    // l'orologio e le informazioni
    '.wh-ss .ss-hud{position:absolute;left:0;right:0;bottom:0;padding:0 28px 30px 30px;padding:0 max(28px,env(safe-area-inset-right)) max(30px,calc(env(safe-area-inset-bottom) + 18px)) max(30px,calc(env(safe-area-inset-left) + 4px));',
    'display:flex;flex-direction:column;align-items:flex-start;gap:10px;transition:transform 4s ease,opacity 3s ease;pointer-events:none;text-shadow:0 2px 18px rgba(0,0,0,.45)}',
    '.wh-ss .ss-hud.ss-centro{top:0;justify-content:center;align-items:center;text-align:center;padding-bottom:24px;padding-bottom:max(24px,env(safe-area-inset-bottom))}',
    '.wh-ss .ss-ora{font-variant-numeric:tabular-nums;line-height:.9;letter-spacing:-.045em;white-space:nowrap}',
    '.wh-ss .ss-ora.st-sottile{font-weight:200;font-size:15vmin;font-size:clamp(68px,15vmin,210px);color:rgba(255,255,255,.94)}',
    '.wh-ss .ss-ora.st-grande{font-weight:800;font-size:21vmin;font-size:clamp(84px,21vmin,300px);letter-spacing:-.055em;',
    'background:linear-gradient(180deg,#fff 18%,#cfe0ff 100%);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 6px 26px rgba(0,0,0,.5))}',
    '.wh-ss .ss-ora.st-parole{font-weight:300;font-size:6.4vmin;font-size:clamp(30px,6.4vmin,86px);line-height:1.08;letter-spacing:-.025em;white-space:normal;max-width:min(92vw,16em)}',
    '.wh-ss .ss-ora.st-parole b{font-weight:600;color:#FFD6A3}',
    '.wh-ss .ss-ora .ss-sec{font-size:.32em;font-weight:300;letter-spacing:0;opacity:.55;margin-left:.12em;vertical-align:.18em}',
    '.wh-ss .ss-data{font-size:16px;font-size:clamp(13px,2.1vmin,22px);font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.72)}',
    '.wh-ss .ss-meteo{display:flex;align-items:center;gap:10px;font-size:19px;font-size:clamp(15px,2.4vmin,26px);font-weight:500;color:rgba(255,255,255,.9)}',
    '.wh-ss .ss-meteo svg{width:1.35em;height:1.35em;stroke-width:1.6}',
    '.wh-ss .ss-meteo small{font-size:.78em;font-weight:500;color:rgba(255,255,255,.6)}',
    '.wh-ss .ss-info{display:flex;flex-wrap:wrap;gap:8px;max-width:min(100%,980px)}',
    '.wh-ss .ss-hud.ss-centro .ss-info{justify-content:center}',
    '.wh-ss .ss-chip{display:flex;align-items:center;gap:9px;padding:8px 14px 8px 10px;border-radius:16px;background:rgba(20,22,30,.46);border:1px solid rgba(255,255,255,.09);text-shadow:none}',
    '.wh-ss .ss-chip svg{width:20px;height:20px;flex-shrink:0;color:rgba(255,255,255,.8)}',
    '.wh-ss .ss-chip span{display:flex;flex-direction:column;line-height:1.15;min-width:0}',
    '.wh-ss .ss-chip small{font-size:11px;font-weight:600;color:rgba(255,255,255,.58);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px}',
    '.wh-ss .ss-chip b{font-size:15px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}',
    // analogico
    '.wh-ss .ss-ana{position:relative;width:30vmin;height:30vmin;width:clamp(150px,30vmin,330px);height:clamp(150px,30vmin,330px);border-radius:50%;',
    'box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.22),0 10px 60px rgba(0,0,0,.35);background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.06),rgba(255,255,255,0) 65%)}',
    '.wh-ss .ss-ana i{position:absolute;left:50%;top:50%;border-radius:4px;transform-origin:50% 100%}',
    '.wh-ss .ss-ana .ss-tacca{width:2px;height:5%;margin-left:-1px;background:rgba(255,255,255,.4);transform-origin:50% 0;transform:translateY(-1000px)}',
    '.wh-ss .ss-ana .ss-tacca.ss-forte{width:3px;margin-left:-1.5px;height:9%;background:rgba(255,255,255,.85)}',
    '.wh-ss .ss-ana .ss-lan-h{width:3.2%;height:27%;margin-left:-1.6%;margin-top:-27%;background:#fff;transition:transform .6s cubic-bezier(.4,1.6,.5,1)}',
    '.wh-ss .ss-ana .ss-lan-m{width:2.2%;height:38%;margin-left:-1.1%;margin-top:-38%;background:#fff;transition:transform .6s cubic-bezier(.4,1.6,.5,1)}',
    '.wh-ss .ss-ana .ss-lan-s{width:.9%;height:44%;margin-left:-.45%;margin-top:-44%;background:#FFB35C;animation:ss-giro 60s steps(60) infinite}',
    '.wh-ss .ss-ana .ss-perno{width:4.4%;height:4.4%;margin:-2.2% 0 0 -2.2%;border-radius:50%;background:#FFB35C;box-shadow:0 0 0 3px #000}',
    // a palette (orologio ribaltabile)
    '.wh-ss .ss-flip{display:flex;gap:10px;gap:clamp(6px,1.2vmin,14px);align-items:center;font-weight:700;font-variant-numeric:tabular-nums}',
    '.wh-ss .ss-flip .ss-due{display:flex;gap:6px;gap:clamp(4px,.8vmin,9px)}',
    '.wh-ss .ss-flip .ss-sep{font-size:8vmin;font-size:clamp(36px,8vmin,110px);color:rgba(255,255,255,.5);font-weight:300;margin-top:-.12em}',
    '.wh-ss .ss-flap{position:relative;width:12vmin;height:18vmin;font-size:14.5vmin;width:clamp(56px,12vmin,160px);height:clamp(84px,18vmin,240px);perspective:600px;font-size:clamp(66px,14.5vmin,196px);line-height:1;text-shadow:none}',
    '.wh-ss .ss-flap > span{position:absolute;left:0;right:0;height:50%;overflow:hidden;background:linear-gradient(180deg,#1b1d24,#121318);color:#f2f2f5;border-radius:10px;',
    '-webkit-backface-visibility:hidden;backface-visibility:hidden}',
    '.wh-ss .ss-flap > span b{position:absolute;left:0;right:0;height:200%;display:flex;align-items:center;justify-content:center;font-weight:700}',
    '.wh-ss .ss-flap .ss-su,.wh-ss .ss-flap .ss-ala-su{top:0;border-bottom-left-radius:0;border-bottom-right-radius:0;transform-origin:50% 100%}',
    '.wh-ss .ss-flap .ss-giu,.wh-ss .ss-flap .ss-ala-giu{bottom:0;border-top-left-radius:0;border-top-right-radius:0;transform-origin:50% 0}',
    '.wh-ss .ss-flap .ss-su b,.wh-ss .ss-flap .ss-ala-su b{top:0}',
    '.wh-ss .ss-flap .ss-giu b,.wh-ss .ss-flap .ss-ala-giu b{bottom:0}',
    '.wh-ss .ss-flap .ss-su{box-shadow:inset 0 -1px 0 rgba(0,0,0,.65)}',
    '.wh-ss .ss-flap .ss-ala-su{z-index:2;transform:rotateX(0deg)}',
    '.wh-ss .ss-flap .ss-ala-giu{z-index:2;transform:rotateX(90deg)}',
    '.wh-ss .ss-flap.ss-gira .ss-ala-su{animation:ss-ala-su .32s ease-in forwards}',
    '.wh-ss .ss-flap.ss-gira .ss-ala-giu{animation:ss-ala-giu .32s .3s ease-out forwards}',
    '@keyframes ss-ala-su{from{transform:rotateX(0deg)}to{transform:rotateX(-90deg)}}',
    '@keyframes ss-ala-giu{from{transform:rotateX(90deg)}to{transform:rotateX(0deg)}}',
    // la pagina sotto riposa (solo mentre il salvaschermo copre tutto): niente da disegnare, animazioni in pausa
    'html.wh-ss-pieno #app-wrapper,html.wh-ss-pieno #app-background{visibility:hidden!important}',
    'html.wh-ss-pieno #app-background,html.wh-ss-pieno #app-background *,html.wh-ss-pieno #app-wrapper *{animation-play-state:paused!important}'
  ].join('\n');
  function stile() {
    if (document.getElementById('wh-ss-stile')) return;
    var s = document.createElement('style'); s.id = 'wh-ss-stile'; s.textContent = STILE;
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ icone (lucide, gia' nella pagina)
  function icona(nome) {
    var i = document.createElement('i');
    i.setAttribute('data-lucide', nome);
    var box = document.createElement('span'); box.appendChild(i);
    try { if (window.lucide && lucide.createIcons) lucide.createIcons({ root: box }); } catch (e) {}
    return box.firstChild;
  }

  // ------------------------------------------------------------------ l'orologio e le informazioni (HUD)
  var velo = null, strati = {}, hud = null, hudParti = {}, ultimoHud = { min: -1, sec: -1, info: 0 }, scostamento = { x: 0, y: 0 };
  var NUMERI = ['mezzanotte', 'una', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'mezzogiorno'];
  var MINUTI_IT = { 5: 'cinque', 10: 'dieci', 15: 'un quarto', 20: 'venti', 25: 'venticinque', 30: 'mezza' };
  var NUM_EN = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  var MIN_EN = { 5: 'five', 10: 'ten', 15: 'quarter', 20: 'twenty', 25: 'twenty-five', 30: 'half' };
  function aParole(h, m) {
    var m5 = Math.round(m / 5) * 5, hh = h;
    if (m5 === 60) { m5 = 0; hh = (h + 1) % 24; }
    var meno = m5 > 30, base = meno ? (hh + 1) % 24 : hh, delta = meno ? 60 - m5 : m5;
    if (EN) {
      var nome = base === 0 ? 'midnight' : base === 12 ? 'noon' : NUM_EN[base % 12];
      if (!delta) return 'It\'s <b>' + nome + '</b>' + (base === 0 || base === 12 ? '' : ' o\'clock');
      return 'It\'s ' + MIN_EN[delta] + (meno ? ' to ' : ' past ') + '<b>' + nome + '</b>';
    }
    var s;
    if (base === 0) s = 'È <b>mezzanotte</b>';
    else if (base === 12) s = 'È <b>mezzogiorno</b>';
    else if (base % 12 === 1) s = 'È <b>l\'una</b>';
    else s = 'Sono le <b>' + NUMERI[base % 12] + '</b>';
    if (delta) s += (meno ? ' meno ' : ' e ') + MINUTI_IT[delta];
    if (base !== 0 && base !== 12) s += base >= 5 && base < 12 ? ' del mattino' : base > 12 && base < 18 ? ' del pomeriggio' : base >= 18 && base < 23 ? ' di sera' : ' di notte';
    return s;
  }
  SS.aParole = aParole;
  function dataTesto(o) {
    try {
      var d = new Date(Date.UTC(o.anno, o.mese - 1, o.giorno, 12));
      return d.toLocaleDateString(EN ? 'en-GB' : 'it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    } catch (e) { return o.giorno + '/' + o.mese; }
  }
  function stileOrologio() {
    var st = cfg.orologio.stile;
    if (scenaAttuale && scenaAttuale.orologio && modo === 'scena') return 'nessuno';     // la scena scrive l'ora da se'
    return st;
  }
  function costruisciHud() {
    if (!velo) return;
    if (hud && hud.parentNode) hud.parentNode.removeChild(hud);
    hud = document.createElement('div');
    hud.className = 'ss-hud' + (cfg.orologio.posizione === 'centro' || modo === 'orologio' ? ' ss-centro' : '');
    hudParti = {};
    var st = stileOrologio();
    if (st === 'sottile' || st === 'grande' || st === 'parole') {
      hudParti.ora = document.createElement('div'); hudParti.ora.className = 'ss-ora st-' + st; hud.appendChild(hudParti.ora);
    } else if (st === 'analogico') {
      var a = document.createElement('div'); a.className = 'ss-ana';
      var poche = Math.min(window.innerWidth, window.innerHeight) < 500;      // sui telefoni solo le 12 tacche delle ore
      for (var k = 0; k < 60; k++) {
        if (k % 5 && poche) continue;
        var tc = document.createElement('i'); tc.className = 'ss-tacca' + (k % 5 ? '' : ' ss-forte');
        tc.setAttribute('data-gradi', String(k * 6));
        a.appendChild(tc);
      }
      hudParti.h = document.createElement('i'); hudParti.h.className = 'ss-lan-h';
      hudParti.m = document.createElement('i'); hudParti.m.className = 'ss-lan-m';
      hudParti.s = document.createElement('i'); hudParti.s.className = 'ss-lan-s';
      var p = document.createElement('i'); p.className = 'ss-perno';
      a.appendChild(hudParti.h); a.appendChild(hudParti.m); a.appendChild(hudParti.s); a.appendChild(p);
      hudParti.ana = a; hud.appendChild(a);
    } else if (st === 'flip') {
      var f = document.createElement('div'); f.className = 'ss-flip'; hudParti.flap = [];
      for (var g = 0; g < 2; g++) {
        var due = document.createElement('div'); due.className = 'ss-due';
        for (var j = 0; j < 2; j++) {
          var fl = document.createElement('div'); fl.className = 'ss-flap';
          fl.innerHTML = '<span class="ss-su"><b></b></span><span class="ss-giu"><b></b></span><span class="ss-ala-su"><b></b></span><span class="ss-ala-giu"><b></b></span>';
          fl._cifra = null; due.appendChild(fl); hudParti.flap.push(fl);
        }
        f.appendChild(due);
        if (!g) { var sep = document.createElement('div'); sep.className = 'ss-sep'; sep.textContent = ':'; f.appendChild(sep); }
      }
      hud.appendChild(f);
    }
    if (cfg.orologio.data) { hudParti.data = document.createElement('div'); hudParti.data.className = 'ss-data'; hud.appendChild(hudParti.data); }
    if (cfg.meteo) { hudParti.meteo = document.createElement('div'); hudParti.meteo.className = 'ss-meteo'; hudParti.meteo.style.display = 'none'; hud.appendChild(hudParti.meteo); }
    if (cfg.info.length) { hudParti.info = document.createElement('div'); hudParti.info.className = 'ss-info'; hud.appendChild(hudParti.info); }
    velo.appendChild(hud);
    ultimoHud = { min: -1, sec: -1, info: 0, meteo: '' };
    sistemaAnalogico();
  }
  // tacche dell'orologio analogico: disposte in base alla misura vera del quadrante (cqmin non c'e' ovunque)
  function sistemaAnalogico() {
    if (!hudParti.ana) return;
    var r = hudParti.ana.getBoundingClientRect().width / 2 || 120;
    var tacche = hudParti.ana.querySelectorAll('.ss-tacca');
    for (var i = 0; i < tacche.length; i++) {
      // l'origine della tacca e' il centro del quadrante: si porta sul bordo e si gira
      tacche[i].style.transform = 'rotate(' + tacche[i].getAttribute('data-gradi') + 'deg) translateY(-' + (r * 0.9).toFixed(1) + 'px)';
    }
  }
  function aggiornaHud(forza) {
    if (!hud || !casa) return;
    var o = casa.ora, st = stileOrologio();
    if (hudParti.ora) {
      if (forza || o.m !== ultimoHud.min) {
        if (st === 'parole') hudParti.ora.innerHTML = aParole(o.h, o.m);
        else hudParti.ora.textContent = o.testo;
      }
    }
    if (hudParti.h && (forza || o.m !== ultimoHud.min)) {
      // l'angolo cresce sempre (alle 11:00 la lancetta dei minuti va avanti a 360 gradi, non torna indietro a 0)
      var avanti = function (el, a) {
        var prima = el._angolo;
        if (prima === undefined || forza) el._angolo = a;
        else { var giro = Math.floor(prima / 360) * 360; el._angolo = giro + a < prima - 0.01 ? giro + 360 + a : giro + a; }
        el.style.transform = 'rotate(' + el._angolo + 'deg)';
      };
      avanti(hudParti.h, (o.h % 12) * 30 + o.m * 0.5);
      avanti(hudParti.m, o.m * 6);
      if (forza) hudParti.s.style.animationDelay = '-' + (o.s + o.ms / 1000).toFixed(2) + 's';
    }
    if (hudParti.flap) {
      var cifre = o.testo.replace(':', '');
      for (var i = 0; i < 4; i++) {
        var fl = hudParti.flap[i], c = cifre.charAt(i);
        if (fl._cifra === c) continue;
        var vecchia = fl._cifra === null ? c : fl._cifra;
        var b = fl.querySelectorAll('b');
        b[0].textContent = c; b[1].textContent = vecchia; b[2].textContent = vecchia; b[3].textContent = c;
        fl._cifra = c;
        if (vecchia !== c) {
          fl.classList.remove('ss-gira'); void fl.offsetWidth; fl.classList.add('ss-gira');
          (function (fl, c, b) { setTimeout(function () { b[1].textContent = c; b[2].textContent = c; fl.classList.remove('ss-gira'); }, 680); })(fl, c, b);
        }
      }
    }
    if (hudParti.data && (forza || o.m !== ultimoHud.min)) hudParti.data.textContent = dataTesto(o);
    if (hudParti.meteo) {
      var M = window.whMeteo, chiave = M ? [M.temp, M.codice, M.max, M.min, M.giorno].join('|') : '';
      if (chiave !== ultimoHud.meteo) {
        ultimoHud.meteo = chiave;
        hudParti.meteo.innerHTML = '';
        if (M && M.temp !== undefined && M.temp !== null) {
          var ic = icona(M.icona || 'cloud'); if (ic) hudParti.meteo.appendChild(ic);
          var t = document.createElement('span');
          t.textContent = Math.round(M.temp) + '°  ' + T(M.desc || 'Meteo');
          hudParti.meteo.appendChild(t);
          if (M.max !== undefined && M.max !== null) { var sm = document.createElement('small'); sm.textContent = Math.round(M.max) + '° / ' + Math.round(M.min) + '°'; hudParti.meteo.appendChild(sm); }
          hudParti.meteo.style.display = '';
        } else hudParti.meteo.style.display = 'none';
      }
    }
    if (hudParti.info && (forza || Date.now() - ultimoHud.info > 2000)) {
      ultimoHud.info = Date.now();
      var box = hudParti.info;
      cfg.info.forEach(function (id, k) {
        var v = voceInfo(id), chip = box.children[k];
        if (!chip) {
          chip = document.createElement('div'); chip.className = 'ss-chip';
          chip.innerHTML = '<span><small></small><b></b></span>';
          if (v.icona) chip.insertBefore(v.icona, chip.firstChild);
          box.appendChild(chip);
        }
        var sm = chip.querySelector('small'), bb = chip.querySelector('b');
        if (sm.textContent !== v.nome) sm.textContent = v.nome;
        if (bb.textContent !== v.valore) bb.textContent = v.valore;
      });
    }
    // contro il "segno" sugli schermi OLED: ogni minuto l'orologio si sposta di pochi pixel
    if (forza || o.m !== ultimoHud.min) {
      var r = (o.h * 60 + o.m) * 2654435761 % 4294967296 / 4294967296, r2 = (o.h * 60 + o.m) * 40503 % 65536 / 65536;
      scostamento = { x: Math.round((r - 0.5) * 22), y: Math.round((r2 - 0.5) * 16) };
      hud.style.transform = 'translate(' + scostamento.x + 'px,' + scostamento.y + 'px)';
    }
    // di notte piu' scuro (solo se il sole e' tramontato davvero, dal luogo dell'impianto)
    var notte = cfg.notte && casa.sole && casa.sole.giorno === false;
    if (strati.velo) strati.velo.style.opacity = notte ? (modo === 'scena' ? '0.42' : '0.3') : '0';
    hud.style.opacity = notte ? '0.62' : '1';
    ultimoHud.min = o.m; ultimoHud.sec = o.s;
  }

  // ------------------------------------------------------------------ foto (sul dispositivo: IndexedDB)
  var DB = null;
  function db() {
    return new Promise(function (ok, ko) {
      if (DB) return ok(DB);
      if (!window.indexedDB) return ko(new Error('IndexedDB non disponibile'));
      var r, finito = false, attesa = setTimeout(function () { if (!finito) { finito = true; ko(new Error('IndexedDB non risponde')); } }, 4000);
      var fine = function (f, x) { if (finito) return; finito = true; clearTimeout(attesa); f(x); };
      try { r = indexedDB.open('wh_salvaschermo', 1); } catch (e) { return fine(ko, e); }
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('foto')) r.result.createObjectStore('foto', { keyPath: 'id' }); };
      r.onsuccess = function () {
        var d = r.result;
        if (finito) { try { d.close(); } catch (e) {} return; }
        // il sistema puo' chiudere il collegamento (Safari dopo il secondo piano): la volta dopo se ne apre un altro
        d.onversionchange = function () { try { d.close(); } catch (e) {} if (DB === d) DB = null; };
        d.onclose = function () { if (DB === d) DB = null; };
        DB = d; fine(ok, d);
      };
      r.onerror = function () { fine(ko, r.error || new Error('IndexedDB')); };
      r.onblocked = function () { fine(ko, new Error('IndexedDB bloccato')); };
    });
  }
  // una transazione; se il collegamento era chiuso (InvalidStateError) si riapre e si riprova una volta
  function conDb(fai) {
    return db().then(function (d) {
      try { return fai(d); } catch (e) {
        DB = null;
        return db().then(function (d2) { return fai(d2); });
      }
    });
  }
  function riduci(file) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 1920 / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var fine = function (blob) {
          if (!blob) return ko(new Error('foto non leggibile'));
          var fr = new FileReader();
          fr.onload = function () { ok({ dati: fr.result, tipo: blob.type || 'image/jpeg', w: c.width, h: c.height }); };
          fr.onerror = function () { ko(fr.error); };
          fr.readAsArrayBuffer(blob);
        };
        if (c.toBlob) c.toBlob(fine, 'image/jpeg', 0.84);
        else {
          var d = c.toDataURL('image/jpeg', 0.84), bin = atob(d.split(',')[1]), arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          fine(new Blob([arr], { type: 'image/jpeg' }));
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error('foto non leggibile')); };
      img.src = url;
    });
  }
  SS.MAX_FOTO = 12;
  SS.foto = {
    elenco: function () {
      return conDb(function (d) {
        var c = d.transaction('foto', 'readonly').objectStore('foto').openCursor();     // qui: se il collegamento e' chiuso, conDb riprova
        return new Promise(function (ok) {
          var out = [];
          c.onsuccess = function () { var cur = c.result; if (cur) { out.push(cur.value); cur.continue(); } else ok(out.sort(function (a, b) { return a.ora - b.ora; })); };
          c.onerror = function () { ok(out); };
        });
      }).catch(function () { return []; });
    },
    aggiungi: function (file) {
      return riduci(file).then(function (r) {
        var voce = { id: 'f' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), dati: r.dati, tipo: r.tipo, w: r.w, h: r.h, ora: Date.now() };
        return conDb(function (d) {
          var tx = d.transaction('foto', 'readwrite');
          return new Promise(function (ok, ko) {
            tx.objectStore('foto').put(voce);
            tx.oncomplete = function () { ok(voce); };
            tx.onerror = function () { ko(tx.error || new Error('foto non salvata')); };
            tx.onabort = function () { ko(tx.error || new Error('foto non salvata')); };
          });
        });
      });
    },
    togli: function (id) {
      return conDb(function (d) {
        var tx = d.transaction('foto', 'readwrite');
        return new Promise(function (ok) { tx.objectStore('foto').delete(id); tx.oncomplete = function () { ok(); }; tx.onerror = function () { ok(); }; });
      }).catch(function () {});
    },
    url: function (voce) { return URL.createObjectURL(new Blob([voce.dati], { type: voce.tipo || 'image/jpeg' })); }
  };
  var giroFoto = { timer: 0, elenco: [], k: 0, urls: [], immagini: [] };
  function avviaFoto(box) {
    fermaFoto();
    var a = document.createElement('img'), b = document.createElement('img');
    a.alt = ''; b.alt = ''; box.appendChild(a); box.appendChild(b);
    giroFoto.immagini = [a, b];
    SS.foto.elenco().then(function (el) {
      if (!velo || modo !== 'foto') return;
      if (!el.length) {
        var v = document.createElement('div'); v.className = 'ss-foto-vuota'; v.textContent = T('Aggiungi le tue foto nelle Impostazioni'); box.appendChild(v);
        return;
      }
      giroFoto.elenco = el; giroFoto.k = Math.floor(Math.random() * el.length);
      prossimaFoto();
    });
  }
  function prossimaFoto() {
    if (!velo || modo !== 'foto' || !giroFoto.elenco.length) return;
    var el = giroFoto.elenco, voce = el[giroFoto.k % el.length]; giroFoto.k++;
    var img = giroFoto.immagini[giroFoto.k % 2], altra = giroFoto.immagini[(giroFoto.k + 1) % 2];
    var url = SS.foto.url(voce); giroFoto.urls.push(url);
    var durata = cfg.foto.cambio;
    img.onload = function () {
      // effetto "Ken Burns": avvicinamento lentissimo verso un punto diverso ogni volta
      var dx = (Math.random() - 0.5) * 6, dy = (Math.random() - 0.5) * 6, s0 = 1.02, s1 = 1.12;
      img.style.transition = 'none';
      img.style.transform = 'scale(' + s0 + ') translate(' + (-dx) + '%,' + (-dy) + '%)';
      void img.offsetWidth;
      img.style.transition = 'opacity 1.6s ease, transform ' + (durata + 2) + 's linear';
      img.style.transform = 'scale(' + s1 + ') translate(' + dx + '%,' + dy + '%)';
      img.classList.add('ss-vista'); altra.classList.remove('ss-vista');
      while (giroFoto.urls.length > 3) URL.revokeObjectURL(giroFoto.urls.shift());
    };
    img.src = url;
    clearTimeout(giroFoto.timer);
    if (el.length > 1) giroFoto.timer = setTimeout(prossimaFoto, durata * 1000);
  }
  function fermaFoto() {
    clearTimeout(giroFoto.timer);
    giroFoto.urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    giroFoto = { timer: 0, elenco: [], k: 0, urls: [], immagini: [] };
  }

  // ------------------------------------------------------------------ accensione e spegnimento
  var attivo = false, motivo = '', modo = '', scenaAttuale = null, controllo = null, ultimaAttivita = Date.now();
  var tempoGiro = 0, pienoTimer = 0, rimuoviTimer = 0, puntatoriGiu = 0, inUscita = false;
  function catalogo() { return SS.catalogo ? SS.catalogo() : []; }
  function scegliScena() {
    var c = catalogo(), sc = cfg.scena;
    if (sc === 'foto' || sc === 'orologio') return { modo: sc };
    if (sc === 'giro') {
      if (!c.length) return { modo: 'orologio' };
      var k = 0; try { k = (+(localStorage.getItem(CHIAVE_GIRO) || 0) + 1) % c.length; localStorage.setItem(CHIAVE_GIRO, String(k)); } catch (e) {}
      return { modo: 'scena', voce: c[k] };
    }
    for (var i = 0; i < c.length; i++) if (c[i].id === sc) return { modo: 'scena', voce: c[i] };
    return c.length ? { modo: 'scena', voce: c[0] } : { modo: 'orologio' };
  }
  function leggera() { return html.classList.contains('wh-leggera'); }
  function avviaModo(scelta) {
    if (controllo) { try { controllo.ferma(); } catch (e) {} controllo = null; }
    fermaFoto();
    ['scena', 'foto', 'fondo'].forEach(function (k) { if (strati[k]) strati[k].innerHTML = ''; });
    modo = scelta.modo; scenaAttuale = scelta.voce || null;
    // i 3D delle stanze gia' aperti tengono ognuno un contesto WebGL; i browser ne reggono 8-16: oltre i 6 la scena
    // ne farebbe perdere uno (la stanza resterebbe nera), allora si mostra l'orologio
    if (modo === 'scena' && window.threeInstances && window.threeInstances.length >= 6) { modo = 'orologio'; scenaAttuale = null; }
    if (modo === 'scena' && scenaAttuale && SS.avviaScena) {
      strati.scena.classList.remove('ss-spenta');
      controllo = SS.avviaScena(strati.scena, scenaAttuale.id, {
        casa: aggiornaCasa(true), fps: 30, leggera: leggera(),
        suErrore: function () { if (attivo) { avviaModo({ modo: 'orologio' }); costruisciHud(); aggiornaHud(true); } },
        troppoLento: function () { if (attivo) { avviaModo({ modo: 'orologio' }); costruisciHud(); aggiornaHud(true); } }
      });
      controllo.pronta.catch(function () {});
    } else if (modo === 'foto') avviaFoto(strati.foto);
    else { modo = 'orologio'; strati.fondo.appendChild(document.createElement('i')); }
    tempoGiro = Date.now();
  }
  function creaVelo() {
    stile();
    velo = document.createElement('div');
    velo.className = 'wh-ss';
    velo.setAttribute('data-no-tr', '');
    velo.setAttribute('aria-hidden', 'true');
    ['fondo', 'foto', 'scena', 'velo'].forEach(function (k) {
      var d = document.createElement('div'); d.className = 'ss-strato ss-' + k; velo.appendChild(d); strati[k] = d;
    });
    // un tocco spegne il salvaschermo e NON arriva ai comandi sotto (il velo resta finche' il dito non si alza)
    var sveglia = function (e) { if (e && e.cancelable) e.preventDefault(); if (e) e.stopPropagation(); ferma('tocco'); };
    velo.addEventListener('pointerdown', function (e) { puntatoriGiu++; sveglia(e); }, true);
    var su = function () { puntatoriGiu = Math.max(0, puntatoriGiu - 1); };
    velo.addEventListener('pointerup', su, true); velo.addEventListener('pointercancel', su, true);
    velo.addEventListener('touchstart', sveglia, { passive: false, capture: true });
    velo.addEventListener('touchend', function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, { passive: false, capture: true });
    velo.addEventListener('mousedown', sveglia, true);
    velo.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); }, true);
    velo.addEventListener('contextmenu', function (e) { e.preventDefault(); }, true);
    var primo = null;
    velo.addEventListener('mousemove', function (e) {
      if (!primo) { primo = { x: e.clientX, y: e.clientY }; return; }
      if (Math.abs(e.clientX - primo.x) + Math.abs(e.clientY - primo.y) > 24) ferma('mouse');
    }, true);
    document.body.appendChild(velo);
  }
  function avvia(perche) {
    if (attivo) return;
    clearTimeout(rimuoviTimer); clearTimeout(pienoTimer);
    if (velo && velo.parentNode) velo.parentNode.removeChild(velo);
    attivo = true; motivo = perche; inUscita = false; puntatoriGiu = 0;
    html.classList.add('wh-ss-attivo');
    ospite().then(function () {
      if (!attivo || inUscita) return;
      try {
        aggiornaCasa(true); SS.aggiornaOra(casa, Date.now()); SS.aggiornaSole(casa, Date.now());
        creaVelo();
        avviaModo(scegliScena());
        costruisciHud(); aggiornaHud(true);
        void velo.offsetWidth;
        velo.classList.add('ss-dentro');
      } catch (e) { guasto(); return; }
      // a dissolvenza finita la pagina sotto si mette a riposo
      pienoTimer = setTimeout(function () { if (attivo && !inUscita) { html.classList.add('wh-ss-pieno'); pausaPagina(true); } }, 1300);
    }).catch(function () { guasto(); });
  }
  // qualcosa e' andato storto accendendo: via tutto (niente velo invisibile che mangia i tocchi) e niente nuovi
  // tentativi per 5 minuti
  var riprovaDopo = 0;
  function guasto() {
    clearTimeout(pienoTimer); clearTimeout(rimuoviTimer);
    if (controllo) { try { controllo.ferma(); } catch (e) {} controllo = null; }
    try { fermaFoto(); } catch (e) {}
    if (velo && velo.parentNode) velo.parentNode.removeChild(velo);
    velo = null; hud = null; hudParti = {}; strati = {};
    attivo = false; motivo = ''; modo = ''; scenaAttuale = null; inUscita = false;
    html.classList.remove('wh-ss-attivo'); html.classList.remove('wh-ss-pieno');
    pausaPagina(false);
    ultimaAttivita = Date.now(); riprovaDopo = Date.now() + 300000;
  }
  function ferma(perche) {
    if (!attivo || inUscita) return;
    inUscita = true;
    clearTimeout(pienoTimer);
    ultimaAttivita = Date.now();
    html.classList.remove('wh-ss-pieno');
    pausaPagina(false);
    try { if (window.whTelecamereSubito) window.whTelecamereSubito(); } catch (e) {}
    if (velo) { velo.classList.remove('ss-dentro'); velo.classList.add('ss-fuori'); }
    var chiudi = function () {
      if (puntatoriGiu > 0 && Date.now() - ultimaAttivita < 4000) { rimuoviTimer = setTimeout(chiudi, 120); return; }
      if (controllo) { try { controllo.ferma(); } catch (e) {} controllo = null; }
      fermaFoto();
      if (velo && velo.parentNode) velo.parentNode.removeChild(velo);
      velo = null; hud = null; hudParti = {}; strati = {};
      attivo = false; motivo = ''; modo = ''; scenaAttuale = null; inUscita = false;
      html.classList.remove('wh-ss-attivo');
    };
    rimuoviTimer = setTimeout(chiudi, perche === 'tocco' || perche === 'mouse' ? 420 : 380);
  }
  SS.prova = function () { if (attivo) return; ultimaAttivita = Date.now(); avvia('prova'); };
  SS.ferma = function () { ferma('comando'); };
  SS.attivo = function () { return attivo; };

  // la pagina sotto: meteo animato in pausa (il resto lo fanno le regole CSS e i controlli della pagina sulla classe wh-ss-pieno)
  var meteoFermato = false;
  function pausaPagina(si) {
    try {
      if (typeof WeatherEffects === 'undefined') return;
      if (si && WeatherEffects.rafId) { cancelAnimationFrame(WeatherEffects.rafId); WeatherEffects.rafId = null; meteoFermato = true; }
      else if (!si && meteoFermato) {
        meteoFermato = false;
        if (!WeatherEffects.rafId && WeatherEffects._boundLoop && WeatherEffects.canvas && WeatherEffects.canvas.style.display !== 'none') WeatherEffects.rafId = requestAnimationFrame(WeatherEffects._boundLoop);
      }
    } catch (e) {}
  }

  // ------------------------------------------------------------------ quando partire: un controllo al secondo
  function minuti(hhmm) { var p = String(hhmm).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function inFascia(o, f) {
    var ora = o.h * 60 + o.m, da = minuti(f.da), a = minuti(f.a), giorni = f.giorni || [];
    if (da === a) return false;
    if (da < a) return ora >= da && ora < a && giorni.indexOf(o.settimana) >= 0;
    // attraversa la mezzanotte: la sera conta il giorno di partenza, il mattino quello prima
    if (ora >= da) return giorni.indexOf(o.settimana) >= 0;
    if (ora < a) return giorni.indexOf((o.settimana + 6) % 7) >= 0;
    return false;
  }
  SS.inFascia = inFascia;
  function bloccato() {
    if (document.hidden) return true;
    if (document.querySelector('#camera-modal.active, #custom-alert-modal.active, #alarm-modal.active')) return true;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable)) return true;
    var pag = document.querySelector('.imp-pagina.aperta #imp-dettaglio.aperta .imp-cat.attiva[data-cat="salvaschermo"]');
    if (pag && pag.offsetWidth > 0) return true;                 // si sta guardando la pagina del salvaschermo (gira l'anteprima)
    if (document.body && (document.body.classList.contains('modifica') || document.body.classList.contains('wh-personalizza'))) return true;
    return false;
  }
  var prec = { orario: null, quando: null, sveglia: null };
  function controlla() {
    if (!SS.aggiornaOra) return;
    var ora = Date.now();
    // a riposo basta l'ora di casa (per la fascia oraria): i dati della casa si raccolgono solo col salvaschermo acceso
    if (attivo) aggiornaCasa(false);
    else casa.luogo.fuso = window.__fusoCasa || (window.whLuogo && window.whLuogo.fuso) || casa.luogo.fuso || '';
    SS.aggiornaOra(casa, ora);
    if (attivo) {
      if (Math.abs(ora - (casa._sole || 0)) > 30000) { SS.aggiornaSole(casa, ora); casa._sole = ora; }
      aggiornaHud(false);
      // un avviso, l'allarme o la finestra di una telecamera che si aprono vanno visti
      if (document.querySelector('#custom-alert-modal.active, #alarm-modal.active, #camera-modal.active')) { ferma('avviso'); return; }
      // il meteo animato della pagina ripartirebbe da solo al suo aggiornamento (ogni 5 minuti): resta fermo
      if (html.classList.contains('wh-ss-pieno')) pausaPagina(true);
      // "a rotazione": ogni 10 minuti un'altra scena (passando dal nero)
      if (cfg.scena === 'giro' && motivo !== 'prova' && modo === 'scena' && ora - tempoGiro > 600000 && strati.scena) {
        tempoGiro = ora;
        strati.scena.classList.add('ss-spenta');
        setTimeout(function () { if (attivo && !inUscita) { avviaModo(scegliScena()); costruisciHud(); aggiornaHud(true); } }, 1100);
      }
    }
    var inOrario = !!(cfg.attivo && cfg.orario.on && inFascia(casa.ora, cfg.orario));
    var sq = cfg.attivo && cfg.quando.on && cfg.quando.entita && cfg.quando.stato ? statoGrezzo(cfg.quando.entita) : null;
    if (sq === 'unavailable' || sq === 'unknown' || sq === '') sq = null;      // dispositivo che non risponde: stato sconosciuto
    var inQuando = sq !== null && sq === cfg.quando.stato;
    var ss = cfg.attivo && cfg.sveglia.on && cfg.sveglia.entita && cfg.sveglia.stato ? statoGrezzo(cfg.sveglia.entita) : null;
    // sveglia: il dispositivo scelto e' appena andato nello stato scelto (es. il sensore di movimento vede qualcuno)
    if (ss !== null && prec.sveglia !== null && ss !== prec.sveglia && ss === cfg.sveglia.stato) {
      ultimaAttivita = ora;
      if (attivo && motivo !== 'prova') ferma('sveglia');
    }
    prec.sveglia = ss;
    if (attivo && !inUscita) {
      if (motivo === 'orario' && !inOrario) ferma('fine');
      else if (motivo === 'quando' && !inQuando) ferma('fine');
      else if (!cfg.attivo && motivo !== 'prova') ferma('spento');
    }
    if (!attivo && cfg.attivo && ora >= riprovaDopo && !bloccato()) {
      var fermo = ora - ultimaAttivita, ritorno = Math.min(cfg.ritorno, cfg.inattivita.minuti) * 60000, quieto = fermo >= 10000;
      if (inOrario && prec.orario === false && quieto) avvia('orario');                         // inizio della fascia: subito (se nessuno tocca)
      else if (inQuando && prec.quando === false && quieto) avvia('quando');                    // il dispositivo e' appena andato nello stato
      else if (inOrario && fermo >= ritorno) avvia('orario');                                   // dentro la fascia: riparte presto
      else if (inQuando && fermo >= ritorno) avvia('quando');
      else if (cfg.inattivita.on && fermo >= cfg.inattivita.minuti * 60000) avvia('inattivita');
    }
    prec.orario = inOrario;
    prec.quando = sq === null ? null : inQuando;          // stato sconosciuto (pagina appena aperta): non vale come "prima era diverso" 
  }

  // ------------------------------------------------------------------ attivita' dell'utente
  var ultimoMouse = null;
  function attivita(e) {
    ultimaAttivita = Date.now();
    if (attivo && e && e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); ferma('tasto'); }
  }
  // solo cio' che fa una persona: lo scorrimento no (la pagina a volte scorre da sola e il salvaschermo non partirebbe mai)
  ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (t) {
    document.addEventListener(t, attivita, { capture: true, passive: t !== 'keydown' });
  });
  document.addEventListener('mousemove', function (e) {
    if (ultimoMouse && Math.abs(e.clientX - ultimoMouse.x) + Math.abs(e.clientY - ultimoMouse.y) > 6) ultimaAttivita = Date.now();
    ultimoMouse = { x: e.clientX, y: e.clientY };
  }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) ultimaAttivita = Date.now();           // tornati sull'app: il conto riparte da adesso
    sveglio();
  });

  // ------------------------------------------------------------------ schermo sempre acceso (se il dispositivo lo permette)
  var blocco = null, chiedendo = false, richiedi = 0;
  function serveSveglio() { return !!(cfg.attivo && cfg.sveglio && !document.hidden && navigator.wakeLock && navigator.wakeLock.request); }
  function sveglio() {
    if (!serveSveglio()) { if (blocco) { try { blocco.release(); } catch (e) {} blocco = null; } return; }
    if (blocco || chiedendo) return;
    chiedendo = true;
    navigator.wakeLock.request('screen').then(function (b) {
      chiedendo = false;
      if (!serveSveglio()) { try { b.release(); } catch (e) {} return; }       // nel frattempo l'hanno spento
      blocco = b;
      b.addEventListener('release', function () {
        if (blocco === b) blocco = null;
        // rilasciato dal sistema (risparmio energetico...): si richiede fra poco, se serve ancora
        clearTimeout(richiedi); richiedi = setTimeout(sveglio, 3000);
      });
    }, function () { chiedendo = false; });
  }
  // il Wake Lock esiste solo con https (o localhost): con l'indirizzo di casa in http non c'e'
  SS.puoTenereAcceso = function () { return !!(navigator.wakeLock && navigator.wakeLock.request); };
  SS.serveHttps = function () { return !SS.puoTenereAcceso() && window.isSecureContext === false; };

  // ------------------------------------------------------------------ partenza
  function parti(tentativo) {
    ospite().then(function () {
      casa = nuovaCasa();
      aggiornaCasa(true);
      setInterval(function () { try { controlla(); } catch (e) {} }, 1000);
      sveglio();
    }, function () {
      setTimeout(function () { parti(tentativo + 1); }, Math.min(300000, 5000 * Math.pow(3, tentativo)));
    });
  }
  parti(0);
  window.addEventListener('resize', function () { if (attivo) setTimeout(sistemaAnalogico, 50); });

  SS.motore = VERSIONE;
})();

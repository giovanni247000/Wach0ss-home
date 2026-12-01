/* Wach0ss Home - SALVASCHERMO: la pagina nelle Impostazioni (01/12/2026)
   Impostazioni > Aspetto dell'app > Salvaschermo. Usa le classi delle Impostazioni (imp-gruppo, imp-riga, switch-ios,
   imp-seg, imp-nota...) piu' poche regole sue (prefisso ss-). Ogni scelta si salva subito (come il resto della pagina)
   e vale per QUESTO dispositivo. I testi sono suoi (italiano e inglese qui sotto): la zona ha data-no-tr. */
(function () {
  'use strict';
  var SS = window.whSalvaschermo = window.whSalvaschermo || {};
  if (SS.pannello) return;
  var EN = (document.documentElement.getAttribute('lang') || 'it').slice(0, 2).toLowerCase() === 'en';
  var BASE = ((document.currentScript && document.currentScript.src) || '/static/salvaschermo/pannello.js').replace(/[^\/?#]*([?#].*)?$/, '');
  var DIZ = {
    'Prova adesso': 'Try it now', 'Su questo dispositivo': 'On this device', 'Salvaschermo': 'Screensaver',
    'Parte da solo quando nessuno usa l\'app': 'Starts by itself when nobody is using the app',
    'Scegli il salvaschermo': 'Choose the screensaver', 'A rotazione': 'Rotation', 'Una scena diversa ogni volta': 'A different scene each time',
    'Le tue foto': 'Your photos', 'Foto di questo dispositivo, con l\'orologio': 'Photos from this device, with the clock',
    'Solo orologio': 'Clock only', 'Grande e quasi al buio': 'Large and almost dark',
    'Quando parte': 'When it starts', 'Dopo un po\' che non si tocca': 'After a while without touches',
    'A orario': 'On a schedule', 'Quando in casa succede qualcosa': 'When something happens at home',
    'Quando si spegne': 'When it stops', 'Tocchi lo schermo': 'You touch the screen', 'Sempre': 'Always',
    'Quando un dispositivo cambia': 'When a device changes', 'Orologio e informazioni': 'Clock and information',
    'Informazioni della casa': 'Home information', 'Aggiungi un\'informazione': 'Add information',
    'Notte e schermo': 'Night and screen', 'Più scuro di notte': 'Darker at night', 'Quando il sole è tramontato': 'After sunset',
    'Tieni lo schermo acceso': 'Keep the screen on', 'Il tablet non si spegne da solo mentre l\'app è aperta': 'The tablet does not turn off by itself while the app is open',
    'Questo dispositivo non lo permette': 'This device does not allow it',
    'Data': 'Date', 'Meteo': 'Weather', 'In basso': 'Bottom', 'Al centro': 'Center', 'Posizione': 'Position',
    'Sottile': 'Thin', 'Grande': 'Large', 'Analogico': 'Analog', 'A parole': 'In words', 'A palette': 'Flip', 'Nessuno': 'None',
    'dalle': 'from', 'alle': 'to', 'Dispositivo': 'Device', 'Stato': 'State', 'Scegli…': 'Choose…',
    'minuti': 'minutes', 'minuto': 'minute', 'Nessun tocco per': 'No touches for', 'Dalle': 'From',
    'Tocca un dispositivo per toglierlo': 'Tap a device to remove it',
    'Aggiungi foto': 'Add photos', 'Cambia ogni': 'Change every', 'Nessuna foto: aggiungine dal telefono o dal tablet.': 'No photos: add some from the phone or tablet.',
    'Foto non salvata: spazio esaurito sul dispositivo?': 'Photo not saved: is the device out of space?',
    'Sensore del consumo': 'Power sensor', 'Automatico': 'Automatic', 'Dati per le scene': 'Data for the scenes',
    'Ora': 'Time', 'Sole e luna veri': 'Real sun and moon', 'Meteo vero': 'Real weather', 'Luci di casa': 'Home lights', 'Consumo': 'Power use', 'Temperatura': 'Temperature',
    'Scrive l\'ora da sé': 'Shows the time itself',
    'Usa:': 'Uses:', 'Spento': 'Off', 'Acceso': 'On', 'Aperto': 'Open', 'Chiuso': 'Closed', 'Aperta': 'Open', 'Chiusa': 'Closed',
    'Movimento': 'Motion', 'Nessuno ': 'Clear', 'Presenza': 'Presence', 'Attivo': 'Active', 'Inattivo': 'Inactive',
    'In apertura': 'Opening', 'In chiusura': 'Closing', 'Chiusa a chiave': 'Locked', 'Disinserito': 'Disarmed',
    'Inserito in casa': 'Armed home', 'Inserito fuori casa': 'Armed away', 'Inserito notte': 'Armed night', 'Inserito vacanza': 'Armed vacation',
    'Allarme in corso': 'Triggered', 'In inserimento': 'Arming', 'In attesa': 'Pending', 'A casa': 'Home', 'Fuori casa': 'Away',
    'In riproduzione': 'Playing', 'In pausa': 'Paused', 'Caldo': 'Heat', 'Freddo': 'Cool', 'Caldo e freddo': 'Heat/cool', 'Deumidifica': 'Dry', 'Solo ventola': 'Fan only',
    'Pulisce': 'Cleaning', 'Alla base': 'Docked', 'Rientra': 'Returning', 'Errore': 'Error', 'Sopra l\'orizzonte': 'Above horizon', 'Sotto l\'orizzonte': 'Below horizon',
    'adesso': 'now', 'Lun': 'Mon', 'Mar': 'Tue', 'Mer': 'Wed', 'Gio': 'Thu', 'Ven': 'Fri', 'Sab': 'Sat', 'Dom': 'Sun',
    'Parte quando': 'Starts when', 'diventa': 'becomes', 'Si spegne quando': 'Stops when', 'è': 'is',
    'Senza stanza': 'No room', 'altri': 'others',
    'Dentro l\'orario, o finché il dispositivo resta in quello stato, dopo un tocco riparte da solo dopo un minuto senza tocchi.': 'Within the schedule, or while the device stays in that state, after a touch it starts again after one minute without touches.',
    'Esempio: si spegne quando il sensore di movimento vicino al tablet vede qualcuno.': 'Example: it stops when the motion sensor near the tablet sees someone.',
    'Le scene che scrivono l\'ora da sole non mostrano l\'orologio sopra. Ogni minuto l\'orologio si sposta di pochi pixel, per non segnare lo schermo.': 'Scenes that show the time themselves do not show the clock on top. Every minute the clock moves a few pixels, to protect the screen.',
    'Vale per questo dispositivo. Le foto restano qui e non vanno al server. Mentre il salvaschermo è acceso la pagina sotto riposa (3D, animazioni, immagini delle telecamere): il server non lavora più di adesso.': 'Applies to this device. Photos stay here and are not sent to the server. While the screensaver is on, the page underneath rests (3D, animations, camera images): the server does no more work than now.',
    'Fino a 6: temperature, consumi, porte, allarme… come li vedi nell\'app.': 'Up to 6: temperatures, power, doors, alarm… as you see them in the app.',
    'Il Ferrofluido segue il consumo della casa: di solito lo trova da solo (il sensore in watt più alto).': 'Ferrofluid follows the home power use: usually it finds it by itself (the highest watt sensor).',
    'Solo se il dispositivo lo permette (iPad e iPhone con iOS 16.4 o più recente, Android). Consuma più batteria.': 'Only if the device allows it (iPad and iPhone with iOS 16.4 or newer, Android). Uses more battery.',
    'Non con l\'indirizzo di casa (http)': 'Not with the home address (http)',
    'Perché il salvaschermo resti visibile, il tablet non deve spegnere lo schermo da solo: su iPad Impostazioni > Schermo e luminosità > Blocco automatico: Mai; su Android Impostazioni > Schermo > Spegnimento schermo.': 'For the screensaver to stay visible, the tablet must not turn off its screen by itself: on iPad Settings > Display & Brightness > Auto-Lock: Never; on Android Settings > Display > Screen timeout.',
    'Nessun dispositivo da scegliere in questa pagina.': 'No devices to choose on this page.'
  };
  function T(x) { return EN && DIZ[x] !== undefined ? DIZ[x] : x; }
  function nomeVoce(v) { return v && v.nome ? (EN ? v.nome.en : v.nome.it) : ''; }
  function descrVoce(v) { return v && v.descrizione ? (EN ? v.descrizione.en : v.descrizione.it) : ''; }
  var TAG = { ora: 'Ora', sole: 'Sole e luna veri', luna: 'Sole e luna veri', meteo: 'Meteo vero', luci: 'Luci di casa', potenza: 'Consumo', temperatura: 'Temperatura' };

  var STILE = [
    '.ss-pan{padding-bottom:10px}',
    '.ss-pan .ss-anteprima{margin:6px 0 20px;display:flex;flex-direction:column;gap:12px}',
    '.ss-pan .ss-schermo{position:relative;width:100%;aspect-ratio:16/10;border-radius:20px;overflow:hidden;background:#000 center/cover no-repeat;',
    'box-shadow:0 0 0 1px rgba(255,255,255,.1),0 18px 40px rgba(0,0,0,.5)}',
    '.ss-pan .ss-schermo .ss-vivo{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;transition:opacity .45s ease}',
    '.ss-pan .ss-schermo .ss-vivo.ss-pronto{opacity:1}',
    '.ss-pan .ss-schermo .ss-mini-ora{position:absolute;left:5%;bottom:7%;font-size:clamp(28px,9vw,54px);font-weight:200;letter-spacing:-.04em;color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.5);pointer-events:none}',
    '.ss-pan .ss-schermo .ss-mini-ora.ss-centro{left:0;right:0;bottom:auto;top:50%;transform:translateY(-50%);text-align:center}',
    '.ss-pan .ss-schermo .ss-mini-ora.st-grande{font-weight:800}',
    '.ss-pan .ss-schermo .ss-mini-ora.st-parole{font-size:clamp(14px,4.4vw,26px);font-weight:300;max-width:80%;line-height:1.1;letter-spacing:-.01em}',
    '.ss-pan .ss-schermo .ss-mini-ora.st-parole b{font-weight:600;color:#FFD6A3}',
    '.ss-pan .ss-ap-riga{display:flex;align-items:center;gap:12px}',
    '.ss-pan .ss-ap-testi{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
    '.ss-pan .ss-ap-testi small{font-size:.74rem;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--imp-testo-3,rgba(235,235,245,.58))}',
    '.ss-pan .ss-ap-testi b{font-size:1.12rem;font-weight:700;color:var(--imp-testo,#F5F5F7)}',
    '.ss-pan .ss-ap-testi span{font-size:.86rem;color:var(--imp-testo-2,rgba(235,235,245,.64));line-height:1.35}',
    '.ss-pan .ss-prova{flex-shrink:0;display:inline-flex;align-items:center;gap:7px;min-height:42px;padding:9px 16px;border-radius:21px;border:0;cursor:pointer;',
    'background:linear-gradient(180deg,#FFC37A,#FF9A4D);color:#2A1300;font-family:inherit;font-size:.9rem;font-weight:700;line-height:1;box-shadow:0 8px 20px rgba(255,138,61,.28)}',
    '.ss-pan .ss-prova svg{width:16px;height:16px}',
    '.ss-pan .ss-prova:active{transform:scale(.97)}',
    '.ss-pan .ss-tessere{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px;padding:12px}',
    '.ss-pan .ss-tessera{display:flex;flex-direction:column;gap:7px;padding:7px 7px 9px;border-radius:15px;cursor:pointer;text-align:left;font-family:inherit;',
    'background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);color:var(--imp-testo-2,rgba(235,235,245,.64));transition:background-color .25s,border-color .25s,box-shadow .25s}',
    '.ss-pan .ss-tessera:active{transform:scale(.97)}',
    '.ss-pan .ss-tessera > *{pointer-events:none}',
    '.ss-pan .ss-tessera.active{background:rgba(255,179,92,.11);border-color:rgba(255,179,92,.7);color:var(--imp-caldo-chiaro,#FFD6A3);box-shadow:inset 0 0 0 1px rgba(255,179,92,.3),0 8px 22px rgba(255,138,61,.16)}',
    '.ss-pan .ss-mini{position:relative;display:block;width:100%;aspect-ratio:16/10;border-radius:10px;overflow:hidden;background:#080a12 center/cover no-repeat;border:1px solid rgba(255,255,255,.08)}',
    '.ss-pan .ss-mini svg{position:absolute;left:50%;top:50%;width:28px;height:28px;margin:-14px 0 0 -14px;color:rgba(255,255,255,.85)}',
    '.ss-pan .ss-t-nome{font-size:.84rem;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:inherit}',
    '.ss-pan .ss-t-tag{font-size:.7rem;font-weight:600;color:var(--imp-testo-4,rgba(235,235,245,.4));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:-4px}',
    '.ss-pan .ss-tessera.active .ss-t-tag{color:rgba(255,214,163,.7)}',
    '.ss-pan .ss-seg button{flex:1 1 0;min-width:0;min-height:40px;margin:0;padding:8px 4px;border:0;border-radius:9px;background:transparent;color:var(--imp-testo,#F5F5F7);',
    'font-family:inherit;font-size:.88rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;transition:background-color .25s,color .25s,box-shadow .25s}',
    '.ss-pan .ss-seg button.active{background:#F4F4F7;color:#0B0B10;box-shadow:0 3px 9px rgba(0,0,0,.38)}',
    '.ss-pan .ss-blocco{padding:4px 12px 12px;display:flex;flex-direction:column;gap:10px}',
    '.ss-pan .ss-blocco[hidden]{display:none}',
    '.ss-pan .ss-fila{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '.ss-pan .ss-fila > span{font-size:.88rem;color:var(--imp-testo-2,rgba(235,235,245,.64))}',
    '.ss-pan input[type=time],.ss-pan select{min-height:42px;padding:8px 12px;border-radius:11px;border:1px solid rgba(255,255,255,.12);background:rgba(118,118,128,.24);',
    'color:var(--imp-testo,#F5F5F7);font-family:inherit;font-size:.95rem;font-weight:600;color-scheme:dark;-webkit-appearance:none;appearance:none;max-width:100%}',
    '.ss-pan select{flex:1 1 180px;min-width:0;padding-right:34px;background-image:linear-gradient(45deg,transparent 50%,rgba(235,235,245,.6) 50%),linear-gradient(135deg,rgba(235,235,245,.6) 50%,transparent 50%);',
    'background-position:calc(100% - 18px) 55%,calc(100% - 13px) 55%;background-size:5px 5px,5px 5px;background-repeat:no-repeat}',
    '.ss-pan select option{background:#1c1c22;color:#fff}',
    '.ss-pan .ss-giorni{display:flex;gap:6px;flex-wrap:wrap}',
    '.ss-pan .ss-giorni button{min-width:44px;min-height:38px;padding:6px 8px;border-radius:19px;border:1px solid rgba(255,255,255,.12);background:transparent;color:var(--imp-testo-2,rgba(235,235,245,.64));font-family:inherit;font-size:.82rem;font-weight:650;cursor:pointer}',
    '.ss-pan .ss-giorni button.active{background:rgba(255,179,92,.16);border-color:rgba(255,179,92,.7);color:#FFD6A3}',
    '.ss-pan .ss-elenco-info{display:flex;flex-direction:column}',
    '.ss-pan .ss-info-riga{display:flex;align-items:center;gap:12px;padding:10px 12px;border:0;background:transparent;width:100%;text-align:left;font-family:inherit;color:var(--imp-testo,#F5F5F7);cursor:pointer}',
    '.ss-pan .ss-info-riga + .ss-info-riga{border-top:.5px solid var(--imp-sep,rgba(255,255,255,.085))}',
    '.ss-pan .ss-info-riga .ss-ic{width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.07);flex-shrink:0}',
    '.ss-pan .ss-info-riga .ss-ic svg{width:17px;height:17px}',
    '.ss-pan .ss-info-riga .ss-tx{flex:1;min-width:0;display:flex;flex-direction:column}',
    '.ss-pan .ss-info-riga .ss-tx b{font-size:.92rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ss-pan .ss-info-riga .ss-tx small{font-size:.78rem;color:var(--imp-testo-3,rgba(235,235,245,.58));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ss-pan .ss-info-riga .ss-via{width:26px;height:26px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:rgba(255,69,58,.16);color:#FF6961;flex-shrink:0}',
    '.ss-pan .ss-info-riga .ss-via svg{width:15px;height:15px}',
    '.ss-pan .ss-aggiungi{display:flex;gap:10px;padding:10px 12px 12px}',
    '.ss-pan .ss-foto-griglia{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;padding:12px}',
    '.ss-pan .ss-foto-griglia button{position:relative;aspect-ratio:1;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:#111 center/cover no-repeat;cursor:pointer;padding:0}',
    '.ss-pan .ss-foto-griglia button span{position:absolute;right:5px;top:5px;width:24px;height:24px;border-radius:12px;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;color:#fff}',
    '.ss-pan .ss-foto-griglia button span svg{width:14px;height:14px}',
    '.ss-pan .ss-foto-griglia .ss-piu{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:rgba(255,255,255,.04);border-style:dashed;color:var(--imp-testo-2,rgba(235,235,245,.64));font-family:inherit;font-size:.72rem;font-weight:600;line-height:1.1}',
    '.ss-pan .ss-foto-griglia .ss-piu svg{position:static;width:22px;height:22px}',
    '.ss-pan .ss-avviso{color:#FF9F0A}',
    '.ss-pan .imp-riga.ss-spenta{opacity:.45}',
    // i separatori fra le righe anche quando in mezzo c'e' un blocco di scelte (come .imp-blocco + .imp-riga)
    '.ss-pan .ss-blocco + .imp-riga::before{content:"";position:absolute;top:0;left:57px;right:0;height:.5px;background:var(--imp-sep,rgba(255,255,255,.085))}',
    '.ss-pan .ss-blocco:not([hidden]) + .imp-riga::before{left:0}'
  ].join('\n');

  function el(tag, cls, testo) { var x = document.createElement(tag); if (cls) x.className = cls; if (testo !== undefined) x.textContent = testo; return x; }
  function ico(nome) { var i = document.createElement('i'); i.setAttribute('data-lucide', nome); return i; }
  function icone(radice) { try { if (window.lucide && lucide.createIcons) lucide.createIcons({ root: radice }); } catch (e) {} }
  function interruttore(id, acceso, quando) {
    var l = el('label', 'switch-ios'), i = el('input'), s = el('span', 'slider');
    i.type = 'checkbox'; i.id = id; i.checked = !!acceso; i.addEventListener('change', function () { quando(i.checked); });
    l.appendChild(i); l.appendChild(s); return l;
  }
  function riga(colore, icona, titolo, sotto, destra, idEtichetta) {
    var r = el('div', 'imp-riga imp-riga-fissa'), a = el('span', 'acc-ico ' + colore), t = el('span', 'imp-testo'), b = el('b', '', T(titolo));
    a.appendChild(ico(icona));
    if (idEtichetta) b.id = idEtichetta;
    t.appendChild(b);
    var sm = el('small', '', sotto ? T(sotto) : ''); t.appendChild(sm);
    r.appendChild(a); r.appendChild(t); if (destra) r.appendChild(destra);
    r._sotto = sm;
    return r;
  }
  function segmentato(voci, valore, quando) {
    var box = el('div', 'imp-seg ss-seg'); box.setAttribute('role', 'group');
    voci.forEach(function (v) {
      var b = el('button', String(v[0]) === String(valore) ? 'active' : '', v[1]);
      b.type = 'button';
      b.addEventListener('click', function () {
        box.querySelectorAll('button').forEach(function (x) { x.classList.toggle('active', x === b); });
        quando(v[0]);
      });
      box.appendChild(b);
    });
    return box;
  }

  // stati che si possono scegliere per un dispositivo, con parole semplici
  var DC_BINARI = {
    door: ['Aperta', 'Chiusa'], window: ['Aperta', 'Chiusa'], garage_door: ['Aperta', 'Chiusa'], opening: ['Aperto', 'Chiuso'],
    motion: ['Movimento', 'Nessuno '], occupancy: ['Presenza', 'Nessuno '], presence: ['Presenza', 'Nessuno ']
  };
  function attributi(id) { var s = window.whStatiUltimi && window.whStatiUltimi[id]; return (s && s.attributes) || {}; }
  function statiPossibili(id) {
    var dom = String(id).split('.')[0], a = attributi(id), L = [];
    var add = function (v, t) { L.push({ v: v, testo: T(t) }); };
    if (dom === 'binary_sensor') { var c = DC_BINARI[a.device_class] || ['Attivo', 'Inattivo']; add('on', c[0]); add('off', c[1]); }
    else if (/^(light|switch|input_boolean|fan|automation|script|siren|humidifier|remote|group)$/.test(dom)) { add('on', 'Acceso'); add('off', 'Spento'); }
    else if (dom === 'cover') { add('open', 'Aperta'); add('closed', 'Chiusa'); add('opening', 'In apertura'); add('closing', 'In chiusura'); }
    else if (dom === 'lock') { add('locked', 'Chiusa a chiave'); add('unlocked', 'Aperta'); }
    else if (dom === 'alarm_control_panel') { add('disarmed', 'Disinserito'); add('armed_home', 'Inserito in casa'); add('armed_away', 'Inserito fuori casa'); add('armed_night', 'Inserito notte'); add('armed_vacation', 'Inserito vacanza'); add('arming', 'In inserimento'); add('pending', 'In attesa'); add('triggered', 'Allarme in corso'); }
    else if (dom === 'person' || dom === 'device_tracker') { add('home', 'A casa'); add('not_home', 'Fuori casa'); }
    else if (dom === 'media_player') { add('playing', 'In riproduzione'); add('paused', 'In pausa'); add('idle', 'Inattivo'); add('on', 'Acceso'); add('off', 'Spento'); }
    else if (dom === 'climate') { add('off', 'Spento'); add('heat', 'Caldo'); add('cool', 'Freddo'); add('heat_cool', 'Caldo e freddo'); add('auto', 'Automatico'); add('dry', 'Deumidifica'); add('fan_only', 'Solo ventola'); }
    else if (dom === 'vacuum') { add('cleaning', 'Pulisce'); add('docked', 'Alla base'); add('returning', 'Rientra'); add('paused', 'In pausa'); add('error', 'Errore'); }
    else if (dom === 'sun') { add('above_horizon', 'Sopra l\'orizzonte'); add('below_horizon', 'Sotto l\'orizzonte'); }
    else if ((dom === 'input_select' || dom === 'select') && Array.isArray(a.options)) a.options.slice(0, 40).forEach(function (o) { L.push({ v: String(o), testo: String(o) }); });
    var ora = SS.statoDi ? SS.statoDi(id) : null;
    if (ora !== null && ora !== '' && !L.some(function (x) { return x.v === ora; }) && isNaN(parseFloat(ora))) L.push({ v: ora, testo: ora + ' (' + T('adesso') + ')' });
    return L;
  }
  SS.statiPossibili = statiPossibili;
  function utileComeScatto(e) { return statiPossibili(e.id).length > 0; }

  // ------------------------------------------------------------------ la pagina
  var radice = null, anteprima = null, cfg = null, controlloVivo = null, sorveglia = 0, urlGriglia = [];
  // la foto nello sfondo dell'anteprima («Le tue foto»): il suo indirizzo, quale foto e', e un contatore che annulla
  // le foto ancora in arrivo quando si sceglie altro
  var fotoUrl = '', fotoId = '', fotoGiro = 0;
  // nome della scelta nelle due lingue: la riga delle Impostazioni lo mostra anche prima di caricare questi file
  function etichette(id) {
    if (id === 'giro') return { it: 'A rotazione', en: 'Rotation' };
    if (id === 'foto') return { it: 'Le tue foto', en: 'Your photos' };
    if (id === 'orologio') return { it: 'Solo orologio', en: 'Clock only' };
    var c = SS.catalogo ? SS.catalogo() : [];
    for (var i = 0; i < c.length; i++) if (c[i].id === id && c[i].nome) return { it: c[i].nome.it, en: c[i].nome.en };
    return { it: '', en: '' };
  }
  function salva() {
    cfg.etichetta = etichette(cfg.scena);
    cfg = SS.salva(cfg);
    aggiornaValoreRiga();
  }
  function aggiornaValoreRiga() {
    var t = T('Spento');
    if (cfg.attivo) {
      if (cfg.scena === 'giro') t = T('A rotazione');
      else if (cfg.scena === 'foto') t = T('Le tue foto');
      else if (cfg.scena === 'orologio') t = T('Solo orologio');
      else { var c = SS.catalogo ? SS.catalogo() : []; for (var i = 0; i < c.length; i++) if (c[i].id === cfg.scena) t = nomeVoce(c[i]); }
    }
    ['imp-val-salvaschermo', 'imp-ora-salvaschermo'].forEach(function (id) { var v = document.getElementById(id); if (v && v.textContent !== t) v.textContent = t; });
  }
  SS.valoreRiga = function () { if (!cfg) cfg = SS.impostazioni(); aggiornaValoreRiga(); };

  // L'anteprima viva. Preparare una scena (la sua grafica 3D) ferma la pagina per una frazione di secondo, quindi:
  // scelta una tessera si vede SUBITO la miniatura e la scena parte un attimo dopo (se si scorrono le tessere in fretta
  // si prepara solo l'ultima); poi entra in dissolvenza appena ha disegnato. Cambiando solo l'orologio la scena continua.
  var PAUSA_VIVO = 250, attesaVivo = 0, vivoId = '', vivoScelta = '';
  function fermaVivo() {
    clearTimeout(attesaVivo); attesaVivo = 0; vivoId = ''; vivoScelta = '';
    if (anteprima) anteprima.vivo.classList.remove('ss-pronto');
    if (controlloVivo) { try { controlloVivo.ferma(); } catch (e) {} controlloVivo = null; }
  }
  function avviaVivo() {
    attesaVivo = 0;
    if (!anteprima || controlloVivo || !vivoId || !SS.avviaScena) return;
    if (!visibile()) { vivoId = ''; vivoScelta = ''; return; }          // ci riprova la sorveglia quando la pagina torna
    var vivo = anteprima.vivo, casa = SS.casa ? SS.casa() : null;
    var k = controlloVivo = SS.avviaScena(vivo, vivoId, { casa: casa || undefined, fps: 30, leggera: document.documentElement.classList.contains('wh-leggera'), livello: 4, suErrore: function () {} });
    k.pronta.catch(function () {});
    // finche' la scena e' viva si aspetta il primo fotogramma anche se tarda (rete lenta); a pagina nascosta e' fermo
    (function guarda() {
      if (controlloVivo !== k) return;
      var st = k.stato();
      if (st.fotogrammi > 0) { vivo.classList.add('ss-pronto'); return; }
      if (st.vivo) requestAnimationFrame(guarda);
    })();
  }
  function visibile() {
    var c = document.querySelector('.imp-pagina.aperta #imp-dettaglio.aperta .imp-cat[data-cat="salvaschermo"].attiva');
    return !!(c && c.offsetWidth > 0 && radice && radice.isConnected && radice.offsetWidth > 0 && !document.hidden && !(SS.attivo && SS.attivo()));
  }
  function revoca(lista) { lista.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); }
  function liberaFoto() { if (fotoUrl) revoca([fotoUrl]); fotoUrl = ''; fotoId = ''; }
  function disegnaAnteprima() {
    if (!anteprima) return;
    var box = anteprima.schermo, vivo = anteprima.vivo, voce = null, c = SS.catalogo ? SS.catalogo() : [];
    // la stessa scelta e' gia' in anteprima (o sta per partire): si aggiornano solo testi e orologio, la scena continua
    var continua = !!(attesaVivo || (controlloVivo && controlloVivo.stato().vivo)) && vivoScelta === cfg.scena;
    for (var i = 0; i < c.length; i++) if (c[i].id === (continua ? vivoId : cfg.scena)) voce = c[i];
    var nome = '', descr = '';
    if (cfg.scena === 'giro') { nome = T('A rotazione'); descr = T('Una scena diversa ogni volta'); if (c.length && !continua) voce = c[Math.floor(Date.now() / 7000) % c.length]; }
    else if (cfg.scena === 'foto') { nome = T('Le tue foto'); descr = T('Foto di questo dispositivo, con l\'orologio'); }
    else if (cfg.scena === 'orologio') { nome = T('Solo orologio'); descr = T('Grande e quasi al buio'); }
    else if (voce) { nome = nomeVoce(voce); descr = descrVoce(voce); }
    anteprima.nome.textContent = nome; anteprima.descr.textContent = descr;
    // orologio in miniatura
    var st = cfg.orologio.stile, ownClock = voce && voce.orologio && cfg.scena !== 'foto' && cfg.scena !== 'orologio';
    anteprima.ora.className = 'ss-mini-ora st-' + st + (cfg.orologio.posizione === 'centro' || cfg.scena === 'orologio' ? ' ss-centro' : '');
    anteprima.ora.style.display = st === 'nessuno' || st === 'analogico' || st === 'flip' || ownClock ? 'none' : '';
    var casa = SS.casa ? SS.casa() : null, o = casa && casa.ora;
    if (o) { if (st === 'parole' && SS.aParole) anteprima.ora.innerHTML = SS.aParole(o.h, o.m); else anteprima.ora.textContent = o.testo; }
    if (continua) return;
    fermaVivo();
    vivo.innerHTML = '';
    var giro = ++fotoGiro;            // ogni ridisegno annulla le foto ancora in arrivo
    if (cfg.scena === 'foto') {
      // la stessa foto resta com'e' (niente ricaricamento, niente lampo nero); una foto nuova si prepara prima di mostrarla
      SS.foto.elenco().then(function (el) {
        if (giro !== fotoGiro || !anteprima || anteprima.schermo !== box) return;
        var ultima = el.length ? el[el.length - 1] : null;
        if (!ultima) { box.style.backgroundImage = ''; liberaFoto(); return; }
        if (ultima.id === fotoId && fotoUrl) { box.style.backgroundImage = 'url("' + fotoUrl + '")'; return; }
        var u = SS.foto.url(ultima), im = new Image();
        im.onload = im.onerror = function () {
          im.onload = im.onerror = null;
          if (giro !== fotoGiro || !anteprima || anteprima.schermo !== box) { revoca([u]); return; }
          var prima = fotoUrl;
          fotoUrl = u; fotoId = ultima.id; box.style.backgroundImage = 'url("' + u + '")';
          if (prima && prima !== u) revoca([prima]);
        };
        im.src = u;
      });
      return;
    }
    box.style.backgroundImage = '';
    liberaFoto();
    if (cfg.scena === 'orologio') { box.style.backgroundImage = 'radial-gradient(60% 50% at 40% 45%, rgba(64,92,255,.22), transparent 70%), radial-gradient(50% 40% at 65% 60%, rgba(255,120,70,.14), transparent 70%)'; return; }
    if (!voce || !SS.avviaScena) return;
    box.style.backgroundImage = 'url("' + BASE + 'anteprime/' + voce.id + '.jpg")';
    if (!visibile()) return;
    vivoId = voce.id; vivoScelta = cfg.scena;
    attesaVivo = setTimeout(avviaVivo, PAUSA_VIVO);
  }

  function costruisci() {
    fermaVivo();                       // l'anteprima di un'apertura precedente (ormai staccata) si ferma qui
    fotoGiro++; liberaFoto(); revoca(urlGriglia); urlGriglia = [];      // e si liberano le sue foto
    cfg = SS.impostazioni();
    radice.innerHTML = '';
    var pan = el('div', 'ss-pan');
    radice.appendChild(pan);

    // --- anteprima viva e "Prova adesso"
    var ap = el('div', 'ss-anteprima'), schermo = el('div', 'ss-schermo'), vivo = el('div', 'ss-vivo'), mini = el('div', 'ss-mini-ora');
    schermo.appendChild(vivo); schermo.appendChild(mini);
    var rigaAp = el('div', 'ss-ap-riga'), testi = el('div', 'ss-ap-testi'), small = el('small', '', T('Salvaschermo')), nome = el('b'), descr = el('span');
    testi.appendChild(small); testi.appendChild(nome); testi.appendChild(descr);
    var prova = el('button', 'ss-prova'); prova.type = 'button'; prova.appendChild(ico('play')); prova.appendChild(el('span', '', T('Prova adesso')));
    prova.addEventListener('click', function () { fermaVivo(); if (SS.prova) SS.prova(); });
    rigaAp.appendChild(testi); rigaAp.appendChild(prova);
    ap.appendChild(schermo); ap.appendChild(rigaAp);
    pan.appendChild(ap);
    anteprima = { schermo: schermo, vivo: vivo, ora: mini, nome: nome, descr: descr };

    // --- acceso su questo dispositivo
    pan.appendChild(el('div', 'imp-etichetta', T('Su questo dispositivo')));
    var g0 = el('div', 'imp-gruppo');
    g0.appendChild(riga('c-purple', 'monitor-play', 'Salvaschermo', 'Parte da solo quando nessuno usa l\'app', interruttore('ss-attivo', cfg.attivo, function (v) { cfg.attivo = v; salva(); }), 'ss-l-attivo'));
    pan.appendChild(g0);

    // --- scelta della scena
    pan.appendChild(el('div', 'imp-etichetta', T('Scegli il salvaschermo')));
    var g1 = el('div', 'imp-gruppo'), griglia = el('div', 'ss-tessere');
    var voci = (SS.catalogo ? SS.catalogo() : []).map(function (v) {
      var tags = []; (v.usa || []).forEach(function (u) { if (TAG[u] && tags.indexOf(T(TAG[u])) < 0) tags.push(T(TAG[u])); });
      var et = v.etichetta ? (EN ? v.etichetta.en : v.etichetta.it) : '';
      return { id: v.id, nome: nomeVoce(v), tag: et || tags.join(' · ') || (v.orologio ? T('Ora') : ''), img: BASE + 'anteprime/' + v.id + '.jpg' };
    });
    voci.push({ id: 'giro', nome: T('A rotazione'), tag: T('Una scena diversa ogni volta'), icona: 'shuffle' });
    voci.push({ id: 'foto', nome: T('Le tue foto'), tag: T('Orologio e informazioni'), icona: 'images' });
    voci.push({ id: 'orologio', nome: T('Solo orologio'), tag: T('Grande e quasi al buio'), icona: 'clock' });
    voci.forEach(function (v) {
      var b = el('button', 'ss-tessera' + (cfg.scena === v.id ? ' active' : '')); b.type = 'button'; b.setAttribute('data-scena', v.id);
      var m = el('span', 'ss-mini'); if (v.img) m.style.backgroundImage = 'url("' + v.img + '")'; if (v.icona) m.appendChild(ico(v.icona));
      b.appendChild(m); b.appendChild(el('span', 'ss-t-nome', v.nome)); b.appendChild(el('span', 'ss-t-tag', v.tag));
      b.addEventListener('click', function () {
        griglia.querySelectorAll('.ss-tessera').forEach(function (x) { x.classList.toggle('active', x === b); });
        cfg.scena = v.id; salva(); mostraFoto(); disegnaAnteprima();
      });
      griglia.appendChild(b);
    });
    g1.appendChild(griglia); pan.appendChild(g1);

    // --- le tue foto (solo con "Le tue foto")
    var etFoto = el('div', 'imp-etichetta', T('Le tue foto')), gFoto = el('div', 'imp-gruppo'), notaFoto = el('div', 'imp-nota');
    var fotoGriglia = el('div', 'ss-foto-griglia'), file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true; file.style.display = 'none';
    var bloccoCambio = el('div', 'ss-blocco');
    var filaCambio = el('div', 'ss-fila'); filaCambio.appendChild(el('span', '', T('Cambia ogni')));
    bloccoCambio.appendChild(filaCambio);
    bloccoCambio.appendChild(segmentato([[10, '10 s'], [30, '30 s'], [60, '1 min'], [300, '5 min'], [900, '15 min']], cfg.foto.cambio, function (v) { cfg.foto.cambio = v; salva(); }));
    gFoto.appendChild(fotoGriglia); gFoto.appendChild(bloccoCambio); gFoto.appendChild(file);
    pan.appendChild(etFoto); pan.appendChild(gFoto); pan.appendChild(notaFoto);
    function disegnaFoto() {
      revoca(urlGriglia); urlGriglia = [];
      SS.foto.elenco().then(function (elenco) {
        fotoGriglia.innerHTML = '';
        elenco.forEach(function (f) {
          var b = el('button'); b.type = 'button'; var u = SS.foto.url(f); urlGriglia.push(u);
          b.style.backgroundImage = 'url("' + u + '")';
          var x = el('span'); x.appendChild(ico('x')); b.appendChild(x);
          b.addEventListener('click', function () { SS.foto.togli(f.id).then(function () { disegnaFoto(); if (cfg.scena === 'foto') disegnaAnteprima(); }); });
          fotoGriglia.appendChild(b);
        });
        if (elenco.length < (SS.MAX_FOTO || 12)) {
          var piu = el('button', 'ss-piu'); piu.type = 'button'; piu.appendChild(ico('image-plus')); piu.appendChild(el('span', '', T('Aggiungi foto')));
          piu.addEventListener('click', function () { file.click(); });
          fotoGriglia.appendChild(piu);
        }
        notaFoto.textContent = elenco.length ? '' : T('Nessuna foto: aggiungine dal telefono o dal tablet.');
        notaFoto.classList.remove('ss-avviso');
        icone(fotoGriglia);
      });
    }
    file.addEventListener('change', function () {
      var lista = Array.prototype.slice.call(file.files || [], 0, SS.MAX_FOTO || 12);
      file.value = '';
      SS.foto.elenco().then(function (gia) {
        var posto = Math.max(0, (SS.MAX_FOTO || 12) - gia.length), catena = Promise.resolve(), errore = false;
        lista.slice(0, posto).forEach(function (f) { catena = catena.then(function () { return SS.foto.aggiungi(f).catch(function () { errore = true; }); }); });
        return catena.then(function () {
          disegnaFoto(); if (cfg.scena === 'foto') disegnaAnteprima();
          if (errore) { notaFoto.textContent = T('Foto non salvata: spazio esaurito sul dispositivo?'); notaFoto.classList.add('ss-avviso'); }
        });
      });
    });
    function mostraFoto() { var si = cfg.scena === 'foto'; etFoto.hidden = !si; gFoto.hidden = !si; notaFoto.hidden = !si; if (si) disegnaFoto(); }
    mostraFoto();

    // --- quando parte
    pan.appendChild(el('div', 'imp-etichetta', T('Quando parte')));
    var g2 = el('div', 'imp-gruppo');
    var bloccoInatt = el('div', 'ss-blocco');
    var rigaInatt = riga('c-blue', 'timer', 'Dopo un po\' che non si tocca', '', interruttore('ss-inatt', cfg.inattivita.on, function (v) { cfg.inattivita.on = v; bloccoInatt.hidden = !v; sottoInatt(); salva(); }));
    function sottoInatt() { rigaInatt._sotto.textContent = cfg.inattivita.on ? T('Nessun tocco per') + ' ' + cfg.inattivita.minuti + ' ' + (cfg.inattivita.minuti === 1 ? T('minuto') : T('minuti')) : ''; }
    bloccoInatt.appendChild(segmentato([[1, '1'], [2, '2'], [5, '5'], [10, '10'], [15, '15'], [30, '30'], [60, '60']], cfg.inattivita.minuti, function (v) { cfg.inattivita.minuti = v; sottoInatt(); salva(); }));
    bloccoInatt.hidden = !cfg.inattivita.on; sottoInatt();
    g2.appendChild(rigaInatt); g2.appendChild(bloccoInatt);

    var bloccoOrario = el('div', 'ss-blocco');
    var rigaOrario = riga('c-indigo', 'calendar-clock', 'A orario', '', interruttore('ss-orario', cfg.orario.on, function (v) { cfg.orario.on = v; bloccoOrario.hidden = !v; sottoOrario(); salva(); }));
    function sottoOrario() { rigaOrario._sotto.textContent = cfg.orario.on ? T('Dalle') + ' ' + cfg.orario.da + ' ' + T('alle') + ' ' + cfg.orario.a : ''; }
    var filaOre = el('div', 'ss-fila'), da = el('input'), a = el('input');
    da.type = 'time'; a.type = 'time'; da.value = cfg.orario.da.length === 4 ? '0' + cfg.orario.da : cfg.orario.da; a.value = cfg.orario.a.length === 4 ? '0' + cfg.orario.a : cfg.orario.a;
    da.addEventListener('change', function () { if (/^\d{2}:\d{2}$/.test(da.value)) { cfg.orario.da = da.value; sottoOrario(); salva(); } });
    a.addEventListener('change', function () { if (/^\d{2}:\d{2}$/.test(a.value)) { cfg.orario.a = a.value; sottoOrario(); salva(); } });
    filaOre.appendChild(el('span', '', T('dalle'))); filaOre.appendChild(da); filaOre.appendChild(el('span', '', T('alle'))); filaOre.appendChild(a);
    var giorni = el('div', 'ss-giorni');
    [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Gio'], [5, 'Ven'], [6, 'Sab'], [0, 'Dom']].forEach(function (g) {
      var b = el('button', cfg.orario.giorni.indexOf(g[0]) >= 0 ? 'active' : '', T(g[1])); b.type = 'button';
      b.addEventListener('click', function () {
        var k = cfg.orario.giorni.indexOf(g[0]);
        if (k >= 0) { if (cfg.orario.giorni.length > 1) cfg.orario.giorni.splice(k, 1); } else cfg.orario.giorni.push(g[0]);
        b.classList.toggle('active', cfg.orario.giorni.indexOf(g[0]) >= 0); salva();
      });
      giorni.appendChild(b);
    });
    bloccoOrario.appendChild(filaOre); bloccoOrario.appendChild(giorni);
    bloccoOrario.hidden = !cfg.orario.on; sottoOrario();
    g2.appendChild(rigaOrario); g2.appendChild(bloccoOrario);

    var entita = SS.entita ? SS.entita() : [];
    function sceltaEntita(chiave, filtro, titolo) {
      var blocco = el('div', 'ss-blocco'), fila = el('div', 'ss-fila'), se = el('select'), ss = el('select');
      se.setAttribute('aria-label', T('Dispositivo')); ss.setAttribute('aria-label', T('Stato'));
      var gruppi = {}, ordine = [];
      se.appendChild(new Option(T('Scegli…'), ''));
      entita.filter(filtro).forEach(function (e) {
        var g = e.stanza || T('Senza stanza');
        if (!gruppi[g]) { gruppi[g] = document.createElement('optgroup'); gruppi[g].label = g; ordine.push(g); }
        gruppi[g].appendChild(new Option(e.nome, e.id));
      });
      ordine.forEach(function (g) { se.appendChild(gruppi[g]); });
      if (cfg[chiave].entita && !entita.some(function (e) { return e.id === cfg[chiave].entita; })) se.appendChild(new Option(cfg[chiave].entita, cfg[chiave].entita));
      se.value = cfg[chiave].entita || '';
      function riempiStati() {
        ss.innerHTML = '';
        var L = se.value ? statiPossibili(se.value) : [];
        ss.appendChild(new Option(T('Scegli…'), ''));
        L.forEach(function (x) { ss.appendChild(new Option(x.testo, x.v)); });
        if (cfg[chiave].stato && !L.some(function (x) { return x.v === cfg[chiave].stato; }) && se.value === cfg[chiave].entita) ss.appendChild(new Option(cfg[chiave].stato, cfg[chiave].stato));
        ss.value = se.value === cfg[chiave].entita ? (cfg[chiave].stato || '') : '';
        ss.disabled = !se.value;
      }
      se.addEventListener('change', function () { cfg[chiave].entita = se.value; cfg[chiave].stato = ''; riempiStati(); if (ss.options.length === 2) { ss.selectedIndex = 1; cfg[chiave].stato = ss.value; } salva(); blocco._aggiorna(); });
      ss.addEventListener('change', function () { cfg[chiave].stato = ss.value; salva(); blocco._aggiorna(); });
      riempiStati();
      fila.appendChild(se); fila.appendChild(ss); blocco.appendChild(fila);
      if (!entita.filter(filtro).length) blocco.appendChild(el('div', 'imp-nota', T('Nessun dispositivo da scegliere in questa pagina.')));
      blocco._testo = function () {
        if (!cfg[chiave].entita || !cfg[chiave].stato) return '';
        var e = entita.filter(function (x) { return x.id === cfg[chiave].entita; })[0], st = statiPossibili(cfg[chiave].entita).filter(function (x) { return x.v === cfg[chiave].stato; })[0];
        return (e ? e.nome : cfg[chiave].entita) + ': ' + (st ? st.testo.replace(/ \(.*\)$/, '') : cfg[chiave].stato);
      };
      return blocco;
    }
    var bloccoQuando = sceltaEntita('quando', utileComeScatto);
    var rigaQuando = riga('c-orange', 'house', 'Quando in casa succede qualcosa', '', interruttore('ss-quando', cfg.quando.on, function (v) { cfg.quando.on = v; bloccoQuando.hidden = !v; bloccoQuando._aggiorna(); salva(); }));
    bloccoQuando._aggiorna = function () { rigaQuando._sotto.textContent = cfg.quando.on ? bloccoQuando._testo() : ''; };
    bloccoQuando.hidden = !cfg.quando.on; bloccoQuando._aggiorna();
    g2.appendChild(rigaQuando); g2.appendChild(bloccoQuando);
    pan.appendChild(g2);
    pan.appendChild(el('div', 'imp-nota', T('Dentro l\'orario, o finché il dispositivo resta in quello stato, dopo un tocco riparte da solo dopo un minuto senza tocchi.')));

    // --- quando si spegne
    pan.appendChild(el('div', 'imp-etichetta', T('Quando si spegne')));
    var g3 = el('div', 'imp-gruppo');
    var rigaTocco = riga('c-green', 'hand', 'Tocchi lo schermo', 'Sempre');
    g3.appendChild(rigaTocco);
    var bloccoSveglia = sceltaEntita('sveglia', utileComeScatto);
    var rigaSveglia = riga('c-teal', 'radar', 'Quando un dispositivo cambia', '', interruttore('ss-sveglia', cfg.sveglia.on, function (v) { cfg.sveglia.on = v; bloccoSveglia.hidden = !v; bloccoSveglia._aggiorna(); salva(); }));
    bloccoSveglia._aggiorna = function () { rigaSveglia._sotto.textContent = cfg.sveglia.on ? bloccoSveglia._testo() : ''; };
    bloccoSveglia.hidden = !cfg.sveglia.on; bloccoSveglia._aggiorna();
    g3.appendChild(rigaSveglia); g3.appendChild(bloccoSveglia);
    pan.appendChild(g3);
    pan.appendChild(el('div', 'imp-nota', T('Esempio: si spegne quando il sensore di movimento vicino al tablet vede qualcuno.')));

    // --- orologio e informazioni
    pan.appendChild(el('div', 'imp-etichetta', T('Orologio e informazioni')));
    var g4 = el('div', 'imp-gruppo'), bloccoStile = el('div', 'ss-blocco');
    bloccoStile.appendChild(segmentato([['sottile', T('Sottile')], ['grande', T('Grande')], ['analogico', T('Analogico')]], cfg.orologio.stile, function (v) { cfg.orologio.stile = v; seg2.querySelectorAll('button').forEach(function (x) { x.classList.remove('active'); }); salva(); disegnaAnteprima(); }));
    var seg2 = segmentato([['parole', T('A parole')], ['flip', T('A palette')], ['nessuno', T('Nessuno')]], cfg.orologio.stile, function (v) { cfg.orologio.stile = v; bloccoStile.firstChild.querySelectorAll('button').forEach(function (x) { x.classList.remove('active'); }); salva(); disegnaAnteprima(); });
    bloccoStile.appendChild(seg2);
    var filaPos = el('div', 'ss-fila'); filaPos.appendChild(el('span', '', T('Posizione')));
    bloccoStile.appendChild(filaPos);
    bloccoStile.appendChild(segmentato([['basso', T('In basso')], ['centro', T('Al centro')]], cfg.orologio.posizione, function (v) { cfg.orologio.posizione = v; salva(); disegnaAnteprima(); }));
    g4.appendChild(bloccoStile);
    g4.appendChild(riga('c-blue', 'calendar-clock', 'Data', '', interruttore('ss-data', cfg.orologio.data, function (v) { cfg.orologio.data = v; salva(); })));
    g4.appendChild(riga('c-yellow', 'cloud-sun', 'Meteo', '', interruttore('ss-meteo', cfg.meteo, function (v) { cfg.meteo = v; salva(); })));
    pan.appendChild(g4);
    pan.appendChild(el('div', 'imp-nota', T('Le scene che scrivono l\'ora da sole non mostrano l\'orologio sopra. Ogni minuto l\'orologio si sposta di pochi pixel, per non segnare lo schermo.')));

    // --- informazioni della casa
    pan.appendChild(el('div', 'imp-etichetta', T('Informazioni della casa')));
    var g5 = el('div', 'imp-gruppo'), elencoInfo = el('div', 'ss-elenco-info'), aggiungi = el('div', 'ss-aggiungi'), selInfo = el('select');
    selInfo.setAttribute('aria-label', T('Aggiungi un\'informazione'));
    function disegnaInfo() {
      elencoInfo.innerHTML = '';
      cfg.info.forEach(function (id) {
        var v = SS.voceInfo ? SS.voceInfo(id) : { nome: id, valore: '' };
        var r = el('button', 'ss-info-riga'); r.type = 'button';
        var ic = el('span', 'ss-ic'); if (v.icona) ic.appendChild(v.icona); else ic.appendChild(ico('activity'));
        var tx = el('span', 'ss-tx'); tx.appendChild(el('b', '', v.nome)); tx.appendChild(el('small', '', v.valore));
        var via = el('span', 'ss-via'); via.appendChild(ico('x'));
        r.appendChild(ic); r.appendChild(tx); r.appendChild(via);
        r.addEventListener('click', function () { cfg.info = cfg.info.filter(function (x) { return x !== id; }); salva(); disegnaInfo(); });
        elencoInfo.appendChild(r);
      });
      selInfo.innerHTML = '';
      selInfo.appendChild(new Option('+ ' + T('Aggiungi un\'informazione'), ''));
      var gruppi = {}, ordine = [];
      entita.forEach(function (e) {
        if (cfg.info.indexOf(e.id) >= 0) return;
        var g = e.stanza || T('Senza stanza');
        if (!gruppi[g]) { gruppi[g] = document.createElement('optgroup'); gruppi[g].label = g; ordine.push(g); }
        gruppi[g].appendChild(new Option(e.nome, e.id));
      });
      ordine.forEach(function (g) { selInfo.appendChild(gruppi[g]); });
      selInfo.disabled = cfg.info.length >= 6;
      aggiungi.hidden = false;
      icone(elencoInfo);
    }
    selInfo.addEventListener('change', function () { if (selInfo.value && cfg.info.length < 6) { cfg.info.push(selInfo.value); salva(); } disegnaInfo(); });
    aggiungi.appendChild(selInfo);
    g5.appendChild(elencoInfo); g5.appendChild(aggiungi);
    pan.appendChild(g5);
    pan.appendChild(el('div', 'imp-nota', T('Fino a 6: temperature, consumi, porte, allarme… come li vedi nell\'app.')));
    disegnaInfo();

    // --- notte e schermo
    pan.appendChild(el('div', 'imp-etichetta', T('Notte e schermo')));
    var g6 = el('div', 'imp-gruppo');
    g6.appendChild(riga('c-indigo', 'moon-star', 'Più scuro di notte', 'Quando il sole è tramontato', interruttore('ss-notte', cfg.notte, function (v) { cfg.notte = v; salva(); })));
    var puo = SS.puoTenereAcceso && SS.puoTenereAcceso(), https = SS.serveHttps && SS.serveHttps();
    var rSv = riga('c-yellow', 'zap', 'Tieni lo schermo acceso', puo ? 'Il tablet non si spegne da solo mentre l\'app è aperta' : (https ? 'Non con l\'indirizzo di casa (http)' : 'Questo dispositivo non lo permette'), interruttore('ss-sveglio', cfg.sveglio && puo, function (v) { cfg.sveglio = v; salva(); }));
    if (!puo) { rSv.classList.add('ss-spenta'); rSv.querySelector('input').disabled = true; }
    g6.appendChild(rSv);
    pan.appendChild(g6);
    pan.appendChild(el('div', 'imp-nota', T(puo ? 'Solo se il dispositivo lo permette (iPad e iPhone con iOS 16.4 o più recente, Android). Consuma più batteria.'
      : 'Perché il salvaschermo resti visibile, il tablet non deve spegnere lo schermo da solo: su iPad Impostazioni > Schermo e luminosità > Blocco automatico: Mai; su Android Impostazioni > Schermo > Spegnimento schermo.')));

    // --- dati per le scene (consumo)
    var usaPotenza = (SS.catalogo ? SS.catalogo() : []).some(function (v) { return (v.usa || []).indexOf('potenza') >= 0; });
    if (usaPotenza) {
      pan.appendChild(el('div', 'imp-etichetta', T('Dati per le scene')));
      var g7 = el('div', 'imp-gruppo'), bp = el('div', 'ss-blocco'), sp = el('select');
      sp.setAttribute('aria-label', T('Sensore del consumo'));
      sp.appendChild(new Option(T('Sensore del consumo') + ': ' + T('Automatico'), ''));
      entita.filter(function (e) { return e.dominio === 'sensor'; }).forEach(function (e) {
        var a = attributi(e.id), c = document.querySelector('.hk-card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(e.id) : e.id) + '"] .sensor-unit');
        var u = a.unit_of_measurement || (c ? c.textContent.trim() : '');
        if (u === 'W' || u === 'kW') sp.appendChild(new Option(e.nome + (e.stanza ? ' · ' + e.stanza : ''), e.id));
      });
      sp.value = cfg.potenza || '';
      sp.addEventListener('change', function () { cfg.potenza = sp.value; salva(); });
      bp.appendChild(sp); g7.appendChild(bp); pan.appendChild(g7);
      pan.appendChild(el('div', 'imp-nota', T('Il Ferrofluido segue il consumo della casa: di solito lo trova da solo (il sensore in watt più alto).')));
    }

    pan.appendChild(el('div', 'imp-nota', T('Vale per questo dispositivo. Le foto restano qui e non vanno al server. Mentre il salvaschermo è acceso la pagina sotto riposa (3D, animazioni, immagini delle telecamere): il server non lavora più di adesso.')));
    icone(pan);
    disegnaAnteprima();
  }

  // si chiama ogni volta che si apre la pagina Salvaschermo nelle Impostazioni
  SS.pannello = function (contenitore) {
    if (!document.getElementById('ss-stile-pannello')) { var s = document.createElement('style'); s.id = 'ss-stile-pannello'; s.textContent = STILE; document.head.appendChild(s); }
    radice = contenitore;
    var attesa = document.getElementById('ss-attesa'); if (attesa) attesa.hidden = true;
    costruisci();
    clearInterval(sorveglia);
    // l'anteprima viva gira solo mentre la pagina si vede (uscendo dalle Impostazioni si ferma da sola)
    sorveglia = setInterval(function () {
      if (!visibile()) { if (controlloVivo) fermaVivo(); }
      else if (!controlloVivo && !attesaVivo && cfg && cfg.scena !== 'foto' && cfg.scena !== 'orologio') disegnaAnteprima();
      else if (controlloVivo && anteprima && controlloVivo.stato().fotogrammi > 0) anteprima.vivo.classList.add('ss-pronto');   // rete di sicurezza
      if (!radice || !radice.isConnected) { clearInterval(sorveglia); fermaVivo(); }
    }, 1000);
  };
})();

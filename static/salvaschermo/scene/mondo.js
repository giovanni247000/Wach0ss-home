/* Salvaschermo di Wach0ss Home - scena "Piccolo mondo" (id: mondo)
   La casa del cliente su un pianetino tutto suo, sospeso nel cielo VERO di casa.
   - Il sole e la luna girano attorno al pianeta come le lancette di un orologio: l'angolo viene dalla loro direzione
     vera (azimut e altezza), la distanza dal bordo dall'altezza: all'alba spuntano da dietro il pianeta, al tramonto
     ci tornano dietro. La luna e' disegnata con la sua fase vera e sta dove sta davvero in cielo.
   - Il cielo intorno al pianeta e' come una foto "little planet": l'orizzonte e' il bordo del pianeta, lo zenit verso
     i bordi dello schermo. Di giorno azzurro con nuvolette, all'ora d'oro arancio e rosa, di notte stelle e Via Lattea.
   - Le finestre si accendono con le luci vere di casa e proiettano sul prato le loro pozze di luce calda.
   - Meteo vero: nuvole, pioggia, neve (calotta bianca e laghetto gelato), nebbia, temporale con un raro lampo.
   - Stagioni vere: alberi spogli d'inverno, fioriti in primavera, arancio in autunno, lucciole nelle notti d'estate;
     dal primo dicembre all'Epifania lucine sui tetti e l'abete diventa albero di Natale; il camino fuma quando fa freddo.
   - Un piccolo mondo vivo: il sentiero, il laghetto, i monti innevati, il mare col faro che di notte gira i suoi fasci,
     uno stormo di uccellini col bel tempo, e se in casa suona la musica escono dalle finestre delle notine.
   three.js r128 con shader scritti a mano: ombre dal sole (o dalla luna), tutto il mondo in un solo disegno,
   antialiasing nella passata finale. Passate: ombra, scena, finale. */
(function () {
  'use strict';
  var PI = Math.PI, RAD = PI / 180;
  function satura(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function liscio(a, b, x) { var k = satura((x - a) / (b - a)); return k * k * (3 - 2 * k); }
  function mescola(a, b, k) { return a + (b - a) * k; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  // colore esadecimale sRGB -> lineare [r, g, b] (k = intensita')
  function lin(h, k) {
    k = k === undefined ? 1 : k;
    return [Math.pow(((h >> 16) & 255) / 255, 2.2) * k, Math.pow(((h >> 8) & 255) / 255, 2.2) * k, Math.pow((h & 255) / 255, 2.2) * k];
  }
  // tavolozza che cambia con l'altezza del sole: [[gradi, colore, intensita'], ...]
  function tavolozza(lista) {
    var t = lista.map(function (x) { return { a: x[0], c: lin(x[1], x[2]) }; });
    return function (alt, out) {
      var i = 1;
      while (i < t.length - 1 && alt > t[i].a) i++;
      var a = t[i - 1], b = t[i], k = satura((alt - a.a) / (b.a - a.a));
      k = k * k * (3 - 2 * k);
      out[0] = mescola(a.c[0], b.c[0], k); out[1] = mescola(a.c[1], b.c[1], k); out[2] = mescola(a.c[2], b.c[2], k);
      return out;
    };
  }
  // i colori del cielo e della luce, dalla notte fonda al pieno giorno
  var ZENIT = tavolozza([[-18, 0x050913], [-11, 0x0a1433], [-6, 0x172a5c], [-2, 0x2a4683], [3, 0x37599a], [9, 0x3f70b4], [20, 0x3c7cc6], [45, 0x3676c6]]);
  var ORIZZ = tavolozza([[-18, 0x0d1733], [-11, 0x1b2650], [-6, 0x34386e], [-2, 0x5e5288], [2, 0x8a7096], [6, 0xa496ae], [12, 0x9ebcda], [30, 0x8bb3de]]);
  var VERSO = tavolozza([[-14, 0x000000], [-8, 0x2a122e], [-4, 0x8a3048], [-1, 0xf06a30], [3, 0xff8c3a], [8, 0xeaa060], [16, 0x6a5a48], [30, 0x2e2a26]]);
  var ANTI = tavolozza([[-12, 0x000000], [-6, 0x2a1a3a], [-2, 0x5a3a5e], [2, 0x5e4458], [7, 0x2a2430], [12, 0x000000]]);
  var LUCE = tavolozza([[-5, 0x000000, 0], [-1, 0xff7a3a, 0.8], [2, 0xffaa60, 2.4], [6, 0xffc080, 2.3], [14, 0xffdab4, 1.95], [35, 0xfff0e0, 1.8]]);
  var CIELO = tavolozza([[-18, 0x3a4a7a, 0.85], [-11, 0x3e4a7e, 0.9], [-6, 0x4a5088, 0.9], [-2, 0x5a5a92, 0.82], [3, 0x6a72a8, 0.8], [9, 0x8498c4, 0.9], [20, 0x94afd6, 1.0], [40, 0x9ab6de, 1.05]]);
  var ATMO = tavolozza([[-18, 0x2846b0, 0.9], [-10, 0x3450c0, 0.95], [-5, 0x5a50b0, 0.95], [-1, 0xc0607a, 0.95], [3, 0xf09470, 1.0], [8, 0xa8c8f0, 0.95], [20, 0x88bdf4, 0.9], [40, 0x80b6f2, 0.9]]);

  window.whSalvaschermo.scena({
    id: 'mondo',
    three: true,
    nitidezza: 'media',
    crea: function (ctx) {
      var THREE = ctx.THREE, casa = ctx.casa, V3 = THREE.Vector3;
      var qualita = Math.max(0.5, Math.min(1, num(ctx.qualita, 1)));
      var W = ctx.larghezza, H = ctx.altezza;
      var renderer = new THREE.WebGLRenderer({ canvas: ctx.canvas, antialias: false, alpha: false, powerPreference: 'default' });
      renderer.setPixelRatio(1);
      renderer.setSize(W, H, false);
      renderer.setClearColor(0x000000, 1);
      var cose = [];   // tutto quello da liberare alla fine
      function tieni(x) { cose.push(x); return x; }
      var rnd = ctx.casuale(20261201);

      // ============================================================== rumore
      // rumore 3D "di valore" per il terreno (in JavaScript, una volta sola)
      function rumore3(seme) {
        var r = ctx.casuale(seme), P = new Uint8Array(512), V = new Float32Array(256), i;
        for (i = 0; i < 256; i++) { P[i] = i; V[i] = r() * 2 - 1; }
        for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = P[i]; P[i] = P[j]; P[j] = t; }
        for (i = 0; i < 256; i++) P[i + 256] = P[i];
        function v(x, y, z) { return V[P[P[P[x & 255] + (y & 255)] + (z & 255)]]; }
        return function (x, y, z) {
          var X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, w = y - Y, s = z - Z;
          u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); s = s * s * (3 - 2 * s);
          var a = mescola(v(X, Y, Z), v(X + 1, Y, Z), u), b = mescola(v(X, Y + 1, Z), v(X + 1, Y + 1, Z), u);
          var c = mescola(v(X, Y, Z + 1), v(X + 1, Y, Z + 1), u), d = mescola(v(X, Y + 1, Z + 1), v(X + 1, Y + 1, Z + 1), u);
          return mescola(mescola(a, b, w), mescola(c, d, w), s);
        };
      }
      function fbm(n, x, y, z, ott) {
        var s = 0, a = 0.5, f = 1;
        for (var i = 0; i < ott; i++) { s += a * n(x * f, y * f, z * f); a *= 0.5; f *= 2.03; }
        return s;
      }
      // tessitura di rumore 256x256 che si ripete: R e G casuali (stelle, scintillii), B e A rumore morbido (nuvole, onde)
      function tessituraRumore() {
        var N = 256, px = new Uint8Array(N * N * 4), r = ctx.casuale(77), i;
        function morbido(seme) {
          var rr = ctx.casuale(seme), out = new Float32Array(N * N), amp = 0.5;
          for (var o = 0; o < 5; o++) {
            var P = 4 << o, L = new Float32Array(P * P), x, y;
            for (i = 0; i < P * P; i++) L[i] = rr();
            for (y = 0; y < N; y++) {
              var fy = y / N * P, iy = Math.floor(fy), ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
              var y0 = (iy % P) * P, y1 = ((iy + 1) % P) * P;
              for (x = 0; x < N; x++) {
                var fx = x / N * P, ix = Math.floor(fx), tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
                var x0 = ix % P, x1 = (ix + 1) % P;
                out[y * N + x] += amp * ((L[y0 + x0] * (1 - tx) + L[y0 + x1] * tx) * (1 - ty) + (L[y1 + x0] * (1 - tx) + L[y1 + x1] * tx) * ty);
              }
            }
            amp *= 0.5;
          }
          var mn = 1e9, mx = -1e9;
          for (i = 0; i < out.length; i++) { if (out[i] < mn) mn = out[i]; if (out[i] > mx) mx = out[i]; }
          for (i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn);
          return out;
        }
        var b = morbido(5), a = morbido(9);
        for (i = 0; i < N * N; i++) {
          px[i * 4] = Math.floor(r() * 256); px[i * 4 + 1] = Math.floor(r() * 256);
          px[i * 4 + 2] = Math.round(b[i] * 255); px[i * 4 + 3] = Math.round(a[i] * 255);
        }
        var t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.minFilter = t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        t.needsUpdate = true;
        return tieni(t);
      }
      var texRumore = tessituraRumore();

      // ============================================================== il mondo: geometria
      // tutto (terreno, casa, alberi, sassi...) finisce in UNA geometria: un solo disegno per il mondo intero.
      // dati: x = tipo di materiale, y = peso del vento (fogliame) / numero della finestra (vetri) / erba (terreno),
      //       z = occlusione (ombra di contatto), w = fase (vento)
      // tipi: 0 terreno, 1 opaco, 2 tetto/metallo, 3 vetro, 4 chioma che cambia con le stagioni, 5 sempreverde,
      //       6 roccia, 7 acqua, 8 lampada, 9 fiori, 10 pannelli solari
      function Mucchio() { this.p = []; this.n = []; this.c = []; this.d = []; this.k = []; }
      Mucchio.prototype.v = function (P, N, col, tipo, y, ao, w, cen) {
        this.p.push(P.x, P.y, P.z); this.n.push(N.x, N.y, N.z); this.c.push(col[0], col[1], col[2]);
        this.d.push(tipo, y, ao, w); this.k.push(cen ? cen.x : 0, cen ? cen.y : 0, cen ? cen.z : 0);
      };
      var _A = new V3(), _B = new V3(), _C = new V3(), _e1 = new V3(), _e2 = new V3(), _N = new V3();
      Mucchio.prototype.aggiungi = function (geo, m, col, tipo, opz) {
        opz = opz || {};
        var g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, tri = [_A, _B, _C];
        for (var i = 0; i < p.length; i += 9) {
          _A.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m);
          _B.set(p[i + 3], p[i + 4], p[i + 5]).applyMatrix4(m);
          _C.set(p[i + 6], p[i + 7], p[i + 8]).applyMatrix4(m);
          _e1.subVectors(_B, _A); _e2.subVectors(_C, _A); _N.crossVectors(_e1, _e2);
          if (_N.lengthSq() < 1e-16) continue;
          _N.normalize();
          var cc = col;
          if (opz.colore) cc = opz.colore(_A, _B, _C, _N);
          else if (opz.varia) { var k = 1 + (rnd() - 0.5) * opz.varia; cc = [col[0] * k, col[1] * k, col[2] * k]; }
          for (var j = 0; j < 3; j++) {
            var P = tri[j];
            var y = typeof opz.y === 'function' ? opz.y(P) : (opz.y || 0);
            this.v(P, _N, cc, tipo, y, opz.ao ? opz.ao(P) : 1, opz.w || 0, opz.uv ? opz.uv(P) : (opz.centro || null));
          }
        }
        if (g !== geo) g.dispose();
        geo.dispose();
      };
      Mucchio.prototype.geometria = function () {
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
        g.setAttribute('colore', new THREE.BufferAttribute(new Float32Array(this.c), 3));
        g.setAttribute('dati', new THREE.BufferAttribute(new Float32Array(this.d), 4));
        g.setAttribute('centro', new THREE.BufferAttribute(new Float32Array(this.k), 3));
        g.computeBoundingSphere();
        return tieni(g);
      };
      // matrice che mette un oggetto in pos, "in piedi" lungo su, girato di ang attorno a su, con scala s (V3)
      function piazza(pos, su, ang, s) {
        var y = su.clone().normalize();
        var ref = Math.abs(y.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
        var x = new V3().crossVectors(ref, y).normalize(), z = new V3().crossVectors(x, y).normalize();
        var ca = Math.cos(ang), sa = Math.sin(ang);
        var x2 = x.clone().multiplyScalar(ca).addScaledVector(z, -sa), z2 = x.clone().multiplyScalar(sa).addScaledVector(z, ca);
        var m = new THREE.Matrix4().makeBasis(x2, y, z2);
        if (s) m.multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z));
        m.setPosition(pos);
        return m;
      }
      function dirDa(pol, az) { return new V3(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az)); }
      function angolo(a, b) { return Math.acos(Math.max(-1, Math.min(1, a.dot(b)))); }

      // ---------------------------------------------------------- il terreno
      var rn = rumore3(11), rn2 = rumore3(23);
      var Y0 = 0.962;                                  // quota del pianoro della casa
      var SC = 1.32;                                   // grandezza della casa (e' lei la protagonista)
      var LAGO = dirDa(0.57, 0.86), LAGO_R = 0.115;    // il laghetto davanti a destra
      var MARE = dirDa(2.1, 0.5);                      // un piccolo mare nella parte bassa
      var MONTI = [[dirDa(1.36, 2.62), 0.3, 0.25], [dirDa(1.56, 3.02), 0.22, 0.21], [dirDa(1.25, 3.34), 0.16, 0.18], [dirDa(1.7, 2.3), 0.11, 0.16]];
      // il sentiero: dalla porta di casa scende lungo il pianeta e sparisce oltre la curva
      var SENTIERO = [];
      (function () {
        for (var i = 0; i <= 40; i++) {
          var s = i / 40;
          SENTIERO.push(dirDa(0.3 + s * 1.0, -0.62 + 0.5 * s + 0.22 * Math.sin(s * 7.0)));
        }
      })();
      function distSentiero(d) {
        var m = 9;
        for (var i = 0; i < SENTIERO.length; i++) { var a = angolo(d, SENTIERO[i]); if (a < m) m = a; }
        return m;
      }
      // quota del terreno nella direzione d: { r: raggio, mare: profondita' (>0 = acqua), monte: altezza del monte }
      function terreno(d) {
        var pol = Math.acos(Math.max(-1, Math.min(1, d.y)));
        var h = 0.024 * fbm(rn, d.x * 2.2 + 5.1, d.y * 2.2, d.z * 2.2 - 2.3, 3) + 0.009 * rn2(d.x * 6.3, d.y * 6.3, d.z * 6.3);
        var calma = liscio(0.3, 0.55, pol) * liscio(0.04, 0.12, angolo(d, LAGO) - LAGO_R) * liscio(0.02, 0.07, distSentiero(d));
        h *= calma;
        var monte = 0;
        for (var i = 0; i < MONTI.length; i++) {
          var k = 1 - angolo(d, MONTI[i][0]) / MONTI[i][2];
          if (k > 0) monte += MONTI[i][1] * Math.pow(k, 1.75) * (0.85 + 0.3 * (rn2(d.x * 9, d.y * 9, d.z * 9) * 0.5 + 0.5));
        }
        h += monte;
        var s = 1 - angolo(d, MARE) / 0.8 + 0.3 * fbm(rn2, d.x * 2.4, d.y * 2.4 + 3.3, d.z * 2.4, 2);
        var mare = s - 0.12;
        var r = 1 + h;
        if (mare > 0 && monte < 0.01) r = 0.978 - 0.025 * satura(mare * 2);
        else if (mare > -0.04) r = Math.max(r, 1.0) + 0.003;
        // pianoro piatto in cima per la casa
        if (d.y > Y0) r = Y0 / d.y;
        // il laghetto: un piano tangente
        var al = angolo(d, LAGO);
        if (al < LAGO_R * 1.6) {
          var rp = 0.993 / Math.max(0.5, d.dot(LAGO));
          r = mescola(rp, r, liscio(LAGO_R * 0.95, LAGO_R * 1.6, al));
        }
        return { r: r, mare: mare, monte: monte, pol: pol };
      }
      var mondo = new Mucchio();
      (function () {
        var geo = new THREE.IcosahedronGeometry(1, qualita < 0.8 ? 10 : 13), p = geo.attributes.position.array;
        var cache = {}, d = new V3(), i, j;
        // quota di ogni vertice (gli stessi punti condivisi da piu' triangoli hanno la stessa quota)
        function chiave(x, y, z) { return Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4); }
        var info = [];
        for (i = 0; i < p.length; i += 3) {
          d.set(p[i], p[i + 1], p[i + 2]).normalize();
          var k = chiave(d.x, d.y, d.z);
          if (!cache[k]) cache[k] = terreno(d);
          var t = cache[k];
          p[i] = d.x * t.r; p[i + 1] = d.y * t.r; p[i + 2] = d.z * t.r;
          info.push(t);
        }
        // normali morbide (media delle facce attorno a ogni punto) per sfaccettature "morbide"
        var somme = {}, A = new V3(), B = new V3(), C = new V3(), N = new V3();
        for (i = 0; i < p.length; i += 9) {
          A.set(p[i], p[i + 1], p[i + 2]); B.set(p[i + 3], p[i + 4], p[i + 5]); C.set(p[i + 6], p[i + 7], p[i + 8]);
          N.crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize();
          for (j = 0; j < 3; j++) {
            var q = j === 0 ? A : j === 1 ? B : C, kk = chiave(q.x, q.y, q.z);
            if (!somme[kk]) somme[kk] = new V3();
            somme[kk].add(N);
          }
        }
        var erbe = [lin(0x67a05a), lin(0x78ab64), lin(0x568c50), lin(0x88b46e)];
        var sabbia = lin(0xe6d3a3), roccia = lin(0x8b8277), rocciaScura = lin(0x6e675f), neve = lin(0xeef2f7);
        var mareFondo = lin(0x1d5f86), mareBasso = lin(0x48b8bc), terra = lin(0x9a7a56), prato = lin(0x7aab5e);
        for (i = 0; i < p.length; i += 9) {
          A.set(p[i], p[i + 1], p[i + 2]); B.set(p[i + 3], p[i + 4], p[i + 5]); C.set(p[i + 6], p[i + 7], p[i + 8]);
          N.crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize();
          var t0 = info[i / 3], t1 = info[i / 3 + 1], t2 = info[i / 3 + 2];
          var cen = A.clone().add(B).add(C).multiplyScalar(1 / 3), cd = cen.clone().normalize();
          var tipo = 0, erba = 1, col;
          var mareMin = Math.min(t0.mare, t1.mare, t2.mare), mareMax = Math.max(t0.mare, t1.mare, t2.mare);
          var monte = (t0.monte + t1.monte + t2.monte) / 3, quota = cen.length() - 1;
          var pend = 1 - N.dot(cd);
          var rr = rnd();
          if (mareMin > 0 && monte < 0.01) {
            erba = 0; col = lin(0x8a8466);          // fondale (sotto l'acqua del mare)
          } else if (monte > 0.012) {
            erba = 0;
            if (quota > 0.15 + rr * 0.025) col = neve;
            else if (quota > 0.04 || pend > 0.25) col = rr > 0.5 ? roccia : rocciaScura;
            else col = erbe[2];
            if (quota <= 0.04 && pend <= 0.25) erba = 1;
            tipo = 0;
          } else if (mareMax > -0.012) {
            col = sabbia; erba = 0;
          } else if (angolo(cd, LAGO) < LAGO_R * 1.45) {
            if (angolo(cd, LAGO) < LAGO_R * 1.05) { col = lin(0x4a6a52); erba = 0; } else { col = lin(0x6c9a58); erba = 1; }
          } else if (cd.y > 0.93) {
            col = prato;
          } else {
            // prato: un colore che cambia piano (macchie larghe), non un mosaico
            var n = satura(fbm(rn, cd.x * 2.6, cd.y * 2.6 + 1.7, cd.z * 2.6, 2) * 1.6 + 0.5);
            var ca = erbe[2], cb = erbe[0], cc2 = erbe[3], kk = n < 0.5 ? n * 2 : (n - 0.5) * 2;
            col = n < 0.5 ? [mescola(ca[0], cb[0], kk), mescola(ca[1], cb[1], kk), mescola(ca[2], cb[2], kk)]
                          : [mescola(cb[0], cc2[0], kk), mescola(cb[1], cc2[1], kk), mescola(cb[2], cc2[2], kk)];
            if (pend > 0.24) col = terra;
          }
          var kv = 1 + (rnd() - 0.5) * 0.055;
          col = [col[0] * kv, col[1] * kv, col[2] * kv];
          for (j = 0; j < 3; j++) {
            var q = j === 0 ? A : j === 1 ? B : C, sn = somme[chiave(q.x, q.y, q.z)].clone().normalize();
            // normale "morbida": a meta' fra quella della faccia e quella media
            var nn = N.clone().multiplyScalar(0.55).addScaledVector(sn, 0.45).normalize();
            if (tipo === 7) nn.copy(N);
            mondo.v(q, nn, col, tipo, erba, 1, 0, null);
          }
        }
        geo.dispose();
      })();

      // ---------------------------------------------------------- il mare
      // una superficie d'acqua liscia appena sotto il livello del prato: dove il terreno scende sotto si vede l'acqua,
      // e la riva nasce morbida dall'incrocio fra le due superfici (niente scalini)
      (function () {
        var geo = new THREE.IcosahedronGeometry(1, qualita < 0.8 ? 8 : 10), p = geo.attributes.position.array;
        var A = new V3(), B = new V3(), C = new V3(), cen = new V3(), cache = {};
        var basso = lin(0x46c2c0), fondo = lin(0x195884);
        function info(q) { var k = Math.round(q.x * 1e4) + ',' + Math.round(q.y * 1e4) + ',' + Math.round(q.z * 1e4); return cache[k] || (cache[k] = terreno(q)); }
        for (var i = 0; i < p.length; i += 9) {
          A.set(p[i], p[i + 1], p[i + 2]); B.set(p[i + 3], p[i + 4], p[i + 5]); C.set(p[i + 6], p[i + 7], p[i + 8]);
          cen.copy(A).add(B).add(C).normalize();
          if (cen.y > 0.2 || terreno(cen).mare < -0.16) continue;
          [A, B, C].forEach(function (q) {
            var k = satura(info(q).mare * 2.6 + 0.15);
            mondo.v(q.clone().multiplyScalar(0.997), q, [mescola(basso[0], fondo[0], k), mescola(basso[1], fondo[1], k), mescola(basso[2], fondo[2], k)], 7, 0, 1, 0, null);
          });
        }
        geo.dispose();
      })();

      // ---------------------------------------------------------- la casa (in cima, al polo)
      // la casa e' disegnata in misure "piccole" e poi ingrandita di SC attorno alla sua base
      var CASA = new THREE.Matrix4().makeTranslation(0, Y0, 0).multiply(new THREE.Matrix4().makeScale(SC, SC, SC)).multiply(new THREE.Matrix4().makeTranslation(0, -Y0, 0));
      function inCasa(v) { return v.applyMatrix4(CASA); }
      function scatola(x0, x1, y0, y1, z0, z1, col, tipo, opz) {
        var m = new THREE.Matrix4().makeScale(x1 - x0, y1 - y0, z1 - z0);
        m.setPosition(new V3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
        m.premultiply(CASA);
        mondo.aggiungi(new THREE.BoxGeometry(1, 1, 1), m, col, tipo, opz);
      }
      var F = Y0 + 0.012;                       // pavimento
      var MURO = lin(0xefe9df), LEGNO = lin(0xa46f45), LEGNO_SCURO = lin(0x6f4a30), TETTO = lin(0x33363c);
      var TELAIO = lin(0x2a2c31), PIETRA = lin(0x9b968d), VETRO = lin(0x18202a), ACCIAIO = lin(0x8c9096);
      // basamento in pietra (copre il terreno che scende ai bordi)
      scatola(-0.215, 0.215, Y0 - 0.07, F, -0.155, 0.155, PIETRA, 1, { varia: 0.04 });
      // volume A (piano terra, intonaco chiaro)
      scatola(-0.2, 0.2, F, F + 0.135, -0.14, 0.14, MURO, 1);
      scatola(-0.212, 0.212, F + 0.135, F + 0.149, -0.152, 0.152, TETTO, 2);
      // volume B (piano di sopra, rivestito di legno), sporge a sinistra
      var FB = F + 0.149;
      scatola(-0.228, 0.035, FB, FB + 0.115, -0.15, 0.1, LEGNO, 1, { varia: 0.05 });
      scatola(-0.24, 0.047, FB + 0.115, FB + 0.129, -0.162, 0.112, TETTO, 2);
      // finestre: telaio scuro + vetro (il numero dice l'ordine in cui si accendono)
      var FINESTRE = [];
      function finestra(idx, asse, segno, piano, a0, a1, y0, y1) {
        // asse 'z': parete con normale +-z (a0..a1 sono x); asse 'x': parete con normale +-x (a0..a1 sono z)
        var t = 0.004, f = 0.007;
        if (asse === 'z') {
          scatola(a0 - f, a1 + f, y0 - f, y1 + f, piano + segno * 0.0005 - t, piano + segno * 0.0005 + t, TELAIO, 2);
          scatola(a0, a1, y0, y1, piano + segno * 0.004 - 0.002, piano + segno * 0.004 + 0.002, VETRO, 3, { y: idx, uv: function (P) { return new V3((P.x / SC - a0) / (a1 - a0), ((P.y - Y0) / SC + Y0 - y0) / (y1 - y0), 0); } });
          FINESTRE.push({ i: idx, c: inCasa(new V3((a0 + a1) / 2, (y0 + y1) / 2, piano + segno * 0.006)), n: new V3(0, 0, segno), u: new V3(1, 0, 0), m: [(a1 - a0) / 2 * SC, (y1 - y0) / 2 * SC] });
        } else {
          scatola(piano + segno * 0.0005 - t, piano + segno * 0.0005 + t, y0 - f, y1 + f, a0 - f, a1 + f, TELAIO, 2);
          scatola(piano + segno * 0.004 - 0.002, piano + segno * 0.004 + 0.002, y0, y1, a0, a1, VETRO, 3, { y: idx, uv: function (P) { return new V3((P.z / SC - a0) / (a1 - a0), ((P.y - Y0) / SC + Y0 - y0) / (y1 - y0), 0); } });
          FINESTRE.push({ i: idx, c: inCasa(new V3(piano + segno * 0.006, (y0 + y1) / 2, (a0 + a1) / 2)), n: new V3(segno, 0, 0), u: new V3(0, 0, 1), m: [(a1 - a0) / 2 * SC, (y1 - y0) / 2 * SC] });
        }
      }
      finestra(0, 'z', 1, 0.14, 0.0, 0.172, F + 0.02, F + 0.118);       // grande vetrata del soggiorno
      finestra(1, 'x', 1, 0.2, -0.095, 0.095, F + 0.03, F + 0.115);      // fianco destro
      finestra(2, 'z', 1, 0.1, -0.205, 0.005, FB + 0.03, FB + 0.088);    // finestra a nastro di sopra
      finestra(3, 'z', -1, -0.14, -0.1, 0.13, F + 0.035, F + 0.115);     // retro
      finestra(4, 'x', 1, 0.035, -0.125, 0.07, FB + 0.012, FB + 0.1);    // porta finestra sul terrazzo
      finestra(5, 'x', -1, -0.2, -0.07, 0.05, F + 0.04, F + 0.11);       // fianco sinistro
      finestra(6, 'x', -1, -0.228, -0.11, 0.04, FB + 0.03, FB + 0.09);   // sinistra di sopra
      finestra(7, 'z', -1, -0.15, -0.17, -0.03, FB + 0.03, FB + 0.09);   // retro di sopra
      // porta d'ingresso in legno
      scatola(-0.152, -0.093, F, F + 0.106, 0.138, 0.147, LEGNO_SCURO, 1);
      scatola(-0.103, -0.099, F + 0.045, F + 0.06, 0.147, 0.151, ACCIAIO, 2);
      // pensilina sopra la porta
      scatola(-0.165, -0.08, F + 0.112, F + 0.118, 0.14, 0.175, TETTO, 2);
      // terrazza di legno davanti alla vetrata
      scatola(-0.06, 0.2, Y0 - 0.045, F - 0.002, 0.14, 0.215, LEGNO, 1, { varia: 0.06 });
      // camino d'acciaio con cappello
      (function () {
        var m = new THREE.Matrix4(); m.setPosition(new V3(-0.175, FB + 0.129 + 0.04, -0.1)); m.premultiply(CASA);
        mondo.aggiungi(new THREE.CylinderGeometry(0.011, 0.012, 0.08, 8), m, ACCIAIO, 2);
        m = new THREE.Matrix4(); m.setPosition(new V3(-0.175, FB + 0.129 + 0.084, -0.1)); m.premultiply(CASA);
        mondo.aggiungi(new THREE.CylinderGeometry(0.017, 0.017, 0.008, 8), m, TETTO, 2);
      })();
      var CAMINO = inCasa(new V3(-0.175, FB + 0.129 + 0.09, -0.1));
      // pannelli solari sul tetto di sopra
      (function () {
        for (var i = 0; i < 2; i++) {
          var m = new THREE.Matrix4().makeRotationX(-0.32);
          m.premultiply(new THREE.Matrix4().makeTranslation(-0.1 + i * 0.105, FB + 0.142, -0.045));
          m.multiply(new THREE.Matrix4().makeScale(0.095, 0.006, 0.09));
          m.premultiply(CASA);
          mondo.aggiungi(new THREE.BoxGeometry(1, 1, 1), m, lin(0x1c2b4a), 10);
        }
      })();

      // ---------------------------------------------------------- oggetti sul terreno
      // punto sulla superficie nella direzione d (un po' affondato)
      function suolo(d, giu) { var t = terreno(d); return d.clone().multiplyScalar(t.r - (giu || 0)); }
      var ALBERI = [];
      // abete: tronco e tre coni
      function abete(pol, az, alt, fase) {
        var d = dirDa(pol, az), base = suolo(d, 0.012), up = d.clone();
        var tronco = lin(0x6b4a33), verdi = [lin(0x3b7d55), lin(0x468a5e), lin(0x33704d)];
        mondo.aggiungi(new THREE.CylinderGeometry(alt * 0.045, alt * 0.06, alt * 0.3, 6), piazza(base.clone().addScaledVector(up, alt * 0.15), up, fase, null), tronco, 1);
        for (var i = 0; i < 3; i++) {
          var r = alt * (0.3 - i * 0.07), hh = alt * (0.42 - i * 0.06), y = alt * (0.22 + i * 0.22) + hh / 2;
          var c = base.clone().addScaledVector(up, y);
          mondo.aggiungi(new THREE.ConeGeometry(r, hh, 7), piazza(c, up, fase + i * 0.7, null), verdi[i], 5, {
            varia: 0.12, w: fase, y: function (P) { return Math.max(0, P.clone().sub(base).dot(up)) / alt * 0.9; } });
        }
        ALBERI.push({ base: base, up: up, r: alt * 0.3 });
      }
      // cipresso: un fuso alto e stretto
      function cipresso(pol, az, alt, fase) {
        var d = dirDa(pol, az), base = suolo(d, 0.012), up = d.clone();
        mondo.aggiungi(new THREE.CylinderGeometry(alt * 0.03, alt * 0.04, alt * 0.2, 5), piazza(base.clone().addScaledVector(up, alt * 0.1), up, 0, null), lin(0x5e4230), 1);
        var g = new THREE.CylinderGeometry(alt * 0.001, alt * 0.13, alt * 0.75, 7, 3);
        // pancia: si allarga a un terzo dell'altezza
        var pp = g.attributes.position.array;
        for (var i = 0; i < pp.length; i += 3) {
          var yy = pp[i + 1] / (alt * 0.75) + 0.5, k = 0.55 + 0.9 * Math.sin(Math.min(1, yy * 1.05) * PI) * (1 - yy * 0.4);
          pp[i] *= k; pp[i + 2] *= k;
        }
        mondo.aggiungi(g, piazza(base.clone().addScaledVector(up, alt * 0.58), up, fase, null), lin(0x356b45), 5, {
          varia: 0.14, w: fase, y: function (P) { return Math.max(0, P.clone().sub(base).dot(up)) / alt * 0.7; } });
        ALBERI.push({ base: base, up: up, r: alt * 0.12 });
      }
      // albero a chioma tonda (latifoglia): tronco, rami e chiome che cambiano con le stagioni
      function tondo(pol, az, alt, fase) {
        var d = dirDa(pol, az), base = suolo(d, 0.012), up = d.clone();
        var tronco = lin(0x7a5a40);
        var ref = Math.abs(up.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
        var t1 = new V3().crossVectors(ref, up).normalize(), t2 = new V3().crossVectors(t1, up).normalize();
        mondo.aggiungi(new THREE.CylinderGeometry(alt * 0.035, alt * 0.055, alt * 0.55, 6), piazza(base.clone().addScaledVector(up, alt * 0.275), up, fase, null), tronco, 1);
        var chiome = [[0, 0.66, 0, 0.27], [0.17, 0.52, 0.06, 0.18], [-0.15, 0.55, -0.08, 0.19], [0.02, 0.82, 0.05, 0.17]];
        for (var i = 0; i < chiome.length; i++) {
          var ch = chiome[i];
          var c = base.clone().addScaledVector(up, alt * ch[1]).addScaledVector(t1, alt * ch[0]).addScaledVector(t2, alt * ch[2]);
          // ramo dal tronco verso la chioma
          if (i > 0) {
            var da = base.clone().addScaledVector(up, alt * (0.35 + i * 0.05)), dir = c.clone().sub(da), len = dir.length();
            mondo.aggiungi(new THREE.CylinderGeometry(alt * 0.012, alt * 0.022, len, 5), piazza(da.clone().addScaledVector(dir, 0.5), dir, 0, null), tronco, 1);
          }
          var g = new THREE.IcosahedronGeometry(alt * ch[3], 1);
          mondo.aggiungi(g, piazza(c, up, fase + i, null), [1, 1, 1], 4, {
            colore: function () { return [rnd(), rnd(), 1]; }, w: fase, centro: c,
            y: function (P) { return Math.max(0, P.clone().sub(base).dot(up)) / alt * 0.8; } });
        }
        ALBERI.push({ base: base, up: up, r: alt * 0.3 });
      }
      // cespuglio: una palla bassa sempreverde
      function cespuglio(pol, az, dim, col) {
        var d = dirDa(pol, az), base = suolo(d, 0.006);
        mondo.aggiungi(new THREE.IcosahedronGeometry(dim, 0), piazza(base.clone().addScaledVector(d, dim * 0.5), d, rnd() * 6, new V3(1, 0.75, 1)), col || lin(0x3d7a4a), 5, {
          varia: 0.15, w: rnd(), y: function (P) { return 0.15; } });
      }
      // sasso
      function sasso(d, dim, col) {
        var base = suolo(d, dim * 0.35);
        mondo.aggiungi(new THREE.DodecahedronGeometry(dim, 0), piazza(base, d, rnd() * 6, new V3(1, 0.6 + rnd() * 0.3, 0.85 + rnd() * 0.3)), col || lin(0x8f8a84), 6, { varia: 0.18 });
      }
      // alberi vicino alla casa
      abete(0.42, 2.25, 0.42, 0.1);
      tondo(0.46, -1.45, 0.38, 0.6);
      cipresso(0.41, -2.55, 0.46, 0.3);
      cipresso(0.48, -2.2, 0.36, 0.8);
      tondo(0.64, 1.3, 0.31, 0.45);
      abete(0.6, 2.85, 0.34, 0.2);
      // alberi sparsi per il pianeta
      var sparsi = [[0.85, -0.55, 'a'], [0.95, 1.7, 't'], [1.05, -1.25, 'c'], [0.9, 2.05, 'a'], [1.15, 0.95, 't'], [1.2, -2.0, 'a'],
        [1.35, 1.45, 'a'], [1.0, -2.85, 't'], [1.3, -0.95, 'c'], [1.45, 2.15, 'a'], [1.25, 3.7, 'a'], [0.8, 3.6, 't'], [1.55, -1.6, 'a'], [0.75, -2.9, 'c']];
      sparsi.forEach(function (s, i) {
        var d = dirDa(s[0], s[1]), t = terreno(d);
        if (t.mare > -0.06 || t.monte > 0.05) return;
        var alt = 0.2 + rnd() * 0.1;
        if (s[2] === 'a') abete(s[0], s[1], alt, i * 0.37); else if (s[2] === 't') tondo(s[0], s[1], alt * 0.95, i * 0.37); else cipresso(s[0], s[1], alt * 1.1, i * 0.37);
      });
      // abeti piccoli sulle pendici dei monti
      [[1.5, 2.25], [1.62, 2.72], [1.45, 3.05], [1.7, 3.2]].forEach(function (s, i) { abete(s[0], s[1], 0.15 + rnd() * 0.05, i * 0.5); });
      // cespugli accanto alla casa
      cespuglio(0.37, 0.25, 0.038); cespuglio(0.36, -0.3, 0.032); cespuglio(0.38, 1.75, 0.036, lin(0x4a8650)); cespuglio(0.38, -1.15, 0.034);
      cespuglio(0.4, 3.0, 0.036); cespuglio(0.55, 0.2, 0.03, lin(0x4a8650)); cespuglio(0.42, 2.6, 0.03);
      // il laghetto: specchio d'acqua, sassi tutto attorno, ninfee
      (function () {
        var c = LAGO.clone().multiplyScalar(0.993 / 1.0), n = LAGO.clone();
        var m = piazza(c.clone().addScaledVector(n, 0.004), n, 0.3, new V3(1, 1, 1));
        var g = new THREE.CircleGeometry(LAGO_R * 1.02, 14);
        g.rotateX(-PI / 2);
        mondo.aggiungi(g, m, lin(0x2a6e7a), 7, { y: 1 });
        for (var i = 0; i < 13; i++) {
          var a = i / 13 * PI * 2 + rnd() * 0.3, ref = Math.abs(n.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
          var t1 = new V3().crossVectors(ref, n).normalize(), t2 = new V3().crossVectors(t1, n).normalize();
          var dd = n.clone().addScaledVector(t1, Math.cos(a) * LAGO_R * 1.06).addScaledVector(t2, Math.sin(a) * LAGO_R * 1.06).normalize();
          sasso(dd, 0.014 + rnd() * 0.01, lin(rnd() > 0.5 ? 0x9a948c : 0x7f7a74));
        }
        // canne
        for (i = 0; i < 6; i++) {
          var aa = 2.2 + i * 0.12, ref2 = Math.abs(n.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
          var u1 = new V3().crossVectors(ref2, n).normalize(), u2 = new V3().crossVectors(u1, n).normalize();
          var dc = n.clone().addScaledVector(u1, Math.cos(aa) * LAGO_R * 0.9).addScaledVector(u2, Math.sin(aa) * LAGO_R * 0.9).normalize();
          var hh = 0.045 + rnd() * 0.03, bb = dc.clone().multiplyScalar(0.993);
          mondo.aggiungi(new THREE.ConeGeometry(0.004, hh, 4), piazza(bb.clone().addScaledVector(dc, hh / 2), dc, 0, null), lin(0x6f8f3e), 5, { w: rnd(), y: function () { return 0.5; } });
        }
      })();
      // pietre del sentiero
      (function () {
        var prec = null;
        for (var i = 1; i < SENTIERO.length - 1; i++) {
          var d = SENTIERO[i];
          if (prec && angolo(d, prec) < 0.052) continue;
          var t = terreno(d);
          if (t.mare > -0.03) continue;
          var p = d.clone().multiplyScalar(t.r + 0.0015);
          var g = new THREE.CylinderGeometry(0.019, 0.021, 0.008, 6);
          mondo.aggiungi(g, piazza(p, d, rnd() * 3, new V3(1 + rnd() * 0.3, 1, 0.8 + rnd() * 0.3)), lin(0xb4a68f), 1, { varia: 0.14 });
          prec = d;
        }
      })();
      // lampione da giardino accanto al sentiero
      var LAMPADA;
      (function () {
        var d = dirDa(0.36, -0.42), base = suolo(d, 0.005);
        mondo.aggiungi(new THREE.CylinderGeometry(0.004, 0.005, 0.12, 6), piazza(base.clone().addScaledVector(d, 0.06), d, 0, null), lin(0x2c2e33), 2);
        var testa = base.clone().addScaledVector(d, 0.128);
        mondo.aggiungi(new THREE.BoxGeometry(0.018, 0.02, 0.018), piazza(testa, d, 0.4, null), lin(0xffe0a0), 8);
        mondo.aggiungi(new THREE.ConeGeometry(0.016, 0.012, 4), piazza(testa.clone().addScaledVector(d, 0.016), d, 0.4 + PI / 4, null), lin(0x2c2e33), 2);
        LAMPADA = testa;
      })();
      // panchina vicino al laghetto
      (function () {
        var d = dirDa(0.43, 0.3), base = suolo(d, 0.0), m0 = piazza(base, d, 1.15, null);
        function pezzo(x0, x1, y0, y1, z0, z1, col) {
          var m = new THREE.Matrix4().makeScale(x1 - x0, y1 - y0, z1 - z0);
          m.setPosition(new V3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
          m.premultiply(m0);
          mondo.aggiungi(new THREE.BoxGeometry(1, 1, 1), m, col, 1);
        }
        var L = lin(0xa0703f), Fe = lin(0x2c2e33);
        pezzo(-0.035, 0.035, 0.018, 0.024, -0.011, 0.011, L);
        pezzo(-0.035, 0.035, 0.026, 0.044, -0.014, -0.009, L);
        pezzo(-0.03, -0.026, -0.01, 0.018, -0.01, 0.01, Fe);
        pezzo(0.026, 0.03, -0.01, 0.018, -0.01, 0.01, Fe);
      })();
      // sassi sparsi e scogli sul mare
      for (var si = 0; si < 26; si++) {
        var ds = dirDa(0.5 + rnd() * 1.6, rnd() * PI * 2), ts = terreno(ds);
        if (ts.pol < 0.45 || angolo(ds, LAGO) < 0.25 || distSentiero(ds) < 0.06) continue;
        sasso(ds, ts.mare > 0 ? 0.03 + rnd() * 0.02 : 0.015 + rnd() * 0.02, ts.monte > 0.02 ? lin(0x7c756c) : null);
      }
      // il faro sulla costa: di notte la lanterna si accende e due fasci di luce girano sul mare
      var FARO = null;
      (function () {
        var meglio = null, bd = 9, pol, az;
        for (pol = 1.15; pol <= 1.75; pol += 0.025) for (az = -0.4; az <= 1.4; az += 0.025) {
          var dd = dirDa(pol, az), tt = terreno(dd);
          if (tt.monte > 0.005 || tt.mare > -0.015 || tt.mare < -0.06) continue;
          var sc = Math.abs(pol - 1.42) + Math.abs(az - 0.45) * 0.5;
          if (sc < bd) { bd = sc; meglio = dd; }
        }
        if (!meglio) return;
        var up = meglio.clone(), base = suolo(meglio, 0.006);
        var ref = Math.abs(up.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
        var t1 = new V3().crossVectors(ref, up).normalize(), t2 = new V3().crossVectors(t1, up).normalize();
        for (var i = 0; i < 5; i++) {
          var a = i * 1.3 + 0.4;
          sasso(up.clone().addScaledVector(t1, Math.cos(a) * 0.036).addScaledVector(t2, Math.sin(a) * 0.036).normalize(), 0.017 + rnd() * 0.01, lin(0x7e7a74));
        }
        var bianco = lin(0xf2efe8), rosso = lin(0xc4453a), scuro = lin(0x2c2e33);
        function pezzo(geo, h, col, tipo) { mondo.aggiungi(geo, piazza(base.clone().addScaledVector(up, h), up, 0, null), col, tipo); }
        pezzo(new THREE.CylinderGeometry(0.017, 0.025, 0.13, 10), 0.065, bianco, 1);
        pezzo(new THREE.CylinderGeometry(0.0222, 0.0236, 0.022, 10), 0.04, rosso, 1);
        pezzo(new THREE.CylinderGeometry(0.0194, 0.0208, 0.022, 10), 0.09, rosso, 1);
        pezzo(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 10), 0.132, scuro, 2);
        pezzo(new THREE.CylinderGeometry(0.0135, 0.0135, 0.024, 10), 0.147, lin(0xffe2a0), 8);
        pezzo(new THREE.ConeGeometry(0.02, 0.022, 10), 0.17, rosso, 1);
        FARO = { centro: base.clone().addScaledVector(up, 0.147), su: up, x: t1, z: t2 };
      })();
      // fiori nel prato (spuntano in primavera)
      (function () {
        var colori = [lin(0xffffff), lin(0xffd34a), lin(0xf58fb0), lin(0xb99af0), lin(0xff7a5a)];
        var macchie = [[0.42, 0.35], [0.45, -0.9], [0.55, 1.6], [0.62, -0.25], [0.5, 2.6], [0.7, 0.6], [0.48, -2.0]];
        macchie.forEach(function (mc, k) {
          for (var i = 0; i < 9; i++) {
            var d = dirDa(mc[0] + (rnd() - 0.5) * 0.1, mc[1] + (rnd() - 0.5) * 0.2);
            if (d.y > 0.96 || angolo(d, LAGO) < LAGO_R * 1.5 || distSentiero(d) < 0.03) continue;
            var p = suolo(d, -0.006);
            mondo.aggiungi(new THREE.OctahedronGeometry(0.0075, 0), piazza(p, d, rnd() * 3, null), colori[(k + i) % colori.length], 9, { centro: p.clone().addScaledVector(d, -0.008) });
          }
        });
      })();
      // occlusione di contatto: il terreno si scurisce sotto la casa e ai piedi degli alberi
      (function () {
        var d = mondo.d, p = mondo.p, P = new V3();
        for (var i = 0; i < p.length / 3; i++) {
          if (d[i * 4] !== 0) continue;
          P.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
          var ao = 1;
          // casa: distanza dal rettangolo del basamento
          var dx = Math.max(Math.abs(P.x) - 0.215 * SC, 0), dz = Math.max(Math.abs(P.z) - 0.155 * SC, 0);
          if (P.y > 0.85) ao *= 0.55 + 0.45 * liscio(0, 0.09, Math.sqrt(dx * dx + dz * dz));
          for (var k = 0; k < ALBERI.length; k++) {
            var a = ALBERI[k], dd = P.distanceTo(a.base);
            if (dd < a.r * 1.4) ao *= 0.6 + 0.4 * liscio(0, a.r * 1.4, dd);
          }
          d[i * 4 + 2] = ao;
        }
      })();
      var geoMondo = mondo.geometria();

      // ============================================================== GLSL in comune
      var COMUNE = [
        'vec3 finale(vec3 c) {',
        '  c = max(c, vec3(0.0));',
        '  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);',
        '  return pow(clamp(c, 0.0, 1.0), vec3(0.4545));',
        '}',
        'vec4 impacca(float v) {',
        '  vec4 r = fract(v * vec4(1.0, 255.0, 65025.0, 16581375.0));',
        '  return r - r.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);',
        '}',
        'float spacca(vec4 c) { return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }'
      ].join('\n');
      // movimento dei vertici del mondo (vento sulle chiome, stagioni): uguale nella scena e nell'ombra
      var MUOVI = [
        'attribute vec3 colore;',
        'attribute vec4 dati;',
        'attribute vec3 centro;',
        'uniform vec4 vento;',       // x, y fasi (0..1), z forza
        'uniform float foglie;',     // 0 alberi spogli .. 1 chioma piena
        'uniform float fiori;',      // 0..1 fiori nel prato
        'vec3 muovi(vec3 p) {',
        '  float tipo = dati.x;',
        '  if (tipo > 3.5 && tipo < 5.5) {',
        '    if (tipo < 4.5) p = centro + (p - centro) * foglie;',
        '    float f = dati.w * 6.2832;',
        '    vec3 o = vec3(sin(vento.x * 6.2832 + f), 0.0, cos(vento.y * 6.2832 + f * 1.7)) * dati.y * vento.z;',
        '    vec3 r = normalize(p);',
        '    p += o - r * dot(o, r);',
        '  } else if (tipo > 8.5 && tipo < 9.5) {',
        '    p = centro + (p - centro) * fiori;',
        '  }',
        '  return p;',
        '}'
      ].join('\n');

      // ============================================================== materiale del mondo
      function v3(v) { return 'vec3(' + v.x.toFixed(4) + ', ' + v.y.toFixed(4) + ', ' + v.z.toFixed(4) + ')'; }
      // le pozze di luce delle finestre del piano terra (dati fissi scritti nello shader)
      function pozzaGLSL(f, peso) {
        return '  caldo += ' + peso + ' * pozza(vLoc, Nl, ' + v3(f.c) + ', ' + v3(f.n) + ', ' + v3(f.u) + ', vec2(' + f.m[0].toFixed(4) + ', ' + f.m[1].toFixed(4) + '));';
      }
      var fi = {}; FINESTRE.forEach(function (f) { fi[f.i] = f; });
      var uMondo = {
        dirLuce: { value: new V3(0, 1, 0) }, colLuce: { value: new V3() }, colCielo: { value: new V3() }, colSuolo: { value: new V3() },
        colBordo: { value: new V3() }, colOri: { value: new V3() }, colZen: { value: new V3() },
        mappaOmbra: { value: null }, dimOmbra: { value: 1024 }, forzaOmbra: { value: 1 }, matOmbra: { value: new THREE.Matrix4() },
        rumore: { value: texRumore }, fin0: { value: new THREE.Vector4() }, fin1: { value: new THREE.Vector4() },
        colFinestra: { value: new V3() }, lampione: { value: 0 }, stato: { value: new THREE.Vector4() }, colNebbia: { value: new V3() },
        colFoglia: { value: new V3() }, colFiore: { value: new V3() }, fioritura: { value: 0 }, tintaErba: { value: new V3(1, 1, 1) },
        fasiAcqua: { value: new THREE.Vector4() }, vento: { value: new THREE.Vector4() }, foglie: { value: 1 }, fiori: { value: 1 },
        accesoTot: { value: 0 }, esposizione: { value: 1 }, dirVerso: { value: new V3(1, 0, 0) }, colVerso: { value: new V3() },
        notteK: { value: 0 }, grigioK: { value: 0 }
      };
      var matMondo = tieni(new THREE.ShaderMaterial({
        uniforms: uMondo,
        vertexShader: [
          MUOVI,
          'uniform mat4 matOmbra;',
          'varying vec3 vPos; varying vec3 vLoc; varying vec3 vNor; varying vec3 vNorL; varying vec3 vCol; varying vec4 vDat; varying vec3 vOmb; varying vec2 vFin;',
          'void main() {',
          '  vec3 p = muovi(position);',
          '  vFin = centro.xy;',
          '  vec4 pm = modelMatrix * vec4(p, 1.0);',
          '  vec3 nm = normalize(mat3(modelMatrix) * normal);',
          '  vPos = pm.xyz; vLoc = p; vNor = nm; vNorL = normal; vCol = colore; vDat = dati;',
          '  vec4 so = matOmbra * vec4(pm.xyz + nm * 0.006, 1.0);',
          '  vOmb = so.xyz * 0.5 + 0.5;',
          '  gl_Position = projectionMatrix * viewMatrix * pm;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          COMUNE,
          'uniform vec3 dirLuce; uniform vec3 colLuce; uniform vec3 colCielo; uniform vec3 colSuolo; uniform vec3 colBordo;',
          'uniform vec3 colOri; uniform vec3 colZen;',
          'uniform sampler2D mappaOmbra; uniform float dimOmbra; uniform float forzaOmbra;',
          'uniform sampler2D rumore;',
          'uniform vec4 fin0; uniform vec4 fin1; uniform vec3 colFinestra; uniform float lampione; uniform float accesoTot;',
          'uniform vec4 stato;',            // x neve, y bagnato, z nebbia, w lampo
          'uniform vec3 colNebbia;',
          'uniform vec3 colFoglia; uniform vec3 colFiore; uniform float fioritura; uniform vec3 tintaErba;',
          'uniform vec4 fasiAcqua;',
          'uniform float esposizione;',
          'uniform vec3 dirVerso; uniform vec3 colVerso; uniform float notteK; uniform float grigioK;',
          'varying vec3 vPos; varying vec3 vLoc; varying vec3 vNor; varying vec3 vNorL; varying vec3 vCol; varying vec4 vDat; varying vec3 vOmb; varying vec2 vFin;',
          'float provaOmbra(vec2 uv, float z) { return step(z, spacca(texture2D(mappaOmbra, uv))); }',
          'float ombra() {',
          '  vec3 c = vOmb;',
          '  if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;',
          '  float z = c.z - 0.0015;',
          '  vec2 t = c.xy * dimOmbra - 0.5;',
          '  vec2 f = fract(t);',
          '  vec2 b = (floor(t) + 0.5) / dimOmbra;',
          '  float o = 1.0 / dimOmbra;',
          '  float a = provaOmbra(b, z), bb = provaOmbra(b + vec2(o, 0.0), z);',
          '  float cc = provaOmbra(b + vec2(0.0, o), z), d = provaOmbra(b + vec2(o, o), z);',
          '  return mix(mix(a, bb, f.x), mix(cc, d, f.x), f.y);',
          '}',
          // luce che esce da una finestra e cade su una superficie: la sagoma del vetro proiettata da una lampada nella stanza
          'float pozza(vec3 p, vec3 N, vec3 c, vec3 n, vec3 u, vec2 m) {',
          '  vec3 S = c - n * 0.07;',
          '  vec3 v = p - S;',
          '  float dn = dot(v, n);',
          '  if (dn < 0.075) return 0.0;',
          '  vec3 q = v * (0.07 / dn) - n * 0.07;',
          '  vec3 w = cross(n, u);',
          '  vec2 l = abs(vec2(dot(q, u), dot(q, w)));',
          '  vec2 e = 1.0 - smoothstep(m - 0.008, m + 0.008, l);',
          '  float d2 = dot(v, v);',
          '  float k = max(dot(N, -v) * inversesqrt(d2), 0.0);',
          '  return e.x * e.y * k * 0.045 / (d2 + 0.004);',
          '}',
          'float accesa(float i) {',
          '  return i < 0.5 ? fin0.x : i < 1.5 ? fin0.y : i < 2.5 ? fin0.z : i < 3.5 ? fin0.w : i < 4.5 ? fin1.x : i < 5.5 ? fin1.y : i < 6.5 ? fin1.z : i < 7.5 ? fin1.w : 0.0;',
          '}',
          'void main() {',
          '  float tipo = vDat.x;',
          '  vec3 N = normalize(vNor);',
          '  vec3 Nl = normalize(vNorL);',
          '  vec3 V = normalize(cameraPosition - vPos);',
          '  vec3 su = normalize(vPos);',
          '  vec3 suL = normalize(vLoc);',
          '  vec3 alb = vCol;',
          '  float ao = vDat.z;',
          '  bool acqua = tipo > 6.5 && tipo < 7.5;',
          '  bool vetro = tipo > 2.5 && tipo < 3.5;',
          // colori che seguono le stagioni
          '  if (tipo < 0.5 && vDat.y > 0.5) alb *= tintaErba;',
          '  if (tipo > 3.5 && tipo < 4.5) {',
          '    alb = colFoglia * (0.78 + 0.44 * vCol.x);',
          '    if (vCol.y > 1.0 - fioritura) alb = colFiore * (0.85 + 0.3 * vCol.x);',
          '  }',
          '  float sopra = dot(N, su);',
          // neve: una calotta che scende dalla cima del pianeta, sulle superfici rivolte verso l'alto
          '  float nv = 0.0;',
          '  if (stato.x > 0.001 && !acqua && !vetro && tipo < 7.5) {',
          '    float rn = texture2D(rumore, vLoc.xz * 1.1).b * 0.5 + texture2D(rumore, vLoc.xy * 1.1 + 0.3).a * 0.5;',
          '    float lim = mix(1.05, 0.3, stato.x);',
          '    float cap = smoothstep(lim - 0.06, lim + 0.06, suL.y + (rn - 0.5) * 0.7);',
          '    nv = cap * smoothstep(0.2, 0.6, sopra + (rn - 0.5) * 0.4);',
          '    alb = mix(alb, vec3(0.74, 0.78, 0.86), nv);',
          '  }',
          '  float bag = (acqua || vetro) ? 0.0 : stato.y * (1.0 - nv);',
          '  alb *= 1.0 - 0.32 * bag;',
          '  vec3 albW = alb;',
          '  float lumA = dot(alb, vec3(0.3, 0.55, 0.15));',
          '  alb = mix(alb, lumA * vec3(0.56, 0.75, 1.08), notteK);',
          '  alb = mix(alb, vec3(lumA * 1.05), grigioK);',
          // luce del sole (o della luna) con ombre, cielo e rimbalzo dal basso
          '  float sh = mix(1.0, ombra(), forzaOmbra);',
          '  float ndl = dot(N, dirLuce);',
          '  float dif = clamp((ndl + 0.18) / 1.18, 0.0, 1.0) * sh;',
          '  dif *= smoothstep(-0.28, 0.06, dot(su, dirLuce));',
          '  vec3 amb = mix(colSuolo, colCielo, sopra * 0.5 + 0.5) * ao;',
          '  vec3 luce = colLuce * dif + amb + colVerso * max(dot(N, dirVerso), 0.0) * ao;',
          '  if (tipo > 3.5 && tipo < 5.5) {',
          '    float tr = pow(max(dot(-V, dirLuce), 0.0), 3.0) * 0.55;',
          '    luce += colLuce * tr * sh * vec3(0.85, 1.0, 0.55);',
          '  }',
          // luce calda della casa: le pozze delle finestre, il lampione, un bagliore generale
          '  vec3 caldo = vec3(0.0);',
          pozzaGLSL(fi[0], 'fin0.x'),
          pozzaGLSL(fi[1], 'fin0.y'),
          pozzaGLSL(fi[3], 'fin0.w'),
          pozzaGLSL(fi[5], 'fin1.y'),
          '  caldo *= colFinestra;',
          '  vec3 lv = ' + v3(LAMPADA) + ' - vLoc; float ld = dot(lv, lv);',
          '  caldo += vec3(1.0, 0.62, 0.28) * lampione * max(dot(Nl, lv) * inversesqrt(ld) * 0.7 + 0.3, 0.0) * 0.0035 / (ld + 0.0015);',
          '  float dc = length(vLoc - vec3(0.0, 1.05, 0.0));',
          '  caldo += colFinestra * accesoTot * 0.10 * exp(-dc * 8.0) * (0.5 + 0.5 * sopra);',
          '  vec3 c = alb * luce + albW * caldo;',
          // riflessi: tetti, pannelli, superfici bagnate
          '  vec3 Hh = normalize(dirLuce + V);',
          '  float nh = max(dot(N, Hh), 0.0);',
          '  float spec = 0.0;',
          '  if (tipo > 1.5 && tipo < 2.5) spec = pow(nh, 40.0) * 0.3;',
          '  spec += bag * pow(nh, 60.0) * (tipo < 0.5 ? 0.06 : 0.35) + nv * pow(nh, 120.0) * 0.2;',
          '  c += colLuce * spec * sh;',
          '  if (acqua) {',
          '    vec2 uv = vLoc.xz * 4.0;',
          '    float r1 = texture2D(rumore, uv + fasiAcqua.xy).b - 0.5;',
          '    float r2 = texture2D(rumore, uv * 1.37 - fasiAcqua.yx).a - 0.5;',
          '    vec3 t1 = normalize(cross(N, abs(N.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));',
          '    vec3 t2 = cross(N, t1);',
          '    vec3 Nw = normalize(N + (t1 * r1 + t2 * r2) * (0.22 + 0.4 * stato.y));',
          '    vec3 R = reflect(-V, Nw);',
          '    float el = dot(R, su);',
          '    vec3 cielo = mix(colOri, colZen, smoothstep(-0.1, 0.7, el));',
          '    float fr = 0.04 + 0.96 * pow(1.0 - max(dot(Nw, V), 0.0), 5.0);',
          '    vec3 fondo = alb * (amb + colLuce * dif * 0.45);',
          '    c = mix(fondo, cielo * 0.9, fr) + caldo * alb * 2.0 + colBordo * fr * 0.7;',
          '    c += colLuce * pow(max(dot(R, dirLuce), 0.0), 90.0) * 2.2 * sh;',
          // il laghetto riflette le finestre accese della casa
          '    vec3 vc = normalize(vec3(0.0, 1.06, 0.0) - vPos);',
          '    c += colFinestra * accesoTot * pow(max(dot(R, vc), 0.0), 24.0) * 2.2 * smoothstep(0.7, 0.8, suL.y);',
          // con la neve il laghetto (in alto) gela
          '    float gelo = stato.x * smoothstep(0.65, 0.75, suL.y);',
          '    vec3 ghiaccio = vec3(0.5, 0.6, 0.7) * (amb + colLuce * dif * 0.6) + cielo * fr * 0.4;',
          '    c = mix(c, ghiaccio, gelo);',
          '  }',
          '  if (vetro) {',
          '    float a = accesa(vDat.y);',
          '    vec3 R = reflect(-V, N);',
          '    vec3 rif = mix(colOri, colZen, smoothstep(-0.2, 0.6, dot(R, su)));',
          '    float fr = 0.06 + 0.94 * pow(1.0 - max(dot(N, V), 0.0), 4.0);',
          '    vec3 scuro = alb * 0.25 + rif * fr * 0.7 + colLuce * pow(max(dot(R, dirLuce), 0.0), 60.0) * sh * 1.2;',
          // l'interno: luce calda piu' forte in alto, tende ai lati, una pianta nell'angolo, i montanti del telaio
          '    vec2 w = clamp(vFin, 0.0, 1.0);',
          '    float g = 0.62 + 0.5 * smoothstep(0.0, 1.0, w.y) - 0.3 * pow(abs(w.x - 0.5) * 2.0, 3.0);',
          '    vec3 dentro = colFinestra * g * 1.9;',
          '    float tenda = (1.0 - smoothstep(0.07, 0.13, w.x)) + smoothstep(0.87, 0.93, w.x);',
          '    tenda *= 0.75 + 0.25 * sin(w.y * 26.0 + w.x * 9.0);',
          '    dentro = mix(dentro, colFinestra * vec3(1.0, 0.62, 0.42) * 0.9, clamp(tenda, 0.0, 1.0) * 0.75);',
          '    if (vDat.y < 0.5) {',
          '      float pianta = 1.0 - smoothstep(0.09, 0.13, length((w - vec2(0.2, 0.14)) * vec2(1.0, 0.75)));',
          '      dentro = mix(dentro, vec3(0.05, 0.035, 0.02), pianta * 0.85);',
          '      float lampada = 1.0 - smoothstep(0.02, 0.05, length((w - vec2(0.68, 0.78)) * vec2(1.0, 1.4)));',
          '      dentro += colFinestra * lampada * 2.5;',
          '    }',
          '    float mont = 1.0 - smoothstep(0.012, 0.022, abs(w.x - 0.5));',
          '    if (vDat.y < 1.5 || (vDat.y > 2.5 && vDat.y < 4.5)) mont = max(mont, 1.0 - smoothstep(0.012, 0.025, abs(w.y - 0.72)));',
          '    dentro = mix(dentro, vec3(0.03, 0.028, 0.03), mont);',
          '    c = mix(scuro, dentro + rif * fr * 0.12, a);',
          '  }',
          '  if (tipo > 7.5 && tipo < 8.5) c = mix(c, vec3(1.0, 0.75, 0.42) * 3.0, lampione);',
          '  if (tipo > 9.5) {',
          '    vec3 R = reflect(-V, N);',
          '    c = alb * amb * 0.6 + mix(colOri, colZen, 0.5) * 0.25 * pow(1.0 - max(dot(N, V), 0.0), 2.0) + colLuce * pow(max(dot(R, dirLuce), 0.0), 50.0) * sh;',
          '  }',
          // bordo del pianeta: l'atmosfera colora i contorni
          '  float limbo = 1.0 - max(dot(su, V), 0.0);',
          '  c += colBordo * pow(limbo, 3.0) * 0.55;',
          '  c += colBordo * pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.12;',
          // nebbia lattiginosa, lampo
          '  c = mix(c, colNebbia, clamp(stato.z * (0.28 + 0.6 * pow(limbo, 1.5)), 0.0, 0.9));',
          '  c += alb * stato.w * vec3(0.5, 0.55, 0.75) * (0.4 + 0.6 * max(sopra, 0.0));',
          '  vec3 fin = finale(c * esposizione);',
          '  fin += (texture2D(rumore, gl_FragCoord.xy / 256.0).r - 0.5) / 255.0;',
          '  gl_FragColor = vec4(fin, 1.0);',
          '}'
        ].join('\n')
      }));
      var matMondoOmbra = tieni(new THREE.ShaderMaterial({
        uniforms: { vento: uMondo.vento, foglie: uMondo.foglie, fiori: uMondo.fiori },
        vertexShader: [MUOVI, 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(muovi(position), 1.0); }'].join('\n'),
        fragmentShader: ['precision highp float;', COMUNE, 'void main() { gl_FragColor = impacca(gl_FragCoord.z); }'].join('\n')
      }));

      // ============================================================== scene e oggetti
      var scena = new THREE.Scene(), scenaOmbra = new THREE.Scene();
      var giostra = new THREE.Group(), giostraOmbra = new THREE.Group();     // il pianeta che gira lentissimo
      scena.add(giostra); scenaOmbra.add(giostraOmbra);
      var meshMondo = new THREE.Mesh(geoMondo, matMondo); meshMondo.frustumCulled = false; giostra.add(meshMondo);
      var meshMondoOmbra = new THREE.Mesh(geoMondo, matMondoOmbra); meshMondoOmbra.frustumCulled = false; giostraOmbra.add(meshMondoOmbra);

      // ---------------------------------------------------------- il cielo (triangolo a schermo intero, dietro a tutto)
      var uCielo = {
        pianeta: { value: new V3() }, cZen: { value: new V3() }, cOri: { value: new V3() }, cVerso: { value: new V3() }, cAnti: { value: new V3() },
        cAtmo: { value: new V3() }, cAloneSole: { value: new V3() }, cDisco: { value: new V3() },
        sole: { value: new THREE.Vector4() }, versoSole: { value: 0 }, luna: { value: new THREE.Vector4() }, luceLuna: { value: new V3() },
        cLuna: { value: new V3() }, notte: { value: new THREE.Vector4() }, meteo: { value: new THREE.Vector4() },
        cNubeLuce: { value: new V3() }, cNubeOmbra: { value: new V3() }, cNebbia: { value: new V3() }, fasi: { value: new THREE.Vector4() },
        cadente: { value: new THREE.Vector4() }, cadenteFase: { value: -1 }, lampoPos: { value: new THREE.Vector2() }, spessore: { value: 0.08 },
        rumore: { value: texRumore }, esposizione: { value: 1 }, raggi: { value: new THREE.Vector2() },
        cCopAlto: { value: new V3() }, cCopBasso: { value: new V3() }
      };
      var geoCielo = tieni(new THREE.BufferGeometry());
      geoCielo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      var matCielo = tieni(new THREE.ShaderMaterial({
        uniforms: uCielo, depthTest: false, depthWrite: false,
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: [
          'precision highp float;',
          COMUNE,
          'uniform vec3 pianeta;',
          'uniform vec3 cZen; uniform vec3 cOri; uniform vec3 cVerso; uniform vec3 cAnti; uniform vec3 cAtmo; uniform vec3 cAloneSole; uniform vec3 cDisco;',
          'uniform vec4 sole; uniform float versoSole; uniform vec4 luna; uniform vec3 luceLuna; uniform vec3 cLuna;',
          'uniform vec4 notte; uniform vec4 meteo; uniform vec3 cNubeLuce; uniform vec3 cNubeOmbra; uniform vec3 cNebbia;',
          'uniform vec4 fasi; uniform vec4 cadente; uniform float cadenteFase; uniform vec2 lampoPos; uniform float spessore;',
          'uniform sampler2D rumore; uniform float esposizione; uniform vec2 raggi; uniform vec3 cCopAlto; uniform vec3 cCopBasso;',
          // uno strato di stelle: una per cella (al massimo), posizione e luce dalla tessitura di rumore
          'float strato(vec2 q, float cella, float soglia, float nit, float fase) {',
          '  vec2 g = q / cella; vec2 c = floor(g); vec2 f = g - c;',
          '  vec4 a = texture2D(rumore, (c + 0.5) / 256.0);',
          '  vec4 b = texture2D(rumore, (c + vec2(73.5, 151.5)) / 256.0);',
          '  vec2 pos = 0.15 + 0.7 * vec2(a.g, b.r);',
          '  float dd = length(f - pos) * cella * pianeta.z / nit;',
          '  float lum = step(soglia, a.r) * (0.08 + 0.92 * b.g * b.g * b.g);',
          '  lum *= 0.72 + 0.28 * sin(fase * 6.2832 + b.r * 60.0);',
          '  return lum * exp(-dd * dd);',
          '}',
          'void main() {',
          '  vec2 d = (gl_FragCoord.xy - pianeta.xy) / pianeta.z;',
          '  float r = length(d);',
          '  float psi = atan(d.x, d.y);',
          '  float h = clamp((r - 1.0) / 1.8, 0.0, 1.0);',
          '  float fuori = max(r - 1.0, 0.0);',
          // cielo: chiaro vicino all'orizzonte (il bordo del pianeta), piu' profondo lontano
          '  vec3 col = mix(cOri, cZen, sqrt(h));',
          '  float lato = 0.5 + 0.5 * cos(psi - versoSole);',
          '  float vicino = 1.0 - smoothstep(0.0, 0.75, h);',
          '  col += cVerso * pow(lato, 3.0) * vicino * vicino;',
          '  col += cAnti * pow(1.0 - lato, 2.0) * exp(-h * 5.0) * (1.0 - exp(-h * 30.0));',
          // stelle e Via Lattea, che ruotano lentamente con il cielo
          '  float cs = cos(notte.z), sn = sin(notte.z);',
          '  vec2 q = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);',
          '  if (notte.x > 0.01) {',
          '    float b = dot(q, vec2(0.52, 0.85)) - 0.3;',
          '    float fascia = exp(-b * b * 2.6);',
          '    float n1 = texture2D(rumore, q * 0.085 + vec2(0.31, 0.77)).b;',
          '    float n2 = texture2D(rumore, q * 0.26 + vec2(0.13, 0.41)).a;',
          '    float pol = smoothstep(0.5, 0.78, n2) * exp(-b * b * 9.0);',
          '    float vl = fascia * (0.2 + n1 * n1 * 1.3) * (1.0 - 0.85 * pol);',
          '    col += notte.y * vl * mix(vec3(0.10, 0.12, 0.26), vec3(0.30, 0.22, 0.22), n1) * 0.75;',
          '    float st = strato(q, 0.045, 0.88 - 0.16 * fascia, 0.9, notte.w) * 0.85 + strato(q * 1.7 + 3.1, 0.045, 0.93 - 0.25 * fascia, 0.75, notte.w + 0.37) * 0.5;',
          '    st += strato(q + 7.7, 0.17, 0.92, 1.5, notte.w + 0.6) * 1.5;',
          '    st *= smoothstep(1.06, 1.3, r);',
          '    col += vec3(0.85, 0.9, 1.0) * st * notte.x;',
          '  }',
          // stella cadente (rara)
          '  if (cadenteFase > 0.0) {',
          '    vec2 pa = d - cadente.xy; vec2 v = cadente.zw;',
          '    float s = clamp(dot(pa, v) / dot(v, v), 0.0, cadenteFase);',
          '    float dist = length(pa - v * s) * pianeta.z;',
          '    float coda = smoothstep(cadenteFase - 0.35, cadenteFase, s);',
          '    col += vec3(0.85, 0.9, 1.0) * exp(-dist * dist * 0.6) * coda * sin(cadenteFase * 3.1416) * notte.x * 1.3;',
          '  }',
          // alone del sole
          '  vec2 ds2 = d - sole.xy; float ds = length(ds2);',
          '  col += cAloneSole * sole.w * (0.22 * exp(-ds * 1.5) + 0.42 * exp(-ds * 6.0) + 0.9 * exp(-ds * 24.0));',
          // la luna con la sua fase vera
          '  if (luna.z > 0.001) {',
          '    vec2 m = (d - luna.xy) / luna.w;',
          '    float m2 = dot(m, m);',
          '    float rm = sqrt(m2);',
          '    float bordo = 1.0 - smoothstep(1.0 - 1.5 / (luna.w * pianeta.z), 1.0, rm);',
          '    vec3 nn = vec3(m, sqrt(max(1.0 - m2, 0.0)));',
          '    float illum = smoothstep(-0.07, 0.09, dot(nn, luceLuna));',
          '    float mari = texture2D(rumore, m * 0.2 + vec2(0.62, 0.35)).b;',
          '    vec3 sup = mix(vec3(0.95, 0.93, 0.88), vec3(0.6, 0.62, 0.68), smoothstep(0.42, 0.62, mari)) * (0.85 + 0.15 * nn.z);',
          '    vec3 cm = sup * (illum * 1.1 + 0.03);',
          '    col = mix(col, cm, bordo * luna.z);',
          '    float dl = length(d - luna.xy);',
          '    col += cLuna * luna.z * (0.25 * exp(-dl * 3.0) + 0.45 * exp(-dl * 12.0));',
          '  }',
          // disco del sole
          '  float disco = 1.0 - smoothstep(0.072, 0.072 + 1.5 / pianeta.z, ds);',
          '  col = mix(col, cDisco, disco * sole.z);',
          '  float lr = log(max(r, 0.6));',
          // cielo coperto: uno strato grigio appena mosso (con un chiarore dove c'e' il sole dietro)
          '  if (meteo.y > 0.01) {',
          '    vec2 u2 = vec2(psi * 0.31831 + fasi.x * 0.5, lr * 0.9 - fasi.y);',
          '    float m = texture2D(rumore, u2).b * 0.6 + texture2D(rumore, u2 * 3.0 + 0.3).a * 0.4;',
          '    vec3 cc = mix(cCopBasso, cCopAlto, sqrt(h)) * (0.7 + 0.6 * m);',
          '    cc += cAloneSole * exp(-ds * 1.4) * 0.35 * sole.w;',
          '    col = mix(col, cc, meteo.y);',
          '  }',
          // nuvole lontane, stirate attorno al pianeta come in una foto "little planet"
          '  if (meteo.x > 0.01) {',
          '    vec2 u1 = vec2(psi * 0.63662 + fasi.x, lr * 1.25 - fasi.y);',
          '    float n = texture2D(rumore, u1).b * 0.62 + texture2D(rumore, u1 * 2.0 + vec2(0.4, 0.17)).a * 0.38;',
          '    float soglia = mix(0.74, 0.3, meteo.x);',
          '    float nube = smoothstep(soglia, soglia + 0.2, n) * smoothstep(1.1, 1.45, r);',
          '    float spess = smoothstep(soglia, soglia + 0.45, n);',
          '    vec3 cn = mix(cNubeLuce, cNubeOmbra, spess * 0.75 + (1.0 - lato) * 0.35);',
          '    cn += cAloneSole * sole.w * exp(-ds * 2.5) * (1.0 - spess) * 0.9;',
          '    col = mix(col, cn, nube * 0.93);',
          '  }',
          // raggi di luce: attorno al sole quando e' alto, a ventaglio dal bordo del pianeta all'alba e al tramonto
          '  if (raggi.x > 0.01) {',
          '    vec2 v = d - sole.xy;',
          // il rumore e' letto lungo un piccolo cerchio nella tessitura: nessuna cucitura, ~40 raggi per giro
          '    float nS = texture2D(rumore, vec2(0.3, 0.3) + fasi.zw * 0.05 + 0.025 * v / max(length(v), 1e-4)).r;',
          '    float nP = texture2D(rumore, vec2(0.6, 0.1) - fasi.wz * 0.05 + 0.033 * d / max(r, 1e-4)).g;',
          '    float rS = smoothstep(0.55, 0.97, nS) * exp(-ds * 1.0) * smoothstep(0.08, 0.35, ds);',
          '    float rP = smoothstep(0.5, 0.95, nP) * exp(-fuori * 1.3) * pow(lato, 6.0) * smoothstep(0.0, 0.04, fuori);',
          '    col += cAloneSole * raggi.x * mix(rS, rP * 1.8, raggi.y);',
          '  }',
          // il bordo di atmosfera che brilla attorno al pianeta
          '  vec3 ca = cAtmo * (0.55 + 0.45 * lato) + cVerso * pow(lato, 6.0) * 0.9;',
          '  col += ca * (exp(-fuori / spessore) * 0.85 + exp(-fuori / (spessore * 4.0)) * 0.22);',
          // nebbia, lampo
          '  col = mix(col, cNebbia, meteo.z * (0.5 + 0.4 * (1.0 - h)));',
          '  col += vec3(0.5, 0.55, 0.75) * meteo.w * (0.06 + 0.6 * exp(-length(d - lampoPos) * 1.6));',
          '  vec3 fin = finale(col * esposizione);',
          '  fin += (texture2D(rumore, gl_FragCoord.xy / 256.0).r - 0.5) / 255.0;',
          '  gl_FragColor = vec4(fin, 1.0);',
          '}'
        ].join('\n')
      }));
      var meshCielo = new THREE.Mesh(geoCielo, matCielo); meshCielo.frustumCulled = false; meshCielo.renderOrder = -10;
      scena.add(meshCielo);

      // ---------------------------------------------------------- nuvole: tanti batuffoli low-poly, un solo disegno
      var NN = 14;
      var geoNubi = (function () {
        var pos = [], nor = [], inf = [];
        var A = new V3(), B = new V3(), C = new V3(), N = new V3();
        for (var i = 0; i < NN; i++) {
          var r = ctx.casuale(300 + i), pezzi = 4 + Math.floor(r() * 3);
          for (var k = 0; k < pezzi; k++) {
            var x = (k / (pezzi - 1) - 0.5) * 1.5 + (r() - 0.5) * 0.25, s = 0.36 + r() * 0.22 + (1 - Math.abs(x)) * 0.2;
            var y = (r() - 0.3) * 0.18 + (1 - Math.abs(x)) * 0.12, z = (r() - 0.5) * 0.45;
            var g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position.array;
            for (var j = 0; j < p.length; j += 9) {
              for (var v = 0; v < 3; v++) {
                var lx = p[j + v * 3], ly = p[j + v * 3 + 1], lz = p[j + v * 3 + 2];
                var px = lx + x, py = ly + y, pz = lz + z;
                // normale morbida (come una sfera): batuffoli di cotone, non carta stropicciata
                N.set(lx, ly, lz).normalize();
                if (py < -0.12) { py = -0.12 + (py + 0.12) * 0.25; N.y = N.y * 0.4 - 0.6; N.normalize(); }   // pancia piatta
                pos.push(px, py, pz); nor.push(N.x, N.y, N.z); inf.push(i, py);
              }
            }
            g.dispose();
          }
        }
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('info', new THREE.BufferAttribute(new Float32Array(inf), 2));
        return tieni(geo);
      })();
      var nPos = [], nAsse = [];
      for (var ni = 0; ni < NN; ni++) { nPos.push(new THREE.Vector4()); nAsse.push(new THREE.Vector4()); }
      var POSNUBE = [
        'attribute vec2 info;',
        'uniform vec4 nPos[' + NN + '];',
        'uniform vec4 nAsse[' + NN + '];',
        'vec3 nubeSu; vec3 nubeX; vec3 nubeZ; float nubeScuro;',
        'vec3 posNube(vec3 p) {',
        '  int i = int(info.x + 0.5);',
        '  vec4 P = nPos[i]; vec4 A = nAsse[i];',
        '  nubeSu = normalize(P.xyz);',
        '  nubeX = normalize(A.xyz - nubeSu * dot(A.xyz, nubeSu));',
        '  nubeZ = cross(nubeX, nubeSu);',
        '  nubeScuro = A.w;',
        '  vec3 lp = p * P.w;',
        '  return P.xyz + nubeX * lp.x + nubeSu * lp.y + nubeZ * lp.z;',
        '}'
      ].join('\n');
      var uNubi = {
        nPos: { value: nPos }, nAsse: { value: nAsse }, dirLuce: uMondo.dirLuce, colLuce: uMondo.colLuce,
        cNubeLuce: { value: new V3() }, cNubeOmbra: { value: new V3() }, colBordo: uMondo.colBordo, colNebbia: uMondo.colNebbia,
        nebbia: { value: 0 }, lampo: { value: 0 }, lampoNube: { value: -1 }, esposizione: uMondo.esposizione, rumore: { value: texRumore }
      };
      var matNubi = tieni(new THREE.ShaderMaterial({
        uniforms: uNubi,
        vertexShader: [
          POSNUBE,
          'uniform float lampoNube;',
          'varying vec3 vPos; varying vec3 vNor; varying float vH; varying float vScuro; varying float vLampo;',
          'void main() {',
          '  vec3 p = posNube(position);',
          '  vPos = p;',
          '  vNor = normalize(nubeX * normal.x + nubeSu * normal.y + nubeZ * normal.z);',
          '  vH = info.y; vScuro = nubeScuro;',
          '  vLampo = abs(info.x - lampoNube) < 0.5 ? 1.0 : 0.0;',
          '  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          COMUNE,
          'uniform vec3 dirLuce; uniform vec3 colLuce; uniform vec3 cNubeLuce; uniform vec3 cNubeOmbra; uniform vec3 colBordo;',
          'uniform vec3 colNebbia; uniform float nebbia; uniform float lampo; uniform float esposizione; uniform sampler2D rumore;',
          'varying vec3 vPos; varying vec3 vNor; varying float vH; varying float vScuro; varying float vLampo;',
          'void main() {',
          '  vec3 N = normalize(vNor), V = normalize(cameraPosition - vPos);',
          '  float dif = clamp(dot(N, dirLuce) * 0.55 + 0.45, 0.0, 1.0);',
          '  vec3 c = mix(cNubeOmbra, cNubeLuce, dif * dif);',
          '  c *= mix(0.7, 1.0, smoothstep(-0.12, 0.35, vH));',
          '  float bordo = pow(1.0 - max(dot(N, V), 0.0), 2.5);',
          '  float contro = pow(max(dot(-V, dirLuce), 0.0), 5.0);',
          '  c += colLuce * bordo * (0.12 + 1.1 * contro);',
          '  c += colBordo * bordo * 0.3;',
          '  c *= mix(1.0, 0.5, vScuro);',
          '  c = mix(c, colNebbia, nebbia * 0.6);',
          // il lampo accende da dentro la nuvola colpita (piu' forte al centro); le altre appena
          '  c += vec3(0.75, 0.8, 1.0) * lampo * mix(0.05, 1.3 * (0.4 + 0.6 * max(dot(N, V), 0.0)), vLampo);',
          '  vec3 fin = finale(c * esposizione);',
          '  fin += (texture2D(rumore, gl_FragCoord.xy / 256.0).r - 0.5) / 255.0;',
          '  gl_FragColor = vec4(fin, 1.0);',
          '}'
        ].join('\n')
      }));
      var matNubiOmbra = tieni(new THREE.ShaderMaterial({
        uniforms: { nPos: uNubi.nPos, nAsse: uNubi.nAsse },
        vertexShader: [POSNUBE, 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(posNube(position), 1.0); }'].join('\n'),
        fragmentShader: ['precision highp float;', COMUNE, 'void main() { gl_FragColor = impacca(gl_FragCoord.z); }'].join('\n')
      }));
      var meshNubi = new THREE.Mesh(geoNubi, matNubi); meshNubi.frustumCulled = false; meshNubi.renderOrder = 1; scena.add(meshNubi);
      var meshNubiOmbra = new THREE.Mesh(geoNubi, matNubiOmbra); meshNubiOmbra.frustumCulled = false; scenaOmbra.add(meshNubiOmbra);
      // i posti delle nuvole: attorno al pianeta, come lo vede la camera (angolo, distanza, davanti/dietro, misura, velocita')
      var NUBI = [];
      (function () {
        var r = ctx.casuale(4242);
        for (var i = 0; i < NN; i++) {
          NUBI.push({ a: (i * 2.39996 + r() * 0.4) % (PI * 2), rho: 1.42 + r() * 0.28, z: (r() - 0.5) * 1.3, dim: 0.15 + r() * 0.1,
            vel: (r() < 0.5 ? -1 : 1) * (PI * 2) / (420 + r() * 380), ph: r() * 6.28 });
        }
      })();

      // ---------------------------------------------------------- pioggia: trattini che cadono verso il centro del pianeta
      var NP = Math.round(2600 * qualita), NF = Math.round(1300 * qualita);
      var geoPioggia = (function () {
        var r = ctx.casuale(555), pos = new Float32Array(NP * 6), inf = new Float32Array(NP * 8);
        for (var i = 0; i < NP; i++) {
          var d; do { d = new V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); } while (d.lengthSq() > 1 || d.lengthSq() < 0.01 || d.normalize().y < -0.35);
          var f = r(), q = r(), g = r() < 0.5 ? 0 : 1;
          for (var k = 0; k < 2; k++) {
            pos[i * 6 + k * 3] = d.x; pos[i * 6 + k * 3 + 1] = d.y; pos[i * 6 + k * 3 + 2] = d.z;
            inf[i * 8 + k * 4] = f; inf[i * 8 + k * 4 + 1] = q; inf[i * 8 + k * 4 + 2] = k; inf[i * 8 + k * 4 + 3] = g;
          }
        }
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('goccia', new THREE.BufferAttribute(inf, 4));
        return tieni(geo);
      })();
      var uPioggia = { faseCaduta: { value: new THREE.Vector2() }, quantita: { value: 0 }, colPioggia: { value: new V3() } };
      var matPioggia = tieni(new THREE.ShaderMaterial({
        uniforms: uPioggia, transparent: true, depthWrite: false,
        vertexShader: [
          'attribute vec4 goccia;',
          'uniform vec2 faseCaduta; uniform float quantita;',
          'varying float vA;',
          'void main() {',
          '  float fase = goccia.w < 0.5 ? faseCaduta.x : faseCaduta.y;',
          '  float f = fract(goccia.x + fase);',
          '  float r = mix(1.62, 1.0, f) + goccia.z * 0.07;',
          '  vec3 p = position * r;',
          '  vA = step(goccia.y, quantita) * smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.88, 1.0, f)) * (1.0 - goccia.z * 0.92);',
          '  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'uniform vec3 colPioggia; varying float vA;',
          'void main() { gl_FragColor = vec4(colPioggia, vA * 0.42); }'
        ].join('\n')
      }));
      var meshPioggia = new THREE.LineSegments(geoPioggia, matPioggia); meshPioggia.frustumCulled = false; meshPioggia.renderOrder = 6;
      scena.add(meshPioggia);

      // ---------------------------------------------------------- neve: fiocchi morbidi che scendono girando
      var geoNeve = (function () {
        var r = ctx.casuale(777), pos = new Float32Array(NF * 3), inf = new Float32Array(NF * 4);
        for (var i = 0; i < NF; i++) {
          var d; do { d = new V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); } while (d.lengthSq() > 1 || d.lengthSq() < 0.01 || d.normalize().y < -0.4);
          pos[i * 3] = d.x; pos[i * 3 + 1] = d.y; pos[i * 3 + 2] = d.z;
          inf[i * 4] = r(); inf[i * 4 + 1] = r(); inf[i * 4 + 2] = r(); inf[i * 4 + 3] = r();
        }
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('fiocco', new THREE.BufferAttribute(inf, 4));
        return tieni(geo);
      })();
      var uNeve = { faseNeve: { value: 0 }, faseGiro: { value: new THREE.Vector2() }, quantita: { value: 0 }, pxScala: { value: 100 }, colNeve: { value: new V3() } };
      var matNeve = tieni(new THREE.ShaderMaterial({
        uniforms: uNeve, transparent: true, depthWrite: false,
        vertexShader: [
          'attribute vec4 fiocco;',
          'uniform float faseNeve; uniform vec2 faseGiro; uniform float quantita; uniform float pxScala;',
          'varying float vA;',
          'void main() {',
          '  float f = fract(fiocco.x + faseNeve);',
          '  vec3 dir = normalize(position);',
          '  vec3 t1 = normalize(cross(dir, abs(dir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));',
          '  vec3 t2 = cross(dir, t1);',
          '  float a = fiocco.w * 6.2832;',
          '  vec3 p = dir * mix(1.75, 1.0, f) + (t1 * sin(faseGiro.x * 6.2832 + a) + t2 * cos(faseGiro.y * 6.2832 + a * 1.7)) * 0.03;',
          '  vec4 mv = viewMatrix * vec4(p, 1.0);',
          '  gl_Position = projectionMatrix * mv;',
          '  gl_PointSize = (1.0 + fiocco.z * fiocco.z * 2.6) * pxScala / -mv.z;',
          '  vA = step(fiocco.y, quantita) * smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.9, 1.0, f));',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'uniform vec3 colNeve; varying float vA;',
          'void main() { vec2 c = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.1, 0.5, length(c)); gl_FragColor = vec4(colNeve, a * vA * 0.8); }'
        ].join('\n')
      }));
      var meshNeve = new THREE.Points(geoNeve, matNeve); meshNeve.frustumCulled = false; meshNeve.renderOrder = 6;
      scena.add(meshNeve);

      // ---------------------------------------------------------- fumo dal camino (gira con la casa)
      var NS = 12;
      var geoFumo = (function () {
        var pos = [], nor = [], inf = [], A = new V3(), B = new V3(), C = new V3(), N = new V3(), r = ctx.casuale(99);
        for (var i = 0; i < NS; i++) {
          var g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position.array, sem = r();
          for (var j = 0; j < p.length; j += 9) {
            A.set(p[j], p[j + 1], p[j + 2]); B.set(p[j + 3], p[j + 4], p[j + 5]); C.set(p[j + 6], p[j + 7], p[j + 8]);
            N.crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize();
            [A, B, C].forEach(function (q) { pos.push(q.x, q.y, q.z); nor.push(N.x, N.y, N.z); inf.push(i / NS, sem); });
          }
          g.dispose();
        }
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('sbuffo', new THREE.BufferAttribute(new Float32Array(inf), 2));
        return tieni(geo);
      })();
      var uFumo = { faseFumo: { value: 0 }, fumo: { value: 0 }, dirLuce: uMondo.dirLuce, colLuce: uMondo.colLuce, colCielo: uMondo.colCielo,
        colFinestra: uMondo.colFinestra, accesoTot: uMondo.accesoTot, esposizione: uMondo.esposizione, colNebbia: uMondo.colNebbia, stato: uMondo.stato };
      var matFumo = tieni(new THREE.ShaderMaterial({
        uniforms: uFumo, transparent: true, depthWrite: false,
        vertexShader: [
          'attribute vec2 sbuffo;',
          'uniform float faseFumo; uniform float fumo;',
          'varying float vA; varying vec3 vNor; varying float vVita;',
          'void main() {',
          '  float vita = fract(sbuffo.x + faseFumo);',
          '  float s = mix(0.009, 0.05, sqrt(vita)) * step(0.01, fumo);',
          '  vec3 c = ' + v3(CAMINO) + ' + vec3(0.0, vita * 0.3, 0.0) + vec3(1.0, 0.0, 0.4) * vita * vita * 0.12;',
          '  c += vec3(sin(sbuffo.y * 20.0 + vita * 6.0), 0.0, cos(sbuffo.y * 13.0 + vita * 5.0)) * 0.012 * vita;',
          '  vec4 pm = modelMatrix * vec4(c + position * s, 1.0);',
          '  vNor = normalize(mat3(modelMatrix) * normal);',
          '  vVita = vita;',
          '  vA = smoothstep(0.0, 0.08, vita) * pow(1.0 - vita, 1.5) * fumo;',
          '  gl_Position = projectionMatrix * viewMatrix * pm;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          COMUNE,
          'uniform vec3 dirLuce; uniform vec3 colLuce; uniform vec3 colCielo; uniform vec3 colFinestra; uniform float accesoTot;',
          'uniform float esposizione; uniform vec3 colNebbia; uniform vec4 stato;',
          'varying float vA; varying vec3 vNor; varying float vVita;',
          'void main() {',
          '  vec3 N = normalize(vNor);',
          '  vec3 c = vec3(0.78, 0.78, 0.8) * (colCielo * 0.9 + colLuce * clamp(dot(N, dirLuce) * 0.5 + 0.5, 0.0, 1.0) * 0.6);',
          '  c += colFinestra * accesoTot * 0.25 * (1.0 - vVita);',
          '  c = mix(c, colNebbia, stato.z * 0.5);',
          '  gl_FragColor = vec4(finale(c * esposizione), vA * 0.5);',
          '}'
        ].join('\n')
      }));
      var meshFumo = new THREE.Mesh(geoFumo, matFumo); meshFumo.frustumCulled = false; meshFumo.renderOrder = 5;
      giostra.add(meshFumo);

      // ---------------------------------------------------------- aloni delle finestre e del lampione (sprite additivi)
      var geoAloni = (function () {
        var cen = [], nor = [], ang = [], inf = [], idx = [];
        var lista = FINESTRE.map(function (f) { return { c: f.c, n: f.n, i: f.i, s: Math.max(f.m[0], f.m[1]) * 2.6 }; });
        lista.push({ c: LAMPADA, n: new V3(0, 0, 0), i: 8, s: 0.06 });
        lista.forEach(function (a, k) {
          var angoli = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
          for (var j = 0; j < 4; j++) {
            cen.push(a.c.x + a.n.x * 0.02, a.c.y + a.n.y * 0.02, a.c.z + a.n.z * 0.02);
            nor.push(a.n.x, a.n.y, a.n.z); ang.push(angoli[j][0], angoli[j][1]); inf.push(a.i, a.s);
          }
          idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
        });
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cen), 3));
        geo.setAttribute('normale', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('angolo', new THREE.BufferAttribute(new Float32Array(ang), 2));
        geo.setAttribute('quale', new THREE.BufferAttribute(new Float32Array(inf), 2));
        geo.setIndex(idx);
        return tieni(geo);
      })();
      var uAloni = { accese: { value: new Float32Array(9) }, colFinestra: uMondo.colFinestra, esposizione: uMondo.esposizione };
      var matAloni = tieni(new THREE.ShaderMaterial({
        uniforms: uAloni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: [
          'attribute vec3 normale; attribute vec2 angolo; attribute vec2 quale;',
          'uniform float accese[9];',
          'varying vec2 vUv; varying float vI;',
          'void main() {',
          '  int i = int(quale.x + 0.5);',
          '  float a = accese[i];',
          '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
          '  float verso = 1.0;',
          '  if (dot(normale, normale) > 0.5) verso = smoothstep(-0.1, 0.5, dot(normalize(normalMatrix * normale), normalize(-mv.xyz)));',
          '  mv.xy += angolo * quale.y;',
          '  mv.z += 0.07;',
          '  gl_Position = projectionMatrix * mv;',
          '  vUv = angolo; vI = a * verso;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'uniform vec3 colFinestra; uniform float esposizione;',
          'varying vec2 vUv; varying float vI;',
          'void main() {',
          '  float r2 = dot(vUv, vUv);',
          '  float g = exp(-r2 * 3.2) - 0.04;',
          '  vec3 c = vec3(1.0, 0.68, 0.36) * max(g, 0.0) * vI * 0.32;',
          '  gl_FragColor = vec4(c, 1.0);',
          '}'
        ].join('\n')
      }));
      var meshAloni = new THREE.Mesh(geoAloni, matAloni); meshAloni.frustumCulled = false; meshAloni.renderOrder = 7;
      giostra.add(meshAloni);

      // ---------------------------------------------------------- i fasci del faro: due coni di luce che girano piano
      var uFaro = { centro: { value: new V3() }, asseSu: { value: new V3(0, 1, 0) }, asseX: { value: new V3(1, 0, 0) }, asseZ: { value: new V3(0, 0, 1) },
        fase: { value: 0 }, luce: { value: 0 } };
      var meshFaro = null;
      if (FARO) {
        uFaro.centro.value.copy(FARO.centro); uFaro.asseSu.value.copy(FARO.su); uFaro.asseX.value.copy(FARO.x); uFaro.asseZ.value.copy(FARO.z);
        var geoFaro = (function () {
          // position = (lungo il fascio 0..1, angolo attorno al fascio, quale dei due fasci)
          var a = [], SEG = 12;
          for (var lato = 0; lato < 2; lato++) for (var i = 0; i < SEG; i++) {
            var t0 = i / SEG * PI * 2, t1 = (i + 1) / SEG * PI * 2;
            a.push(0, t0, lato, 1, t0, lato, 1, t1, lato);
          }
          var g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3));
          return tieni(g);
        })();
        var matFaro = tieni(new THREE.ShaderMaterial({
          uniforms: uFaro, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          vertexShader: [
            'uniform vec3 centro; uniform vec3 asseSu; uniform vec3 asseX; uniform vec3 asseZ; uniform float fase;',
            'varying float vT; varying float vF; varying float vE;',
            'void main() {',
            '  float t = position.x, th = position.y;',
            '  float a = fase * 6.2832 + position.z * 3.1416;',
            '  vec3 dir = asseX * cos(a) + asseZ * sin(a);',
            '  vec3 lat = cross(asseSu, dir);',
            '  vec3 rad = lat * cos(th) + asseSu * sin(th);',
            '  vec3 p = centro + dir * (t * 0.9) + rad * mix(0.006, 0.09, t);',
            '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
            '  vec3 vv = normalize(-mv.xyz);',
            '  vE = abs(dot(normalize(mat3(modelViewMatrix) * rad), vv));',
            '  vF = pow(max(dot(normalize(mat3(modelViewMatrix) * dir), vv), 0.0), 6.0);',
            '  vT = t;',
            '  gl_Position = projectionMatrix * mv;',
            '}'
          ].join('\n'),
          fragmentShader: [
            'precision highp float;',
            'uniform float luce;',
            'varying float vT; varying float vF; varying float vE;',
            'void main() {',
            '  float a = pow(1.0 - vT, 1.7) * pow(vE, 1.4) * (0.2 + 0.55 * vF);',
            '  gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a * luce, 1.0);',
            '}'
          ].join('\n')
        }));
        meshFaro = new THREE.Mesh(geoFaro, matFaro); meshFaro.frustumCulled = false; meshFaro.renderOrder = 8;
        giostra.add(meshFaro);
      }

      // ---------------------------------------------------------- le lucine di Natale (dal primo dicembre all'Epifania)
      var geoLucine = (function () {
        var pos = [], col = [], inf = [];
        function lucina(P, c, k) { pos.push(P.x, P.y, P.z); col.push(c[0], c[1], c[2]); inf.push(k); }
        var caldo = [1.0, 0.76, 0.42];
        // un filo lungo il bordo di un tetto, con le lucine che pendono un poco fra un gancio e l'altro
        function filo(x0, z0, x1, z1, y, n) {
          for (var i = 0; i <= n; i++) {
            var f = i / n, giu = 0.003 + 0.006 * Math.abs(Math.sin(f * n * PI / 3));
            lucina(inCasa(new V3(mescola(x0, x1, f), y - giu, mescola(z0, z1, f))), caldo, rnd());
          }
        }
        var FA = F + 0.135, FBt = FB + 0.115;
        filo(-0.212, 0.154, 0.212, 0.154, FA, 18);
        filo(0.214, 0.152, 0.214, -0.152, FA, 12);
        filo(0.212, -0.154, -0.212, -0.154, FA, 18);
        filo(-0.24, 0.114, 0.047, 0.114, FBt, 12);
        filo(-0.242, 0.112, -0.242, -0.162, FBt, 12);
        filo(0.049, 0.112, 0.049, -0.162, FBt, 12);
        filo(0.047, -0.164, -0.24, -0.164, FBt, 12);
        // l'abete accanto alla casa diventa un albero di Natale: una spirale di lucine colorate e una stella
        var d = dirDa(0.42, 2.25), alt = 0.42, base = suolo(d, 0.012), up = d.clone();
        var ref = Math.abs(up.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
        var t1 = new V3().crossVectors(ref, up).normalize(), t2 = new V3().crossVectors(t1, up).normalize();
        var colori = [[1, 0.22, 0.16], [1, 0.72, 0.25], [0.35, 0.95, 0.45], [0.4, 0.6, 1]];
        for (var k = 0; k < 34; k++) {
          var h = 0.25 + 0.66 * k / 34, r = 0;
          for (var i = 0; i < 3; i++) {
            var b0 = 0.22 + 0.22 * i, hh = 0.42 - 0.06 * i, R = 0.3 - 0.07 * i;
            if (h >= b0 && h <= b0 + hh) r = Math.max(r, R * (1 - (h - b0) / hh));
          }
          var a = k * 2.35, rr = r * alt + 0.015;
          lucina(base.clone().addScaledVector(up, alt * h).addScaledVector(t1, Math.cos(a) * rr).addScaledVector(t2, Math.sin(a) * rr), colori[k % 4], rnd());
        }
        lucina(base.clone().addScaledVector(up, alt * 0.985), [1, 0.86, 0.5], 2);
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        g.setAttribute('colore', new THREE.BufferAttribute(new Float32Array(col), 3));
        g.setAttribute('seme', new THREE.BufferAttribute(new Float32Array(inf), 1));
        return tieni(g);
      })();
      var uLucine = { accese: { value: 0 }, fase: { value: 0 }, px: { value: 1000 } };
      var matLucine = tieni(new THREE.ShaderMaterial({
        uniforms: uLucine, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: [
          'attribute vec3 colore; attribute float seme;',
          'uniform float accese; uniform float fase; uniform float px;',
          'varying vec3 vC; varying float vA; varying float vS;',
          'void main() {',
          '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
          '  gl_Position = projectionMatrix * mv;',
          '  vS = step(1.5, seme);',
          '  gl_PointSize = px * mix(0.04, 0.085, vS) / -mv.z;',
          '  float tw = 0.6 + 0.4 * sin(fase * 6.2832 + seme * 40.0);',
          '  vA = accese * mix(tw, 0.9 + 0.1 * tw, vS);',
          '  vC = colore;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'varying vec3 vC; varying float vA; varying float vS;',
          'void main() {',
          '  vec2 q = gl_PointCoord - 0.5;',
          '  float r = length(q) * 2.0;',
          '  float g = exp(-r * r * 7.0) * 0.55 + (1.0 - smoothstep(0.08, 0.3, r));',
          // la stella: quattro punte sottili
          '  g += vS * (1.0 - smoothstep(0.0, 0.06, min(abs(q.x), abs(q.y)))) * (1.0 - r) * 0.9;',
          '  gl_FragColor = vec4(vC * g * vA, 1.0);',
          '}'
        ].join('\n')
      }));
      var meshLucine = new THREE.Points(geoLucine, matLucine); meshLucine.frustumCulled = false; meshLucine.renderOrder = 7;
      giostra.add(meshLucine);

      // ---------------------------------------------------------- uno stormo di uccellini (di giorno, col bel tempo)
      var NU = 7;
      var geoUccelli = (function () {
        var a = [];
        for (var b = 0; b < NU; b++) for (var lato = -1; lato <= 1; lato += 2) a.push(b, lato, 0, b, lato, 1, b, lato, 2);
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3));
        return tieni(g);
      })();
      var uUccelli = { fase: { value: 0 }, battito: { value: 0 }, vis: { value: 0 }, colore: { value: new V3() }, e1: { value: new V3(1, 0, 0) }, e2: { value: new V3(0, 1, 0) } };
      var matUccelli = tieni(new THREE.ShaderMaterial({
        uniforms: uUccelli, side: THREE.DoubleSide,
        vertexShader: [
          'uniform float fase; uniform float battito; uniform float vis; uniform vec3 e1; uniform vec3 e2;',
          'void main() {',
          '  float b = position.x, lato = position.y, ruolo = position.z;',
          // formazione a V: il primo davanti, gli altri dietro, a destra e a sinistra
          '  float riga = floor((b + 1.0) * 0.5);',
          '  float sx = (mod(b, 2.0) < 0.5 ? -1.0 : 1.0) * riga;',
          '  float ang = fase * 6.2832 - riga * 0.045;',
          '  vec3 su = normalize(e1 * cos(ang) + e2 * sin(ang));',
          '  vec3 avanti = normalize(-e1 * sin(ang) + e2 * cos(ang));',
          '  vec3 dx = cross(avanti, su);',
          '  vec3 c = su * 1.66 + dx * sx * 0.045 + su * sin(b * 1.7 + fase * 6.2832 * 9.0) * 0.008;',
          // battito d'ali (ogni uccellino col suo ritmo) alternato a brevi planate
          '  float fl = sin(battito * 6.2832 + b * 1.3) * (0.55 + 0.45 * sin(fase * 6.2832 * 5.0 + b));',
          '  vec3 p = c;',
          '  if (ruolo > 0.5 && ruolo < 1.5) p += dx * lato * 0.032 + su * fl * 0.016 - avanti * 0.006;',
          '  if (ruolo > 1.5) p += dx * lato * 0.006 - avanti * 0.016;',
          '  if (ruolo < 0.5) p += avanti * 0.01;',
          '  gl_Position = projectionMatrix * viewMatrix * vec4(p * step(0.02, vis), 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: ['precision highp float;', 'uniform vec3 colore;', 'void main() { gl_FragColor = vec4(colore, 1.0); }'].join('\n')
      }));
      var meshUccelli = new THREE.Mesh(geoUccelli, matUccelli); meshUccelli.frustumCulled = false; meshUccelli.renderOrder = 2;
      scena.add(meshUccelli);

      // ---------------------------------------------------------- il fulmine (raro e brevissimo, solo col temporale)
      var NFU = 14, posFulmine = new Float32Array(NFU * 6), geoFulmine = tieni(new THREE.BufferGeometry());
      geoFulmine.setAttribute('position', new THREE.BufferAttribute(posFulmine, 3));
      (function () { var ix = []; for (var i = 0; i < NFU - 1; i++) { var a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geoFulmine.setIndex(ix); })();
      var uFulmine = { luce: { value: 0 } };
      var matFulmine = tieni(new THREE.ShaderMaterial({
        uniforms: uFulmine, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'precision highp float; uniform float luce; void main() { gl_FragColor = vec4(vec3(0.8, 0.86, 1.0) * luce, 1.0); }'
      }));
      var meshFulmine = new THREE.Mesh(geoFulmine, matFulmine); meshFulmine.frustumCulled = false; meshFulmine.renderOrder = 9; meshFulmine.visible = false;
      scena.add(meshFulmine);
      var fulmineK = -1;
      // una saetta a zig zag dalla pancia di una nuvola giu' fino al prato (sempre uguale per lo stesso lampo)
      function costruisciFulmine(k, da) {
        var r = ctx.casuale(9000 + k), su = da.clone().normalize();
        var a = da.clone().addScaledVector(su, -0.05), b = su.clone();
        var lungo = b.clone().sub(a).normalize();
        var lat = new V3().crossVectors(lungo, cam.position.clone().sub(a).normalize()).normalize();
        var lat2 = new V3().crossVectors(lungo, lat).normalize(), off = 0;
        for (var i = 0; i < NFU; i++) {
          var f = i / (NFU - 1), c = a.clone().lerp(b, f);
          off = i === 0 || i === NFU - 1 ? 0 : off * 0.4 + (r() - 0.5) * 0.05;
          c.addScaledVector(lat, off).addScaledVector(lat2, (r() - 0.5) * 0.02);
          var w = 0.0042 * (1 - f * 0.45);
          posFulmine[i * 6] = c.x - lat.x * w; posFulmine[i * 6 + 1] = c.y - lat.y * w; posFulmine[i * 6 + 2] = c.z - lat.z * w;
          posFulmine[i * 6 + 3] = c.x + lat.x * w; posFulmine[i * 6 + 4] = c.y + lat.y * w; posFulmine[i * 6 + 5] = c.z + lat.z * w;
        }
        geoFulmine.attributes.position.needsUpdate = true;
      }

      // ---------------------------------------------------------- lucciole (notti d'estate col bel tempo) attorno alla casa
      var NL = Math.round(40 * qualita);
      var geoLucciole = (function () {
        var r = ctx.casuale(2468), pos = [], inf = [];
        for (var i = 0; i < NL; i++) {
          var d = dirDa(0.3 + r() * 0.5, r() * PI * 2), P = suolo(d, -(0.015 + r() * 0.06));
          pos.push(P.x, P.y, P.z); inf.push(r(), r(), r(), r());
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        g.setAttribute('seme', new THREE.BufferAttribute(new Float32Array(inf), 4));
        return tieni(g);
      })();
      var uLucciole = { vis: { value: 0 }, fasi: { value: new THREE.Vector4() }, px: uLucine.px };
      var matLucciole = tieni(new THREE.ShaderMaterial({
        uniforms: uLucciole, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: [
          'attribute vec4 seme; uniform float vis; uniform vec4 fasi; uniform float px;',
          'varying float vA;',
          'void main() {',
          '  float a = seme.x * 6.2832;',
          '  vec3 p = position + vec3(sin(fasi.x * 6.2832 + a), sin(fasi.y * 6.2832 + a * 1.7) * 0.6, cos(fasi.x * 6.2832 + a * 2.3)) * 0.025;',
          '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
          '  gl_Position = projectionMatrix * mv;',
          '  gl_PointSize = px * 0.03 / -mv.z;',
          '  float on = sin(fasi.z * 6.2832 + seme.y * 6.2832) * 0.5 + 0.5;',
          '  vA = vis * smoothstep(0.55, 0.95, on) * (0.5 + 0.5 * seme.z);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float; varying float vA;',
          'void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float g = exp(-r * r * 5.0) * 0.6 + (1.0 - smoothstep(0.05, 0.22, r));',
          '  gl_FragColor = vec4(vec3(0.75, 1.0, 0.35) * g * vA, 1.0); }'
        ].join('\n')
      }));
      var meshLucciole = new THREE.Points(geoLucciole, matLucciole); meshLucciole.frustumCulled = false; meshLucciole.renderOrder = 7;
      giostra.add(meshLucciole);

      // ---------------------------------------------------------- note musicali che escono dalla casa quando suona la musica
      var NM = 7;
      var geoNote = (function () {
        var r = ctx.casuale(1357), pos = [], inf = [], o = inCasa(new V3(-0.02, FB + 0.06, 0.02));
        for (var i = 0; i < NM; i++) { pos.push(o.x, o.y, o.z); inf.push(i / NM, r(), r(), r()); }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        g.setAttribute('seme', new THREE.BufferAttribute(new Float32Array(inf), 4));
        return tieni(g);
      })();
      var uNote = { vis: { value: 0 }, fase: { value: 0 }, px: uLucine.px, colore: { value: new V3() } };
      var matNote = tieni(new THREE.ShaderMaterial({
        uniforms: uNote, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: [
          'attribute vec4 seme; uniform float vis; uniform float fase; uniform float px;',
          'varying float vA; varying float vDoppia;',
          'void main() {',
          '  float vita = fract(fase + seme.x);',
          '  vec3 p = position + vec3(0.0, vita * 0.42, 0.0);',
          '  p += vec3(sin(vita * 5.0 + seme.y * 9.0) * 0.06 + (seme.z - 0.5) * 0.14, 0.0, cos(vita * 4.0 + seme.y * 7.0) * 0.05 + (seme.w - 0.5) * 0.1);',
          '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
          '  gl_Position = projectionMatrix * mv;',
          '  gl_PointSize = px * 0.075 / -mv.z;',
          '  vA = vis * sin(vita * 3.1416);',
          '  vDoppia = step(0.6, seme.y);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'uniform vec3 colore; varying float vA; varying float vDoppia;',
          'float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }',
          // una notina disegnata: testa ovale inclinata, gambo e bandierina (o due note legate)
          'void main() {',
          '  vec2 q = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);',
          '  float f = 0.0;',
          '  vec2 h1 = mat2(0.85, 0.53, -0.53, 0.85) * ((q - vec2(0.33, 0.26)) * vec2(1.0, 1.5));',
          '  f = max(f, 1.0 - smoothstep(0.1, 0.135, length(h1)));',
          '  f = max(f, 1.0 - smoothstep(0.022, 0.04, seg(q, vec2(0.43, 0.28), vec2(0.43, 0.82))));',
          '  if (vDoppia > 0.5) {',
          '    vec2 h2 = mat2(0.85, 0.53, -0.53, 0.85) * ((q - vec2(0.68, 0.36)) * vec2(1.0, 1.5));',
          '    f = max(f, 1.0 - smoothstep(0.1, 0.135, length(h2)));',
          '    f = max(f, 1.0 - smoothstep(0.022, 0.04, seg(q, vec2(0.78, 0.38), vec2(0.78, 0.9))));',
          '    f = max(f, 1.0 - smoothstep(0.035, 0.055, seg(q, vec2(0.43, 0.82), vec2(0.78, 0.9))));',
          '  } else {',
          '    f = max(f, 1.0 - smoothstep(0.022, 0.04, seg(q, vec2(0.43, 0.82), vec2(0.64, 0.6))));',
          '  }',
          '  float alone = exp(-dot(q - 0.5, q - 0.5) * 9.0) * 0.18;',
          '  gl_FragColor = vec4(colore * (f + alone) * vA, 1.0);',
          '}'
        ].join('\n')
      }));
      var meshNote = new THREE.Points(geoNote, matNote); meshNote.frustumCulled = false; meshNote.renderOrder = 7;
      giostra.add(meshNote);

      // ============================================================== ombre e passata finale
      var DIM_OMBRA = qualita < 0.8 ? 512 : 1024;
      var rtOmbra = tieni(new THREE.WebGLRenderTarget(DIM_OMBRA, DIM_OMBRA, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false }));
      rtOmbra.texture.generateMipmaps = false;
      uMondo.mappaOmbra.value = rtOmbra.texture; uMondo.dimOmbra.value = DIM_OMBRA;
      var camOmbra = new THREE.OrthographicCamera(-1.85, 1.85, 1.85, -1.85, 0.5, 12);
      var rt = tieni(new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false }));
      rt.texture.generateMipmaps = false;
      var uFinale = { tela: { value: rt.texture }, inv: { value: new THREE.Vector2(1 / W, 1 / H) }, rumore: { value: texRumore }, aspetto: { value: W / H } };
      var matFinale = tieni(new THREE.ShaderMaterial({
        uniforms: uFinale, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: [
          'precision highp float;',
          'uniform sampler2D tela; uniform vec2 inv; uniform sampler2D rumore; uniform float aspetto;',
          'varying vec2 vUv;',
          'float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }',
          // antialiasing: si cerca la direzione del bordo e si media lungo di essa (FXAA semplificato)
          'void main() {',
          '  vec3 cM = texture2D(tela, vUv).rgb;',
          '  float lM = luma(cM);',
          '  float lNO = luma(texture2D(tela, vUv + vec2(-1.0, 1.0) * inv).rgb);',
          '  float lNE = luma(texture2D(tela, vUv + vec2(1.0, 1.0) * inv).rgb);',
          '  float lSO = luma(texture2D(tela, vUv + vec2(-1.0, -1.0) * inv).rgb);',
          '  float lSE = luma(texture2D(tela, vUv + vec2(1.0, -1.0) * inv).rgb);',
          '  float lMin = min(lM, min(min(lNO, lNE), min(lSO, lSE)));',
          '  float lMax = max(lM, max(max(lNO, lNE), max(lSO, lSE)));',
          '  vec3 c = cM;',
          '  if (lMax - lMin > max(0.04, lMax * 0.12)) {',
          '    vec2 dir = vec2(-((lNO + lNE) - (lSO + lSE)), (lNO + lSO) - (lNE + lSE));',
          '    float rid = max((lNO + lNE + lSO + lSE) * 0.03125, 0.0078125);',
          '    float k = 1.0 / (min(abs(dir.x), abs(dir.y)) + rid);',
          '    dir = clamp(dir * k, vec2(-8.0), vec2(8.0)) * inv;',
          '    vec3 a = 0.5 * (texture2D(tela, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tela, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);',
          '    vec3 b = a * 0.5 + 0.25 * (texture2D(tela, vUv - dir * 0.5).rgb + texture2D(tela, vUv + dir * 0.5).rgb);',
          '    float lb = luma(b);',
          '    c = (lb < lMin || lb > lMax) ? a : b;',
          '  }',
          // vignettatura morbida
          '  vec2 v = (vUv - 0.5) * vec2(aspetto, 1.0);',
          '  float vg = 1.0 - smoothstep(0.35, 1.25, length(v) / max(1.0, aspetto) * 1.6);',
          '  c *= mix(0.72, 1.0, vg);',
          '  c += (texture2D(rumore, gl_FragCoord.xy / 256.0 + 0.5).g - 0.5) / 255.0;',
          '  gl_FragColor = vec4(c, 1.0);',
          '}'
        ].join('\n')
      }));
      var scenaFinale = new THREE.Scene();
      var meshFinale = new THREE.Mesh(geoCielo, matFinale); meshFinale.frustumCulled = false; scenaFinale.add(meshFinale);
      var camFinale = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      // ============================================================== camera e inquadratura
      var cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 60);
      var DIST = 7.5, ELEV = 33 * RAD;
      var RP = 100;                           // raggio del pianeta sullo schermo (px)
      var OFF_Y = 0;                          // spostamento verticale dell'inquadratura (px)
      var camDestra = new V3(1, 0, 0), camSu = new V3(0, 1, 0), camAvanti = new V3(0, 0, -1);
      function inquadra() {
        RP = Math.min(0.27 * H, 0.32 * W);
        var tanA = Math.tan(Math.asin(1 / DIST));
        var tanV = tanA * (H / 2) / RP;
        cam.fov = 2 * Math.atan(tanV) / RAD;
        cam.aspect = W / H;
        // il pianeta sta un po' sotto il centro: cosi' la casa, che sta in cima, e' poco sopra il centro dello schermo
        OFF_Y = W < H ? -0.035 * H : -0.075 * H;
        cam.setViewOffset(W, H, 0, OFF_Y, W, H);
        cam.updateProjectionMatrix();
        uNeve.pxScala.value = H / (2 * tanV) * 0.0075;
        uFinale.inv.value.set(1 / W, 1 / H); uFinale.aspetto.value = W / H;
      }
      inquadra();

      // ============================================================== dati della casa, seguiti con dolcezza
      var TIPI = ['sereno', 'poco_nuvoloso', 'nuvoloso', 'nebbia', 'pioggia', 'neve', 'temporale'];
      // per ogni tempo: copertura, quante nuvole, nuvole scure, pioggia, neve, nebbia, lampi, vento,
      // strato grigio che copre il cielo, luminosita' di quello strato
      var EFFETTI = {
        sereno: [0.06, 3, 0, 0, 0, 0, 0, 0.35, 0, 1],
        poco_nuvoloso: [0.3, 6.5, 0, 0, 0, 0, 0, 0.5, 0, 1],
        nuvoloso: [0.72, 11, 0.3, 0, 0, 0, 0, 0.65, 0.78, 0.82],
        nebbia: [0.4, 4, 0.1, 0, 0, 1, 0, 0.15, 0.45, 1.05],
        pioggia: [0.9, 12.5, 0.6, 1, 0, 0, 0, 0.85, 1, 0.42],
        neve: [0.75, 10, 0.15, 0, 1, 0, 0, 0.45, 0.92, 0.85],
        temporale: [1, 14, 0.85, 1, 0, 0, 1, 1, 1, 0.24]
      };
      var st = null;     // stato seguito: valori che inseguono i dati veri
      function bersagli() {
        var s = casa.sole || {}, o = casa.ora || {};
        var lat = num(casa.luogo && casa.luogo.lat, 45.46);
        var altS = num(s.altezza, -30), azS = num(s.azimut, 0);
        var fase = num(casa.luna && casa.luna.fase, 0.5);
        var luna = posLuna(altS, azS, lat, fase, o);
        var tipo = casa.meteo && casa.meteo.tipo;
        if (TIPI.indexOf(tipo) < 0) tipo = 'poco_nuvoloso';
        var pesi = TIPI.map(function (x) { return x === tipo ? 1 : 0; });
        var acc = num(casa.luci && casa.luci.accese, 0), tot = num(casa.luci && casa.luci.totali, 0);
        var fr = tot > 0 ? satura(acc / tot) : satura(acc / 8);
        var nfin = acc > 0 ? Math.max(1, fr * 8) : 0;
        // il camino fuma quando fa freddo (senza temperatura: da novembre a marzo)
        var temp = casa.meteo && casa.meteo.temp, mese = num(o.mese, 1);
        if (lat < 0) mese = (mese + 5) % 12 + 1;
        var freddo = typeof temp === 'number' && isFinite(temp) ? 1 - liscio(10, 17, temp) : (mese >= 11 || mese <= 3 ? 1 : 0);
        return { sole: dirAstro(altS, azS, lat), altS: altS, luna: dirAstro(luna.altezza, luna.azimut, lat), altL: luna.altezza,
          fase: fase, pesi: pesi, finestre: nfin, fumo: freddo, lat: lat, musica: casa.musica ? 1 : 0 };
      }
      // direzione verso un astro nel mondo: y su, -z verso sud (dietro il pianeta), -x verso est. Nell'emisfero sud si guarda a nord.
      function dirAstro(alt, az, lat) {
        var a = alt * RAD, A = (az + (lat < 0 ? 180 : 0)) * RAD;
        return new V3(-Math.cos(a) * Math.sin(A), Math.sin(a), Math.cos(a) * Math.cos(A));
      }
      // posizione della luna: dalla fase si ricava la longitudine rispetto al sole, poi l'altezza e l'azimut veri
      function posLuna(altS, azS, lat, fase, o) {
        var d = Date.UTC(num(o.anno, 2026), num(o.mese, 1) - 1, num(o.giorno, 1)) / 86400000 - 10957.5 + num(o.frazione, 0.5);
        var g = (357.529 + 0.98560028 * d) * RAD;
        var lamS = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
        var eps = 23.439 * RAD, lamM = lamS + fase * 2 * PI;
        var raS = Math.atan2(Math.cos(eps) * Math.sin(lamS), Math.cos(lamS));
        var raM = Math.atan2(Math.cos(eps) * Math.sin(lamM), Math.cos(lamM));
        var decM = Math.asin(Math.sin(eps) * Math.sin(lamM));
        var phi = lat * RAD, a = altS * RAD, A = azS * RAD;
        var hS = Math.atan2(-Math.sin(A) * Math.cos(a), Math.cos(phi) * Math.sin(a) - Math.sin(phi) * Math.cos(a) * Math.cos(A));
        var hM = hS - (raM - raS);
        var alt = Math.asin(Math.sin(phi) * Math.sin(decM) + Math.cos(phi) * Math.cos(decM) * Math.cos(hM));
        var az = Math.atan2(-Math.cos(decM) * Math.sin(hM), Math.cos(phi) * Math.sin(decM) - Math.sin(phi) * Math.cos(decM) * Math.cos(hM));
        return { altezza: alt / RAD, azimut: (az / RAD + 360) % 360 };
      }
      var ultimoCalcolo = -1e9, bers = null;
      function segui(t, dt) {
        // i bersagli si ricalcolano ogni tanto (la luna costa qualche funzione trigonometrica)
        if (!bers || Math.abs(t - ultimoCalcolo) > 2) { bers = bersagli(); ultimoCalcolo = t; }
        var b = bers;
        if (!st) {
          st = { sole: b.sole.clone(), altS: b.altS, luna: b.luna.clone(), altL: b.altL, fase: b.fase, pesi: b.pesi.slice(), finestre: b.finestre, fumo: b.fumo, musica: b.musica };
          return;
        }
        var k = 1 - Math.exp(-dt / 2.5), k2 = 1 - Math.exp(-dt / 4);
        st.sole.lerp(b.sole, k).normalize(); st.altS = mescola(st.altS, b.altS, k);
        st.luna.lerp(b.luna, k).normalize(); st.altL = mescola(st.altL, b.altL, k);
        st.fase = b.fase;
        for (var i = 0; i < st.pesi.length; i++) st.pesi[i] = mescola(st.pesi[i], b.pesi[i], k2);
        st.finestre = mescola(st.finestre, b.finestre, k);
        st.fumo = mescola(st.fumo, b.fumo, k2);
        st.musica = mescola(st.musica, b.musica, k);
      }
      // stagione: dal giorno dell'anno (emisfero sud: sei mesi dopo)
      var STAG = { foglie: 1, colFoglia: [0, 0, 0], fioritura: 0, fiori: 1, tinta: [1, 1, 1], giorno: -1, estate: 0 };
      function stagione() {
        var o = casa.ora || {};
        var anno = num(o.anno, 2026), g = (Date.UTC(anno, num(o.mese, 1) - 1, num(o.giorno, 1)) - Date.UTC(anno, 0, 1)) / 86400000;
        if (g === STAG.giorno) return;
        STAG.giorno = g;
        if (num(casa.luogo && casa.luogo.lat, 45) < 0) g = (g + 182) % 365;
        STAG.foglie = Math.max(0.0, liscio(68, 108, g) * (1 - liscio(300, 338, g)));
        var prim = lin(0x8fcf62), est = lin(0x5c9e48), aut = lin(0xe0852f), inv = lin(0xa0643a);
        var c = prim, k;
        if (g < 140) c = prim;
        else if (g < 170) { k = liscio(140, 170, g); c = [mescola(prim[0], est[0], k), mescola(prim[1], est[1], k), mescola(prim[2], est[2], k)]; }
        else if (g < 250) c = est;
        else if (g < 290) { k = liscio(250, 290, g); c = [mescola(est[0], aut[0], k), mescola(est[1], aut[1], k), mescola(est[2], aut[2], k)]; }
        else { k = liscio(305, 335, g); c = [mescola(aut[0], inv[0], k), mescola(aut[1], inv[1], k), mescola(aut[2], inv[2], k)]; }
        STAG.colFoglia = c;
        STAG.fioritura = liscio(72, 92, g) * (1 - liscio(118, 138, g)) * 0.5;
        STAG.fiori = liscio(75, 105, g) * (1 - liscio(255, 290, g));
        STAG.estate = liscio(150, 165, g) * (1 - liscio(235, 250, g));
        var tInv = [0.86, 0.9, 0.86], tEst = [1.0, 1.0, 0.92], tAut = [1.08, 0.97, 0.78];
        var w = g < 60 || g > 335 ? 0 : g < 120 ? liscio(60, 120, g) : g < 250 ? 1 : 1 - liscio(250, 335, g);
        var a = g > 230 && g < 335 ? Math.sin((g - 230) / 105 * PI) : 0;
        for (var i = 0; i < 3; i++) STAG.tinta[i] = mescola(mescola(tInv[i], tEst[i], w), tAut[i], a * 0.8);
      }

      // ============================================================== il disegno di ogni fotogramma
      var tmp = [0, 0, 0], tmp2 = [0, 0, 0], col3 = new V3();
      function set3(u, a, k) { k = k === undefined ? 1 : k; u.set(a[0] * k, a[1] * k, a[2] * k); }
      function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
      // posizione sullo schermo (in raggi del pianeta, dal suo centro) di un astro: angolo dalla sua direzione vista dalla
      // camera, distanza dal bordo dalla sua altezza (a 0 gradi sta sul bordo, sotto l'orizzonte finisce dietro il pianeta)
      function posSchermo(dir, alt, out) {
        var x = dir.dot(camDestra), y = dir.dot(camSu), l = Math.sqrt(x * x + y * y) || 1;
        var rho = alt >= 0 ? 1 + 0.98 * (1 - Math.exp(-alt / 16)) : 1 + alt / 20;
        out.x = x / l * rho; out.y = y / l * rho;
        return out;
      }
      var posS = new THREE.Vector2(), posL = new THREE.Vector2(), centroPx = new V3();
      var dirLuce = new V3(), dirS = new V3(), dirL = new V3(), dirN = new V3();
      // direzione della luce "da illustratore": arriva dalla parte dove l'astro e' disegnato attorno al pianeta, alta
      // sull'orizzonte della casa quanto l'astro (con un minimo), girata un po' verso di noi: cosi' la faccia del pianeta
      // che vediamo e' illuminata, le ombre cadono dalla parte giusta e all'alba e al tramonto si allungano
      var camDietro = new V3();
      function luceDa(pos2, alt, out) {
        var l = Math.sqrt(pos2.x * pos2.x + pos2.y * pos2.y) || 1, ux = pos2.x / l, uy = pos2.y / l;
        var alto = liscio(-2, 30, alt);
        // nello spazio della camera: x verso destra, y verso l'alto dello schermo, z verso di noi.
        // Sole alto: luce di tre quarti dall'alto (un po' da sinistra, come in fotografia); sole basso: radente dal suo lato.
        var lx = ux - 0.3 * Math.max(0, uy), ly = uy * mescola(0.3, 1.0, alto) - mescola(0.28, 0.0, alto), lz = mescola(0.4, 0.5, alto);
        camDietro.crossVectors(camDestra, camSu);
        return out.set(0, 0, 0).addScaledVector(camDestra, lx).addScaledVector(camSu, ly).addScaledVector(camDietro, lz).normalize();
      }
      var ultimoT = 0;

      function disegna(t, dt) {
        segui(t, dt || 0);
        stagione();
        var pesi = st.pesi, E = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], i;
        for (i = 0; i < TIPI.length; i++) { var e = EFFETTI[TIPI[i]]; for (var j = 0; j < 10; j++) E[j] += e[j] * pesi[i]; }
        var cop = E[0], nNubi = E[1], scuro = E[2], pio = E[3], nev = E[4], neb = E[5], tem = E[6], ven = E[7], strato = E[8], lumCop = E[9];
        var altS = st.altS, altL = st.altL;

        // ---- camera: un respiro lentissimo
        var el = ELEV + 1.2 * RAD * Math.sin((t % 97) / 97 * PI * 2), yaw = 2.0 * RAD * Math.sin((t % 131) / 131 * PI * 2);
        cam.position.set(Math.sin(yaw) * Math.cos(el) * DIST, Math.sin(el) * DIST, Math.cos(yaw) * Math.cos(el) * DIST);
        cam.lookAt(0, 0, 0);
        cam.updateMatrixWorld();
        // l'inquadratura scivola pianissimo di qualche pixel (in decine di minuti): niente resta fermo per ore
        cam.setViewOffset(W, H, Math.sin((t % 613) / 613 * PI * 2) * 0.012 * W, OFF_Y + Math.sin((t % 457) / 457 * PI * 2) * 0.01 * H, W, H);
        cam.updateProjectionMatrix();
        // riferimenti fissi (senza respiro) per le posizioni sullo schermo e per le nuvole
        camAvanti.set(0, -Math.sin(ELEV), -Math.cos(ELEV)); camDestra.set(1, 0, 0); camSu.set(0, Math.cos(ELEV), -Math.sin(ELEV));
        centroPx.set(0, 0, 0).project(cam);
        var rpx = Math.tan(Math.asin(1 / DIST)) / Math.tan(cam.fov * RAD / 2) * H / 2;
        uCielo.pianeta.value.set((centroPx.x * 0.5 + 0.5) * W, (centroPx.y * 0.5 + 0.5) * H, rpx);

        // ---- il pianeta gira: un giro ogni 4 minuti
        var giro = (t % 240) / 240 * PI * 2;
        giostra.rotation.y = giro; giostraOmbra.rotation.y = giro;

        // ---- colori del cielo dall'altezza del sole
        var fl = satura((1 - Math.cos(st.fase * 2 * PI)) / 2);            // quanta luna e' illuminata
        var lunaSu = liscio(-2, 4, altL), notte = 1 - liscio(-14, -4, altS), giorno = liscio(-4, 8, altS);
        var lunaLuce = Math.pow(fl, 1.5) * lunaSu * notte;
        ZENIT(altS, tmp); ORIZZ(altS, tmp2);
        // la luna rischiara un po' il cielo di notte
        tmp[0] += 0.006 * lunaLuce; tmp[1] += 0.01 * lunaLuce; tmp[2] += 0.025 * lunaLuce;
        tmp2[0] += 0.01 * lunaLuce; tmp2[1] += 0.016 * lunaLuce; tmp2[2] += 0.035 * lunaLuce;
        // tempo coperto: cielo piu' grigio e piu' scuro
        function grigio(c, k, scur) {
          var l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
          for (var q = 0; q < 3; q++) c[q] = mescola(c[q], l * (q === 2 ? 1.08 : 1.0), k) * (1 - scur);
        }
        // lo strato grigio del cielo coperto prende la luce del cielo sereno di quell'ora (piu' scuro con la pioggia)
        var lumO = tmp2[0] * 0.3 + tmp2[1] * 0.55 + tmp2[2] * 0.15, lumZ = tmp[0] * 0.3 + tmp[1] * 0.55 + tmp[2] * 0.15;
        var lc = (lumO * 0.7 + lumZ * 0.3) * lumCop;
        uCielo.cCopBasso.value.set(mescola(lc * 0.95, tmp2[0] * lumCop, 0.22), mescola(lc * 1.0, tmp2[1] * lumCop, 0.22), mescola(lc * 1.1, tmp2[2] * lumCop, 0.22));
        uCielo.cCopAlto.value.copy(uCielo.cCopBasso.value).multiplyScalar(0.78);
        grigio(tmp, cop * 0.35, scuro * 0.2); grigio(tmp2, cop * 0.4, scuro * 0.2);
        set3(uCielo.cZen.value, tmp); set3(uCielo.cOri.value, tmp2);
        uMondo.colZen.value.set(tmp[0], tmp[1], tmp[2]).lerp(uCielo.cCopAlto.value, strato);
        uMondo.colOri.value.set(tmp2[0], tmp2[1], tmp2[2]).lerp(uCielo.cCopBasso.value, strato);
        VERSO(altS, tmp); set3(uCielo.cVerso.value, tmp, 1 - cop * 0.75);
        ANTI(altS, tmp); set3(uCielo.cAnti.value, tmp, 1 - cop * 0.8);
        ATMO(altS, tmp); grigio(tmp, cop * 0.5, scuro * 0.4);
        tmp[0] += 0.02 * lunaLuce; tmp[1] += 0.03 * lunaLuce; tmp[2] += 0.06 * lunaLuce;
        var kAtmo = mescola(0.6, 0.42, liscio(6, 20, altS));
        kAtmo *= mescola(1, lumCop * 0.8, strato);
        set3(uCielo.cAtmo.value, tmp, kAtmo); set3(uMondo.colBordo.value, tmp, kAtmo * 0.9);
        uCielo.spessore.value = 0.07 + neb * 0.12;

        // ---- sole e luna sullo schermo
        posSchermo(st.sole, altS, posS); posSchermo(st.luna, altL, posL);
        var aloneSole = liscio(-9, 1, altS) * (1 - cop * 0.7);
        uCielo.sole.value.set(posS.x, posS.y, (1 - cop * 0.85) * (1 - strato) * liscio(-3, 0, altS), aloneSole * (1 - strato * 0.5));
        LUCE(Math.max(altS, -1), tmp); var ks = 0.32 / Math.max(0.3, Math.max(tmp[0], tmp[1], tmp[2]));
        set3(uCielo.cAloneSole.value, tmp, ks * mescola(1.45, 0.75, liscio(4, 20, altS)));
        uCielo.raggi.value.set((1 - cop) * (1 - strato) * (1 - neb) * liscio(-4, 1, altS) * (0.5 + 0.5 * (1 - liscio(8, 30, altS))), 1 - liscio(2, 11, altS));
        uCielo.cDisco.value.set(mescola(1.6, 1.4, giorno), mescola(0.6, 1.25, liscio(0, 20, altS)), mescola(0.25, 0.95, liscio(0, 25, altS)));
        uCielo.versoSole.value = Math.atan2(posS.x, posS.y);
        // luna: posizione, fase disegnata con la luce che arriva dalla parte del sole
        var vis = liscio(-2, 2, altL) * (1 - cop * 0.85) * (1 - strato) * (1 - neb * 0.85) * (giorno > 0.5 ? 0.55 : 1);
        uCielo.luna.value.set(posL.x, posL.y, vis, 0.068);
        var sx = posS.x - posL.x, sy = posS.y - posL.y, sl = Math.sqrt(sx * sx + sy * sy) || 1;
        var elong = st.fase * 2 * PI;   // 0 nuova, PI piena
        var se = Math.abs(Math.sin(elong)), ce = Math.cos(elong);
        uCielo.luceLuna.value.set(sx / sl * se, sy / sl * se, -ce);
        uCielo.cLuna.value.set(0.16, 0.19, 0.27).multiplyScalar(Math.pow(fl, 1.3) * (1 - giorno * 0.7));

        // ---- notte: stelle e Via Lattea (la luna e le nuvole le nascondono)
        var cielo = (1 - cop * 0.9) * (1 - strato);
        var stelle = notte * cielo * (1 - 0.45 * lunaLuce);
        var o = casa.ora || {}, giornoAnno = num(o.mese, 1) * 30.4 + num(o.giorno, 1);
        uCielo.notte.value.set(stelle, stelle * (1 - 0.7 * lunaLuce) * (1 - liscio(-16, -10, altS) * 0.6),
          -(num(o.frazione, 0) + giornoAnno / 365.25) * PI * 2, (t % 5) / 5);

        // ---- luce principale: il sole di giorno, la luna di notte (senza luna: un chiarore blu dall'alto)
        var wS = liscio(-7, -1.5, altS);
        luceDa(posS, altS, dirS);
        luceDa(posL, altL, dirL);
        dirN.set(-0.42, 0.72, 0.55).normalize();
        dirL.lerp(dirN, 1 - lunaSu).normalize();
        dirLuce.copy(dirS).multiplyScalar(wS).addScaledVector(dirL, 1 - wS).normalize();
        LUCE(altS, tmp);
        var kl = 0.6 * lunaLuce * (1 - wS), kn = 0.46 * notte * (1 - lunaLuce) * (1 - wS);
        var kCop = (1 - cop * 0.72 - scuro * 0.1) * mescola(1, Math.sqrt(lumCop), strato);
        uMondo.colLuce.value.set((tmp[0] + 0.55 * kl + 0.22 * kn) * kCop, (tmp[1] + 0.66 * kl + 0.3 * kn) * kCop, (tmp[2] + 0.95 * kl + 0.62 * kn) * kCop);
        uMondo.dirLuce.value.copy(dirLuce);
        // bagliore del crepuscolo sulle superfici rivolte verso il tramonto (anche a sole appena sceso)
        luceDa(posS, 0, uMondo.dirVerso.value);
        uMondo.dirVerso.value.y = 0.15; uMondo.dirVerso.value.normalize();
        VERSO(altS, tmp); set3(uMondo.colVerso.value, tmp, 0.35 * (1 - cop * 0.8) * (1 - liscio(4, 14, altS)));
        uMondo.forzaOmbra.value = (1 - cop * 0.75) * 0.88;
        CIELO(altS, tmp);
        tmp[0] += 0.03 * lunaLuce; tmp[1] += 0.04 * lunaLuce; tmp[2] += 0.07 * lunaLuce;
        grigio(tmp, cop * 0.6, scuro * 0.35);
        var kc = (mescola(0.62, 0.46, giorno) + cop * 0.38) * mescola(1, Math.sqrt(lumCop) * 0.95, strato);
        set3(uMondo.colCielo.value, tmp, kc);
        uMondo.colSuolo.value.set(tmp[0] * 0.26 + 0.006, tmp[1] * 0.3 + 0.008, tmp[2] * 0.2 + 0.005);
        // di notte i colori si spengono e virano al blu (come li vede l'occhio al buio)
        uMondo.notteK.value = notte * (1 - 0.5 * lunaLuce) * 0.62;
        uMondo.grigioK.value = strato * 0.38 + neb * 0.2;

        // ---- nuvole (vicine, 3D) e lontane (nel cielo)
        var luceN = uMondo.colLuce.value, cieloN = uMondo.colCielo.value, kN = mescola(0.45, 1, giorno);
        uNubi.cNubeLuce.value.set(luceN.x * 0.5 + cieloN.x * 0.95, luceN.y * 0.5 + cieloN.y * 0.95, luceN.z * 0.5 + cieloN.z * 0.95).multiplyScalar(kN);
        uNubi.cNubeOmbra.value.set(cieloN.x * 0.62 + 0.004, cieloN.y * 0.64 + 0.005, cieloN.z * 0.72 + 0.008).multiplyScalar(kN);
        uNubi.cNubeLuce.value.addScaledVector(uMondo.colVerso.value, 2.2 * (1 - strato));
        uNubi.cNubeLuce.value.lerp(col3.copy(uCielo.cCopBasso.value).multiplyScalar(1.3), strato * 0.85);
        uNubi.cNubeOmbra.value.lerp(col3.copy(uCielo.cCopAlto.value).multiplyScalar(0.62), strato * 0.85);
        uCielo.cNubeLuce.value.copy(uNubi.cNubeLuce.value).multiplyScalar(0.85);
        uCielo.cNubeOmbra.value.copy(uNubi.cNubeOmbra.value).multiplyScalar(0.8);
        uNubi.nebbia.value = neb;
        uCielo.meteo.value.set(cop * (1 - strato * 0.4), strato, neb, 0);
        var fr9 = (t % 300) / 300 * PI * 2;
        uCielo.fasi.value.set((t % 1800) / 1800 * 4, (t % 2400) / 2400, 0.06 * Math.sin(fr9), 0.06 * Math.cos(fr9 * 2));
        var base = [];
        for (i = 0; i < NN; i++) {
          var nb = NUBI[i], a = nb.a + nb.vel * (t % 100000);
          var cimaK = liscio(Math.cos(55 * RAD), Math.cos(15 * RAD), Math.cos(a));     // vicino alla cima: dietro la casa
          var rho = nb.rho + 0.22 * cimaK, zz = mescola(nb.z, -0.85, cimaK);
          var x = Math.sin(a) * rho, y = Math.cos(a) * rho;
          var p = new V3().addScaledVector(camDestra, x).addScaledVector(camSu, y).addScaledVector(camAvanti, -zz);
          var dd = p.length(); if (dd < 1.38) p.multiplyScalar(1.38 / dd);
          var cresc = satura(nNubi - i);
          var resp = 1 + 0.06 * Math.sin((t % 60) / 60 * PI * 2 + nb.ph);
          var dim = nb.dim * (1 + cop * 0.35) * resp * Math.pow(cresc, 0.7);
          nPos[i].set(p.x, p.y, p.z, dim);
          // direzione di marcia (tangente all'orbita)
          var tg = new V3().addScaledVector(camDestra, Math.cos(a)).addScaledVector(camSu, -Math.sin(a));
          nAsse[i].set(tg.x, tg.y, tg.z, scuro);
          base.push(p);
        }

        // ---- lampi (temporale): rari e brevi, a orari fissi nel tempo t
        var lampo = 0, quale = -1, kk = -1, tau = 9;
        if (tem > 0.05) {
          var per = 37;
          kk = Math.floor(t / per); tau = t - (kk * per + hash(kk) * 22);
          if (tau >= 0 && tau < 0.5) {
            lampo = (Math.exp(-tau * 20) + (tau > 0.13 ? 0.7 * Math.exp(-(tau - 0.13) * 25) : 0)) * tem;
            quale = Math.floor(hash(kk + 7) * Math.max(1, Math.min(NN, nNubi)));
          }
        }
        uNubi.lampo.value = lampo; uNubi.lampoNube.value = quale;
        // la saetta si vede solo nei primi istanti dei due colpi del lampo
        if (quale >= 0 && fulmineK !== kk) { costruisciFulmine(kk, base[quale]); fulmineK = kk; }
        meshFulmine.visible = quale >= 0 && (tau < 0.08 || (tau > 0.13 && tau < 0.19));
        uFulmine.luce.value = 1.3 * tem;
        uMondo.stato.value.set(nev, pio, neb, lampo * 0.5);
        uCielo.meteo.value.w = lampo * 0.6;
        if (quale >= 0) { var pq = base[quale]; uCielo.lampoPos.value.set(pq.dot(camDestra), pq.dot(camSu)); }

        // ---- nebbia
        var lumC = uCielo.cOri.value;
        uMondo.colNebbia.value.set(lumC.x * 0.7 + 0.05, lumC.y * 0.7 + 0.05, lumC.z * 0.7 + 0.055).multiplyScalar(0.5 + 0.5 * giorno);
        uCielo.cNebbia.value.copy(uMondo.colNebbia.value);

        // ---- finestre, lampione, fumo
        var fin = st.finestre, buio = 1 - giorno * 0.65;
        var acc = [];
        for (i = 0; i < 8; i++) acc.push(satura(fin - i));
        uMondo.fin0.value.set(acc[0], acc[1], acc[2], acc[3]); uMondo.fin1.value.set(acc[4], acc[5], acc[6], acc[7]);
        uMondo.colFinestra.value.set(1.0, 0.62, 0.3).multiplyScalar(0.55 + 0.45 * buio);
        uMondo.accesoTot.value = satura(fin / 8) * buio;
        var lamp = 1 - liscio(-5, 3, altS);
        uMondo.lampione.value = lamp;
        for (i = 0; i < 8; i++) uAloni.accese.value[i] = acc[i] * buio;
        uAloni.accese.value[8] = lamp;
        uFumo.fumo.value = st.fumo * (1 - pio * 0.4);
        uFumo.faseFumo.value = (t % 9) / 9;

        // ---- il faro (si accende col lampione; nella nebbia i fasci si vedono di piu'), le lucine di Natale, gli uccellini
        uFaro.fase.value = (t % 9) / 9;
        uFaro.luce.value = lamp * (1 + neb * 0.8) * (1 - pio * 0.3);
        if (meshFaro) meshFaro.visible = uFaro.luce.value > 0.01;
        var mese = num(o.mese, 1), natale = (mese === 12 || (mese === 1 && num(o.giorno, 1) <= 6)) ? 1 : 0;
        uLucine.accese.value = natale * (1 - giorno * 0.9);
        uLucine.fase.value = (t % 5) / 5;
        uLucine.px.value = H / (2 * Math.tan(cam.fov * RAD / 2));
        meshLucine.visible = uLucine.accese.value > 0.01;
        var volo = giorno * (1 - pio) * (1 - tem) * (1 - nev) * (1 - neb) * (1 - strato * 0.7);
        uUccelli.vis.value = volo; meshUccelli.visible = volo > 0.02;
        uUccelli.fase.value = (t % 75) / 75; uUccelli.battito.value = (t % 0.45) / 0.45;
        uUccelli.e2.value.set(0, 0.92, -0.4).normalize();
        uUccelli.colore.value.set(0.11, 0.12, 0.15).multiplyScalar(0.7 + 0.3 * giorno);
        var lucc = STAG.estate * notte * (1 - pio) * (1 - nev) * (1 - tem) * (1 - cop * 0.4);
        uLucciole.vis.value = lucc; meshLucciole.visible = lucc > 0.01;
        uLucciole.fasi.value.set((t % 7) / 7, (t % 9) / 9, (t % 3.3) / 3.3, 0);
        uNote.vis.value = st.musica; meshNote.visible = st.musica > 0.01;
        uNote.fase.value = (t % 6) / 6;
        uNote.colore.value.set(1.0, 0.84, 0.5).multiplyScalar(0.55 + 0.45 * (1 - giorno));

        // ---- vento, acqua, stagione
        uMondo.vento.value.set((t % 3.7) / 3.7, (t % 5.3) / 5.3, 0.004 + 0.01 * ven, 0);
        uMondo.fasiAcqua.value.set((t % 40) / 40, (t % 55) / 55, 0, 0);
        uMondo.foglie.value = STAG.foglie; uMondo.fiori.value = STAG.fiori;
        set3(uMondo.colFoglia.value, STAG.colFoglia); uMondo.colFiore.value.set(0.95, 0.55, 0.66);
        uMondo.fioritura.value = STAG.fioritura; uMondo.tintaErba.value.set(STAG.tinta[0], STAG.tinta[1], STAG.tinta[2]);

        // ---- pioggia e neve
        uPioggia.quantita.value = pio * (0.6 + 0.4 * tem);
        uPioggia.faseCaduta.value.set((t % 0.9) / 0.9, (t % 0.75) / 0.75);
        uPioggia.colPioggia.value.set(0.7, 0.76, 0.86).multiplyScalar(mescola(0.32, 0.8, giorno) + lampo * 0.5);
        uNeve.quantita.value = nev;
        uNeve.faseNeve.value = (t % 14) / 14; uNeve.faseGiro.value.set((t % 4.3) / 4.3, (t % 6.1) / 6.1);
        uNeve.colNeve.value.set(0.85, 0.88, 0.95).multiplyScalar(0.45 + 0.55 * giorno + lunaLuce * 0.2);
        meshPioggia.visible = pio > 0.01; meshNeve.visible = nev > 0.01; meshFumo.visible = uFumo.fumo.value > 0.01;

        // ---- stella cadente (di notte e col cielo sereno): una ogni tanto
        var cad = -1;
        if (stelle > 0.3) {
          var pc = 41, kc2 = Math.floor(t / pc), tc0 = kc2 * pc + hash(kc2 + 3) * 25, tc = t - tc0;
          if (hash(kc2 + 11) < 0.75 && tc >= 0 && tc < 0.9) {
            cad = tc / 0.9;
            var ac = hash(kc2 + 5) * PI * 2, rc = 1.6 + hash(kc2 + 9) * 0.8;
            var ang2 = ac + PI * 0.5 + (hash(kc2 + 13) - 0.5) * 0.8;
            uCielo.cadente.value.set(Math.sin(ac) * rc, Math.cos(ac) * rc, Math.sin(ang2) * 0.6, Math.cos(ang2) * 0.6);
          }
        }
        uCielo.cadenteFase.value = cad;

        // ---- esposizione: di notte un po' piu' raccolta
        uMondo.esposizione.value = 1.0;
        uCielo.esposizione.value = 1.0;

        // ---- ombra: camera ortogonale che guarda dal sole (o dalla luna)
        camOmbra.position.copy(dirLuce).multiplyScalar(6);
        camOmbra.up.set(0, 1, 0);
        if (Math.abs(dirLuce.y) > 0.95) camOmbra.up.set(0, 0, 1);
        camOmbra.lookAt(0, 0, 0);
        camOmbra.updateMatrixWorld();
        uMondo.matOmbra.value.multiplyMatrices(camOmbra.projectionMatrix, camOmbra.matrixWorldInverse);

        // ---- tre passate: ombra, scena, finale
        renderer.setRenderTarget(rtOmbra);
        renderer.setClearColor(0xffffff, 1);
        renderer.clear(true, true, false);
        renderer.render(scenaOmbra, camOmbra);
        renderer.setClearColor(0x000000, 1);
        renderer.setRenderTarget(rt);
        renderer.render(scena, cam);
        renderer.setRenderTarget(null);
        renderer.render(scenaFinale, camFinale);
        ultimoT = t;
      }

      return {
        ridimensiona: function (w, h) {
          W = w; H = h;
          renderer.setSize(w, h, false);
          rt.setSize(w, h);
          inquadra();
        },
        disegna: disegna,
        distruggi: function () {
          cose.forEach(function (x) { try { x.dispose(); } catch (e) { /* gia' liberato */ } });
          cose = [];
          renderer.dispose();
        }
      };
    }
  });
})();

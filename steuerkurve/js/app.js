/* SteuerKurve – Oberfläche und Diagramm (SVG, ohne externe Bibliotheken) */
(function () {
  'use strict';

  var S = window.Steuer;
  var SPEICHER = 'steuerkurve.eingaben.v1';
  var THEMA = 'steuerkurve.thema';
  var $ = function (id) { return document.getElementById(id); };

  var fmtEur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  var fmtPct = new Intl.NumberFormat('de-DE', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var fmtNum = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
  var fmtPp = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function eur(v) { return fmtEur.format(Math.round(v) || 0); }
  function eurSigned(v) { var r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + fmtEur.format(Math.abs(r)); }
  function pct(v) { return fmtPct.format(v); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- Thema ---------- */
  function setThema(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEMA, t); } catch (e) { /* privat */ }
  }
  (function () {
    var t = null;
    try { t = localStorage.getItem(THEMA); } catch (e) { /* privat */ }
    if (!t) t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
  })();
  $('themeBtn').addEventListener('click', function () {
    setThema(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    render();
  });

  /* ---------- Eingaben ---------- */
  var FELDER = ['brutto', 'verlust', 'wk', 'kist', 'kvZusatz', 'kinderlos'];
  function ladeEingaben() {
    try {
      var d = JSON.parse(localStorage.getItem(SPEICHER) || 'null');
      if (!d) return;
      FELDER.forEach(function (f) {
        if (!(f in d)) return;
        if ($(f).type === 'checkbox') $(f).checked = !!d[f]; else $(f).value = d[f];
      });
    } catch (e) { /* ignorieren */ }
  }
  function speichereEingaben() {
    var d = {};
    FELDER.forEach(function (f) { d[f] = $(f).type === 'checkbox' ? $(f).checked : $(f).value; });
    try { localStorage.setItem(SPEICHER, JSON.stringify(d)); } catch (e) { /* privat */ }
  }
  function zahl(id, def) { var v = parseFloat($(id).value); return isFinite(v) ? v : def; }
  function eingabe() {
    return {
      brutto: Math.max(0, zahl('brutto', 0)),
      verlust: Math.max(0, zahl('verlust', 0)),
      werbungskosten: Math.max(0, zahl('wk', 0)),
      kistSatz: zahl('kist', 0),
      kvZusatz: Math.min(10, Math.max(0, zahl('kvZusatz', S.PARAMETER_2026.kvZusatzDurchschnitt))),
      kinderlos: $('kinderlos').checked,
      haushalt: { veranlagung: 'einzel', kinder: 0 }
    };
  }

  /* ---------- Kennzahlen ---------- */
  function renderKpis(v) {
    var ers = v.ersparnis;
    $('kpis').innerHTML =
      kpi('Netto ohne Verlust', eur(v.ohne.netto), eur(v.ohne.netto / 12) + ' / Monat', '') +
      kpi('Netto mit Verlust', eur(v.mit.netto), eur(v.mit.netto / 12) + ' / Monat', '') +
      kpi('Differenz', eurSigned(ers), eurSigned(ers / 12) + ' / Monat', 'hero') +
      kpi('Ersparnis je 100 € Verlust', v.mit.verlust > 0 ? eur(v.wirkungsquote * 100) : '–',
        'Grenzsteuersatz ' + pct(v.ohne.grenzsatz) + ' → ' + pct(v.mit.grenzsatz), '');
  }
  function kpi(t, wert, sub, cls) {
    return '<div class="kpi ' + cls + '"><small>' + esc(t) + '</small><b>' + esc(wert) + '</b><div class="sub">' + esc(sub) + '</div></div>';
  }

  /* ---------- Tabelle ---------- */
  function renderTabelle(v, e) {
    var o = v.ohne, m = v.mit;
    var zeilen = [
      ['Bruttogehalt', o.brutto, m.brutto, ''],
      ['− Sozialversicherung (AN-Anteil)', -o.sv.summe, -m.sv.summe, ''],
      ['Rentenversicherung 9,3 %', -o.sv.rv, -m.sv.rv, 'sub'],
      ['Arbeitslosenversicherung 1,3 %', -o.sv.av, -m.sv.av, 'sub'],
      ['Krankenversicherung ' + fmtPct.format((14.6 + e.kvZusatz) / 200), -o.sv.kv, -m.sv.kv, 'sub'],
      ['Pflegeversicherung ' + fmtPct.format(e.kinderlos ? 0.024 : 0.018), -o.sv.pv, -m.sv.pv, 'sub'],
      ['− Werbungskosten' + (o.wkIstPauschale ? ' (Pauschale)' : ''), -o.werbungskosten, -m.werbungskosten, ''],
      ['− Steuerlicher Verlust', -o.verlust, -m.verlust, ''],
      ['− Vorsorgeaufwendungen (abziehbar)', -o.vorsorge.summe, -m.vorsorge.summe, ''],
      ['− Sonderausgaben-Pauschbetrag', -o.sonderausgabenPauschale, -m.sonderausgabenPauschale, ''],
      ['= Zu versteuerndes Einkommen', o.zvE, m.zvE, 'sum'],
      ['Einkommensteuer', -o.est, -m.est, ''],
      ['Solidaritätszuschlag', -o.soli, -m.soli, ''],
      ['Kirchensteuer', -o.kist, -m.kist, ''],
      ['= Netto (Jahr)', o.netto, m.netto, 'sum'],
      ['Durchschnittssteuersatz (ESt / zvE)', o.durchschnittssatz, m.durchschnittssatz, 'pct'],
      ['Grenzsteuersatz (ESt)', o.grenzsatz, m.grenzsatz, 'pct'],
      ['Abgabenquote (SV + Steuern / Brutto)', o.abgabenquote, m.abgabenquote, 'pct']
    ];
    var html = '<thead><tr><th>Position</th><th>ohne Verlust</th><th>mit Verlust</th><th>Differenz</th></tr></thead><tbody>';
    zeilen.forEach(function (z) {
      var istPct = z[3] === 'pct';
      var f = istPct ? pct : eur;
      var d = z[2] - z[1];
      var leer = Math.abs(d) < (istPct ? 0.0005 : 0.5);
      var dTxt = leer ? '–' : istPct
        ? (d > 0 ? '+' : '−') + fmtPp.format(Math.abs(d) * 100) + ' Pp.'
        : eurSigned(d);
      // Farbe nur für Zeilen, die direkt das Netto verändern
      var neutral = istPct || leer || /versteuerndes|Verlust/.test(z[0]);
      var dCls = neutral ? '' : (d > 0 ? 'pos' : 'neg');
      html += '<tr class="' + (istPct ? '' : z[3]) + '"><td>' + esc(z[0]) + '</td><td>' + f(z[1]) + '</td><td>' + f(z[2]) + '</td><td class="' + dCls + '">' + dTxt + '</td></tr>';
    });
    $('tbl').innerHTML = html + '</tbody>';

    var notiz = '<b>So wirkt der Verlust:</b> Er senkt das zu versteuernde Einkommen um ' + eur(o.zvE - m.zvE) +
      '. Weil die Steuer progressiv ist, fällt die Ersparnis im obersten Tarifbereich an, in dem Ihr Einkommen liegt – nicht zum Durchschnittssteuersatz. ' +
      'Die Sozialversicherung ändert sich nicht, denn sie hängt nur am Bruttogehalt.';
    if (m.verlustUeberhang > 0) {
      notiz += '<br><b>Achtung:</b> ' + eur(m.verlustUeberhang) + ' des Verlusts übersteigen Ihre Einkünfte. Dieser Teil kann nur per Verlustrücktrag/-vortrag (§ 10d EStG) in anderen Jahren genutzt werden und ist hier nicht enthalten.';
    } else if (m.zvE === 0 && v.mit.verlust > 0) {
      notiz += '<br><b>Hinweis:</b> Das zu versteuernde Einkommen ist auf 0 € gesunken. Ein Teil des Verlusts verpufft im Grundfreibetrag, deshalb ist die Ersparnis je 100 € geringer.';
    }
    $('note').innerHTML = notiz;
  }

  /* ---------- Diagramm ---------- */
  var diagramm = null; // für Hover

  function niceMax(v) {
    var stufen = [60000, 80000, 100000, 120000, 150000, 200000, 250000, 300000, 400000, 500000, 750000, 1000000];
    for (var i = 0; i < stufen.length; i++) if (stufen[i] >= v) return stufen[i];
    return Math.ceil(v / 500000) * 500000;
  }
  function tickSchritt(max) {
    if (max <= 120000) return 20000;
    if (max <= 300000) return 50000;
    if (max <= 600000) return 100000;
    return 250000;
  }
  function kEuro(v) { return v === 0 ? '0' : fmtNum.format(v / 1000) + ' T€'; }

  function renderDiagramm(v) {
    var box = $('chart');
    var W = Math.max(300, box.clientWidth || 700);
    var H = W < 560 ? 300 : 380;
    var m = { l: 42, r: W < 560 ? 12 : 150, t: 40, b: 34 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var zvOhne = v.ohne.zvE, zvMit = v.mit.zvE;
    var xMax = niceMax(Math.max(90000, zvOhne * 1.3));
    var yMax = 0.5;
    var X = function (x) { return m.l + x / xMax * iw; };
    var Y = function (y) { return m.t + ih - y / yMax * ih; };

    var N = 360, pG = [], pD = [];
    for (var i = 0; i <= N; i++) {
      var x = xMax * i / N;
      pG.push([X(x), Y(S.grenzsteuersatz(x))]);
      pD.push([X(x), Y(S.durchschnittssteuersatz(x))]);
    }
    // Knickstellen exakt treffen
    [S.PARAMETER_2026.grundfreibetrag, S.PARAMETER_2026.zone2Ende, S.PARAMETER_2026.zone3Ende, S.PARAMETER_2026.zone4Ende].forEach(function (k) {
      if (k < xMax) { pG.push([X(k), Y(S.grenzsteuersatz(k))]); pG.push([X(k + 1), Y(S.grenzsteuersatz(k + 1))]); }
    });
    pG.sort(function (a, b) { return a[0] - b[0]; });
    var pfad = function (pts) { return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join('L'); };

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" font-family="inherit">';
    // Raster + y-Achse
    for (var yt = 0; yt <= yMax + 1e-9; yt += 0.1) {
      svg += '<line x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + Y(yt) + '" y2="' + Y(yt) + '" stroke="var(--grid)" stroke-width="1"/>';
      svg += '<text x="' + (m.l - 8) + '" y="' + (Y(yt) + 4) + '" text-anchor="end" font-size="11.5" fill="var(--mut)">' + Math.round(yt * 100) + ' %</text>';
    }
    // x-Achse
    var st = tickSchritt(xMax);
    for (var xt = 0; xt <= xMax; xt += st) {
      svg += '<text x="' + X(xt) + '" y="' + (m.t + ih + 20) + '" text-anchor="middle" font-size="11.5" fill="var(--mut)">' + kEuro(xt) + '</text>';
    }
    svg += '<line x1="' + m.l + '" x2="' + (m.l + iw) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="var(--axis)" stroke-width="1"/>';
    svg += '<text x="' + (m.l + iw) + '" y="' + (H - 1) + '" text-anchor="end" font-size="11" fill="var(--mut)">zu versteuerndes Einkommen</text>';

    // Ersparnisfläche unter dem Grenzsteuersatz zwischen zvE mit und ohne Verlust
    if (zvOhne > zvMit) {
      var fl = [[X(zvMit), Y(0)]];
      var schritte = Math.max(2, Math.round((zvOhne - zvMit) / xMax * N));
      for (var j = 0; j <= schritte; j++) {
        var xx = zvMit + (zvOhne - zvMit) * j / schritte;
        fl.push([X(xx), Y(S.grenzsteuersatz(xx))]);
      }
      [S.PARAMETER_2026.zone2Ende, S.PARAMETER_2026.zone3Ende, S.PARAMETER_2026.zone4Ende].forEach(function (k) {
        if (k > zvMit && k < zvOhne) { fl.push([X(k), Y(S.grenzsteuersatz(k))]); fl.push([X(k + 1), Y(S.grenzsteuersatz(k + 1))]); }
      });
      fl.sort(function (a, b) { return a[0] - b[0]; });
      fl.push([X(zvOhne), Y(0)]);
      svg += '<path d="' + pfad(fl) + 'Z" fill="var(--area-1)"/>';
    }

    // Kurven
    svg += '<path d="' + pfad(pD) + '" fill="none" stroke="var(--series-2)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    svg += '<path d="' + pfad(pG) + '" fill="none" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';

    // Markierungen vor/nach Verlust
    var marken = [{ x: zvOhne, txt: 'ohne Verlust', anchor: 'start', dx: 6 }];
    if (zvMit !== zvOhne) marken.push({ x: zvMit, txt: 'mit Verlust', anchor: 'end', dx: -6 });
    marken.forEach(function (mk) {
      var px = X(mk.x);
      svg += '<line x1="' + px + '" x2="' + px + '" y1="' + (m.t - 8) + '" y2="' + Y(0) + '" stroke="var(--mut)" stroke-width="1"/>';
      var anchor = mk.anchor, dx = mk.dx;
      if (anchor === 'start' && px + 110 > m.l + iw + m.r) { anchor = 'end'; dx = -6; }
      if (anchor === 'end' && px - 110 < 0) { anchor = 'start'; dx = 6; }
      svg += '<text x="' + (px + dx) + '" y="' + (m.t - 22) + '" text-anchor="' + anchor + '" font-size="12" font-weight="700" fill="var(--txt)">' + mk.txt + '</text>';
      svg += '<text x="' + (px + dx) + '" y="' + (m.t - 8) + '" text-anchor="' + anchor + '" font-size="11.5" fill="var(--mut)">' + eur(mk.x) + ' · ' + pct(S.grenzsteuersatz(mk.x)) + '</text>';
      svg += '<circle cx="' + px + '" cy="' + Y(S.grenzsteuersatz(mk.x)) + '" r="5" fill="var(--series-1)" stroke="var(--surface-1)" stroke-width="2"/>';
      svg += '<circle cx="' + px + '" cy="' + Y(S.durchschnittssteuersatz(mk.x)) + '" r="5" fill="var(--series-2)" stroke="var(--surface-1)" stroke-width="2"/>';
    });

    // Direktbeschriftung am Kurvenende (nur Desktop)
    if (m.r > 40) {
      var yG = Y(S.grenzsteuersatz(xMax)), yD = Y(S.durchschnittssteuersatz(xMax));
      if (Math.abs(yG - yD) < 30) { var mitte = (yG + yD) / 2; yG = mitte - 15; yD = mitte + 15; }
      svg += '<text x="' + (m.l + iw + 8) + '" y="' + (yG + 4) + '" font-size="12" fill="var(--txt)">Grenzsteuersatz</text>';
      svg += '<text x="' + (m.l + iw + 8) + '" y="' + (yD + 4) + '" font-size="12" fill="var(--txt)">Ø-Steuersatz</text>';
    }

    // Hover-Ebene
    svg += '<g id="hover" style="display:none"><line id="hLine" y1="' + m.t + '" y2="' + Y(0) + '" stroke="var(--mut)" stroke-width="1"/>' +
      '<circle id="hG" r="4.5" fill="var(--series-1)" stroke="var(--surface-1)" stroke-width="2"/>' +
      '<circle id="hD" r="4.5" fill="var(--series-2)" stroke="var(--surface-1)" stroke-width="2"/></g>';
    svg += '<rect id="hit" x="' + m.l + '" y="' + m.t + '" width="' + iw + '" height="' + ih + '" fill="transparent" style="cursor:crosshair"/>';
    svg += '</svg><div class="tip" id="tip"></div>';
    box.innerHTML = svg;
    diagramm = { X: X, Y: Y, m: m, iw: iw, xMax: xMax, W: W };
    bindeHover();
  }

  function bindeHover() {
    var hit = document.getElementById('hit');
    var svgEl = $('chart').querySelector('svg');
    function bewegen(ev) {
      var d = diagramm, r = svgEl.getBoundingClientRect();
      var skala = d.W / r.width;
      var px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) * skala;
      var x = Math.min(d.xMax, Math.max(0, (px - d.m.l) / d.iw * d.xMax));
      x = Math.round(x / 100) * 100;
      var g = S.grenzsteuersatz(x), ds = S.durchschnittssteuersatz(x);
      var hx = d.X(x);
      document.getElementById('hover').style.display = '';
      var l = document.getElementById('hLine'); l.setAttribute('x1', hx); l.setAttribute('x2', hx);
      var cg = document.getElementById('hG'); cg.setAttribute('cx', hx); cg.setAttribute('cy', d.Y(g));
      var cd = document.getElementById('hD'); cd.setAttribute('cx', hx); cd.setAttribute('cy', d.Y(ds));
      var tip = $('tip');
      tip.innerHTML = '<b>zvE ' + eur(x) + '</b>' +
        '<div class="row"><i class="dot" style="background:var(--series-1)"></i>Grenzsteuersatz ' + pct(g) + '</div>' +
        '<div class="row"><i class="dot" style="background:var(--series-2)"></i>Ø-Steuersatz ' + pct(ds) + '</div>' +
        '<div>Einkommensteuer ' + eur(S.einkommensteuer(x)) + '</div>';
      tip.style.display = 'block';
      var tx = hx / skala + 14;
      if (tx + tip.offsetWidth > r.width) tx = hx / skala - tip.offsetWidth - 14;
      tip.style.left = tx + 'px';
      var py = (ev.touches ? ev.touches[0].clientY : ev.clientY) - r.top;
      tip.style.top = Math.max(0, Math.min(r.height - tip.offsetHeight, py - tip.offsetHeight - 12)) + 'px';
    }
    function weg() { document.getElementById('hover').style.display = 'none'; $('tip').style.display = 'none'; }
    hit.addEventListener('mousemove', bewegen);
    hit.addEventListener('touchstart', bewegen, { passive: true });
    hit.addEventListener('touchmove', bewegen, { passive: true });
    hit.addEventListener('mouseleave', weg);
    hit.addEventListener('touchend', weg);
  }

  function renderErklaerung(v) {
    var o = v.ohne, m = v.mit;
    if (m.verlust <= 0) {
      $('explain').innerHTML = 'Tragen Sie einen erwarteten Verlust ein, um die Wirkung zu sehen. Ihr Grenzsteuersatz liegt bei <b>' + pct(o.grenzsatz) + '</b>, Ihr Durchschnittssteuersatz bei <b>' + pct(o.durchschnittssatz) + '</b>.';
      return;
    }
    $('explain').innerHTML = 'Ihr zu versteuerndes Einkommen sinkt von <b>' + eur(o.zvE) + '</b> auf <b>' + eur(m.zvE) + '</b>. ' +
      'Die blaue Fläche entspricht <b>' + eur(v.ersparnisEst) + '</b> weniger Einkommensteuer' +
      (v.ersparnisSoli + v.ersparnisKist >= 1 ? ', dazu <b>' + eur(v.ersparnisSoli + v.ersparnisKist) + '</b> Soli/Kirchensteuer' : '') +
      '. Jeder Euro Verlust spart hier im Schnitt <b>' + pct(v.wirkungsquote) + '</b> – deutlich mehr als Ihr Durchschnittssteuersatz von ' + pct(o.durchschnittssatz) + '.';
  }

  /* ---------- Ablauf ---------- */
  var letzte = null;
  function render() {
    var e = eingabe();
    var v = S.vergleich(e);
    letzte = v;
    renderKpis(v);
    renderDiagramm(v);
    renderErklaerung(v);
    renderTabelle(v, e);
  }

  ladeEingaben();
  $('form').addEventListener('input', function () { speichereEingaben(); render(); });
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (letzte) renderDiagramm(letzte); }, 120); });
  render();
})();

/*
 * SteuerKurve – Rechenkern (Veranlagungsjahr 2026)
 *
 * Reine Funktionen ohne DOM, damit sie im Browser und in Node (Tests) laufen.
 * Vereinfachte Modellrechnung für Angestellte in der gesetzlichen
 * Sozialversicherung. Keine Steuerberatung.
 *
 * Haushalt: Einzel- oder Zusammenveranlagung (Splitting), Kinder mit
 * Günstigerprüfung Kindergeld/Kinderfreibeträge, Entlastungsbetrag für
 * Alleinerziehende, PV-Beitrag nach Kinderzahl.
 */
(function (root) {
  'use strict';

  var P2026 = {
    jahr: 2026,
    // § 32a EStG (VZ 2026)
    grundfreibetrag: 12348,
    zone2Ende: 17799,
    zone3Ende: 69878,
    zone4Ende: 277825,
    // § 3 SolZG 2026: Freigrenze auf die Einkommensteuer
    soliFreigrenze: 20350,
    soliSatz: 0.055,
    soliMilderung: 0.119,
    // Pauschalen
    werbungskostenPauschale: 1230, // § 9a Nr. 1a EStG
    sonderausgabenPauschale: 36, // § 10c EStG (Einzelveranlagung)
    hoechstSonstigeVorsorge: 1900, // § 10 Abs. 4 EStG (Arbeitnehmer)
    // Sozialversicherung 2026 (Arbeitnehmeranteile)
    bbgRV: 101400, // Renten- und Arbeitslosenversicherung, jährlich
    bbgKV: 69750, // Kranken- und Pflegeversicherung, jährlich
    rvSatz: 0.186,
    avSatz: 0.026,
    kvSatz: 0.146,
    kvZusatzDurchschnitt: 2.9, // Prozent
    pvSatz: 0.036,
    pvKinderlosZuschlag: 0.006, // trägt das Mitglied allein
    pvKinderAbschlag: 0.0025, // je Kind ab dem 2. (unter 25), max. 4
    kvKrankengeldAbschlag: 0.04, // § 10 Abs. 1 Nr. 3 Buchst. a S. 4 EStG
    // Kinder 2026 (§ 32 Abs. 6 EStG, § 66 EStG, § 24b EStG) – Beträge je Elternteil
    kinderfreibetrag: 3414,
    beaFreibetrag: 1464,
    kindergeldMonat: 259,
    entlastungAlleinerziehend: 4260,
    entlastungJeWeiteresKind: 240,
    kirchgeldAbZvE: 50000 // erste Stufe der Kirchgeldtabellen (gemeinsames zvE)
  };

  /** Tarifliche Einkommensteuer nach § 32a Abs. 1 EStG (Grundtabelle), ganze Euro. */
  function tarifGrund(zvE, p) {
    p = p || P2026;
    var x = Math.floor(Math.max(0, zvE));
    var st;
    if (x <= p.grundfreibetrag) st = 0;
    else if (x <= p.zone2Ende) {
      var y = (x - p.grundfreibetrag) / 10000;
      st = (914.51 * y + 1400) * y;
    } else if (x <= p.zone3Ende) {
      var z = (x - p.zone2Ende) / 10000;
      st = (173.10 * z + 2397) * z + 1034.87;
    } else if (x <= p.zone4Ende) st = 0.42 * x - 11135.63;
    else st = 0.45 * x - 19470.38;
    return Math.floor(st);
  }

  /** Einkommensteuer je nach Veranlagung (Splitting: 2 × Tarif(zvE/2)). */
  function einkommensteuer(zvE, veranlagung, p) {
    if (veranlagung === 'zusammen') return 2 * tarifGrund(Math.floor(zvE / 2), p);
    return tarifGrund(zvE, p);
  }

  /** Stetiger Grenzsteuersatz (Ableitung der Tarifformel) für Diagramme. */
  function grenzsteuersatz(zvE, veranlagung, p) {
    p = p || P2026;
    var x = veranlagung === 'zusammen' ? zvE / 2 : zvE;
    if (x <= p.grundfreibetrag) return 0;
    if (x <= p.zone2Ende) return (2 * 914.51 * ((x - p.grundfreibetrag) / 10000) + 1400) / 10000;
    if (x <= p.zone3Ende) return (2 * 173.10 * ((x - p.zone2Ende) / 10000) + 2397) / 10000;
    if (x <= p.zone4Ende) return 0.42;
    return 0.45;
  }

  /** Stetiger (ungerundeter) Tarifbetrag – nur für glatte Durchschnittskurven. */
  function durchschnittssteuersatz(zvE, veranlagung, p) {
    if (zvE <= 0) return 0;
    return einkommensteuer(zvE, veranlagung, p) / zvE;
  }

  function soli(est, veranlagung, p) {
    p = p || P2026;
    var grenze = p.soliFreigrenze * (veranlagung === 'zusammen' ? 2 : 1);
    if (est <= grenze) return 0;
    var s = Math.min(est * p.soliSatz, (est - grenze) * p.soliMilderung);
    return Math.floor(s * 100) / 100;
  }

  function kirchensteuer(est, satzProzent) {
    return Math.floor(est * (satzProzent || 0)) / 100;
  }

  /**
   * Arbeitnehmer-Satz Pflegeversicherung (§ 55 SGB XI):
   * kinderlos ab 23: +0,6 %-Pkt.; Eltern ab dem 2. Kind (unter 25) −0,25 %-Pkt. je Kind, max. 4 Kinder Abschlag.
   */
  function pvSatzAN(kinder, kinderlos, p) {
    p = p || P2026;
    var satz = p.pvSatz / 2;
    if (kinder > 0) satz -= p.pvKinderAbschlag * Math.min(Math.max(kinder - 1, 0), 4);
    else if (kinderlos) satz += p.pvKinderlosZuschlag;
    return satz;
  }

  /** Arbeitnehmeranteile zur Sozialversicherung (Jahr). */
  function sozialversicherung(brutto, opt, p) {
    p = p || P2026;
    var zusatz = (opt.kvZusatz == null ? p.kvZusatzDurchschnitt : opt.kvZusatz) / 100;
    var bRV = Math.min(brutto, p.bbgRV);
    var bKV = Math.min(brutto, p.bbgKV);
    var rv = bRV * p.rvSatz / 2;
    var av = bRV * p.avSatz / 2;
    var kv = bKV * (p.kvSatz + zusatz) / 2;
    var pv = bKV * pvSatzAN(opt.kinder || 0, opt.kinderlos, p);
    return { rv: rv, av: av, kv: kv, pv: pv, summe: rv + av + kv + pv };
  }

  /** Abziehbare Vorsorgeaufwendungen einer Person (§ 10 EStG, vereinfacht). */
  function vorsorgeaufwand(sv, p) {
    p = p || P2026;
    var alters = sv.rv; // AN-Anteil seit 2023 voll abziehbar
    var basis = sv.kv * (1 - p.kvKrankengeldAbschlag) + sv.pv;
    var sonstige = Math.max(basis, Math.min(p.hoechstSonstigeVorsorge, sv.kv + sv.pv + sv.av));
    return { alters: alters, sonstige: sonstige, summe: alters + sonstige };
  }

  /** Einkünfte aus nichtselbständiger Arbeit einer Person inkl. SV und Vorsorge. */
  function person(brutto, werbungskosten, opt, p) {
    brutto = Math.max(0, brutto || 0);
    var sv = sozialversicherung(brutto, opt, p);
    // Pauschale höchstens bis zur Höhe des Bruttos; höhere tatsächliche WK dürfen Einkünfte negativ machen
    var wkIstPauschale = !((werbungskosten || 0) > p.werbungskostenPauschale);
    var wk = wkIstPauschale ? Math.min(brutto, p.werbungskostenPauschale) : werbungskosten;
    return {
      brutto: brutto, sv: sv, werbungskosten: wk, wkIstPauschale: wkIstPauschale,
      einkuenfte: brutto - wk, vorsorge: vorsorgeaufwand(sv, p)
    };
  }

  function summeSV(a, b) {
    if (!b) return a;
    return { rv: a.rv + b.rv, av: a.av + b.av, kv: a.kv + b.kv, pv: a.pv + b.pv, summe: a.summe + b.summe };
  }

  /**
   * Anteil der gemeinsamen ESt, auf den Kirchensteuer erhoben wird.
   * Glaubensverschiedene Ehe (nur einer Mitglied): Aufteilung im Verhältnis der
   * Steuerbeträge nach Grundtarif auf die Summe der Einkünfte jedes Ehegatten
   * (Kirchensteuergesetze der Länder).
   */
  function kirchensteuerAnteil(kirche, zusammen, summeEinkuenfte, p) {
    if (kirche === 'keiner') return { anteil: 0 };
    if (!zusammen || kirche === 'beide') return { anteil: 1 };
    var a = tarifGrund(Math.max(0, summeEinkuenfte[0]), p);
    var b = tarifGrund(Math.max(0, summeEinkuenfte[1]), p);
    var anteilIch = a + b > 0 ? a / (a + b) : (summeEinkuenfte[0] >= summeEinkuenfte[1] ? 1 : 0);
    return { anteil: kirche === 'ich' ? anteilIch : 1 - anteilIch, estIch: a, estPartner: b };
  }

  /**
   * Besonderes Kirchgeld in glaubensverschiedener Ehe: möglich, wenn das Mitglied
   * die geringeren Einkünfte hat und das gemeinsame zvE die erste Tabellenstufe
   * erreicht. Nur Hinweis – Tabelle je Land/Kirche, hier nicht berechnet.
   */
  function kirchgeldHinweis(kirche, zusammen, summeEinkuenfte, zvE, p) {
    if (!zusammen || (kirche !== 'ich' && kirche !== 'partner')) return false;
    var mitglied = kirche === 'ich' ? summeEinkuenfte[0] : summeEinkuenfte[1];
    var anderer = kirche === 'ich' ? summeEinkuenfte[1] : summeEinkuenfte[0];
    return mitglied < anderer && zvE >= p.kirchgeldAbZvE;
  }

  /**
   * Gesamtrechnung für ein Szenario (Veranlagung).
   * eingabe: {
   *   brutto, werbungskosten, verlust, kvZusatz, kinderlos, kistSatz,
   *   haushalt: {
   *     veranlagung: 'einzel' | 'zusammen',
   *     partnerBrutto, partnerWerbungskosten,   // nur bei 'zusammen'
   *     kinder: 0..n,
   *     kfbZaehler: 0.5 | 1,                     // nur bei 'einzel' (zusammen immer 1)
   *     alleinerziehend: bool,                    // nur bei 'einzel' mit Kindern
   *     kirche: 'beide' | 'ich' | 'partner',      // nur bei 'zusammen' und kistSatz > 0
   *     verlustZuordnung: 'ich' | 'partner' | 'haelftig' // für die KiSt-Aufteilung
   *   } }
   */
  function berechne(eingabe, p) {
    p = p || P2026;
    var e = eingabe;
    var h = e.haushalt || {};
    var zusammen = h.veranlagung === 'zusammen';
    var ver = zusammen ? 'zusammen' : 'einzel';
    var kinder = Math.max(0, Math.floor(h.kinder || 0));
    var verlust = Math.max(0, e.verlust || 0);
    var svOpt = { kvZusatz: e.kvZusatz, kinderlos: e.kinderlos, kinder: kinder };

    var p1 = person(e.brutto, e.werbungskosten, svOpt, p);
    var p2 = zusammen ? person(h.partnerBrutto, h.partnerWerbungskosten, svOpt, p) : null;
    var personen = p2 ? [p1, p2] : [p1];
    var brutto = p1.brutto + (p2 ? p2.brutto : 0);
    var sv = summeSV(p1.sv, p2 && p2.sv);
    var wk = p1.werbungskosten + (p2 ? p2.werbungskosten : 0);
    var vorsorge = p1.vorsorge.summe + (p2 ? p2.vorsorge.summe : 0);

    var einkuenfte = p1.einkuenfte + (p2 ? p2.einkuenfte : 0);
    var gde = einkuenfte - verlust; // Verlustausgleich (bei Zusammenveranlagung auch zwischen Ehegatten)
    var verlustUeberhang = Math.max(0, -gde);

    var entlastung = (!zusammen && kinder > 0 && h.alleinerziehend)
      ? p.entlastungAlleinerziehend + p.entlastungJeWeiteresKind * (kinder - 1) : 0;
    var sap = p.sonderausgabenPauschale * (zusammen ? 2 : 1);

    // Kinder: Günstigerprüfung Kindergeld vs. Kinderfreibeträge (§ 31 EStG)
    var zaehler = zusammen ? 1 : (h.kfbZaehler === 1 ? 1 : 0.5);
    var kfbMoeglich = kinder * (p.kinderfreibetrag + p.beaFreibetrag) * 2 * zaehler;
    var kindergeld = kinder * p.kindergeldMonat * 12 * zaehler; // anzurechnender (eigener) Anteil

    // Kirchensteuer: wer ist Mitglied? (bei Ledigen: Mitglied, wenn ein Satz gewählt ist)
    var kistSatz = e.kistSatz || 0;
    var kirche = !kistSatz ? 'keiner' : (zusammen ? (h.kirche || 'beide') : 'ich');
    // Verlustzuordnung (nur für die Aufteilung der Kirchensteuer relevant)
    var zuordnung = h.verlustZuordnung || 'haelftig';
    var verlustIch = !zusammen ? verlust : zuordnung === 'ich' ? verlust : zuordnung === 'partner' ? 0 : verlust / 2;
    var summeEinkuenfte = [p1.einkuenfte - verlustIch, p2 ? p2.einkuenfte - (verlust - verlustIch) : 0];
    var kistAnteil = kirchensteuerAnteil(kirche, zusammen, summeEinkuenfte, p);

    function steuerlauf(basis) {
      var zvE = Math.max(0, Math.floor(basis));
      var zvEmitKfb = Math.max(0, zvE - kfbMoeglich);
      var estOhneKfb = einkommensteuer(zvE, ver, p);
      var estMitKfb = einkommensteuer(zvEmitKfb, ver, p);
      var vorteilKfb = estOhneKfb - estMitKfb;
      var fbg = kinder > 0 && vorteilKfb > kindergeld;
      // Soli und Kirchensteuer immer mit Kinderfreibeträgen (§ 3 Abs. 2 SolZG, § 51a EStG)
      var kistBasis = estMitKfb * kistAnteil.anteil;
      return {
        zvE: zvE, zvEmitKfb: zvEmitKfb, estOhneKfb: estOhneKfb, estMitKfb: estMitKfb,
        vorteilKfb: vorteilKfb, freibetragGuenstiger: fbg,
        // Festzusetzende ESt: bei Freibetrag wird das Kindergeld hinzugerechnet
        est: fbg ? estMitKfb + kindergeld : estOhneKfb,
        soli: soli(estMitKfb, ver, p),
        kistBasis: kistBasis,
        kist: kirchensteuer(kistBasis, kistSatz)
      };
    }

    // Kirchensteuer ist Sonderausgabe (§ 10 Abs. 1 Nr. 4 EStG) und ersetzt den Pauschbetrag,
    // wenn sie höher ist. Annahme: im Jahr wird etwa so viel gezahlt wie festgesetzt
    // (gleichbleibende Verhältnisse) → Fixpunkt-Iteration.
    var kistAbzug = 0, r = null;
    for (var i = 0; i < 12; i++) {
      r = steuerlauf(gde - entlastung - vorsorge - Math.max(sap, kistAbzug));
      if (Math.abs(r.kist - kistAbzug) < 0.5) break;
      kistAbzug = r.kist;
    }
    var sonderausgaben = Math.max(sap, kistAbzug);
    var zvE = r.zvE, zvEmitKfb = r.zvEmitKfb, estOhneKfb = r.estOhneKfb, estMitKfb = r.estMitKfb;
    var vorteilKfb = r.vorteilKfb, freibetragGuenstiger = r.freibetragGuenstiger;
    var est = r.est, solz = r.soli, kist = r.kist;
    var steuern = est + solz + kist;
    var netto = brutto - sv.summe - steuern + kindergeld;

    // Für Diagramm/Tarif: Einkommen, auf das der Tarif tatsächlich angewendet wird
    var zvETarif = freibetragGuenstiger ? zvEmitKfb : zvE;
    var estTarif = freibetragGuenstiger ? estMitKfb : estOhneKfb;

    return {
      veranlagung: ver,
      kinder: kinder,
      personen: personen,
      brutto: brutto,
      verlust: verlust,
      sv: sv,
      werbungskosten: wk,
      wkIstPauschale: personen.every(function (x) { return x.wkIstPauschale; }),
      einkuenfteNsA: einkuenfte,
      gesamtbetrag: gde,
      entlastungsbetrag: entlastung,
      vorsorge: { summe: vorsorge },
      sonderausgabenPauschale: sap,
      sonderausgaben: sonderausgaben,
      kistAlsSonderausgabe: kistAbzug > sap,
      kirche: kirche,
      kistAnteil: kistAnteil,
      kistBasis: r.kistBasis,
      kirchgeldMoeglich: kirchgeldHinweis(kirche, zusammen, summeEinkuenfte, zvE, p),
      zvE: zvE,
      kinderfreibetragMoeglich: kfbMoeglich,
      kinderfreibetrag: freibetragGuenstiger ? kfbMoeglich : 0,
      freibetragGuenstiger: freibetragGuenstiger,
      vorteilKinderfreibetrag: vorteilKfb,
      kindergeld: kindergeld,
      zvETarif: zvETarif,
      estTarif: estTarif,
      verlustUeberhang: verlustUeberhang,
      est: est,
      soli: solz,
      kist: kist,
      steuern: steuern,
      netto: netto,
      grenzsatz: grenzsteuersatz(zvETarif, ver, p),
      durchschnittssatz: zvETarif > 0 ? estTarif / zvETarif : 0,
      abgabenquote: brutto > 0 ? (sv.summe + steuern - kindergeld) / brutto : 0
    };
  }

  /** Vergleich ohne und mit Verlust. */
  function vergleich(eingabe, p) {
    var ohne = berechne(Object.assign({}, eingabe, { verlust: 0 }), p);
    var mit = berechne(eingabe, p);
    var ersparnis = mit.netto - ohne.netto;
    // Diagramm: beide Punkte auf gleicher Basis (Kinderfreibeträge wie ohne Verlust),
    // damit die Fläche die reine Tarifwirkung des Verlusts zeigt.
    var ver = ohne.veranlagung;
    var dOhne = ohne.zvETarif;
    var dMit = Math.max(0, mit.zvE - ohne.kinderfreibetrag);
    var diagramm = {
      ohne: dOhne, mit: dMit,
      grenzOhne: grenzsteuersatz(dOhne, ver, p), grenzMit: grenzsteuersatz(dMit, ver, p),
      ersparnis: einkommensteuer(dOhne, ver, p) - einkommensteuer(dMit, ver, p)
    };
    return {
      diagramm: diagramm,
      ohne: ohne,
      mit: mit,
      ersparnis: ersparnis,
      ersparnisEst: ohne.est - mit.est,
      ersparnisSoli: ohne.soli - mit.soli,
      ersparnisKist: ohne.kist - mit.kist,
      guenstigerWechsel: ohne.freibetragGuenstiger !== mit.freibetragGuenstiger,
      wirkungsquote: mit.verlust > 0 ? ersparnis / mit.verlust : 0
    };
  }

  var api = {
    PARAMETER_2026: P2026,
    tarifGrund: tarifGrund,
    einkommensteuer: einkommensteuer,
    grenzsteuersatz: grenzsteuersatz,
    durchschnittssteuersatz: durchschnittssteuersatz,
    soli: soli,
    kirchensteuer: kirchensteuer,
    kirchensteuerAnteil: kirchensteuerAnteil,
    pvSatzAN: pvSatzAN,
    sozialversicherung: sozialversicherung,
    vorsorgeaufwand: vorsorgeaufwand,
    berechne: berechne,
    vergleich: vergleich
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Steuer = api;
})(typeof self !== 'undefined' ? self : this);

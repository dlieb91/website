/*
 * SteuerKurve – Rechenkern (Veranlagungsjahr 2026)
 *
 * Reine Funktionen ohne DOM, damit sie im Browser und in Node (Tests) laufen.
 * Vereinfachte Modellrechnung für Angestellte in der gesetzlichen
 * Sozialversicherung. Keine Steuerberatung.
 *
 * Erweiterbar: `haushalt.veranlagung` ('einzel' | 'zusammen') und
 * `haushalt.kinder` sind bereits im Datenmodell vorgesehen. Der Tarif kennt das
 * Splittingverfahren schon; Kinderfreibeträge/Kindergeld (Günstigerprüfung)
 * folgen in einer späteren Ausbaustufe.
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
    kvKrankengeldAbschlag: 0.04 // § 10 Abs. 1 Nr. 3 Buchst. a S. 4 EStG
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

  /** Arbeitnehmeranteile zur Sozialversicherung (Jahr). */
  function sozialversicherung(brutto, opt, p) {
    p = p || P2026;
    var zusatz = (opt.kvZusatz == null ? p.kvZusatzDurchschnitt : opt.kvZusatz) / 100;
    var bRV = Math.min(brutto, p.bbgRV);
    var bKV = Math.min(brutto, p.bbgKV);
    var rv = bRV * p.rvSatz / 2;
    var av = bRV * p.avSatz / 2;
    var kv = bKV * (p.kvSatz + zusatz) / 2;
    var pv = bKV * (p.pvSatz / 2 + (opt.kinderlos ? p.pvKinderlosZuschlag : 0));
    return { rv: rv, av: av, kv: kv, pv: pv, summe: rv + av + kv + pv };
  }

  /** Abziehbare Vorsorgeaufwendungen in der Veranlagung (§ 10 EStG, vereinfacht). */
  function vorsorgeaufwand(sv, p) {
    p = p || P2026;
    var alters = sv.rv; // AN-Anteil seit 2023 voll abziehbar
    var basis = sv.kv * (1 - p.kvKrankengeldAbschlag) + sv.pv;
    var sonstige = Math.max(basis, Math.min(p.hoechstSonstigeVorsorge, sv.kv + sv.pv + sv.av));
    return { alters: alters, sonstige: sonstige, summe: alters + sonstige };
  }

  /**
   * Gesamtrechnung für ein Szenario.
   * eingabe: { brutto, verlust, werbungskosten, kvZusatz, kinderlos, kistSatz,
   *            haushalt: { veranlagung: 'einzel', kinder: 0 } }
   */
  function berechne(eingabe, p) {
    p = p || P2026;
    var e = eingabe;
    var veranlagung = (e.haushalt && e.haushalt.veranlagung) || 'einzel';
    var brutto = Math.max(0, e.brutto || 0);
    var verlust = Math.max(0, e.verlust || 0);

    var sv = sozialversicherung(brutto, e, p);
    // Pauschale höchstens bis zur Höhe des Bruttos; tatsächliche WK darüber dürfen Einkünfte negativ machen
    var wkIstPauschale = !((e.werbungskosten || 0) > p.werbungskostenPauschale);
    var wk = wkIstPauschale ? Math.min(brutto, p.werbungskostenPauschale) : e.werbungskosten;

    var einkuenfteNsA = brutto - wk;
    var gde = einkuenfteNsA - verlust; // horizontaler Verlustausgleich
    var vorsorge = vorsorgeaufwand(sv, p);
    var sap = p.sonderausgabenPauschale * (veranlagung === 'zusammen' ? 2 : 1);
    var zvEroh = gde - sap - vorsorge.summe;
    var zvE = Math.max(0, Math.floor(zvEroh));
    // Nicht ausgeglichener Verlust (Verlustrück-/-vortrag, § 10d EStG) – vereinfacht
    var verlustUeberhang = Math.max(0, -gde);

    var est = einkommensteuer(zvE, veranlagung, p);
    var solz = soli(est, veranlagung, p);
    var kist = kirchensteuer(est, e.kistSatz);
    var steuern = est + solz + kist;
    var netto = brutto - sv.summe - steuern;

    return {
      brutto: brutto,
      verlust: verlust,
      sv: sv,
      werbungskosten: wk,
      wkIstPauschale: wkIstPauschale,
      einkuenfteNsA: einkuenfteNsA,
      gesamtbetrag: gde,
      vorsorge: vorsorge,
      sonderausgabenPauschale: sap,
      zvE: zvE,
      verlustUeberhang: verlustUeberhang,
      est: est,
      soli: solz,
      kist: kist,
      steuern: steuern,
      netto: netto,
      grenzsatz: grenzsteuersatz(zvE, veranlagung, p),
      durchschnittssatz: durchschnittssteuersatz(zvE, veranlagung, p),
      abgabenquote: brutto > 0 ? (sv.summe + steuern) / brutto : 0
    };
  }

  /** Vergleich ohne und mit Verlust. */
  function vergleich(eingabe, p) {
    var ohne = berechne(Object.assign({}, eingabe, { verlust: 0 }), p);
    var mit = berechne(eingabe, p);
    var ersparnis = mit.netto - ohne.netto;
    return {
      ohne: ohne,
      mit: mit,
      ersparnis: ersparnis,
      ersparnisEst: ohne.est - mit.est,
      ersparnisSoli: ohne.soli - mit.soli,
      ersparnisKist: ohne.kist - mit.kist,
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
    sozialversicherung: sozialversicherung,
    vorsorgeaufwand: vorsorgeaufwand,
    berechne: berechne,
    vergleich: vergleich
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Steuer = api;
})(typeof self !== 'undefined' ? self : this);

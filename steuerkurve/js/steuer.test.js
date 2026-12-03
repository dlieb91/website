// Ausführen: node steuerkurve/js/steuer.test.js
const assert = require('assert');
const S = require('./steuer.js');

// Tarif 2026: Zonengrenzen und Stetigkeit
assert.strictEqual(S.tarifGrund(12348), 0);
assert.strictEqual(S.tarifGrund(17799), 1034);
assert.strictEqual(S.tarifGrund(69878), 18213);
assert.strictEqual(S.tarifGrund(69879), 18213);
assert.strictEqual(S.tarifGrund(277826), 105551);
assert.strictEqual(S.grenzsteuersatz(69879), 0.42);
assert.strictEqual(S.grenzsteuersatz(300000), 0.45);
// Splitting = 2 × Tarif(zvE/2)
assert.strictEqual(S.einkommensteuer(100000, 'zusammen'), 2 * S.tarifGrund(50000));

// Soli: Freigrenze 20.350 €, Milderungszone
assert.strictEqual(S.soli(20350), 0);
assert.ok(S.soli(21000) < 21000 * 0.055);
assert.strictEqual(S.soli(40000), 2200);

// Verlust wirkt zum Grenzsteuersatz und ändert die SV nicht
const v = S.vergleich({ brutto: 85000, verlust: 12000, kinderlos: true, kistSatz: 0 });
assert.strictEqual(v.ohne.sv.summe, v.mit.sv.summe);
assert.strictEqual(v.ohne.zvE - v.mit.zvE, 12000);
assert.ok(v.wirkungsquote > v.ohne.durchschnittssatz && v.wirkungsquote <= v.ohne.grenzsatz + 1e-9);

// Verlust größer als Einkünfte → zvE 0, Überhang ausgewiesen
const g = S.berechne({ brutto: 30000, verlust: 50000, kinderlos: true });
assert.strictEqual(g.zvE, 0);
assert.strictEqual(g.est, 0);
assert.ok(g.verlustUeberhang > 0);

// PV-Satz nach Kinderzahl
assert.strictEqual(S.pvSatzAN(0, true), 0.024);
assert.strictEqual(S.pvSatzAN(0, false), 0.018);
assert.strictEqual(S.pvSatzAN(1, true), 0.018);
assert.ok(Math.abs(S.pvSatzAN(3, true) - 0.013) < 1e-12);
assert.ok(Math.abs(S.pvSatzAN(7, true) - 0.008) < 1e-12);

// Splitting: Paar mit einem Verdiener zahlt weniger als Single
const single = S.berechne({ brutto: 85000, kinderlos: true });
const paar = S.berechne({ brutto: 85000, kinderlos: true, haushalt: { veranlagung: 'zusammen', partnerBrutto: 0 } });
assert.ok(paar.est < single.est);
assert.strictEqual(paar.sonderausgabenPauschale, 72);
// Partnergehalt erhöht zvE und SV
const paar2 = S.berechne({ brutto: 85000, kinderlos: true, haushalt: { veranlagung: 'zusammen', partnerBrutto: 40000 } });
assert.ok(paar2.zvE > paar.zvE && paar2.sv.summe > paar.sv.summe);

// Kinder: niedriges Einkommen → Kindergeld günstiger, hohes → Freibetrag
const klein = S.berechne({ brutto: 40000, haushalt: { veranlagung: 'zusammen', partnerBrutto: 0, kinder: 2 } });
assert.strictEqual(klein.freibetragGuenstiger, false);
assert.strictEqual(klein.kindergeld, 2 * 259 * 12);
const gross = S.berechne({ brutto: 200000, haushalt: { veranlagung: 'zusammen', partnerBrutto: 0, kinder: 2 } });
assert.strictEqual(gross.freibetragGuenstiger, true);
assert.strictEqual(gross.kinderfreibetrag, 2 * 9756);
assert.strictEqual(gross.est - gross.estTarif, gross.kindergeld); // Hinzurechnung
// Netto bei Freibetrag = Brutto − SV − ESt(mit KFB) − Soli − KiSt
assert.ok(Math.abs(gross.netto - (gross.brutto - gross.sv.summe - gross.estTarif - gross.soli - gross.kist)) < 1e-6);

// Ledig mit Kind: halber Freibetrag, Entlastungsbetrag nur wenn alleinerziehend
const ae = S.berechne({ brutto: 60000, haushalt: { kinder: 2, alleinerziehend: true } });
const nae = S.berechne({ brutto: 60000, haushalt: { kinder: 2, alleinerziehend: false } });
assert.strictEqual(ae.entlastungsbetrag, 4500);
assert.strictEqual(nae.zvE - ae.zvE, 4500);
assert.strictEqual(ae.kinderfreibetragMoeglich, 2 * 4878);
assert.strictEqual(ae.kindergeld, 2 * 259 * 6);

console.log('Alle Tests bestanden.');

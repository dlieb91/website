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

console.log('Alle Tests bestanden.');

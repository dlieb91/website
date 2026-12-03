# SteuerKurve by Zahlenkompass

Zeigt, wie ein erwarteter steuerlicher Verlust (z. B. aus Vermietung) bei einem Angestelltengehalt wirkt:
Grenz- und Durchschnittssteuersatz 2026 als Kurve, Markierung des zu versteuernden Einkommens ohne und mit Verlust,
die Steuerersparnis als Fläche sowie Netto ohne/mit Verlust inklusive Differenz.

Start: `index.html` im Browser öffnen (keine Installation, keine externen Bibliotheken). Eingaben werden lokal im Browser gespeichert.

## Berücksichtigt (Stand 2026)
- Einkommensteuertarif § 32a EStG 2026 (Grundfreibetrag 12.348 €), Solidaritätszuschlag (Freigrenze 20.350 €), Kirchensteuer 8 %/9 %
- Arbeitnehmer-Pauschbetrag 1.230 € oder höhere tatsächliche Werbungskosten, Sonderausgaben-Pauschbetrag 36 €
- Sozialversicherung (AN-Anteil): RV 18,6 %, AV 2,6 %, KV 14,6 % + Zusatzbeitrag, PV 3,6 % + Kinderlosenzuschlag 0,6 %;
  BBG RV/AV 101.400 €, KV/PV 69.750 €
- Abziehbare Vorsorgeaufwendungen (RV voll, Basis-KV mit 4 % Abschlag, PV, Höchstbetrag 1.900 € für sonstige, je Person)
- Haushalt: ledig (Grundtarif) oder verheiratet (Zusammenveranlagung, Splitting, zweites Gehalt)
- Kinder 0–6: Günstigerprüfung Kindergeld (259 €/Monat) vs. Kinderfreibeträge (9.756 € je Kind, ledig halb oder voll),
  Soli/Kirchensteuer stets mit Freibeträgen, Entlastungsbetrag für Alleinerziehende, PV-Abschlag ab dem 2. Kind
- Kirchensteuer bei Ehepaaren: beide / nur ich / nur Partner/in. Bei glaubensverschiedener Ehe Aufteilung der gemeinsamen ESt
  im Verhältnis der Grundtarif-Steuer auf die Einkünfte jedes Ehegatten; Verlust ist einem Partner oder beiden hälftig zuordenbar.
  Besonderes Kirchgeld wird nur als Hinweis angezeigt.
- Gezahlte Kirchensteuer als Sonderausgabe (ersetzt den Pauschbetrag, wenn höher), Annahme gleichbleibender Verhältnisse

## Aufbau
- `js/steuer.js` – Rechenkern ohne DOM (auch in Node nutzbar)
- `js/app.js` – Oberfläche und SVG-Diagramm
- `js/steuer.test.js` – Tests: `node steuerkurve/js/steuer.test.js`

Hinweis: Vereinfachte Modellrechnung, keine Steuer-, Rechts- oder Anlageberatung.

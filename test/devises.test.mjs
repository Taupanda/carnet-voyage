// La monnaie du convertisseur suit l'étape : pesos au Mexique, dollars du
// Belize, quetzals au Guatemala, dollars US au Salvador.
import test from "node:test";
import assert from "node:assert/strict";
import { ETAPES_DEFAUT, creerCalendrier, fusionnerEtapes } from "../lib/stages.js";
import { deviseDeLEtape, tauxUtiles, lireMontant, DEVISES, CODES } from "../lib/devises.js";

test("chaque étape a sa monnaie, connue du convertisseur", () => {
  const { stageForDate } = creerCalendrier(ETAPES_DEFAUT);
  assert.equal(deviseDeLEtape(stageForDate("2026-11-20")), "MXN");
  assert.equal(deviseDeLEtape(stageForDate("2026-11-28")), "BZD");
  assert.equal(deviseDeLEtape(stageForDate("2026-12-05")), "GTQ");
  assert.equal(deviseDeLEtape(stageForDate("2026-12-15")), "USD");
  assert.ok(ETAPES_DEFAUT.every((e) => DEVISES[e.devise]));
});

test("des dates d'étapes ajustées gardent la monnaie de l'étape", () => {
  const lignes = ETAPES_DEFAUT.map((e) => ({ n: e.n, nom: e.nom, debut: e.debut, fin: e.fin }));
  lignes[8].fin = "2026-11-24"; lignes[9].debut = "2026-11-25"; // arrivé au Belize un jour plus tôt
  const { stageForDate } = creerCalendrier(fusionnerEtapes(lignes));
  assert.equal(deviseDeLEtape(stageForDate("2026-11-25")), "BZD");
});

test("hors voyage ou monnaie inconnue : pesos", () => {
  assert.equal(deviseDeLEtape(null), "MXN");
  assert.equal(deviseDeLEtape({ devise: "XYZ" }), "MXN");
});

test("seuls nos taux, et seulement plausibles", () => {
  assert.deepEqual(tauxUtiles({ MXN: 20.1, BZD: "2.31", GTQ: 0, USD: -1, JPY: 170 }), { MXN: 20.1, BZD: 2.31 });
  assert.deepEqual(tauxUtiles(undefined), {});
  assert.deepEqual(CODES, ["MXN", "BZD", "GTQ", "USD"]);
});

test("les montants à la française", () => {
  assert.equal(lireMontant("12,5"), 12.5);
  assert.equal(lireMontant(" 1 200 "), 1200);
  assert.equal(lireMontant(""), null);
  assert.equal(lireMontant("abc"), null);
});

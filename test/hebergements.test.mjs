// Les nuits non renseignées reprennent l'hébergement de la nuit précédente ;
// un jour de trajet ou un changement d'étape reste à vérifier.
import test from "node:test";
import assert from "node:assert/strict";
import { nuitPrecedente, propositionsHebergement } from "../lib/hebergements.js";
import { ETAPES_DEFAUT } from "../lib/stages.js";

const entries = [
  { date: "2026-12-03", titre: "Arrivée", lieux: ["Flores"], hebergement: "Hostal Yaxha" },
  { date: "2026-12-04", titre: "Tikal", lieux: ["Tikal"], hebergement: "" },
  { date: "2026-12-05", titre: "Lac", lieux: ["Flores"], hebergement: null },
  { date: "2026-12-06", titre: "Bus de nuit", lieux: ["Antigua"], hebergement: "  ", trajets: [{ mode: "bus", km: 500 }] },
  { date: "2026-12-07", titre: "Antigua", lieux: ["Antigua"], hebergement: "Casa Cristina" },
  { date: "2026-12-08", titre: "Volcan", lieux: ["Acatenango"] },
];

test("la nuit précédente renseignée, même plusieurs jours avant", () => {
  assert.deepEqual(nuitPrecedente(entries, "2026-12-05"), { date: "2026-12-03", hebergement: "Hostal Yaxha" });
  assert.deepEqual(nuitPrecedente(entries, "2026-12-08"), { date: "2026-12-07", hebergement: "Casa Cristina" });
  assert.equal(nuitPrecedente(entries, "2026-12-03"), null);
});

test("une proposition par nuit vide ; jour de trajet à vérifier", () => {
  const p = propositionsHebergement(entries, ETAPES_DEFAUT);
  assert.deepEqual(p.map((x) => [x.date, x.hebergement, x.sure]), [
    ["2026-12-04", "Hostal Yaxha", true],
    ["2026-12-05", "Hostal Yaxha", true],
    ["2026-12-06", "Hostal Yaxha", false],
    ["2026-12-08", "Casa Cristina", true],
  ]);
  assert.equal(p[2].raison, "jour de trajet");
});

test("changement d'étape : à vérifier", () => {
  const p = propositionsHebergement([
    { date: "2026-12-12", hebergement: "Hotel Lago" },
    { date: "2026-12-13", lieux: ["San Salvador"] },
  ], ETAPES_DEFAUT);
  assert.equal(p[0].sure, false);
  assert.equal(p[0].raison, "autre étape");
});

test("rien à proposer sans nuit précédente", () => {
  assert.deepEqual(propositionsHebergement([{ date: "2026-09-08" }], ETAPES_DEFAUT), []);
});

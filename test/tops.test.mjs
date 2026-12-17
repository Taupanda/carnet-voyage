// Les tops du livre : structure sûre quoi que renvoie l'IA, repères chiffrés.
import test from "node:test";
import assert from "node:assert/strict";
import { nettoyerTops, reperesTops, carnetCompact, CATEGORIES_TOPS, PAR_TOP } from "../lib/tops.js";

test("réponse de l'IA nettoyée : catégories connues, cinq entrées au plus, dates valides", () => {
  const t = nettoyerTops({
    plats: [{ nom: " Tlayuda ", ou: "Oaxaca", quand: "2026-10-30", pourquoi: "La meilleure." }, { nom: "" }, ...Array(8).fill({ nom: "Taco" })],
    inconnue: [{ nom: "x" }],
    gens: "pas une liste",
    villes: [{ nom: "Izamal", quand: "15 nov" }],
  });
  assert.deepEqual(Object.keys(t), CATEGORIES_TOPS.map((c) => c.id));
  assert.equal(t.plats.length, PAR_TOP);
  assert.deepEqual(t.plats[0], { nom: "Tlayuda", ou: "Oaxaca", quand: "2026-10-30", pourquoi: "La meilleure." });
  assert.deepEqual(t.gens, []);
  assert.equal(t.villes[0].quand, null);
});

test("repères : nuits par logement, jours et humeur par lieu, jours avec chaque rencontre", () => {
  const posts = [
    { date: "2026-11-12", lieux: ["Mérida"], hebergement: "Nomadas", note_humeur: 4, note_energie: 4 },
    { date: "2026-11-13", lieux: ["Mérida"], hebergement: "Nomadas", note_humeur: 5, note_energie: 3 },
    { date: "2026-11-15", lieux: ["Izamal"], hebergement: " ", note_humeur: 2 },
  ];
  const r = reperesTops(posts, [{ id: 7, prenom: "Itzel", pays: "Mexique" }], [{ rencontre_id: 7 }, { rencontre_id: 7 }]);
  assert.deepEqual(r.logements, [{ nom: "Nomadas", nuits: 2, humeur: 4 }]);
  assert.deepEqual(r.lieux[0], { nom: "Mérida", jours: 2, humeur: 4 });
  assert.equal(r.rencontres[0].jours, 2);
});

test("carnet compact : une journée par bloc, avec ce qui compte", () => {
  const t = carnetCompact([{ date: "2026-11-15", day_number: 68, titre: "Izamal", lieux: ["Izamal"], recit: [{ activite: "Couvent", detail: "Tout jaune." }], anecdote: "Un\nDeux", note_humeur: 5 }]);
  assert.match(t, /## 2026-11-15 \(jour 68\) — Izamal — Izamal/);
  assert.match(t, /Récit : Couvent : Tout jaune\./);
  assert.match(t, /Anecdotes : Un \/ Deux/);
  assert.match(t, /humeur 5\/5/);
});

test("les catégories se regroupent par page selon leur longueur, sans être coupées", async () => {
  const { paquetsTops } = await import("../lib/tops.js");
  const cats = ["a", "b", "c", "d", "e"];
  const n = { a: 5, b: 1, c: 1, d: 5, e: 5 };
  const pages = paquetsTops(cats, (c) => n[c]);
  assert.deepEqual(pages.flat(), cats);
  assert.ok(pages.length < cats.length, "des catégories courtes partagent une page");
  assert.deepEqual(paquetsTops([], () => 0), []);
});

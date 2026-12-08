// Le contrôle qualité trouve les défauts qu'on a semés, et rien de plus sur
// un post complet.
import test from "node:test";
import assert from "node:assert/strict";
import { analyserCarnet } from "../lib/qualite.js";
import { ETAPES_DEFAUT } from "../lib/stages.js";

const complet = (date, extra = {}) => ({
  date, day_number: Math.round((Date.parse(date) - Date.parse("2026-09-08")) / 86400000),
  status: "published", titre: "Une journée", lieux: ["Mérida"], lat: 20.97, lng: -89.62,
  ouverture: "Résumé.", recit: [{ activite: "Marché", detail: "J'ai mangé." }], anecdote: "",
  photos: ["a.jpg"], photo_principale: "a.jpg", note_humeur: 4, note_energie: 3, note_sociale: 5, note_aventure: 2,
  hebergement: "Hostal", km_marche: 5, trajets: [], meteo: { code: 0 }, ...extra,
});
const parId = (r) => Object.fromEntries(r.controles.map((c) => [c.id, c.cas]));

test("un carnet propre ne remonte rien", () => {
  const etapes = [{ n: 1, nom: "Test", debut: "2026-09-08", fin: "2026-09-09" }];
  const r = analyserCarnet({
    entries: [complet("2026-09-08"), complet("2026-09-09", { photos: ["b.jpg"], photo_principale: "b.jpg" })],
    etapes, aujourdhui: "2026-09-10",
    depenses: [{ date: "2026-09-08", categorie: "repas", montant: 5 }, { date: "2026-09-09", categorie: "repas", montant: 5 }],
  });
  const avecCas = r.controles.filter((c) => c.cas.length).map((c) => c.id);
  assert.deepEqual(avecCas, []);
  assert.equal(r.resume.tauxComplet, 100);
  assert.equal(r.resume.joursEcoules, 2);
});

test("les défauts semés sont trouvés", () => {
  const entries = [
    complet("2026-11-12", { lieux: ["Merida"] }),
    complet("2026-11-13", { lieux: ["Mérida"], note_humeur: 3, note_energie: 3, note_sociale: 3, note_aventure: 3, hebergement: "" }),
    // Izamal, à 70 km, sans trajet ; photo principale perdue ; moment sans texte
    complet("2026-11-15", { lieux: ["Izamal"], lat: 20.93, lng: -89.02, photo_principale: "x.jpg", recit: [{ activite: "Couvent", detail: "" }] }),
    // coordonnées en Espagne, brouillon, numéro de jour faux
    complet("2026-11-16", { status: "draft", lieux: ["Valladolid"], lat: 41.65, lng: -4.72, day_number: 3 }),
    complet("2026-11-17", { anecdote: "Un iguane a volé mon pain sur la table.", recit: [{ activite: "x", detail: "Au petit-déj, un iguane a volé mon pain sur la table." }], photos: ["a.jpg"] }),
  ];
  const r = analyserCarnet({
    entries, etapes: ETAPES_DEFAUT, aujourdhui: "2026-11-18",
    rencontres: [{ id: 1, prenom: "Itzel" }, { id: 2, prenom: "itzel", lieu_rencontre: "Mérida", photo_url: "p.jpg" }],
    liens: [{ entry_date: "2026-11-12", rencontre_id: 2 }],
    depenses: [{ date: "2026-11-12", categorie: "repas", montant: 0 }, { date: "2026-11-30", categorie: "", montant: 10 }],
    notes: [{ date: "2026-11-13", texte: "cenote oublié", utilisee: false }],
  });
  const c = parId(r);
  assert.ok(c["jours-manquants"].some((x) => x.date === "2026-11-14"));
  assert.ok(!c["jours-manquants"].some((x) => x.date === "2026-11-18"), "aujourd'hui n'est pas en retard");
  assert.deepEqual(c["brouillons"].map((x) => x.date), ["2026-11-16"]);
  assert.deepEqual(c["numero-jour"].map((x) => x.date), ["2026-11-16"]);
  assert.deepEqual(c["moment-vide"].map((x) => x.date), ["2026-11-15"]);
  assert.deepEqual(c["principale"].map((x) => x.date), ["2026-11-15"]);
  assert.deepEqual(c["coords-hors-zone"].map((x) => x.date), ["2026-11-16"]);
  assert.ok(c["sauts"].length >= 1);
  assert.deepEqual(c["graphies"].map((x) => x.texte), ["Merida / Mérida"]);
  assert.deepEqual(c["notes-defaut"].map((x) => x.date), ["2026-11-13"]);
  assert.deepEqual(c["sans-hebergement"].map((x) => x.date), ["2026-11-13"]);
  assert.ok(c["trajets"].some((x) => x.date === "2026-11-15"));
  assert.deepEqual(c["repetitions"].map((x) => x.date), ["2026-11-17"]);
  assert.ok(c["photo-double"].some((x) => x.texte.includes("2026-11-17")));
  assert.deepEqual(c["rencontre-orpheline"].map((x) => x.texte), ["Itzel"]);
  assert.deepEqual(c["rencontre-sans-photo"].map((x) => x.texte), ["Itzel"]);
  assert.equal(c["rencontre-double"].length, 1);
  assert.equal(c["depense-bizarre"].length, 2);
  assert.ok(c["sans-depense"].some((x) => x.date === "2026-11-13"));
  assert.deepEqual(c["notes-oubliees"].map((x) => x.texte), ["cenote oublié"]);
  assert.ok(r.resume.erreurs > 0 && r.resume.manques > 0 && r.resume.conseils > 0);
});

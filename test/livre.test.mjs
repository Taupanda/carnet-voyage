// Le livre imprimé : chaque photo au plus grand, aucune sous la taille
// minimale (sinon page suivante), formats respectés, tout tient dans la page.
import test from "node:test";
import assert from "node:assert/strict";
import { dispositionPlanche, repartirPhotos, MIN_PHOTO, moyennesNotes, chiffresLivre, meteosFrequentes, avanceeEtape } from "../lib/livre.js";
import { meteoInfo } from "../lib/weather.js";

const PAGE = { largeur: 178, hauteur: 245, ecart: 2.5 };
const P = 4 / 3, V = 3 / 4; // paysage, portrait

function verifie(ratios, d) {
  const indices = d.rangs.flatMap((g) => g.photos.map((p) => p.index));
  assert.deepEqual(indices, ratios.map((_, i) => i), "toutes les photos, dans l'ordre");
  assert.ok(d.hauteur <= PAGE.hauteur + 1e-6, `planche de ${d.hauteur} mm pour ${PAGE.hauteur}`);
  for (const g of d.rangs) {
    const larg = g.photos.reduce((s, p) => s + p.largeur, 0) + PAGE.ecart * (g.photos.length - 1);
    assert.ok(larg <= PAGE.largeur + 1e-6, `rangée de ${larg} mm pour ${PAGE.largeur}`);
    for (const p of g.photos) assert.ok(Math.abs(p.largeur / g.hauteur - ratios[p.index]) < 1e-9, "format respecté");
  }
}
const aire = (d) => d.rangs.reduce((t, g) => t + g.photos.reduce((s, p) => s + p.largeur * g.hauteur, 0), 0);

test("portraits et paysages mêlés : tout tient, rien n'est déformé", () => {
  const ratios = [P, V, P, P, V, P];
  verifie(ratios, dispositionPlanche(ratios, PAGE));
});

test("pas de grande photo imposée : à 5 photos, aucune n'est un timbre-poste", () => {
  const d = dispositionPlanche([P, P, V, P, P], PAGE);
  assert.equal(d.tropPetite, false);
  for (const g of d.rangs) for (const p of g.photos) {
    assert.ok(g.hauteur >= MIN_PHOTO.hauteur && p.largeur >= MIN_PHOTO.largeur, `${Math.round(p.largeur)} × ${Math.round(g.hauteur)} mm`);
  }
  assert.ok(aire(d) / (PAGE.largeur * PAGE.hauteur) > 0.6, "la page est bien remplie");
});

test("trop de photos pour une page : signalé", () => {
  assert.equal(dispositionPlanche(Array(12).fill(P), PAGE).tropPetite, true);
});

test("une photo seule, même très haute, tient dans la page et la remplit", () => {
  const d = dispositionPlanche([9 / 16], PAGE);
  verifie([9 / 16], d);
  assert.ok(Math.abs(d.hauteur - PAGE.hauteur) < 1e-6);
});

test("un format inconnu est traité comme un paysage", () => {
  assert.equal(dispositionPlanche([NaN, P], PAGE).rangs.flatMap((g) => g.photos).length, 2);
});

test("répartition sur plusieurs pages : toutes visibles, parts équilibrées, ordre gardé", () => {
  const ratios = [P, V, P, P, V, P, P, V, P, P, V, P];
  const groupes = repartirPhotos(ratios, PAGE);
  assert.deepEqual(groupes.flat(), ratios.map((_, i) => i));
  assert.ok(groupes.length >= 2);
  const tailles = groupes.map((g) => g.length);
  assert.ok(Math.max(...tailles) - Math.min(...tailles) <= 1, `parts ${tailles.join(" + ")}`);
  for (const g of groupes) assert.equal(dispositionPlanche(g.map((i) => ratios[i]), PAGE).tropPetite, false);
});

test("peu de photos : une seule page", () => {
  assert.deepEqual(repartirPhotos([P, V, P], PAGE), [[0, 1, 2]]);
  assert.deepEqual(repartirPhotos([], PAGE), []);
});

test("les moyennes ignorent les jours non notés", () => {
  const m = moyennesNotes([{ note_humeur: 4, note_energie: 2 }, { note_humeur: 5 }, { note_humeur: null }]);
  assert.equal(m.note_humeur, 4.5);
  assert.equal(m.note_energie, 2);
  assert.equal(m.note_sociale, null);
});

test("les chiffres du voyage : étapes vues, marche et modes séparés", () => {
  const etapes = [{ n: 1, debut: "2026-09-08", fin: "2026-09-15" }, { n: 2, debut: "2026-09-16", fin: "2026-09-22" }];
  const posts = [
    { date: "2026-09-08", lieux: ["Mexico"], photos: ["a", "b"], km_marche: 10 },
    { date: "2026-09-16", lieux: ["Guanajuato", "Mexico"], photos: ["c"], km_marche: 5, trajets: [{ mode: "bus", km: 380 }] },
  ];
  const t = chiffresLivre(posts, { etapes, rencontres: 3, joursVoyage: 100 });
  const par = Object.fromEntries(t.map((x) => [x.l, x.n]));
  assert.equal(par["jours de voyage"], "100");
  assert.equal(par["étapes sur 2"], "2");
  assert.equal(par["villes et lieux"], "2");
  assert.equal(par["photos"], "3");
  assert.equal(par["rencontres"], "3");
  assert.equal(par["km à pied"], "15");
  assert.equal(par["km en bus"], "380");
  assert.ok(!t.some((x) => /total/.test(x.l)));
});

test("la météo la plus fréquente en tête", () => {
  const m = meteosFrequentes([{ meteo: { code: 0 } }, { meteo: { code: 61 } }, { meteo: { code: 0 } }, {}], meteoInfo);
  assert.deepEqual(m.map((x) => x.jours), [2, 1]);
  assert.ok(m[0].libelle.includes("Ensoleillé"));
});

test("l'avancée dans l'étape", () => {
  const etape = { debut: "2026-09-28", fin: "2026-10-01" };
  assert.deepEqual(avanceeEtape("2026-09-28", etape), { rang: 1, total: 4, avancee: 0 });
  assert.deepEqual(avanceeEtape("2026-10-01", etape), { rang: 4, total: 4, avancee: 1 });
  assert.equal(avanceeEtape("2026-09-29", etape).rang, 2);
});

test("le sommaire : un intertitre par étape, des pages qui ne débordent pas", async () => {
  const { decouperAgenda } = await import("../lib/livre.js");
  const etapes = [{ n: 1, debut: "2026-09-01", fin: "2026-09-30" }, { n: 2, debut: "2026-10-01", fin: "2026-10-31" }];
  const etapeDe = (d) => etapes.find((s) => d >= s.debut && d <= s.fin);
  const posts = Array.from({ length: 50 }, (_, i) => ({ date: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10) }));
  const pages = decouperAgenda(posts, etapeDe, { poids: 20, poidsEtape: 2 });
  assert.deepEqual(pages.flat().filter((x) => x.type === "jour").map((x) => x.post.date), posts.map((p) => p.date));
  for (const page of pages) {
    const charge = page.reduce((s, x) => s + (x.type === "etape" ? 2 : 1), 0);
    assert.ok(charge <= 20, `page de ${charge} lignes`);
    assert.equal(page[0].type, "etape", "chaque page s'ouvre sur son étape");
  }
  assert.ok(pages.some((pg) => pg.some((x) => x.type === "etape" && x.etape.n === 2 && !x.suite)));
});

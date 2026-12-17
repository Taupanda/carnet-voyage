// Les données de la carte : positions, trajets et transports, points
// d'intérêt plausibles, et le même contenu en GeoJSON.
import test from "node:test";
import assert from "node:assert/strict";
import { donneesCarte, nettoyerPOI, enGeoJSON } from "../lib/carte.js";

const etapes = [{ n: 9, nom: "Yucatán", debut: "2026-11-12", fin: "2026-11-25", couleur: "#22C1D6" }];
const posts = [
  { date: "2026-11-13", day_number: 66, titre: "Izamal", lieux: ["Izamal"], lat: 20.93, lng: -89.02, trajets: [{ mode: "bus", km: 70 }], hebergement: "Macan Ché" },
  { date: "2026-11-12", day_number: 65, titre: "Mérida", lieux: ["Mérida"], lat: 20.967, lng: -89.623, km_marche: 8 },
  { date: "2026-11-14", day_number: 67, titre: "Izamal encore", lieux: ["Izamal"], lat: 20.931, lng: -89.021 },
  { date: "2026-11-15", day_number: 68, titre: "Coordonnées fausses", lieux: ["?"], lat: 41.6, lng: -4.7 },
];

test("jours dans l'ordre, étape, transports ; coordonnées hors région écartées", () => {
  const d = donneesCarte(posts, etapes);
  assert.deepEqual(d.jours.map((j) => j.date), ["2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"]);
  assert.equal(d.jours[1].etape, 9);
  assert.deepEqual(d.jours[1].trajets, [{ mode: "bus", libelle: "Bus", km: 70 }]);
  assert.equal(d.jours[3].lat, null);
  assert.equal(d.voyage.debut, "2026-11-12");
});

test("un trajet par changement de lieu, avec ses modes ; rester sur place n'en est pas un", () => {
  const { trajets } = donneesCarte(posts, etapes);
  assert.equal(trajets.length, 1);
  assert.equal(trajets[0].de.lieu, "Mérida");
  assert.equal(trajets[0].vers.lieu, "Izamal");
  assert.deepEqual(trajets[0].modes, ["bus"]);
  assert.equal(trajets[0].km_saisis, 70);
  assert.ok(trajets[0].km_vol_oiseau > 55 && trajets[0].km_vol_oiseau < 70);
});

test("points d'intérêt : coordonnées plausibles, sans doublon", () => {
  const p = nettoyerPOI([
    { nom: "Convento de San Antonio", type: "monument", date: "2026-11-13", lat: "20.9308", lng: "-89.0186", certitude: "haute" },
    { nom: "convento de san antonio", date: "2026-11-13", lat: 20.93, lng: -89.02 },
    { nom: "Ailleurs", lat: 48.85, lng: 2.35 },
    { nom: "", lat: 20, lng: -89 },
    { nom: "Cenote", lat: 20.6, lng: -88.4, certitude: "peut-être" },
  ]);
  assert.deepEqual(p.map((x) => x.nom), ["Convento de San Antonio", "Cenote"]);
  assert.equal(p[0].lat, 20.9308);
  assert.equal(p[1].certitude, "moyenne");
});

test("GeoJSON : points des jours, lignes des trajets, points d'intérêt, en [lng, lat]", () => {
  const d = donneesCarte(posts, etapes);
  d.points_interet = nettoyerPOI([{ nom: "Convento", lat: 20.93, lng: -89.02 }]);
  const g = enGeoJSON(d);
  assert.equal(g.type, "FeatureCollection");
  const genres = g.features.map((f) => f.properties.genre);
  assert.equal(genres.filter((x) => x === "jour").length, 3);
  assert.equal(genres.filter((x) => x === "trajet").length, 1);
  assert.equal(genres.filter((x) => x === "point_interet").length, 1);
  assert.deepEqual(g.features[0].geometry.coordinates, [-89.623, 20.967]);
  assert.equal(g.features.find((f) => f.properties.genre === "trajet").properties.couleur, "#22C1D6");
});

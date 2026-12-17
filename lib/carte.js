// Les données géographiques du voyage, pour faire une carte ailleurs (par
// exemple en demandant à ChatGPT une carte interactive) : positions jour par
// jour, trajets et moyens de transport, étapes, et points d'intérêt cités
// dans les récits.

import { distanceKm, normaliseTrajets, modeInfo } from "./geo.js";

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const arrondi = (v, n = 5) => (v == null ? null : Math.round(v * 10 ** n) / 10 ** n);
// Mexique et Amérique centrale, larges : un point hors de là est une erreur.
export const dansLaRegion = (lat, lng) => lat != null && lng != null && lat > 5 && lat < 34 && lng > -120 && lng < -80;

export function donneesCarte(posts, etapes = []) {
  const etapeDe = (d) => etapes.find((s) => d >= s.debut && d <= s.fin) || null;
  const jours = [...(posts || [])].sort((a, b) => (a.date < b.date ? -1 : 1)).map((p) => {
    const lat = num(p.lat), lng = num(p.lng);
    const ok = dansLaRegion(lat, lng);
    return {
      date: p.date,
      jour: p.day_number ?? null,
      etape: etapeDe(p.date)?.n ?? null,
      titre: p.titre || "",
      lieux: p.lieux || [],
      lat: ok ? arrondi(lat) : null,
      lng: ok ? arrondi(lng) : null,
      hebergement: String(p.hebergement || "").trim() || null,
      km_marche: num(p.km_marche),
      trajets: normaliseTrajets(p.trajets).map((t) => ({ mode: t.mode, libelle: modeInfo(t.mode).label, km: t.km })),
    };
  });

  // Les déplacements d'une position à la suivante, avec les transports saisis
  // le jour d'arrivée. Une même ville d'un jour à l'autre n'est pas un trajet.
  const trajets = [];
  const places = jours.filter((j) => j.lat != null);
  for (let i = 1; i < places.length; i++) {
    const a = places[i - 1], b = places[i];
    const vol = distanceKm(a, b);
    if (vol == null || vol < 3) continue;
    trajets.push({
      du: a.date, au: b.date, etape: b.etape,
      de: { lieu: a.lieux[0] || null, lat: a.lat, lng: a.lng },
      vers: { lieu: b.lieux[0] || null, lat: b.lat, lng: b.lng },
      modes: [...new Set(b.trajets.map((t) => t.mode))],
      km_saisis: b.trajets.reduce((s, t) => s + t.km, 0) || null,
      km_vol_oiseau: Math.round(vol),
    });
  }

  return {
    voyage: { debut: etapes[0]?.debut ?? jours[0]?.date ?? null, fin: etapes[etapes.length - 1]?.fin ?? null, jours: jours.length },
    etapes: etapes.map((e) => ({ n: e.n, nom: e.nom, debut: e.debut, fin: e.fin, couleur: e.couleur })),
    jours,
    trajets,
    points_interet: [],
  };
}

// Les points d'intérêt proposés par l'IA : coordonnées plausibles seulement,
// sans doublon (même nom, même jour).
export function nettoyerPOI(liste) {
  const vus = new Set();
  const out = [];
  for (const x of Array.isArray(liste) ? liste : []) {
    const lat = num(x?.lat), lng = num(x?.lng);
    const nom = String(x?.nom || "").trim().slice(0, 100);
    if (!nom || !dansLaRegion(lat, lng)) continue;
    const cle = `${nom.toLowerCase()}|${x?.date || ""}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    out.push({
      nom,
      type: String(x?.type || "autre").trim().slice(0, 30),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(x?.date || "")) ? x.date : null,
      lieu: String(x?.lieu || "").trim().slice(0, 80) || null,
      lat: arrondi(lat, 4),
      lng: arrondi(lng, 4),
      certitude: ["haute", "moyenne", "basse"].includes(x?.certitude) ? x.certitude : "moyenne",
      note: String(x?.note || "").trim().slice(0, 160) || null,
    });
  }
  return out;
}

// Les mêmes données en GeoJSON (le format que les outils de carte lisent
// directement) : un point par journée et par point d'intérêt, une ligne par
// trajet. Coordonnées en [longitude, latitude], comme le veut le format.
export function enGeoJSON(d) {
  const couleur = (n) => d.etapes.find((e) => e.n === n)?.couleur || "#BC5B2E";
  const features = [
    ...d.jours.filter((j) => j.lat != null).map((j) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [j.lng, j.lat] },
      properties: { genre: "jour", date: j.date, jour: j.jour, etape: j.etape, couleur: couleur(j.etape), titre: j.titre, lieux: j.lieux.join(", "), hebergement: j.hebergement, km_marche: j.km_marche },
    })),
    ...d.trajets.map((t) => ({
      type: "Feature",
      geometry: { type: "LineString", coordinates: [[t.de.lng, t.de.lat], [t.vers.lng, t.vers.lat]] },
      properties: { genre: "trajet", du: t.du, au: t.au, etape: t.etape, couleur: couleur(t.etape), de: t.de.lieu, vers: t.vers.lieu, modes: t.modes.join(", ") || "non renseigné", km_saisis: t.km_saisis, km_vol_oiseau: t.km_vol_oiseau },
    })),
    ...d.points_interet.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: { genre: "point_interet", ...p },
    })),
  ];
  return { type: "FeatureCollection", properties: { voyage: d.voyage, etapes: d.etapes }, features };
}

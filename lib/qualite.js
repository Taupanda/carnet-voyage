// Contrôle qualité du carnet : ce qui manque, ce qui est incohérent, ce qui
// sera visible dans le livre ou sur la carte. Fonctions pures, appelées par
// /api/qualite avec toutes les données lues côté serveur.
//
// Chaque contrôle rend { id, titre, gravite, explication, cas: [{ date?, texte }] }.
// Gravité : « erreur » (faux ou cassé), « manque » (trou à combler),
// « conseil » (amélioration possible).

import { decoupeAnecdotes, dayNumberOf } from "./stages.js";
import { distanceKm } from "./geo.js";

const NOTES = ["note_humeur", "note_energie", "note_sociale", "note_aventure"];
const vide = (v) => v == null || String(v).trim() === "";
const plat = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const lendemain = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

// Les zones du voyage, larges : du nord de la Basse-Californie au Salvador.
const ZONE = { latMin: 10, latMax: 33, lngMin: -118, lngMax: -86 };
const SAUT_KM = 1200; // plus loin d'un jour à l'autre : coordonnées suspectes

function controle(id, titre, gravite, explication, cas) {
  return { id, titre, gravite, explication, cas };
}

export function analyserCarnet({
  entries = [], etapes = [], aujourdhui, rencontres = [], liens = [], depenses = [], notes = [],
}) {
  const jours = [...entries].sort((a, b) => (a.date < b.date ? -1 : 1));
  const publies = jours.filter((e) => e.status === "published");
  const debut = etapes[0]?.debut;
  const fin = etapes[etapes.length - 1]?.fin;
  const etapeDe = (d) => etapes.find((s) => d >= s.debut && d <= s.fin);
  const controles = [];

  // ---------- Couverture ----------
  const dates = new Set(jours.map((e) => e.date));
  const sansPost = [];
  let joursEcoules = 0;
  if (debut) {
    // Jusqu'à la veille : la journée en cours n'est pas en retard.
    const borne = aujourdhui && aujourdhui <= fin ? aujourdhui : lendemain(fin);
    for (let d = debut; d < borne; d = lendemain(d)) {
      joursEcoules++;
      if (!dates.has(d)) sansPost.push({ date: d, texte: etapeDe(d)?.nom || "" });
    }
  }
  controles.push(controle("jours-manquants", "Jours sans post", "manque",
    "Journées passées du voyage sans aucun post, même en brouillon.", sansPost));

  controles.push(controle("brouillons", "Brouillons jamais publiés", "manque",
    "Absents du blog et du livre tant qu'ils ne sont pas publiés.",
    jours.filter((e) => e.status !== "published").map((e) => ({ date: e.date, texte: e.titre || "(sans titre)" }))));

  controles.push(controle("hors-voyage", "Posts hors des dates du voyage", "erreur",
    "Leur date ne tombe dans aucune étape : ils ne s'affichent sous aucune étape.",
    jours.filter((e) => !etapeDe(e.date)).map((e) => ({ date: e.date, texte: e.titre || "" }))));

  controles.push(controle("numero-jour", "Numéro de jour incohérent", "erreur",
    "Le « Jour N » enregistré ne correspond pas à la date (ancre du livre et des liens).",
    jours.filter((e) => e.day_number != null && e.day_number !== dayNumberOf(e.date))
      .map((e) => ({ date: e.date, texte: `enregistré ${e.day_number}, attendu ${dayNumberOf(e.date)}` }))));

  // ---------- Contenu des posts ----------
  const recit = (e) => (Array.isArray(e.recit) ? e.recit : []);
  controles.push(controle("sans-titre", "Posts sans titre", "erreur", "", jours.filter((e) => vide(e.titre)).map((e) => ({ date: e.date, texte: "" }))));
  controles.push(controle("sans-ouverture", "Posts sans texte d'ouverture", "manque",
    "Le résumé de la journée en tête du post.", jours.filter((e) => vide(e.ouverture)).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("sans-moment", "Posts sans aucun moment", "manque", "",
    jours.filter((e) => !recit(e).some((m) => !vide(m?.detail))).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("moment-vide", "Moments à moitié remplis", "erreur",
    "Un titre sans texte, ou un texte sans titre.",
    jours.flatMap((e) => recit(e)
      .filter((m) => vide(m?.activite) !== vide(m?.detail))
      .map((m) => ({ date: e.date, texte: m?.activite || String(m?.detail || "").slice(0, 60) })))));
  controles.push(controle("titre-long", "Titres trop longs", "conseil",
    "Au-delà de 60 caractères, le titre déborde dans le livre.",
    jours.filter((e) => String(e.titre || "").length > 60).map((e) => ({ date: e.date, texte: e.titre }))));

  // Anecdote recopiée telle quelle dans un moment, ou deux fois le même jour.
  const doublons = [];
  for (const e of jours) {
    const anecdotes = decoupeAnecdotes(e.anecdote).map(plat);
    const moments = recit(e).map((m) => plat(m?.detail));
    anecdotes.forEach((a, i) => {
      if (a.length < 25) return;
      if (anecdotes.indexOf(a) !== i) doublons.push({ date: e.date, texte: "anecdote en double" });
      else if (moments.some((m) => m.includes(a))) doublons.push({ date: e.date, texte: "anecdote répétée dans un moment" });
    });
  }
  controles.push(controle("repetitions", "Anecdotes répétées", "conseil", "", doublons));

  // ---------- Lieux et carte ----------
  controles.push(controle("sans-lieu", "Posts sans lieu", "manque", "", jours.filter((e) => !(e.lieux || []).length).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("sans-coords", "Posts absents de la carte", "manque",
    "Sans coordonnées, la journée n'apparaît pas sur la carte du blog.",
    jours.filter((e) => e.lat == null || e.lng == null).map((e) => ({ date: e.date, texte: (e.lieux || []).join(", ") }))));
  const avecCoords = jours.filter((e) => e.lat != null && e.lng != null);
  controles.push(controle("coords-hors-zone", "Coordonnées hors de la région du voyage", "erreur",
    "Le point s'affiche ailleurs qu'au Mexique ou en Amérique centrale (lieu mal reconnu).",
    avecCoords.filter((e) => e.lat < ZONE.latMin || e.lat > ZONE.latMax || e.lng < ZONE.lngMin || e.lng > ZONE.lngMax)
      .map((e) => ({ date: e.date, texte: `${(e.lieux || []).join(", ")} → ${Number(e.lat).toFixed(2)}, ${Number(e.lng).toFixed(2)}` }))));
  const sauts = [];
  for (let i = 1; i < avecCoords.length; i++) {
    const km = distanceKm(avecCoords[i - 1], avecCoords[i]);
    if (km != null && km > SAUT_KM) sauts.push({ date: avecCoords[i].date, texte: `${Math.round(km)} km depuis le ${avecCoords[i - 1].date}` });
  }
  controles.push(controle("sauts", "Sauts de position suspects", "conseil",
    `Plus de ${SAUT_KM} km d'un post au suivant : vol réel, ou lieu mal placé ?`, sauts));

  // Même lieu écrit de plusieurs façons : la carte et les compteurs les séparent.
  const graphies = new Map();
  for (const e of jours) for (const l of e.lieux || []) {
    const k = plat(l);
    if (!k) continue;
    if (!graphies.has(k)) graphies.set(k, new Set());
    graphies.get(k).add(String(l).trim());
  }
  controles.push(controle("graphies", "Lieux écrits de plusieurs façons", "conseil",
    "Comptés comme des lieux différents dans les chiffres du livre.",
    [...graphies.values()].filter((s) => s.size > 1).map((s) => ({ texte: [...s].join(" / ") }))));

  // ---------- Photos ----------
  controles.push(controle("sans-photo", "Posts sans photo", "manque", "",
    jours.filter((e) => !(e.photos || []).length).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("principale", "Photo principale introuvable", "erreur",
    "La photo choisie comme principale ne fait plus partie des photos du jour.",
    jours.filter((e) => e.photo_principale && !(e.photos || []).includes(e.photo_principale)).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  const vuesLe = new Map();
  for (const e of jours) for (const p of new Set(e.photos || [])) {
    if (!vuesLe.has(p)) vuesLe.set(p, []);
    vuesLe.get(p).push(e.date);
  }
  controles.push(controle("photo-double", "Même photo sur plusieurs jours", "conseil", "",
    [...vuesLe.values()].filter((d) => d.length > 1).map((d) => ({ date: d[0], texte: d.join(", ") }))));

  // ---------- Chiffres du jour ----------
  controles.push(controle("notes-defaut", "Ressentis laissés par défaut", "conseil",
    "Les quatre notes à 3/5 : sans doute jamais réglées. Elles faussent les moyennes et la courbe du voyage.",
    publies.filter((e) => NOTES.every((k) => e[k] === 3)).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("sans-notes", "Ressentis manquants", "manque", "",
    publies.filter((e) => NOTES.some((k) => e[k] == null)).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("sans-hebergement", "Nuit non renseignée", "manque", "",
    publies.filter((e) => vide(e.hebergement)).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("sans-meteo", "Météo absente", "manque", "Récupérée automatiquement à partir des coordonnées du lieu.",
    publies.filter((e) => !e.meteo).map((e) => ({ date: e.date, texte: (e.lieux || []).join(", ") }))));
  // Lieu principal différent de la veille, et pas un kilomètre de trajet saisi.
  const deplacements = [];
  for (let i = 1; i < jours.length; i++) {
    const a = jours[i - 1], b = jours[i];
    const km = distanceKm(a, b);
    const trajets = (Array.isArray(b.trajets) ? b.trajets : []).filter((t) => Number(t?.km) > 0);
    if (km != null && km > 40 && !trajets.length && !(Number(b.km) > 0)) {
      deplacements.push({ date: b.date, texte: `${Math.round(km)} km depuis la veille, aucun trajet saisi` });
    }
  }
  controles.push(controle("trajets", "Déplacements sans trajet", "manque",
    "Le lieu a changé de plus de 40 km, mais aucun trajet n'est enregistré : les kilomètres du livre seront sous-estimés.", deplacements));

  // ---------- Rencontres ----------
  const liees = new Set(liens.map((l) => String(l.rencontre_id)));
  controles.push(controle("rencontre-orpheline", "Rencontres liées à aucun jour", "conseil",
    "Elles n'apparaissent à côté d'aucun post.",
    rencontres.filter((r) => !liees.has(String(r.id))).map((r) => ({ texte: r.prenom }))));
  controles.push(controle("rencontre-sans-photo", "Rencontres sans photo", "manque", "",
    rencontres.filter((r) => vide(r.photo_url)).map((r) => ({ texte: r.prenom }))));
  const vus = new Map();
  for (const r of rencontres) {
    const k = plat(r.prenom);
    vus.set(k, [...(vus.get(k) || []), r]);
  }
  controles.push(controle("rencontre-double", "Rencontres peut-être en double", "conseil", "Même prénom sur plusieurs fiches.",
    [...vus.values()].filter((l) => l.length > 1).map((l) => ({ texte: l.map((r) => `${r.prenom}${r.lieu_rencontre ? ` (${r.lieu_rencontre})` : ""}`).join(" / ") }))));

  // ---------- Dépenses et calepin ----------
  const joursDepense = new Set(depenses.filter((d) => !d.preparation).map((d) => d.date));
  controles.push(controle("sans-depense", "Jours racontés sans aucune dépense", "manque",
    "Le budget par jour et par étape sera sous-estimé.",
    publies.filter((e) => !joursDepense.has(e.date)).map((e) => ({ date: e.date, texte: e.titre || "" }))));
  controles.push(controle("depense-bizarre", "Dépenses douteuses", "erreur", "Montant nul ou négatif, sans catégorie, ou datée dans le futur.",
    depenses.filter((d) => !(Number(d.montant) > 0) || vide(d.categorie) || (aujourdhui && d.date > aujourdhui))
      .map((d) => ({ date: d.date, texte: `${d.montant} € ${d.categorie || "(sans catégorie)"}${d.note ? ` — ${d.note}` : ""}` }))));
  const publiesSet = new Set(publies.map((e) => e.date));
  controles.push(controle("notes-oubliees", "Notes du calepin jamais racontées", "conseil",
    "Notées sur le moment, mais la journée a été publiée sans elles.",
    notes.filter((n) => !n.utilisee && publiesSet.has(n.date)).map((n) => ({ date: n.date, texte: n.texte }))));

  // ---------- Synthèse ----------
  const verifiables = Math.max(1, publies.length);
  const complets = publies.filter((e) =>
    !vide(e.titre) && !vide(e.ouverture) && recit(e).some((m) => !vide(m?.detail)) && (e.lieux || []).length &&
    e.lat != null && (e.photos || []).length && NOTES.every((k) => e[k] != null)).length;

  return {
    resume: {
      posts: jours.length,
      publies: publies.length,
      joursEcoules,
      complets,
      tauxComplet: Math.round((complets / verifiables) * 100),
      erreurs: controles.filter((c) => c.gravite === "erreur").reduce((s, c) => s + c.cas.length, 0),
      manques: controles.filter((c) => c.gravite === "manque").reduce((s, c) => s + c.cas.length, 0),
      conseils: controles.filter((c) => c.gravite === "conseil").reduce((s, c) => s + c.cas.length, 0),
    },
    controles,
  };
}

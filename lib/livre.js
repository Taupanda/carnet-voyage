// Calculs du livre imprimé : disposition des planches photo et chiffres du
// voyage. Tout est en millimètres, les dimensions de la page A4 elle-même : la
// mise en page ne dépend ni de l'écran ni du zoom.
import { cumulKm, arrondiKm } from "./geo.js";
import { photosDuJour } from "./recap.js";

export const PHOTOS_PAR_PLANCHE = 12; // au plus, par journée

// En dessous, une photo imprimée ne se regarde plus : mieux vaut une page de
// plus. Millimètres.
export const MIN_PHOTO = { hauteur: 50, largeur: 40 };

// Rangées justifiées : dans une rangée, toutes les photos ont la même hauteur
// et chacune la largeur que lui donne son format — rien n'est recadré, portrait
// et paysage cohabitent. On essaie toutes les façons de couper la suite en
// rangées (l'ordre est gardé) et on garde celle où les photos sont, au total,
// les plus grandes. Aucune photo n'est imposée plus grande que les autres : une
// grande photo en tête réduisait toutes celles d'en dessous à des vignettes.
//
// `ratios` : largeur / hauteur de chaque photo. Rend aussi `tropPetite` : vrai
// si aucune disposition ne garde toutes les photos au-dessus de MIN_PHOTO.
export function dispositionPlanche(ratios, { largeur, hauteur, ecart = 2.5, minLargeur = MIN_PHOTO.largeur, minHauteur = MIN_PHOTO.hauteur, maxRangs = 4 } = {}) {
  const n = ratios.length;
  if (!n) return { rangs: [], hauteur: 0, tropPetite: false };
  const r = ratios.map((x) => (Number.isFinite(x) && x > 0 ? x : 1.5));
  let meilleur = null;

  for (let masque = 0; masque < 1 << (n - 1); masque++) {
    // un bit à 1 : la photo suivante ouvre une nouvelle rangée
    const rangs = [[0]];
    for (let i = 1; i < n; i++) {
      if (masque & (1 << (i - 1))) rangs.push([i]);
      else rangs[rangs.length - 1].push(i);
    }
    if (rangs.length > maxRangs) continue;

    // hauteur naturelle de chaque rangée pour occuper toute la largeur ; trop
    // haut pour la page, tout est réduit d'un même facteur.
    const h = rangs.map((g) => (largeur - ecart * (g.length - 1)) / g.reduce((s, i) => s + r[i], 0));
    const dispo = hauteur - ecart * (rangs.length - 1);
    const echelle = Math.min(1, dispo / h.reduce((a, b) => a + b, 0));
    const hs = h.map((x) => x * echelle);

    const tropPetite = rangs.some((g, k) => hs[k] < minHauteur - 1e-9 || g.some((i) => r[i] * hs[k] < minLargeur - 1e-9));
    const aire = rangs.reduce((t, g, k) => t + hs[k] * hs[k] * g.reduce((s, i) => s + r[i], 0), 0);
    // la plus petite photo compte aussi : à aire égale, des photos de taille
    // proche plutôt qu'une grande et des timbres-poste
    const plusPetite = Math.min(...rangs.flatMap((g, k) => g.map((i) => r[i] * hs[k] * hs[k])));
    const score = aire + 2 * plusPetite - (tropPetite ? 1e9 : 0);
    if (!meilleur || score > meilleur.score) meilleur = { score, rangs, hs, tropPetite };
  }

  const rangs = meilleur.rangs.map((g, k) => ({
    hauteur: meilleur.hs[k],
    photos: g.map((i) => ({ index: i, largeur: r[i] * meilleur.hs[k] })),
  }));
  return { rangs, hauteur: rangs.reduce((s, g) => s + g.hauteur, 0) + ecart * (rangs.length - 1), tropPetite: meilleur.tropPetite };
}

// Les photos d'une journée, réparties sur autant de pages qu'il faut pour
// qu'aucune ne passe sous la taille minimale, et équilibrées : 4 + 3 plutôt
// que 6 + 1. Rend des groupes d'indices, dans l'ordre.
export function repartirPhotos(ratios, page, { maxParPage = 9 } = {}) {
  const n = ratios.length;
  const tient = (debut, fin) => !dispositionPlanche(ratios.slice(debut, fin), page).tropPetite;
  const groupes = [];
  for (let i = 0; i < n;) {
    let k = Math.min(maxParPage, n - i);
    while (k > 1 && !tient(i, i + k)) k--;
    groupes.push([i, i + k]);
    i += k;
  }
  // Même nombre de pages, parts aussi égales que possible.
  const p = groupes.length;
  if (p > 1) {
    const egales = [];
    let debut = 0;
    for (let g = 0; g < p; g++) {
      const taille = Math.floor(n / p) + (g < n % p ? 1 : 0);
      egales.push([debut, debut + taille]);
      debut += taille;
    }
    if (egales.every(([a, b]) => tient(a, b))) return egales.map(([a, b]) => range(a, b));
  }
  return groupes.map(([a, b]) => range(a, b));
}
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

// Où en est-on dans l'étape : rang du jour, nombre de jours, et l'avancée de 0 à 1.
export function avanceeEtape(date, etape) {
  if (!etape) return null;
  const jour = (d) => Date.parse(d + "T00:00:00Z") / 86400000;
  const total = jour(etape.fin) - jour(etape.debut) + 1;
  const rang = jour(date) - jour(etape.debut) + 1;
  return { rang, total, avancee: total > 1 ? (rang - 1) / (total - 1) : 1 };
}

const NOTES = ["note_humeur", "note_energie", "note_sociale", "note_aventure"];

// Moyenne de chaque ressenti sur les jours où il a été noté.
export function moyennesNotes(posts) {
  const out = {};
  for (const k of NOTES) {
    const v = (posts || []).map((p) => Number(p[k])).filter((x) => Number.isFinite(x) && x > 0);
    out[k] = v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  }
  return out;
}

// Les grands chiffres du voyage, pour la double page d'ouverture. Pas de total
// de kilomètres tous modes confondus : il ne voudrait rien dire.
export function chiffresLivre(posts, { etapes = [], rencontres = 0, joursVoyage = 0 } = {}) {
  const liste = posts || [];
  const nombre = (n) => Number(n).toLocaleString("fr-FR");
  const km = cumulKm(liste);
  const etapesVues = new Set(
    liste.map((p) => etapes.find((s) => p.date >= s.debut && p.date <= s.fin)?.n).filter(Boolean)
  ).size;
  const tuiles = [
    { n: nombre(joursVoyage || liste.length), l: joursVoyage ? "jours de voyage" : "jours racontés" },
    { n: nombre(etapesVues), l: `étape${etapesVues > 1 ? "s" : ""} sur ${etapes.length}` },
    { n: nombre(new Set(liste.flatMap((p) => p.lieux || [])).size), l: "villes et lieux" },
    { n: nombre(liste.reduce((s, p) => s + photosDuJour(p).length, 0)), l: "photos" },
    { n: nombre(rencontres), l: "rencontres" },
  ];
  if (km.marche > 0) tuiles.push({ n: nombre(arrondiKm(km.marche)), l: "km à pied" });
  for (const t of km.transports.slice(0, 3)) tuiles.push({ n: nombre(arrondiKm(t.km)), l: `km ${t.cumul}`, ic: t.ic });
  return tuiles;
}

// Les temps qu'il a fait, du plus fréquent au plus rare.
export function meteosFrequentes(posts, meteoInfo) {
  const compte = new Map();
  for (const p of posts || []) {
    if (p.meteo?.code == null) continue;
    const m = meteoInfo(p.meteo.code);
    const cle = `${m.emoji} ${m.label}`.trim();
    compte.set(cle, (compte.get(cle) || 0) + 1);
  }
  return [...compte.entries()].sort((a, b) => b[1] - a[1]).map(([libelle, jours]) => ({ libelle, jours }));
}

// Le sommaire jour par jour, découpé en pages : un intertitre par étape, une
// ligne par journée. Une étape ne commence jamais en bas de page sans au
// moins deux de ses jours. `poids` : lignes que tient une page.
export function decouperAgenda(posts, etapeDe, { poids = 44, poidsEtape = 2.4 } = {}) {
  const pages = [];
  let page = [], charge = 0, etapeCourante;
  const nouvellePage = () => { if (page.length) pages.push(page); page = []; charge = 0; };
  for (const p of posts || []) {
    const etape = etapeDe(p.date);
    if (etape?.n !== etapeCourante?.n || etapeCourante === undefined) {
      if (charge + poidsEtape + 2 > poids) nouvellePage();
      page.push({ type: "etape", etape });
      charge += poidsEtape;
      etapeCourante = etape ?? null;
    }
    if (charge + 1 > poids) {
      nouvellePage();
      page.push({ type: "etape", etape, suite: true });
      charge += poidsEtape;
    }
    page.push({ type: "jour", post: p });
    charge += 1;
  }
  nouvellePage();
  return pages;
}

// ---------- Le tracé du voyage ----------

// Les positions des journées projetées dans un cadre en millimètres
// (équirectangulaire, longitude corrigée par la latitude moyenne : sur
// l'étendue du voyage, la déformation ne se voit pas). L'échelle est la même
// en largeur et en hauteur, le tracé est centré.
export function projeterTrace(points, { largeur, hauteur, marge = 8 }) {
  const ok = (points || []).filter((p) => p.lat != null && p.lng != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)));
  if (!ok.length) return [];
  const latMoy = ok.reduce((s, p) => s + Number(p.lat), 0) / ok.length;
  const k = Math.cos((latMoy * Math.PI) / 180);
  const xs = ok.map((p) => Number(p.lng) * k), ys = ok.map((p) => -Number(p.lat));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const echelle = Math.min((largeur - 2 * marge) / Math.max(x1 - x0, 1e-6), (hauteur - 2 * marge) / Math.max(y1 - y0, 1e-6));
  const dx = (largeur - (x1 - x0) * echelle) / 2, dy = (hauteur - (y1 - y0) * echelle) / 2;
  return ok.map((p, i) => ({ ...p, x: dx + (xs[i] - x0) * echelle, y: dy + (ys[i] - y0) * echelle }));
}

// ---------- Le voyage en courbes ----------

// Une valeur par jour noté : humeur et énergie.
export function serieRessentis(posts) {
  return (posts || [])
    .filter((p) => Number(p.note_humeur) > 0 || Number(p.note_energie) > 0)
    .map((p) => ({ date: p.date, jour: p.day_number, humeur: Number(p.note_humeur) || null, energie: Number(p.note_energie) || null, lieu: (p.lieux || [])[0] || "" }));
}

// Moyenne glissante centrée : la tendance plutôt que le bruit d'un jour.
export function lisser(valeurs, demi = 2) {
  return valeurs.map((_, i) => {
    const f = valeurs.slice(Math.max(0, i - demi), i + demi + 1).filter((v) => v != null);
    return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null;
  });
}

// Les meilleurs et les pires jours (humeur + énergie), sans deux jours voisins.
export function extremes(serie, n = 3) {
  const score = (x) => (x.humeur || 0) + (x.energie || 0);
  const choisir = (tri) => {
    const pris = [];
    for (const x of tri) {
      if (pris.length >= n) break;
      if (pris.every((y) => Math.abs((y.jour ?? 0) - (x.jour ?? 0)) > 2)) pris.push(x);
    }
    return pris;
  };
  return {
    hauts: choisir([...serie].sort((a, b) => score(b) - score(a))),
    bas: choisir([...serie].sort((a, b) => score(a) - score(b))),
  };
}

// ---------- Ouverture d'étape ----------

export function chiffresEtape(posts) {
  const liste = posts || [];
  const km = cumulKm(liste);
  const moyennes = moyennesNotes(liste);
  const nuits = new Set(liste.map((p) => String(p.hebergement || "").trim()).filter(Boolean));
  const lieux = [...new Set(liste.flatMap((p) => p.lieux || []))];
  return {
    jours: liste.length,
    lieux,
    photos: liste.reduce((s, p) => s + photosDuJour(p).length, 0),
    marche: arrondiKm(km.marche),
    transports: km.transports.slice(0, 3).map((t) => ({ ic: t.ic, km: arrondiKm(t.km), libelle: t.cumul })),
    humeur: moyennes.note_humeur,
    aventure: moyennes.note_aventure,
    logements: nuits.size,
  };
}

// La plus belle photo d'une étape : la photo principale du jour le mieux noté.
export function photoDEtape(posts) {
  const score = (p) => (Number(p.note_humeur) || 0) + (Number(p.note_aventure) || 0);
  const avec = (posts || []).filter((p) => photosDuJour(p).length);
  if (!avec.length) return null;
  return photosDuJour([...avec].sort((a, b) => score(b) - score(a))[0])[0];
}

// ---------- « Ce que je garde » ----------

// Les réflexions en pages : chacune pèse ses lignes (≈ 95 caractères) plus
// son en-tête ; une page en tient environ 46.
export function paginerReflexions(items, { capacite = 46, parLigne = 95, entete = 2.2 } = {}) {
  const pages = [];
  let page = [], charge = 3;
  for (const x of items || []) {
    const poids = entete + Math.ceil(String(x.texte || "").length / parLigne);
    if (page.length && charge + poids > capacite) { pages.push(page); page = []; charge = 0; }
    page.push(x);
    charge += poids;
  }
  if (page.length) pages.push(page);
  return pages;
}

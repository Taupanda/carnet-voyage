// Les tops du voyage, pour le livre : quelques classements tirés du carnet,
// proposés par Claude puis retouchés par l'auteur.

export const CATEGORIES_TOPS = [
  { id: "experiences", titre: "Les expériences", ic: "🌋", consigne: "les moments les plus forts du voyage (une activité, une marche, une plongée, une fête…)" },
  { id: "villes", titre: "Les villes et les lieux", ic: "🏙️", consigne: "les villes, villages ou lieux qu'il a préférés" },
  { id: "logements", titre: "Les logements", ic: "🛏️", consigne: "les hébergements où il a le mieux dormi ou vécu, d'après ce qu'il en dit et l'humeur de ces jours-là" },
  { id: "gens", titre: "Les gens", ic: "🤝", consigne: "les personnes rencontrées qui ont le plus compté" },
  { id: "plats", titre: "Ce que j'ai mangé", ic: "🌮", consigne: "les plats, repas ou boissons qu'il a le plus aimés" },
  { id: "galeres", titre: "Les galères", ic: "😅", consigne: "les difficultés, imprévus et moments ratés qui font de bonnes histoires" },
  { id: "surprises", titre: "Les surprises", ic: "✨", consigne: "ce qui l'a le plus étonné, ce qu'il n'attendait pas" },
];
export const PAR_TOP = 5;

const court = (t, n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Réponse de l'IA (ou édition de l'auteur) → structure sûre : catégories
// connues, au plus cinq entrées non vides chacune, textes bornés.
export function nettoyerTops(brut) {
  const out = {};
  for (const c of CATEGORIES_TOPS) {
    const liste = Array.isArray(brut?.[c.id]) ? brut[c.id] : [];
    out[c.id] = liste
      .map((x) => ({
        nom: court(x?.nom, 80),
        ou: court(x?.ou, 60),
        quand: DATE.test(String(x?.quand || "")) ? x.quand : null,
        pourquoi: court(x?.pourquoi, 220),
      }))
      .filter((x) => x.nom)
      .slice(0, PAR_TOP);
  }
  return out;
}

const NOTES = ["note_humeur", "note_energie", "note_sociale", "note_aventure"];
const moyenne = (v) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null);
const humeurDu = (p) => {
  const v = NOTES.map((k) => Number(p[k])).filter((x) => x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

// Des repères chiffrés pour que les classements s'appuient sur les faits :
// nuits par logement, jours et humeur par lieu, jours partagés par rencontre.
export function reperesTops(posts, rencontres = [], liens = []) {
  const logements = new Map(), lieux = new Map();
  for (const p of posts || []) {
    const h = humeurDu(p);
    if (p.hebergement?.trim()) {
      const k = p.hebergement.trim();
      const l = logements.get(k) || { nom: k, nuits: 0, humeurs: [] };
      l.nuits++; if (h != null) l.humeurs.push(h);
      logements.set(k, l);
    }
    for (const lieu of p.lieux || []) {
      const l = lieux.get(lieu) || { nom: lieu, jours: 0, humeurs: [] };
      l.jours++; if (h != null) l.humeurs.push(h);
      lieux.set(lieu, l);
    }
  }
  const joursAvec = new Map();
  for (const l of liens || []) joursAvec.set(String(l.rencontre_id), (joursAvec.get(String(l.rencontre_id)) || 0) + 1);
  return {
    logements: [...logements.values()].map((l) => ({ nom: l.nom, nuits: l.nuits, humeur: moyenne(l.humeurs) })).sort((a, b) => b.nuits - a.nuits),
    lieux: [...lieux.values()].map((l) => ({ nom: l.nom, jours: l.jours, humeur: moyenne(l.humeurs) })).sort((a, b) => b.jours - a.jours),
    rencontres: (rencontres || []).map((r) => ({ prenom: r.prenom, pays: r.pays || null, lieu: r.lieu_rencontre || null, jours: joursAvec.get(String(r.id)) || 0, anecdote: court(r.anecdote || r.activites, 200) || null })),
  };
}

// Le carnet en texte compact, une journée par bloc, pour la génération.
export function carnetCompact(posts) {
  return (posts || []).map((p) => {
    const recit = (Array.isArray(p.recit) ? p.recit : []).map((m) => `${m.activite ? `${m.activite} : ` : ""}${m.detail || ""}`).join(" / ");
    const notes = NOTES.filter((k) => p[k] != null).map((k) => `${k.replace("note_", "")} ${p[k]}/5`).join(", ");
    return [
      `## ${p.date} (jour ${p.day_number ?? "?"}) — ${p.titre || ""} — ${(p.lieux || []).join(", ")}`,
      notes && `Ressenti : ${notes}`,
      p.hebergement && `Nuit : ${p.hebergement}`,
      p.ouverture && `Résumé : ${p.ouverture}`,
      recit && `Récit : ${recit}`,
      p.anecdote && `Anecdotes : ${String(p.anecdote).replace(/\n/g, " / ")}`,
      p.adresse && `Bonne adresse : ${p.adresse}`,
      p.reflexion && `Ce qu'il garde : ${p.reflexion}`,
    ].filter(Boolean).join("\n");
  }).join("\n\n");
}

// Les catégories réparties en pages : chacune pèse son titre plus ses
// entrées, une page en tient environ 19 (la première, avec le grand titre, un
// peu moins). Une catégorie n'est jamais coupée.
export function paquetsTops(categories, nbEntrees, { capacite = 19, titre = 3 } = {}) {
  const pages = [];
  let page = [], charge = titre;
  for (const c of categories || []) {
    const poids = 2.2 + 1.6 * nbEntrees(c);
    if (page.length && charge + poids > capacite) { pages.push(page); page = []; charge = 0; }
    page.push(c);
    charge += poids;
  }
  if (page.length) pages.push(page);
  return pages;
}

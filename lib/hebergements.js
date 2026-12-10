// L'hébergement des nuits non renseignées : on reste souvent plusieurs nuits
// au même endroit, mais on ne l'écrit que le premier soir. On propose de
// reprendre celui de la nuit précédente.

const vide = (v) => v == null || String(v).trim() === "";
const KM_DEMENAGEMENT = 40; // au-delà, on a sans doute changé d'endroit

// La dernière nuit renseignée avant `date` : { date, hebergement } ou null.
export function nuitPrecedente(entries, date) {
  let meilleure = null;
  for (const e of entries || []) {
    if (e.date >= date || vide(e.hebergement)) continue;
    if (!meilleure || e.date > meilleure.date) meilleure = { date: e.date, hebergement: String(e.hebergement).trim() };
  }
  return meilleure;
}

const kmTrajets = (e) => (Array.isArray(e.trajets) ? e.trajets : []).reduce((s, t) => s + (Number(t?.km) > 0 ? Number(t.km) : 0), 0);

// Une proposition par journée sans hébergement, quand une nuit précédente
// existe. `sure` : même étape et pas de long trajet ce jour-là ; sinon la
// proposition est à vérifier (décochée par défaut).
export function propositionsHebergement(entries, etapes = []) {
  const etapeDe = (d) => etapes.find((s) => d >= s.debut && d <= s.fin)?.n ?? null;
  return [...(entries || [])]
    .filter((e) => vide(e.hebergement))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((e) => {
      const source = nuitPrecedente(entries, e.date);
      if (!source) return null;
      const memeEtape = etapeDe(e.date) === etapeDe(source.date);
      const trajet = kmTrajets(e) > KM_DEMENAGEMENT;
      return {
        date: e.date,
        titre: e.titre || "",
        lieux: e.lieux || [],
        hebergement: source.hebergement,
        depuis: source.date,
        sure: memeEtape && !trajet,
        raison: !memeEtape ? "autre étape" : trajet ? "jour de trajet" : null,
      };
    })
    .filter(Boolean);
}

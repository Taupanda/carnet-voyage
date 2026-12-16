// Le format « récit complet » : le texte de l'auteur, gardé en entier et
// structuré en paragraphes par temps forts, au lieu d'une ouverture résumée et
// de moments condensés. Utilisé par /api/format (mode « recit »), l'éditeur du
// journal, le blog et le livre.

export const FORMAT_RECIT = "recit";
export const MAX_BLOCS_RECIT = 40;

// Le texte source : ce que l'auteur a écrit ou dicté, ses messages seulement,
// dans l'ordre.
export function texteDeLEntretien(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((m) => m?.role === "user" && typeof m.content === "string" && m.content.trim())
    .map((m) => m.content.trim())
    .join("\n\n");
}

// Un bloc = un intertitre facultatif + un ou plusieurs paragraphes séparés par
// une ligne vide.
export const paragraphes = (texte) =>
  String(texte || "").replace(/\r/g, "").split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);

// La réponse de l'IA, rendue sûre : blocs vides retirés, intertitres courts,
// pas d'ouverture (le récit n'a pas de résumé), anecdotes recollées une par
// ligne comme ailleurs.
export function nettoyerRecit(parsed) {
  const recit = (Array.isArray(parsed?.recit) ? parsed.recit : [])
    .map((b) => ({
      activite: String(b?.activite || b?.intertitre || "").trim().slice(0, 80),
      detail: paragraphes(b?.detail || b?.texte).join("\n\n"),
    }))
    .filter((b) => b.detail)
    .slice(0, MAX_BLOCS_RECIT);
  const anecdotes = Array.isArray(parsed?.anecdotes) ? parsed.anecdotes : parsed?.anecdote ? [parsed.anecdote] : [];
  return {
    titre: String(parsed?.titre || "").trim(),
    lieux: Array.isArray(parsed?.lieux) ? parsed.lieux.map(String).filter(Boolean) : [],
    coords: parsed?.coords && Number.isFinite(Number(parsed.coords.lat)) ? { lat: Number(parsed.coords.lat), lng: Number(parsed.coords.lng) } : null,
    ouverture: "",
    recit,
    anecdote: anecdotes.map((a) => String(a || "").replace(/\s+/g, " ").trim()).filter(Boolean).join("\n") || null,
    adresse: String(parsed?.adresse || "").trim() || null,
    reflexion: String(parsed?.reflexion || "").trim() || null,
    format: FORMAT_RECIT,
  };
}

// Combien de mots : sert à vérifier que la mise en forme n'a rien résumé.
export const nombreDeMots = (t) => (String(t || "").match(/[\p{L}\p{N}]+/gu) || []).length;

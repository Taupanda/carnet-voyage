"use client";
import { useEffect, useState } from "react";
import { nombreDeMots } from "../../lib/recit";

// Le passage au format « récit complet » : pour une journée racontée en
// détail, le post reprend TOUT le texte, en paragraphes par temps forts, au
// lieu de le résumer. Le texte part prérempli avec ce qu'il a écrit ou dicté
// dans la conversation ; il peut aussi coller un texte écrit ailleurs.
export default function PanneauRecit({ source, dejaUnPost, actif, loading, onGenerer }) {
  const [texte, setTexte] = useState(source || "");
  const [ouvert, setOuvert] = useState(false);
  // La conversation peut s'allonger pendant que le panneau est fermé.
  useEffect(() => { if (!ouvert) setTexte(source || ""); }, [source, ouvert]);

  function lancer() {
    if (!texte.trim() || loading) return;
    if (dejaUnPost && !window.confirm("Remettre le post en forme en récit complet ? Le texte actuel du post (titre, récit) sera remplacé ; ressentis, photos, distance et rencontres ne bougent pas.")) return;
    onGenerer(texte.trim());
  }

  const mots = nombreDeMots(texte);
  return (
    <div className={"recit-panneau" + (ouvert ? " ouvert" : "")}>
      <button type="button" className="recit-panneau-tete" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
        <span>✍️ {actif ? "Récit complet — refaire la mise en forme" : "Récit complet — garder tout mon texte"}</span>
        <span className="recit-panneau-fleche">{ouvert ? "▴" : "▾"}</span>
      </button>
      {ouvert && (
        <div className="recit-panneau-corps">
          <p>
            Pour une journée racontée en détail : ton texte est gardé en entier, rangé en paragraphes par temps forts,
            avec seulement les fautes et les maladresses corrigées. Pas de résumé. Ressentis, distance, photos,
            rencontres, anecdotes et « ce que je garde » restent comme d'habitude.
          </p>
          <textarea
            className="input"
            rows={10}
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            placeholder="Colle ou écris ici ton récit complet de la journée…"
          />
          <div className="recit-panneau-pied">
            <span>{mots} mot{mots > 1 ? "s" : ""}</span>
            <button className="btn" onClick={lancer} disabled={loading || !texte.trim()}>
              {loading ? "Mise en forme… (une à deux minutes)" : "Mettre en forme en récit"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

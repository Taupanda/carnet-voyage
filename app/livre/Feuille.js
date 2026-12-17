import { plageDates } from "../../lib/stages";

// Une page A4 du livre. Composant sans état : utilisé par la page (serveur)
// comme par les planches photo (client).
//
// Le côté (gauche / droite) donné ici n'est qu'une première valeur : une fois
// la mise en page faite, l'Ajusteur numérote les pages et recalcule le côté de
// chacune d'après son rang (les impaires à droite), puisque les pages de suite
// et les planches en plusieurs pages décalent tout ce qui suit.

export const BRAND = "Les aventures de Maxou";

export function Feuille({ cote, stage, className = "", tete, pied, children, hidden, fond, ...attrs }) {
  const style = stage ? { "--stage": stage.couleur, "--n": stage.n } : fond ? { background: fond } : undefined;
  return (
    <section className={`feuille feuille-${cote} ${stage ? "feuille-etape" : ""} ${className}`} style={style} hidden={hidden} {...attrs}>
      {/* Comme sur le blog : une bande claire à la couleur de l'étape. */}
      {stage && (
        <div className="bande-etape">
          <span className="bande-etape-nom"><b>{stage.n}</b>{stage.nom}</span>
          <span>{plageDates(stage.debut, stage.fin)} · {BRAND}</span>
        </div>
      )}
      {stage && <span className="onglet">{stage.n}</span>}
      {tete && <header className="feuille-tete">{tete}</header>}
      {children}
      {pied && <footer className="feuille-pied">{pied}</footer>}
      {/* Numéro de page, posé par l'Ajusteur une fois tout paginé. */}
      <span className="folio" />
    </section>
  );
}

// La progression dans l'étape : un trait par jour, ceux déjà passés en couleur.
export function Progression({ av }) {
  if (!av) return <span />;
  return (
    <span className="progression" title={`Jour ${av.rang} sur ${av.total} de l'étape`}>
      <span className="progression-trait">
        {Array.from({ length: av.total }, (_, i) => <i key={i} className={i < av.rang ? "on" : ""} />)}
      </span>
      {av.rang}/{av.total}
    </span>
  );
}

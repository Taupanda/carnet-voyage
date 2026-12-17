"use client";
import { useEffect, useState } from "react";
import { dispositionPlanche, repartirPhotos } from "../../lib/livre";
import { Feuille, Progression } from "./Feuille";

// Les photos d'une journée : leur format est lu une fois les images chargées,
// puis elles sont réparties sur autant de pages qu'il faut pour que chacune
// reste assez grande pour être regardée, et disposées en rangées calculées en
// millimètres.
//
// Tant que les formats ne sont pas connus, une page d'attente marquée
// `data-attente` retient l'Ajusteur : la pagination du livre attend que toutes
// les planches soient en place.
export default function PagesPhotos({ photos, largeur, hauteur, stage, jour, av, lieux }) {
  const [ratios, setRatios] = useState(null);
  const cle = photos.join("|");

  useEffect(() => {
    let vivant = true;
    Promise.all(
      photos.map(
        (u) =>
          new Promise((ok) => {
            const img = new Image();
            img.onload = () => ok(img.naturalWidth / img.naturalHeight);
            img.onerror = () => ok(1.5);
            img.src = u;
          })
      )
    ).then((r) => vivant && setRatios(r));
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  const page = { largeur, hauteur };
  if (!ratios) {
    return (
      <Feuille cote="gauche" stage={stage} className="feuille-photos">
        <div className="feuille-contenu"><div className="planche" data-attente="" style={{ width: `${largeur}mm`, height: `${hauteur}mm` }} /></div>
      </Feuille>
    );
  }

  const groupes = repartirPhotos(ratios, page);
  return groupes.map((g, k) => {
    const { rangs } = dispositionPlanche(g.map((i) => ratios[i]), page);
    return (
      <Feuille
        key={k}
        cote="gauche"
        stage={stage}
        className="feuille-photos"
        pied={<><span>Jour {jour}</span><Progression av={av} /><span>{groupes.length > 1 ? `Photos ${k + 1}/${groupes.length}` : (lieux || []).join(" · ")}</span></>}
      >
        <div className="feuille-contenu">
          <div className="planche" style={{ width: `${largeur}mm`, height: `${hauteur}mm` }}>
            {rangs.map((rg, r) => (
              <div key={r} className="planche-rang">
                {rg.photos.map((p) => (
                  <img key={p.index} src={photos[g[p.index]]} alt="" style={{ width: `${p.largeur}mm`, height: `${rg.hauteur}mm` }} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </Feuille>
    );
  });
}

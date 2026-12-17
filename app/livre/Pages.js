import { Feuille, BRAND } from "./Feuille";
import { serieRessentis, lisser, extremes, chiffresEtape, photoDEtape } from "../../lib/livre";
import { afficheJour, plageDates, stageDays } from "../../lib/stages";

// Les pages de synthèse du livre : les courbes, l'ouverture de
// chaque étape et « ce que je garde ». Composants serveur, en SVG pour que le
// trait reste net à l'impression.

const ZONE = { largeur: 178, hauteur: 236 }; // mm : la page moins marges et en-tête

// Le voyage en courbes : humeur et énergie sur les cent jours, les étapes en
// bandes de couleur, les meilleurs et les pires jours légendés.
export function PageCourbes({ posts, etapes, jours }) {
  const serie = serieRessentis(posts);
  if (serie.length < 5) return null;
  const L = 178, H = 120, g = 8, d = 4, h = 6, b = 16; // marges gauche, droite, haut, bas
  const x = (j) => g + ((L - g - d) * j) / Math.max(jours, 1);
  const y = (v) => h + (H - h - b) * (1 - (v - 1) / 4);
  const trace = (cle) => {
    const lisse = lisser(serie.map((p) => p[cle]));
    return lisse.map((v, i) => (v == null ? null : `${x(serie[i].jour)},${y(v)}`)).filter(Boolean).join(" ");
  };
  const { hauts, bas } = extremes(serie, 3);
  const jourDe = (date) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${etapes[0].debut}T00:00:00Z`)) / 86400000);
  return (
    <Feuille cote="gauche" tete={<><span>{BRAND}</span><span>Le voyage en courbes</span></>} data-section="courbes">
      <div className="courbes">
        <h2>Le voyage en courbes</h2>
        <p className="courbes-sous">Mon humeur et mon énergie, jour après jour : les lignes suivent la tendance sur cinq jours, les petits points la note de chaque jour.</p>
        <svg viewBox={`0 0 ${L} ${H}`} width={`${L}mm`} height={`${H}mm`}>
          {etapes.map((e) => {
            const x0 = x(jourDe(e.debut) - 0.5), x1 = x(jourDe(e.fin) + 0.5);
            return (
              <g key={e.n}>
                <rect x={x0} y={h} width={Math.max(0, x1 - x0)} height={H - h - b} fill={e.couleur} opacity="0.12" />
                <text x={(x0 + x1) / 2} y={H - b + 5} textAnchor="middle" fontSize="3" fontWeight="700" fill={e.couleur}>{e.n}</text>
              </g>
            );
          })}
          {[1, 2, 3, 4, 5].map((v) => (
            <g key={v}>
              <line x1={g} x2={L - d} y1={y(v)} y2={y(v)} stroke="#E6DED0" strokeWidth="0.2" />
              <text x={g - 2} y={y(v) + 1} textAnchor="end" fontSize="2.6" fill="#948B7E">{v}</text>
            </g>
          ))}
          {/* La note brute de chaque jour, en petit, sous la tendance. */}
          {serie.filter((p) => p.humeur != null).map((p) => (
            <circle key={`h${p.date}`} cx={x(p.jour)} cy={y(p.humeur)} r="0.55" fill="#BC5B2E" opacity="0.35" />
          ))}
          <polyline points={trace("energie")} fill="none" stroke="#2FA8E0" strokeWidth="0.8" strokeLinejoin="round" />
          <polyline points={trace("humeur")} fill="none" stroke="#BC5B2E" strokeWidth="1.1" strokeLinejoin="round" />
          {[...hauts.map((p) => ({ ...p, haut: true })), ...bas].map((p) => (
            <circle key={p.date} cx={x(p.jour)} cy={y(p.humeur || p.energie)} r="1.1" fill={p.haut ? "#3FBF6F" : "#C0392B"} />
          ))}
          <text x={g} y={H - 3} fontSize="2.8" fill="#948B7E">Jour 0</text>
          <text x={L - d} y={H - 3} textAnchor="end" fontSize="2.8" fill="#948B7E">Jour {jours}</text>
        </svg>
        <div className="courbes-legende">
          <span><i style={{ background: "#BC5B2E" }} /> Humeur</span>
          <span><i style={{ background: "#2FA8E0" }} /> Énergie</span>
          <span><i className="rond" style={{ background: "#3FBF6F" }} /> Plus beaux jours</span>
          <span><i className="rond" style={{ background: "#C0392B" }} /> Jours sans</span>
        </div>
        <div className="courbes-extremes">
          <div>
            <h3>Les plus beaux jours</h3>
            {hauts.map((p) => <p key={p.date}><b>Jour {afficheJour(p.jour)}</b> · {p.lieu} <span className="courbes-titre">{posts.find((q) => q.date === p.date)?.titre}</span></p>)}
          </div>
          <div>
            <h3>Les jours sans</h3>
            {bas.map((p) => <p key={p.date}><b>Jour {afficheJour(p.jour)}</b> · {p.lieu} <span className="courbes-titre">{posts.find((q) => q.date === p.date)?.titre}</span></p>)}
          </div>
        </div>
      </div>
    </Feuille>
  );
}

// La page qui ouvre chaque étape : son nom en grand, ses chiffres, sa plus
// belle photo.
export function OuvertureEtape({ etape, posts, rencontres }) {
  const c = chiffresEtape(posts);
  const photo = photoDEtape(posts);
  const tuiles = [
    { n: stageDays(etape), l: "jours" },
    { n: c.lieux.length, l: c.lieux.length > 1 ? "lieux" : "lieu" },
    c.marche > 0 && { n: c.marche, l: "km à pied" },
    ...c.transports.map((t) => ({ n: t.km, l: `km ${t.libelle}`, ic: t.ic })),
    c.logements > 0 && { n: c.logements, l: c.logements > 1 ? "logements" : "logement" },
    rencontres > 0 && { n: rencontres, l: rencontres > 1 ? "rencontres" : "rencontre" },
    c.photos > 0 && { n: c.photos, l: "photos" },
  ].filter(Boolean);
  return (
    <Feuille cote="droite" stage={etape} className="feuille-ouverture-etape">
      <div className="ouv-etape">
        <div className="ouv-etape-n">Étape {etape.n}</div>
        <h2>{etape.nom}</h2>
        <div className="ouv-etape-dates">{plageDates(etape.debut, etape.fin)} · jours {afficheJour(posts[0]?.day_number)} à {afficheJour(posts[posts.length - 1]?.day_number)}</div>
        {photo && <img className="ouv-etape-photo" src={photo} alt="" />}
        <div className="ouv-etape-chiffres">
          {tuiles.map((t) => <div key={t.l}><strong>{t.n}</strong><span>{t.ic ? `${t.ic} ` : ""}{t.l}</span></div>)}
        </div>
        {c.humeur != null && (
          <div className="ouv-etape-humeur">Humeur moyenne <b>{String(c.humeur).replace(".", ",")}</b>/5{c.aventure != null ? <> · aventure <b>{String(c.aventure).replace(".", ",")}</b>/5</> : null}</div>
        )}
        {c.lieux.length > 0 && <div className="ouv-etape-lieux">📍 {c.lieux.slice(0, 12).join(" · ")}</div>}
      </div>
    </Feuille>
  );
}

// « Ce que je garde » : les réflexions de fin de journée, réunies en épilogue.
export function PagesGarde({ pages, etapeDe }) {
  return pages.map((page, k) => (
    <Feuille key={`garde${k}`} cote="gauche" tete={<><span>{BRAND}</span><span>Ce que je garde{pages.length > 1 ? ` · ${k + 1}/${pages.length}` : ""}</span></>} data-section={k === 0 ? "garde" : undefined}>
      <div className="garde">
        {k === 0 && <h2>Ce que je garde</h2>}
        {page.map((x) => (
          <blockquote key={x.date} style={{ "--stage": etapeDe(x.date)?.couleur || "#BC5B2E" }}>
            <p>{x.texte}</p>
            <cite>Jour {afficheJour(x.jour)} · {x.lieu}</cite>
          </blockquote>
        ))}
      </div>
    </Feuille>
  ));
}

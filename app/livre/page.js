import { supabaseAdmin } from "../../lib/server";
import { afficheJour, decoupeAnecdotes, stageDays, plageDates } from "../../lib/stages";
import { paragraphes } from "../../lib/recit";
import { calendrierServeur } from "../../lib/etapesServeur";
import { photosDuJour } from "../../lib/recap";
import { chiffresLivre, moyennesNotes, meteosFrequentes, avanceeEtape, PHOTOS_PAR_PLANCHE, decouperAgenda, paginerReflexions } from "../../lib/livre";
import { meteoInfo } from "../../lib/weather";
import { totauxKm, arrondiKm, modeInfo } from "../../lib/geo";
import PrintButton from "./PrintButton";
import Ajusteur from "./Ajusteur";
import PagesPhotos from "./Planche";
import { Feuille, Progression, BRAND } from "./Feuille";
import { CATEGORIES_TOPS, nettoyerTops, paquetsTops } from "../../lib/tops";
import { PageTrace, PageCourbes, OuvertureEtape, PagesGarde } from "./Pages";

export const revalidate = 300;

// Zone utile d'une page photo : A4 moins les marges, l'en-tête et le pied.
const PLANCHE = { largeur: 178, hauteur: 248 };

const NOTES = [
  { key: "note_humeur", label: "Humeur", ic: "😊" },
  { key: "note_energie", label: "Énergie", ic: "⚡" },
  { key: "note_sociale", label: "Sociale", ic: "🤝" },
  { key: "note_aventure", label: "Aventure", ic: "🌋" },
];

// Couverture : les couleurs des étapes en taches légères, du début à la fin du voyage.
function aquarelle(etapes) {
  const places = ["18% 18%", "82% 26%", "30% 62%", "78% 72%", "50% 40%", "12% 88%"];
  const choisies = [0, 3, 5, 7, 9, 11].map((i) => etapes[i]).filter(Boolean);
  return [
    ...choisies.map((s, k) => `radial-gradient(42% 32% at ${places[k]}, ${s.couleur}2e, transparent 72%)`),
    "#fff",
  ].join(", ");
}

const dateCourte = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });

const dateLongue = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function Points({ v, max = 5 }) {
  return (
    <span className="livre-points">
      {Array.from({ length: max }, (_, i) => <i key={i} className={i < Math.round(v) ? "on" : ""} />)}
    </span>
  );
}

// Le bandeau du jour : ressentis, météo et distances, d'un coup d'œil.
function Bandeau({ e }) {
  const meteo = e.meteo?.code != null ? meteoInfo(e.meteo.code) : null;
  const km = totauxKm(e);
  const notes = NOTES.filter((n) => e[n.key] != null);
  if (!meteo && !notes.length && !km.total) return null;
  return (
    <div className="bandeau-jour">
      {meteo && (
        <span className="bandeau-item">
          {meteo.emoji} {meteo.label}
          {e.meteo.tmax != null && <span className="bandeau-faible">{e.meteo.tmax}° / {e.meteo.tmin}°</span>}
        </span>
      )}
      {notes.map((n) => (
        <span key={n.key} className="bandeau-item" title={n.label}>{n.ic} <Points v={e[n.key]} /></span>
      ))}
      {km.ancien && <span className="bandeau-item">📏 {arrondiKm(km.total)} km</span>}
      {km.marche > 0 && <span className="bandeau-item">🚶 {arrondiKm(km.marche)} km</span>}
      {km.trajets.map((t, i) => (
        <span key={i} className="bandeau-item">{modeInfo(t.mode).ic} {arrondiKm(t.km)} km</span>
      ))}
    </div>
  );
}

export default async function Livre() {
  const { STAGES, stageForDate, TRIP_START, TRIP_END, TRIP_DAYS } = await calendrierServeur();
  const db = supabaseAdmin();
  const [{ data }, { data: fichesRencontres }, { data: liens }, { data: ligneTops }] = await Promise.all([
    db.from("entries").select("*").eq("status", "published").order("date", { ascending: true }),
    db.from("rencontres").select("id, prenom, nom, pays, lieu_rencontre, activites, anecdote, photo_url, created_at").order("created_at", { ascending: true }),
    db.from("entry_rencontres").select("entry_date, rencontre_id"),
    // Table absente (migration pas encore faite) : pas de tops, rien ne casse.
    db.from("livre_tops").select("contenu").eq("id", 1).maybeSingle(),
  ]);
  // Les tops : autant de catégories par page que la place le permet.
  const tops = ligneTops?.contenu ? nettoyerTops(ligneTops.contenu) : null;
  const categoriesTops = tops ? CATEGORIES_TOPS.filter((c) => tops[c.id]?.length) : [];
  const pagesTops = paquetsTops(categoriesTops, (c) => tops[c.id].length);
  const rencontres = (fichesRencontres || []).length;
  // Les rencontres dans l'ordre du voyage : à la date du premier jour où elles
  // apparaissent, sinon à leur date de création.
  const premierJour = new Map();
  for (const l of liens || []) {
    const k = String(l.rencontre_id);
    if (!premierJour.has(k) || l.entry_date < premierJour.get(k)) premierJour.set(k, l.entry_date);
  }
  const gens = (fichesRencontres || [])
    .map((r) => ({ ...r, quand: premierJour.get(String(r.id)) || String(r.created_at || "").slice(0, 10) }))
    .sort((a, b) => (a.quand < b.quand ? -1 : 1));
  const pagesGens = [];
  for (let i = 0; i < gens.length; i += 6) pagesGens.push(gens.slice(i, i + 6));
  // La page est publique : une réflexion marquée privée n'y figure pas, comme
  // sur le blog.
  const posts = (data || []).map((r) => (r.reflexion_privee ? { ...r, reflexion: null } : r));
  const pagesAgenda = decouperAgenda(posts, stageForDate);
  const pagesGarde = paginerReflexions(posts.filter((p) => String(p.reflexion || "").trim())
    .map((p) => ({ date: p.date, jour: p.day_number, lieu: (p.lieux || [])[0] || "", texte: String(p.reflexion).trim() })));

  const tuiles = chiffresLivre(posts, { etapes: STAGES, rencontres: rencontres || 0, joursVoyage: TRIP_DAYS });
  const moyennes = moyennesNotes(posts);
  const meteos = meteosFrequentes(posts, meteoInfo).slice(0, 4);


  return (
    <main className="book">
      <div className="no-print book-toolbar">
        <p>
          Aperçu page par page, au format A4. Pour le PDF : « Imprimer » → <b>Enregistrer en PDF</b>, marges <b>aucune</b>,
          et cocher <b>Graphiques d'arrière-plan</b>.
        </p>
        <a href="/tops" className="btn-secondary" style={{ textDecoration: "none" }}>🏆 Les tops</a>
        <PrintButton />
      </div>

      <Ajusteur>
        {/* Couverture : page de droite */}
        <Feuille cote="droite" className="feuille-couverture" fond={aquarelle(STAGES)}>
          <div className="couverture">
            <div className="couverture-sur">Journal de voyage</div>
            <h1>{BRAND}</h1>
            <div className="couverture-sous">Mexique &amp; Amérique centrale</div>
            <div className="couverture-dates">{plageDates(TRIP_START, TRIP_END)} 2026</div>
          </div>
          <div className="couverture-etapes">
            {STAGES.map((s) => <i key={s.n} style={{ background: s.couleur, flex: stageDays(s) }} />)}
          </div>
        </Feuille>

        {/* Page de garde : le chemin parcouru. */}
        <PageTrace posts={posts} etapeDe={stageForDate} />

        {/* Double page d'ouverture : les étapes, puis les chiffres */}
        <Feuille cote="gauche" tete={<><span>{BRAND}</span><span>Le voyage</span></>}>
          <div className="ouverture">
            <h2>Le voyage en un coup d'œil</h2>
            <p className="ouverture-sous">{dateLongue(TRIP_START)} → {dateLongue(TRIP_END)} · {TRIP_DAYS} jours</p>
            <div className="frise">
              {STAGES.map((s) => (
                <i key={s.n} style={{ background: s.couleur, flex: stageDays(s) }}>{s.n}</i>
              ))}
            </div>
            <ol className="legende-etapes">
              {STAGES.map((s) => (
                <li key={s.n} style={{ "--stage": s.couleur }}>
                  <span className="legende-n">{s.n}</span>
                  <span className="legende-nom">{s.nom}</span>
                  <span className="legende-dates">{plageDates(s.debut, s.fin)} · {stageDays(s)} j</span>
                  <span className="legende-page" data-page-etape={s.n} />
                </li>
              ))}
            </ol>
            <ol className="legende-etapes legende-annexes">
              <li><span className="legende-n">≡</span><span className="legende-nom">Le sommaire, jour par jour</span><span /><span className="legende-page" data-page-section="agenda" /></li>
              <li><span className="legende-n">∿</span><span className="legende-nom">Le voyage en courbes</span><span /><span className="legende-page" data-page-section="courbes" /></li>
              {pagesGens.length > 0 && <li><span className="legende-n">☺</span><span className="legende-nom">Les rencontres</span><span className="legende-dates">{rencontres} personnes</span><span className="legende-page" data-page-section="rencontres" /></li>}
              {pagesTops.length > 0 && <li><span className="legende-n">★</span><span className="legende-nom">Les tops du voyage</span><span className="legende-dates">{categoriesTops.length} classements</span><span className="legende-page" data-page-section="tops" /></li>}
              {pagesGarde.length > 0 && <li><span className="legende-n">❝</span><span className="legende-nom">Ce que je garde</span><span className="legende-dates">{pagesGarde.flat().length} réflexions</span><span className="legende-page" data-page-section="garde" /></li>}
            </ol>
            <p className="ouverture-note">Chaque page porte la couleur de son étape, et un onglet à son numéro sur la tranche.</p>
          </div>
        </Feuille>

        <Feuille cote="droite" tete={<><span>{BRAND}</span><span>En chiffres</span></>}>
          <div className="ouverture">
            <h2>En chiffres</h2>
            <div className="kpis">
              {tuiles.map((t) => (
                <div key={t.l} className="kpi"><strong>{t.n}</strong><span>{t.ic ? `${t.ic} ` : ""}{t.l}</span></div>
              ))}
            </div>
            {NOTES.some((n) => moyennes[n.key] != null) && (
              <>
                <h3>Le ressenti moyen</h3>
                <div className="moyennes">
                  {NOTES.filter((n) => moyennes[n.key] != null).map((n) => (
                    <div key={n.key} className="moyenne">
                      <span>{n.ic} {n.label}</span>
                      <Points v={moyennes[n.key]} />
                      <b>{String(moyennes[n.key]).replace(".", ",")}</b>
                    </div>
                  ))}
                </div>
              </>
            )}
            {meteos.length > 0 && (
              <>
                <h3>Le temps qu'il a fait</h3>
                <div className="meteos">
                  {meteos.map((m) => <span key={m.libelle}>{m.libelle} <b>{m.jours} j</b></span>)}
                </div>
              </>
            )}
          </div>
        </Feuille>

        <PageCourbes posts={posts} etapes={STAGES} jours={TRIP_DAYS} />

        {/* Le sommaire jour par jour : la page de chaque journée, posée par
            l'Ajusteur une fois le livre paginé. */}
        {pagesAgenda.map((page, k) => (
          <Feuille key={`agenda${k}`} cote="gauche" tete={<><span>{BRAND}</span><span>Sommaire{pagesAgenda.length > 1 ? ` · ${k + 1}/${pagesAgenda.length}` : ""}</span></>} data-section={k === 0 ? "agenda" : undefined}>
            <div className="agenda">
              {k === 0 && <h2>Jour par jour</h2>}
              {page.map((x, i) => x.type === "etape" ? (
                <div key={i} className="agenda-etape" style={{ "--stage": x.etape?.couleur || "#BC5B2E" }}>
                  <b>{x.etape?.n ?? "·"}</b>{x.etape?.nom || "Hors étapes"}{x.suite ? " (suite)" : ""}
                </div>
              ) : (
                <div key={i} className="agenda-jour" style={{ "--stage": stageForDate(x.post.date)?.couleur || "#BC5B2E" }}>
                  <span className="agenda-n">{afficheJour(x.post.day_number)}</span>
                  <span className="agenda-date">{dateCourte(x.post.date)}</span>
                  <span className="agenda-titre">{x.post.titre}</span>
                  <span className="agenda-pointilles" />
                  <span className="agenda-page" data-page-jour={x.post.date} />
                </div>
              ))}
            </div>
          </Feuille>
        ))}

        {posts.map((e, idx) => {
          const stage = stageForDate(e.date);
          // Premier jour d'une étape : sa page d'ouverture d'abord.
          const ouvre = stage && (idx === 0 || stageForDate(posts[idx - 1].date)?.n !== stage.n);
          const jour = afficheJour(e.day_number);
          const toutes = photosDuJour(e);
          const photos = toutes.slice(0, PHOTOS_PAR_PLANCHE);
          const av = avanceeEtape(e.date, stage);
          const recit = Array.isArray(e.recit) ? e.recit : [];
          const titre = <>Jour {jour}{stage ? ` · ${stage.nom}` : ""}</>;

          // Une journée : ses photos (autant de pages qu'il faut pour que
          // chacune reste grande), puis son récit (autant de pages qu'il faut,
          // coupé entre deux phrases). Une journée sans photo n'a plus de page
          // « carte » qui ne portait que son titre. Gauche ou droite : décidé
          // après coup, d'après le numéro de page.
          return (
            <div key={e.date} className="livre-jour-groupe">
            {ouvre && (
              <div className="livre-etape" data-etape={stage.n}>
                <OuvertureEtape
                  etape={stage}
                  posts={posts.filter((p) => p.date >= stage.debut && p.date <= stage.fin)}
                  rencontres={gens.filter((r) => r.quand >= stage.debut && r.quand <= stage.fin).length}
                />
              </div>
            )}
            <div className="livre-jour" data-jour={e.date} data-etape={stage?.n ?? ""}>
              {photos.length > 0 && (
                <PagesPhotos photos={photos} {...PLANCHE} stage={stage} jour={jour} av={av} lieux={e.lieux} />
              )}

              <Feuille cote="droite" stage={stage} className="feuille-texte" pied={<><span>{dateLongue(e.date)}</span><Progression av={av} /><span>Jour {jour}</span></>}>
                <div className="texte-corps">
                  <div className="jour-entete">
                    <div className="jour-num">{titre}</div>
                    <h2>{e.titre}</h2>
                    <div className="jour-date">{dateLongue(e.date)}</div>
                    {e.lieux?.length > 0 && <div className="jour-lieux">📍 {e.lieux.join(" · ")}</div>}
                    <Bandeau e={e} />
                  </div>
                  {e.ouverture && <p className="chapo">{e.ouverture}</p>}
                  {e.format === "recit"
                    // Récit complet : chaque paragraphe est un bloc à part.
                    ? recit.flatMap((it, i) => [
                        it.activite ? <h3 key={`t${i}`} className="recit-intertitre">{it.activite}</h3> : null,
                        ...paragraphes(it.detail).map((p, j) => <p key={`p${i}-${j}`} className="recit-para">{p}</p>),
                      ]).filter(Boolean)
                    : recit.map((it, i) => (
                      <div key={i} className="moment">
                        {it.activite && <h3>{it.activite}</h3>}
                        {it.detail && <p>{it.detail}</p>}
                      </div>
                    ))}
                  {decoupeAnecdotes(e.anecdote).map((a, i, liste) => (
                    <div key={`a${i}`} className="encadre">
                      <div className="encadre-titre">{liste.length > 1 ? `Anecdote ${i + 1}` : "L'anecdote"}</div>
                      <p>{a}</p>
                    </div>
                  ))}
                  {e.adresse && <div className="encadre"><div className="encadre-titre">Bonne adresse</div><p>{e.adresse}</p></div>}
                  {e.reflexion && <div className="encadre citation"><div className="encadre-titre">Ce que je garde</div><p>{e.reflexion}</p></div>}
                </div>
              </Feuille>

              {/* Modèle des pages de suite : l'Ajusteur le recopie autant de
                  fois que le récit le demande. */}
              <Feuille cote="gauche" stage={stage} className="feuille-suite" hidden pied={<><span>{dateLongue(e.date)}</span><Progression av={av} /><span>Jour {jour} · suite</span></>}>
                <div className="texte-corps" />
              </Feuille>
            </div>
            </div>
          );
        })}

        {/* Toutes les rencontres, dans l'ordre du voyage. */}
        {pagesGens.map((page, k) => (
          <Feuille key={`gens${k}`} cote="gauche" tete={<><span>{BRAND}</span><span>Les rencontres{pagesGens.length > 1 ? ` · ${k + 1}/${pagesGens.length}` : ""}</span></>} data-section={k === 0 ? "rencontres" : undefined}>
            <div className="rencontres-livre">
              {k === 0 && <h2>Les rencontres</h2>}
              <div className="rencontres-grille">
                {page.map((r) => {
                  const st = stageForDate(r.quand);
                  return (
                    <div key={r.id} className="rencontre-carte" style={{ "--stage": st?.couleur || "#BC5B2E" }}>
                      {r.photo_url
                        ? <img src={r.photo_url} alt="" />
                        : <div className="rencontre-initiale">{(r.prenom || "?")[0].toUpperCase()}</div>}
                      <div className="rencontre-texte">
                        <div className="rencontre-nom">{r.prenom}{r.nom ? ` ${r.nom}` : ""}</div>
                        <div className="rencontre-ou">
                          {[r.pays, r.lieu_rencontre].filter(Boolean).join(" · ")}
                          {st ? <span> · étape {st.n}</span> : null}
                        </div>
                        {(r.anecdote || r.activites) && <p>{r.anecdote || r.activites}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </Feuille>
        ))}

        {/* Les tops du voyage, proposés par Claude et retouchés (/tops). */}
        {pagesTops.map((cats, k) => (
          <Feuille key={`tops${k}`} cote="gauche" tete={<><span>{BRAND}</span><span>Les tops{pagesTops.length > 1 ? ` · ${k + 1}/${pagesTops.length}` : ""}</span></>} data-section={k === 0 ? "tops" : undefined}>
            <div className="tops-livre">
              {k === 0 && <h2>Les tops du voyage</h2>}
              {cats.map((c) => (
                <div key={c.id} className="top-bloc">
                  <h3>{c.ic} {c.titre}</h3>
                  {tops[c.id].map((x, i) => (
                    <div key={i} className="top-item" style={{ "--stage": (x.quand && stageForDate(x.quand)?.couleur) || "#BC5B2E" }}>
                      <div className="top-rang">{i + 1}</div>
                      <div>
                        <span className="top-nom">{x.nom}</span>
                        {(x.ou || x.quand) && <span className="top-ou">{[x.ou, x.quand && dateCourte(x.quand)].filter(Boolean).join(" · ")}</span>}
                        {x.pourquoi && <div className="top-pourquoi">{x.pourquoi}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Feuille>
        ))}

        <PagesGarde pages={pagesGarde} etapeDe={stageForDate} />

        {posts.length === 0 && (
          <Feuille cote="gauche"><p className="empty">Les aventures n'ont pas encore commencé.</p></Feuille>
        )}
      </Ajusteur>
    </main>
  );
}

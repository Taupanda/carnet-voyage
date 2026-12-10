"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import AdminGate from "../AdminGate";
import { appelApi } from "../../lib/jeton";
import Nuits from "./Nuits";

// Le contrôle qualité du carnet : ce qui manque ou cloche, avec un lien vers
// chaque journée à corriger. À passer avant d'imprimer le livre.
export default function Qualite() {
  return (
    <AdminGate>
      <QualiteBody />
    </AdminGate>
  );
}

const ORDRE = { erreur: 0, manque: 1, conseil: 2 };
const LIBELLE = { erreur: "À corriger", manque: "À compléter", conseil: "À vérifier" };

const dateCourte = (d) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

function QualiteBody() {
  const [r, setR] = useState(null);
  const [err, setErr] = useState(null);
  const [ouvert, setOuvert] = useState(null);

  async function charger() {
    setErr(null);
    const res = await appelApi("/api/qualite", { timeout: 60000 });
    if (!res.ok) { setErr("Analyse impossible : " + ((await res.json().catch(() => ({}))).error || res.status)); return; }
    setR(await res.json());
  }
  useEffect(() => { charger(); }, []);

  const aVoir = (r?.controles || []).filter((c) => c.cas.length)
    .sort((a, b) => ORDRE[a.gravite] - ORDRE[b.gravite] || b.cas.length - a.cas.length);
  const ok = (r?.controles || []).filter((c) => !c.cas.length);
  const s = r?.resume;

  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 70, maxWidth: 680 }}>
      <Link href="/atelier" className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>← Menu</Link>
      <h1 className="display" style={{ fontSize: "clamp(26px, 4vw, 38px)", margin: "10px 0 4px" }}>Qualité du carnet</h1>
      <p style={{ color: "var(--ink2)", marginBottom: 16 }}>
        Ce qui manque ou cloche dans les posts, la carte, les photos, les rencontres et le budget. Touche une date pour la corriger.
      </p>
      {err && <p className="error">{err}</p>}
      {!r && !err && <p className="empty">Analyse en cours…</p>}

      {s && (
        <div className="qa-resume">
          <div><b>{s.tauxComplet} %</b><span>des posts publiés complets ({s.complets}/{s.publies})</span></div>
          <div><b>{s.posts}/{s.joursEcoules}</b><span>jours écoulés racontés</span></div>
          <div className="qa-erreur"><b>{s.erreurs}</b><span>à corriger</span></div>
          <div className="qa-manque"><b>{s.manques}</b><span>à compléter</span></div>
          <div className="qa-conseil"><b>{s.conseils}</b><span>à vérifier</span></div>
        </div>
      )}

      {r && <Nuits onFait={charger} />}

      {aVoir.map((c) => (
        <section key={c.id} className={`qa-controle qa-${c.gravite}`}>
          <button className="qa-tete" onClick={() => setOuvert(ouvert === c.id ? null : c.id)} aria-expanded={ouvert === c.id}>
            <span className="qa-pastille">{LIBELLE[c.gravite]}</span>
            <span className="qa-titre">{c.titre}</span>
            <span className="qa-nb">{c.cas.length}</span>
          </button>
          {ouvert === c.id && (
            <div className="qa-corps">
              {c.explication && <p className="qa-explication">{c.explication}</p>}
              <ul>
                {c.cas.slice(0, 200).map((x, i) => (
                  <li key={i}>
                    {x.date && <Link href={`/journal?date=${x.date}`} className="qa-date">{dateCourte(x.date)}</Link>}
                    <span>{x.texte}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}

      {ok.length > 0 && (
        <details className="qa-ok">
          <summary>✓ {ok.length} contrôles sans problème</summary>
          <ul>{ok.map((c) => <li key={c.id}>{c.titre}</li>)}</ul>
        </details>
      )}
      {r && <button className="btn-secondary" style={{ marginTop: 16 }} onClick={charger}>Relancer l'analyse</button>}
    </main>
  );
}

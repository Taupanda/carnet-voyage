"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import AdminGate from "../AdminGate";
import { appelApi } from "../../lib/jeton";
import { CATEGORIES_TOPS, PAR_TOP } from "../../lib/tops";

// Les tops du livre : Claude propose, l'auteur retouche (renommer, réécrire,
// réordonner, retirer, ajouter), puis enregistre. Le livre les affiche tels
// qu'enregistrés.
export default function Tops() {
  return <AdminGate><TopsBody /></AdminGate>;
}

const vide = () => ({ nom: "", ou: "", quand: null, pourquoi: "" });

function TopsBody() {
  const [tops, setTops] = useState(null);
  const [le, setLe] = useState(null);
  const [etat, setEtat] = useState("chargement"); // chargement | pret | generation | enregistrement
  const [msg, setMsg] = useState(null);
  const [modifie, setModifie] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await appelApi("/api/tops");
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setMsg("Lecture impossible : " + (d.error || res.status) + " — la table livre_tops existe-t-elle ?");
      setTops(d.contenu || null);
      setLe(d.le || null);
      setEtat("pret");
    })();
  }, []);

  async function generer() {
    if (tops && !window.confirm("Remplacer les tops actuels par une nouvelle proposition de Claude ? Tes retouches seront perdues.")) return;
    setEtat("generation"); setMsg(null);
    const res = await appelApi("/api/tops", { method: "POST", body: "{}", timeout: 290000 });
    const d = await res.json().catch(() => ({}));
    setEtat("pret");
    if (!res.ok) { setMsg("Génération impossible : " + (d.error || res.status)); return; }
    setTops(d.contenu); setModifie(false); setLe(new Date().toISOString());
    setMsg("Proposition prête : relis, retouche, puis enregistre si tu as modifié quelque chose.");
  }

  async function enregistrer() {
    setEtat("enregistrement"); setMsg(null);
    const res = await appelApi("/api/tops", { method: "PUT", body: JSON.stringify({ contenu: tops }) });
    const d = await res.json().catch(() => ({}));
    setEtat("pret");
    if (!res.ok) { setMsg("Enregistrement impossible : " + (d.error || res.status)); return; }
    setTops(d.contenu); setModifie(false); setMsg("Enregistré : le livre affiche ces tops.");
  }

  const maj = (cat, fn) => { setTops((t) => ({ ...t, [cat]: fn([...(t?.[cat] || [])]) })); setModifie(true); };

  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 90, maxWidth: 720 }}>
      <Link href="/livre" className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>← Le livre</Link>
      <h1 className="display" style={{ fontSize: "clamp(26px, 4vw, 38px)", margin: "10px 0 4px" }}>Les tops du voyage</h1>
      <p style={{ color: "var(--ink2)", marginBottom: 14 }}>
        Claude propose des classements à partir de tout ton carnet — ce que tu as écrit, tes nuits, tes ressentis, tes rencontres.
        Tu gardes la main : chaque ligne se réécrit, se déplace ou se retire. Ils prennent place en fin de livre.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button className="btn" onClick={generer} disabled={etat !== "pret"}>
          {etat === "generation" ? "Claude lit ton carnet… (jusqu'à 2 min)" : tops ? "↻ Nouvelle proposition" : "✨ Proposer les tops"}
        </button>
        {tops && <button className="btn-secondary" onClick={enregistrer} disabled={etat !== "pret" || !modifie}>{etat === "enregistrement" ? "…" : modifie ? "Enregistrer mes retouches" : "Enregistré"}</button>}
      </div>
      {le && <p style={{ fontSize: 12.5, color: "var(--muted)", margin: "0 0 12px" }}>Dernière mise à jour : {new Date(le).toLocaleString("fr-FR")}</p>}
      {msg && <p className="tops-msg">{msg}</p>}
      {etat === "chargement" && <p className="empty">Chargement…</p>}

      {tops && CATEGORIES_TOPS.map((c) => (
        <section key={c.id} className="tops-cat">
          <h2>{c.ic} {c.titre}</h2>
          {(tops[c.id] || []).map((x, i) => (
            <div key={i} className="tops-ligne">
              <span className="tops-rang">{i + 1}</span>
              <div className="tops-champs">
                <input className="input" value={x.nom} placeholder="Nom" onChange={(e) => maj(c.id, (l) => { l[i] = { ...l[i], nom: e.target.value }; return l; })} />
                <div style={{ display: "flex", gap: 6 }}>
                  <input className="input" style={{ flex: 2 }} value={x.ou || ""} placeholder="Où" onChange={(e) => maj(c.id, (l) => { l[i] = { ...l[i], ou: e.target.value }; return l; })} />
                  <input className="input" style={{ flex: 1.3 }} type="date" value={x.quand || ""} onChange={(e) => maj(c.id, (l) => { l[i] = { ...l[i], quand: e.target.value || null }; return l; })} />
                </div>
                <textarea className="input" rows={2} value={x.pourquoi || ""} placeholder="Pourquoi, en une phrase" onChange={(e) => maj(c.id, (l) => { l[i] = { ...l[i], pourquoi: e.target.value }; return l; })} />
              </div>
              <span className="moment-ordre">
                <button onClick={() => maj(c.id, (l) => { [l[i - 1], l[i]] = [l[i], l[i - 1]]; return l; })} disabled={i === 0} aria-label="Monter">↑</button>
                <button onClick={() => maj(c.id, (l) => { [l[i + 1], l[i]] = [l[i], l[i + 1]]; return l; })} disabled={i === (tops[c.id] || []).length - 1} aria-label="Descendre">↓</button>
              </span>
              <button className="cmt-del" onClick={() => maj(c.id, (l) => l.filter((_, j) => j !== i))} aria-label="Retirer">✕</button>
            </div>
          ))}
          {(tops[c.id] || []).length < PAR_TOP && (
            <button className="btn-secondary" style={{ padding: "6px 12px", fontSize: 12.5 }} onClick={() => maj(c.id, (l) => [...l, vide()])}>+ Ajouter</button>
          )}
        </section>
      ))}
      {tops && modifie && (
        <div className="tops-barre">
          <button className="btn" onClick={enregistrer} disabled={etat !== "pret"}>{etat === "enregistrement" ? "…" : "Enregistrer mes retouches"}</button>
        </div>
      )}
    </main>
  );
}

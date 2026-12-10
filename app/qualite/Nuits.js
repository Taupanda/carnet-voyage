"use client";
import { useEffect, useState } from "react";
import { appelApi } from "../../lib/jeton";

// Compléter d'un coup les nuits sans hébergement, en reprenant celui de la
// nuit précédente. Chaque proposition se coche, se corrige ou se laisse ; celles
// d'un jour de trajet ou d'une autre étape partent décochées.
const dateCourte = (d) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function Nuits({ onFait }) {
  const [props, setProps] = useState(null);
  const [ouvert, setOuvert] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function charger() {
    const res = await appelApi("/api/hebergements");
    if (!res.ok) { setMsg("Chargement impossible."); setProps([]); return; }
    const liste = await res.json();
    setProps(liste.map((p) => ({ ...p, choisi: p.sure, valeur: p.hebergement })));
  }
  useEffect(() => { charger(); }, []);

  if (!props?.length && !msg) return null;
  const choisies = (props || []).filter((p) => p.choisi && p.valeur.trim());
  const maj = (i, champ, v) => setProps((l) => l.map((p, j) => (j === i ? { ...p, [champ]: v } : p)));

  async function appliquer() {
    setBusy(true);
    setMsg(null);
    const res = await appelApi("/api/hebergements", {
      method: "POST",
      body: JSON.stringify({ maj: choisies.map((p) => ({ date: p.date, hebergement: p.valeur })) }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg("Échec : " + (d.error || res.status)); return; }
    setMsg(`${d.faites} nuit${d.faites > 1 ? "s" : ""} complétée${d.faites > 1 ? "s" : ""}.`);
    await charger();
    onFait?.();
  }

  return (
    <section className="nuits">
      <button className="nuits-tete" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
        <span>🛏️ <b>{props?.length || 0}</b> nuit{props?.length > 1 ? "s" : ""} sans hébergement</span>
        <span className="nuits-action">{ouvert ? "Fermer" : "Compléter →"}</span>
      </button>
      {msg && <p className="nuits-msg">{msg}</p>}
      {ouvert && props?.length > 0 && (
        <div className="nuits-corps">
          <p className="qa-explication">Repris de la nuit précédente. Décoche ou corrige si tu avais changé d'endroit.</p>
          {props.map((p, i) => (
            <label key={p.date} className={"nuits-ligne" + (p.choisi ? "" : " off")}>
              <input type="checkbox" checked={p.choisi} onChange={(e) => maj(i, "choisi", e.target.checked)} />
              <span className="nuits-date">{dateCourte(p.date)}{p.lieux.length ? ` · ${p.lieux[0]}` : ""}</span>
              <input className="input nuits-valeur" value={p.valeur} onChange={(e) => maj(i, "valeur", e.target.value)} />
              {p.raison && <span className="nuits-raison">{p.raison}, à vérifier</span>}
            </label>
          ))}
          <button className="btn" onClick={appliquer} disabled={busy || !choisies.length} style={{ marginTop: 10, width: "100%" }}>
            {busy ? "…" : `Compléter ${choisies.length} nuit${choisies.length > 1 ? "s" : ""}`}
          </button>
        </div>
      )}
    </section>
  );
}

"use client";
import { useState } from "react";
import Link from "next/link";
import AdminGate from "../AdminGate";
import { appelApi } from "../../lib/jeton";
import { enGeoJSON } from "../../lib/carte";

// Les données de la carte, à télécharger pour faire une carte ailleurs
// (ChatGPT, uMap, Google My Maps…) : positions, trajets, transports, étapes et
// points d'intérêt.
export default function CarteDonnees() {
  return <AdminGate><Corps /></AdminGate>;
}

const PROMPT = `Voici les données de mon voyage de 100 jours au Mexique et en Amérique centrale (fichier joint).
Crée une carte interactive en un seul fichier HTML avec Leaflet (fond OpenStreetMap) :
- le parcours jour par jour, une ligne par trajet, colorée selon l'étape (champ « couleur »), avec un style différent selon le moyen de transport (bus, avion, bateau…) et une légende ;
- un point par journée (au clic : date, jour, titre, lieux, hébergement) ;
- les points d'intérêt avec une icône selon leur type (au clic : nom, date, ce que j'y ai fait) ;
- un sélecteur pour n'afficher qu'une étape, et un curseur pour rejouer le voyage jour après jour.
Les coordonnées des points d'intérêt sont approximatives (champ « certitude »).`;

function telecharger(nom, contenu) {
  const blob = new Blob([JSON.stringify(contenu, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function Corps() {
  const [d, setD] = useState(null);
  const [etat, setEtat] = useState(null);
  const [err, setErr] = useState(null);
  const [copie, setCopie] = useState(false);

  async function preparer(avecPoi) {
    setEtat(avecPoi ? "poi" : "base"); setErr(null);
    const res = avecPoi
      ? await appelApi("/api/carte", { method: "POST", body: "{}", timeout: 290000 })
      : await appelApi("/api/carte");
    const r = await res.json().catch(() => ({}));
    setEtat(null);
    if (!res.ok) { setErr("Préparation impossible : " + (r.error || res.status)); return; }
    setD(r);
  }

  const date = new Date().toISOString().slice(0, 10);
  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 70, maxWidth: 640 }}>
      <Link href="/atelier" className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>← Menu</Link>
      <h1 className="display" style={{ fontSize: "clamp(26px, 4vw, 38px)", margin: "10px 0 4px" }}>Données de la carte</h1>
      <p style={{ color: "var(--ink2)", marginBottom: 16 }}>
        Tes positions jour par jour, tes trajets avec leurs moyens de transport et leurs kilomètres, tes étapes, et les points
        d'intérêt cités dans tes récits avec leurs coordonnées — à donner à ChatGPT (ou à un outil de carte) pour en faire une carte.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn" onClick={() => preparer(true)} disabled={!!etat}>
          {etat === "poi" ? "Claude relit ton carnet… (1 à 2 min)" : "Préparer, avec les points d'intérêt"}
        </button>
        <button className="btn-secondary" onClick={() => preparer(false)} disabled={!!etat}>
          {etat === "base" ? "…" : "Sans les points d'intérêt (instantané)"}
        </button>
      </div>
      {err && <p className="error" style={{ marginTop: 12 }}>{err}</p>}

      {d && (
        <section className="carte-resultat">
          <p>
            <b>{d.jours.length}</b> journées ({d.jours.filter((j) => j.lat != null).length} géolocalisées) ·{" "}
            <b>{d.trajets.length}</b> trajets · <b>{d.etapes.length}</b> étapes · <b>{d.points_interet.length}</b> points d'intérêt
          </p>
          {d.jours.some((j) => j.lat == null) && (
            <p className="carte-avert">
              Sans position : {d.jours.filter((j) => j.lat == null).map((j) => j.date).join(", ")}. Ces journées n'apparaîtront pas sur la carte.
            </p>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn" onClick={() => telecharger(`carte-voyage-${date}.geojson`, enGeoJSON(d))}>⬇️ GeoJSON (conseillé)</button>
            <button className="btn-secondary" onClick={() => telecharger(`carte-voyage-${date}.json`, d)}>⬇️ JSON détaillé</button>
          </div>
          <h2>Pour ChatGPT</h2>
          <p style={{ fontSize: 13.5, color: "var(--ink2)" }}>Joins le fichier GeoJSON et colle cette demande :</p>
          <pre className="carte-prompt">{PROMPT}</pre>
          <button className="btn-secondary" onClick={async () => { try { await navigator.clipboard.writeText(PROMPT); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch {} }}>
            {copie ? "Copié ✓" : "Copier la demande"}
          </button>
          {d.points_interet.length > 0 && (
            <>
              <h2>Points d'intérêt relevés</h2>
              <ul className="carte-poi">
                {d.points_interet.map((p, i) => (
                  <li key={i}><b>{p.nom}</b> <span>{[p.lieu, p.date, p.certitude !== "haute" && `position ${p.certitude}`].filter(Boolean).join(" · ")}</span></li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </main>
  );
}

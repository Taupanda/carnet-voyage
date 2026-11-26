"use client";
import { useState, useEffect } from "react";
import AdminGate from "../AdminGate";
import { todayLocal } from "../../lib/stages";
import { useCalendrier } from "../EtapesProvider";
import { useTaux, deviseDeLEtape, lireMontant, DEVISES, CODES } from "../../lib/devises";

export default function Convertisseur() {
  return (
    <AdminGate>
      <ConvBody />
    </AdminGate>
  );
}

// La monnaie suit l'étape en cours ; les boutons du haut permettent d'en
// changer (un jour de frontière, ou pour préparer le pays suivant).
function ConvBody() {
  const { stageForDate } = useCalendrier();
  const [code, setCode] = useState(() => deviseDeLEtape(stageForDate(todayLocal())));
  const { taux, connu, date, etat, actualiser } = useTaux();
  const rate = taux(code);
  const d = DEVISES[code];
  const [eur, setEur] = useState("");
  const [loc, setLoc] = useState("");
  const [last, setLast] = useState("eur");

  // Recalcule le champ dérivé quand le taux ou la monnaie change.
  useEffect(() => {
    if (last === "eur") { const n = lireMontant(eur); setLoc(n == null ? "" : (n * rate).toFixed(2)); }
    else { const n = lireMontant(loc); setEur(n == null ? "" : (n / rate).toFixed(2)); }
  }, [rate]); // eslint-disable-line

  const onEur = (v) => {
    setLast("eur"); setEur(v);
    const n = lireMontant(v); setLoc(n == null ? "" : (n * rate).toFixed(2));
  };
  const onLoc = (v) => {
    setLast("loc"); setLoc(v);
    const n = lireMontant(v); setEur(n == null ? "" : (n / rate).toFixed(2));
  };

  return (
    <main className="container" style={{ paddingTop: 30, paddingBottom: 70, maxWidth: 520 }}>
      <p className="eyebrow">Outil</p>
      <h1 className="display" style={{ fontSize: "clamp(26px, 5vw, 38px)", margin: "8px 0 6px" }}>{d.nom} ⇄ Euros</h1>
      <div className="conv-quick" style={{ marginBottom: 12 }}>
        {CODES.map((c) => (
          <button key={c} className={"filter" + (c === code ? " on" : "")} onClick={() => setCode(c)}>{DEVISES[c].long}</button>
        ))}
      </div>
      <p style={{ color: "var(--muted)", marginBottom: 22, fontSize: 13.5 }}>
        {etat === "chargement"
          ? "Récupération du taux…"
          : etat === "direct" && connu(code)
          ? `Taux du jour · 1 € = ${rate.toFixed(2)} ${code}${date ? " · " + date : ""}`
          : connu(code)
          ? `Hors-ligne · dernier taux connu 1 € = ${rate.toFixed(2)} ${code}`
          : `Hors-ligne · taux estimé 1 € ≈ ${rate.toFixed(2)} ${code}`}{" "}
        <button className="link-btn" onClick={actualiser}>actualiser</button>
      </p>

      <div className="conv-card">
        <div className="conv-field">
          <label className="lbl">{d.long} ({code})</label>
          <input className="input conv-input" inputMode="decimal" placeholder="0" value={loc} onChange={(e) => onLoc(e.target.value)} />
        </div>
        <div className="conv-swap">⇅</div>
        <div className="conv-field">
          <label className="lbl">Euros (€)</label>
          <input className="input conv-input" inputMode="decimal" placeholder="0" value={eur} onChange={(e) => onEur(e.target.value)} />
        </div>
      </div>

      <div className="conv-quick">
        {d.rapides.map((v) => (
          <button key={"m" + v} className="filter" onClick={() => onLoc(String(v))}>{v} {code}</button>
        ))}
      </div>
      <div className="conv-quick" style={{ marginTop: 8 }}>
        {[10, 20, 50, 100].map((v) => (
          <button key={"e" + v} className="filter" onClick={() => onEur(String(v))}>{v} €</button>
        ))}
      </div>
    </main>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { borner, zoneSource } from "../lib/recadrage";

// Recadrer une photo en carré, avant de l'envoyer.
//
// Les rencontres s'affichent en rond (avatars) ou en vignette : une photo de
// groupe ou prise de loin y montrait surtout le décor. On cadre ici le visage :
// glisser pour déplacer, pincer ou utiliser le curseur pour zoomer. Le cercle
// montre ce que verront les avatars ; le carré entier sert aux vignettes.
//
// `source` : un File (photo qu'on vient de choisir) ou une URL (photo déjà
// enregistrée). onValider(blob) reçoit un JPEG carré.

const SORTIE = 1080;
const ZOOM_MAX = 5;

export default function Recadreur({ source, onValider, onAnnuler }) {
  const [img, setImg] = useState(null); // { el, l, h }
  const [cadre, setCadre] = useState(300);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const pointeurs = useRef(new Map());
  const pince = useRef(null);

  // Chargement de l'image. Une URL distante doit autoriser le CORS, sinon le
  // canvas serait « contaminé » et refuserait d'exporter.
  useEffect(() => {
    // `annule` : en développement, React monte l'effet deux fois ; l'image du
    // premier passage, dont l'adresse vient d'être libérée, échoue et
    // affichait une fausse erreur.
    let annule = false;
    let url = null;
    const el = new Image();
    if (typeof source === "string") {
      el.crossOrigin = "anonymous";
      el.src = source;
    } else {
      url = URL.createObjectURL(source);
      el.src = url;
    }
    el.onload = () => { if (!annule) { setErr(null); setImg({ el, l: el.naturalWidth, h: el.naturalHeight }); } };
    el.onerror = () => { if (!annule) setErr("Impossible d'ouvrir cette photo."); };
    return () => { annule = true; if (url) URL.revokeObjectURL(url); };
  }, [source]);

  useEffect(() => {
    const maj = () => setCadre(Math.min(320, Math.round(window.innerWidth * 0.8)));
    maj();
    window.addEventListener("resize", maj);
    return () => window.removeEventListener("resize", maj);
  }, []);

  const base = img ? cadre / Math.min(img.l, img.h) : 1; // l'image couvre juste le cadre
  const echelle = base * zoom;
  const taille = img ? { l: img.l * echelle, h: img.h * echelle } : { l: cadre, h: cadre };

  // Image chargée : centrée.
  useEffect(() => {
    if (!img) return;
    setZoom(1);
    const b = cadre / Math.min(img.l, img.h);
    setPos({ x: (cadre - img.l * b) / 2, y: (cadre - img.h * b) / 2 });
  }, [img, cadre]);

  // Zoomer en gardant fixe le point au centre du cadre.
  function changerZoom(z) {
    if (!img) return;
    const nz = Math.min(ZOOM_MAX, Math.max(1, z));
    const ancienne = base * zoom, nouvelle = base * nz;
    const cx = (cadre / 2 - pos.x) / ancienne, cy = (cadre / 2 - pos.y) / ancienne;
    setZoom(nz);
    setPos(borner({ x: cadre / 2 - cx * nouvelle, y: cadre / 2 - cy * nouvelle }, { l: img.l * nouvelle, h: img.h * nouvelle }, cadre));
  }

  function bas(e) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointeurs.current.size === 2) {
      const [a, b] = [...pointeurs.current.values()];
      pince.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  }
  function bouge(e) {
    const avant = pointeurs.current.get(e.pointerId);
    if (!avant || !img) return;
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointeurs.current.size === 2 && pince.current) {
      const [a, b] = [...pointeurs.current.values()];
      changerZoom(pince.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pince.current.d));
      return;
    }
    setPos((p) => borner({ x: p.x + e.clientX - avant.x, y: p.y + e.clientY - avant.y }, taille, cadre));
  }
  function haut(e) {
    pointeurs.current.delete(e.pointerId);
    if (pointeurs.current.size < 2) pince.current = null;
  }

  async function valider() {
    if (!img) return;
    setBusy(true);
    try {
      const { sx, sy, cote } = zoneSource(pos, echelle, cadre);
      const sortie = Math.min(SORTIE, Math.round(cote));
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = sortie;
      canvas.getContext("2d").drawImage(img.el, sx, sy, cote, cote, 0, 0, sortie, sortie);
      const blob = await new Promise((ok, ko) => {
        try { canvas.toBlob((b) => (b ? ok(b) : ko(new Error("export"))), "image/jpeg", 0.9); } catch (e) { ko(e); }
      });
      await onValider(blob);
    } catch {
      setErr("Cette photo ne peut pas être recadrée ici. Choisis-la à nouveau depuis la galerie, le recadrage s'ouvrira avant l'envoi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="recadreur-fond" role="dialog" aria-modal="true" aria-label="Recadrer la photo">
      <div className="recadreur">
        <p className="recadreur-titre">Recadrer</p>
        <div
          className="recadreur-cadre"
          style={{ width: cadre, height: cadre }}
          onPointerDown={bas}
          onPointerMove={bouge}
          onPointerUp={haut}
          onPointerCancel={haut}
        >
          {img && (
            <img
              src={img.el.src}
              crossOrigin={typeof source === "string" ? "anonymous" : undefined}
              alt=""
              draggable={false}
              style={{ width: taille.l, height: taille.h, transform: `translate(${pos.x}px, ${pos.y}px)` }}
            />
          )}
          <span className="recadreur-rond" aria-hidden="true" />
        </div>
        <input
          className="recadreur-zoom"
          type="range" min="1" max={ZOOM_MAX} step="0.01"
          value={zoom}
          onChange={(e) => changerZoom(Number(e.target.value))}
          aria-label="Zoom"
          disabled={!img}
        />
        {err && <p className="error">{err}</p>}
        <div className="recadreur-actions">
          <button className="btn-secondary" onClick={onAnnuler} disabled={busy}>Annuler</button>
          <button className="btn" onClick={valider} disabled={!img || busy}>{busy ? "…" : "Valider"}</button>
        </div>
      </div>
    </div>
  );
}

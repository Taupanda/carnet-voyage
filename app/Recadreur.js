"use client";
import { useEffect, useRef, useState } from "react";
import { borner, zoneSource, cadrePour, echelleCouvrante, RAPPORT } from "../lib/recadrage";

// Recadrer une photo en 4:3, avant de l'envoyer.
//
// Le format des vignettes de la page Rencontres, et celui de la future page
// des rencontres du livre. Une photo de groupe ou prise de loin y montrait
// surtout le décor : on cadre ici la personne. Glisser pour déplacer, pincer
// ou utiliser le curseur pour zoomer.
//
// `source` : un File (photo qu'on vient de choisir) ou une URL (photo déjà
// enregistrée). onValider(blob) reçoit un JPEG en 4:3.

const SORTIE = 1440; // largeur maximale exportée (1440 × 1080)
const ZOOM_MAX = 5;

export default function Recadreur({ source, onValider, onAnnuler }) {
  const [img, setImg] = useState(null); // { el, l, h }
  const [cadre, setCadre] = useState(cadrePour(300));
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
    const maj = () => setCadre(cadrePour(Math.min(400, Math.round(window.innerWidth * 0.84))));
    maj();
    window.addEventListener("resize", maj);
    return () => window.removeEventListener("resize", maj);
  }, []);

  const base = img ? echelleCouvrante(img, cadre) : 1; // l'image couvre juste le cadre
  const echelle = base * zoom;
  const taille = img ? { l: img.l * echelle, h: img.h * echelle } : cadre;

  // Image chargée : centrée.
  useEffect(() => {
    if (!img) return;
    setZoom(1);
    const b = echelleCouvrante(img, cadre);
    setPos({ x: (cadre.l - img.l * b) / 2, y: (cadre.h - img.h * b) / 2 });
  }, [img, cadre]);

  // Zoomer en gardant fixe le point au centre du cadre.
  function changerZoom(z) {
    if (!img) return;
    const nz = Math.min(ZOOM_MAX, Math.max(1, z));
    const ancienne = base * zoom, nouvelle = base * nz;
    const cx = (cadre.l / 2 - pos.x) / ancienne, cy = (cadre.h / 2 - pos.y) / ancienne;
    setZoom(nz);
    setPos(borner({ x: cadre.l / 2 - cx * nouvelle, y: cadre.h / 2 - cy * nouvelle }, { l: img.l * nouvelle, h: img.h * nouvelle }, cadre));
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
      const { sx, sy, sl, sh } = zoneSource(pos, echelle, cadre);
      const largeur = Math.min(SORTIE, Math.round(sl));
      const canvas = document.createElement("canvas");
      canvas.width = largeur;
      canvas.height = Math.round(largeur / RAPPORT);
      canvas.getContext("2d").drawImage(img.el, sx, sy, sl, sh, 0, 0, canvas.width, canvas.height);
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
          style={{ width: cadre.l, height: cadre.h }}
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

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import AdminGate from "../AdminGate";
import { appelApi } from "../../lib/jeton";
import { photosPrincipales, nomFichier, disposerPatchwork, recadrer, FORMATS } from "../../lib/patchwork";
import { zip } from "../../lib/zip";

// La photo principale de chaque journée : à télécharger en une archive, ou à
// assembler ici en un patchwork prêt à imprimer. Tout se fait sur le
// téléphone ; les photos viennent du stockage du carnet.
export default function Patchwork() {
  return <AdminGate><Corps /></AdminGate>;
}

function telecharger(blob, nom) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Les fichiers des photos, quatre à la fois. Celles qui échouent sont
// écartées et comptées.
async function chargerTout(photos, suivre) {
  const out = new Array(photos.length);
  let suivante = 0, faites = 0;
  async function ouvrier() {
    while (suivante < photos.length) {
      const i = suivante++;
      try {
        const res = await fetch(photos[i].url);
        if (!res.ok) throw new Error();
        out[i] = { ...photos[i], blob: await res.blob() };
      } catch {}
      suivre(++faites);
    }
  }
  await Promise.all([ouvrier(), ouvrier(), ouvrier(), ouvrier()]);
  return out.filter(Boolean);
}

function Corps() {
  const [photos, setPhotos] = useState(null);
  const [format, setFormat] = useState("a4");
  const [liseres, setLiseres] = useState(true);
  const [etat, setEtat] = useState(null); // texte d'avancement
  const [msg, setMsg] = useState(null);
  const [apercu, setApercu] = useState(null);

  useEffect(() => {
    (async () => {
      const res = await appelApi("/api/entries");
      if (!res.ok) { setMsg("Lecture du carnet impossible."); setPhotos([]); return; }
      setPhotos(photosPrincipales(await res.json()));
    })();
  }, []);

  const manquantes = (charges) => (charges.length < photos.length ? ` ${photos.length - charges.length} photo(s) n'ont pas pu être chargées.` : "");

  async function archive() {
    setMsg(null); setEtat("Chargement des photos…");
    try {
      const charges = await chargerTout(photos, (n) => setEtat(`Chargement des photos : ${n}/${photos.length}`));
      setEtat("Préparation de l'archive…");
      const fichiers = [];
      for (const p of charges) fichiers.push({ nom: nomFichier(p), octets: new Uint8Array(await p.blob.arrayBuffer()) });
      telecharger(zip(fichiers), `photos-principales-${charges.length}.zip`);
      setMsg(`Archive de ${charges.length} photos téléchargée.` + manquantes(charges));
    } catch (e) { setMsg("Échec : " + (e.message || "erreur")); }
    setEtat(null);
  }

  async function composer() {
    setMsg(null); setApercu(null); setEtat("Chargement des photos…");
    try {
      const charges = await chargerTout(photos, (n) => setEtat(`Chargement des photos : ${n}/${photos.length}`));
      const f = FORMATS.find((x) => x.id === format);
      const canvas = document.createElement("canvas");
      canvas.width = f.l; canvas.height = f.h;
      const g = canvas.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, f.l, f.h);
      const cases = disposerPatchwork(charges.length, f.l, f.h, liseres ? Math.round(f.l / 300) : 0);
      // Une photo à la fois en mémoire une fois décodée.
      for (let i = 0; i < charges.length; i++) {
        setEtat(`Assemblage : ${i + 1}/${charges.length}`);
        const img = await createImageBitmap(charges[i].blob);
        const c = cases[i], s = recadrer(img.width, img.height, c.l, c.h);
        g.drawImage(img, s.sx, s.sy, s.sl, s.sh, c.x, c.y, c.l, c.h);
        img.close();
      }
      setEtat("Enregistrement de l'image…");
      const blob = await new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("image trop grande pour ce téléphone, choisis un format plus petit"))), "image/jpeg", 0.92));
      setApercu(URL.createObjectURL(blob));
      telecharger(blob, `patchwork-${format}.jpg`);
      setMsg(`Patchwork de ${charges.length} photos (${f.l} × ${f.h} px).` + manquantes(charges));
    } catch (e) { setMsg("Échec : " + (e.message || "erreur")); }
    setEtat(null);
  }

  return (
    <main className="container" style={{ paddingTop: 24, paddingBottom: 70, maxWidth: 640 }}>
      <Link href="/atelier" className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>← Menu</Link>
      <h1 className="display" style={{ fontSize: "clamp(26px, 4vw, 38px)", margin: "10px 0 4px" }}>Patchwork</h1>
      <p style={{ color: "var(--ink2)", marginBottom: 16 }}>
        {photos === null ? "Chargement…" : `La photo principale de ${photos.length} journées. Pour en changer une, ouvre la journée dans le journal et choisis une autre photo de tête.`}
      </p>

      {photos?.length > 0 && (
        <>
          <div className="patch-reglages">
            <select className="input" value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format">
              {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.titre}</option>)}
            </select>
            <label className="patch-case"><input type="checkbox" checked={liseres} onChange={(e) => setLiseres(e.target.checked)} /> liserés blancs</label>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn" onClick={composer} disabled={!!etat}>Composer le patchwork</button>
            <button className="btn-secondary" onClick={archive} disabled={!!etat}>⬇️ Les photos en ZIP</button>
          </div>
          {etat && <p className="patch-etat">{etat}</p>}
          {msg && <p className="patch-etat">{msg}</p>}
          {apercu && <img className="patch-apercu" src={apercu} alt="Aperçu du patchwork" />}
          <div className="patch-vignettes">
            {photos.map((p) => <img key={p.date} src={p.url} alt={`Jour ${p.jour}`} title={`Jour ${p.jour} · ${p.lieu}`} loading="lazy" />)}
          </div>
        </>
      )}
    </main>
  );
}

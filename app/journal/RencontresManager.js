"use client";
import { useState, useEffect } from "react";
import { supabaseBrowser } from "../../lib/supabaseClient";
import RencontreForm, { RENCONTRE_VIDE } from "../RencontreForm";
import { appelApi, jetonCourant } from "../../lib/jeton";

// Le jeton vient du cache d'AuthProvider : plus de getSession() par requête,
// et un délai maximal, pour qu'un appel finisse toujours — réponse ou erreur.
const api = appelApi;

export default function RencontresManager({ onClose }) {
  const [list, setList] = useState([]);
  const [editing, setEditing] = useState(null); // objet en cours d'édition, ou null
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function load() {
    const res = await api("/api/rencontres");
    if (res.ok) setList(await res.json());
  }
  useEffect(() => { load(); }, []);

  // Reçoit la photo déjà recadrée par le formulaire.
  async function uploadPhoto(file) {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const token = await jetonCourant();
      const form = new FormData();
      form.append("file", file);
      form.append("date", "rencontres");
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error((await res.json()).error || "upload");
      const { url } = await res.json();
      setEditing((ed) => ({ ...ed, photo_url: url }));
    } catch (e2) {
      setErr("Photo refusée : " + e2.message);
    }
    setBusy(false);
  }

  async function save() {
    if (!editing.prenom?.trim()) { setErr("Le prénom est requis."); return; }
    setBusy(true);
    setErr(null);
    const res = await api("/api/rencontres", { method: "POST", body: JSON.stringify(editing) });
    setBusy(false);
    if (res.ok) { setEditing(null); load(); }
    else setErr("Échec : " + (await res.json()).error);
  }

  async function del(id) {
    if (!confirm("Supprimer cette rencontre ?")) return;
    setBusy(true);
    setErr(null);
    // fetch ne rejette pas sur un 401/500 : sans ce test, l'échec passait
    // inaperçu et le rechargement faisait « réapparaître » la rencontre.
    const res = await api("/api/rencontres", { method: "DELETE", body: JSON.stringify({ id }) });
    setBusy(false);
    if (!res.ok) {
      const detail = await res.json().catch(() => null);
      setErr(
        res.status === 401
          ? "Suppression refusée : session admin non reconnue. Reconnecte-toi."
          : "Échec de la suppression : " + (detail?.error || res.status)
      );
      return;
    }
    load();
  }

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 18 }}>
        <h2 className="serif" style={{ fontSize: 19 }}>Rencontres</h2>
        <button className="btn-secondary" style={{ marginLeft: "auto", padding: "8px 14px" }} onClick={onClose}>Fermer</button>
      </div>

      {editing ? (
        <RencontreForm
          valeur={editing}
          onChange={setEditing}
          onEnvoyerPhoto={uploadPhoto}
          onEnregistrer={save}
          onAnnuler={() => { setEditing(null); setErr(null); }}
          busy={busy}
          err={err}
        />
      ) : (
        <>
          <button className="btn" style={{ width: "100%", marginBottom: 16 }} onClick={() => setEditing({ ...RENCONTRE_VIDE })}>+ Nouvelle rencontre</button>
          {err && <p className="error">{err}</p>}
          {list.length === 0 && <p className="empty">Aucune rencontre enregistrée.</p>}
          {list.map((r) => (
            <div key={r.id} className="pm" style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {r.photo_url ? (
                <img src={r.photo_url} alt="" style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
              ) : (
                <span className="avatar avatar-fallback" style={{ width: 44, height: 44, fontSize: 18 }}>{(r.prenom || "?")[0]?.toUpperCase()}</span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{r.prenom} {r.nom || ""}</div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{[r.pays, r.lieu_rencontre].filter(Boolean).join(" · ")}</div>
              </div>
              <button className="btn-secondary" style={{ padding: "6px 12px", fontSize: 12 }} onClick={() => setEditing(r)}>Éditer</button>
              <button className="cmt-del" onClick={() => del(r.id)} disabled={busy}>✕</button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

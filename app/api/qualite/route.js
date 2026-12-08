import { NextResponse } from "next/server";
import { supabaseAdmin, checkAdmin } from "../../../lib/server";
import { etapesServeur } from "../../../lib/etapesServeur";
import { todayLocal } from "../../../lib/stages";
import { analyserCarnet } from "../../../lib/qualite";

// Contrôle qualité de tout le carnet (voir lib/qualite.js).
export async function GET(request) {
  if (!(await checkAdmin(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = supabaseAdmin();
  const [entries, rencontres, liens, depenses, notes, etapes] = await Promise.all([
    db.from("entries").select("date, day_number, status, titre, lieux, lat, lng, ouverture, recit, anecdote, reflexion, photos, photo_principale, note_humeur, note_energie, note_sociale, note_aventure, hebergement, km, km_marche, trajets, meteo"),
    db.from("rencontres").select("id, prenom, lieu_rencontre, photo_url"),
    db.from("entry_rencontres").select("entry_date, rencontre_id"),
    db.from("depenses").select("date, categorie, montant, note, preparation"),
    db.from("notes_jour").select("date, texte, utilisee"),
    etapesServeur(),
  ]);
  if (entries.error) return NextResponse.json({ error: entries.error.message }, { status: 500 });
  return NextResponse.json(analyserCarnet({
    entries: entries.data || [],
    etapes,
    aujourdhui: todayLocal(),
    rencontres: rencontres.data || [],
    liens: liens.data || [],
    depenses: depenses.data || [],
    notes: notes.data || [],
  }));
}

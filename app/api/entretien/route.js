import { NextResponse } from "next/server";
import { supabaseAdmin, checkAdmin } from "../../../lib/server";

// La conversation du soir d'une journée : ses propres mots, gardés pour
// pouvoir refaire la mise en forme du post (récit complet) après coup.
// Réservée à l'auteur : jamais lue par les pages publiques.
const estUneDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));

export async function GET(request) {
  if (!(await checkAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const date = new URL(request.url).searchParams.get("date");
  if (!estUneDate(date)) return NextResponse.json({ error: "date invalide" }, { status: 400 });
  const { data, error } = await supabaseAdmin().from("entretiens").select("messages").eq("entry_date", date).maybeSingle();
  if (error) return NextResponse.json({ messages: [], indisponible: error.message });
  return NextResponse.json({ messages: data?.messages || [] });
}

export async function POST(request) {
  if (!(await checkAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { date, messages } = await request.json().catch(() => ({}));
  if (!estUneDate(date) || !Array.isArray(messages)) return NextResponse.json({ error: "requête invalide" }, { status: 400 });
  const propres = messages
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.slice(0, 20000) }))
    .slice(0, 200);
  if (!propres.some((m) => m.role === "user")) return NextResponse.json({ ok: true, ignore: true });
  const { error } = await supabaseAdmin().from("entretiens")
    .upsert({ entry_date: date, messages: propres, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

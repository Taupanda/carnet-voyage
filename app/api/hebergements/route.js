import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin, checkAdmin } from "../../../lib/server";
import { etapesServeur } from "../../../lib/etapesServeur";
import { propositionsHebergement } from "../../../lib/hebergements";

// GET : les nuits sans hébergement, avec celui de la nuit précédente proposé.
export async function GET(request) {
  if (!(await checkAdmin(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data, error } = await supabaseAdmin().from("entries").select("date, titre, lieux, hebergement, trajets");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(propositionsHebergement(data || [], await etapesServeur()));
}

// POST { maj: [{ date, hebergement }] } : remplit les nuits choisies. Une nuit
// déjà renseignée entre-temps n'est jamais écrasée.
export async function POST(request) {
  if (!(await checkAdmin(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { maj } = await request.json().catch(() => ({}));
  const lignes = (Array.isArray(maj) ? maj : [])
    .filter((m) => /^\d{4}-\d{2}-\d{2}$/.test(String(m?.date || "")) && String(m?.hebergement || "").trim())
    .slice(0, 200);
  const db = supabaseAdmin();
  let faites = 0;
  for (const m of lignes) {
    const { data: actuel } = await db.from("entries").select("hebergement").eq("date", m.date).maybeSingle();
    if (!actuel || String(actuel.hebergement || "").trim()) continue;
    const { error } = await db.from("entries")
      .update({ hebergement: String(m.hebergement).trim().slice(0, 200) })
      .eq("date", m.date);
    if (error) return NextResponse.json({ error: error.message, faites }, { status: 500 });
    faites++;
  }
  // L'hébergement s'affiche sous chaque post public.
  for (const p of ["/", "/livre"]) revalidatePath(p);
  revalidatePath("/etape/[n]", "page");
  return NextResponse.json({ ok: true, faites });
}

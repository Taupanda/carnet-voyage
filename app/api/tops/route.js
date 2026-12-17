import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin, checkAdmin, callClaude, extractJson } from "../../../lib/server";
import { CATEGORIES_TOPS, PAR_TOP, nettoyerTops, reperesTops, carnetCompact } from "../../../lib/tops";

// Les tops du livre : GET les lit, POST { generer: true } les fait proposer
// par Claude à partir de tout le carnet, PUT { contenu } enregistre les
// retouches de l'auteur.
export const maxDuration = 300;

async function lire(db) {
  const { data, error } = await db.from("livre_tops").select("contenu, updated_at").eq("id", 1).maybeSingle();
  if (error) return { error };
  return { contenu: data?.contenu ? nettoyerTops(data.contenu) : null, le: data?.updated_at || null };
}

async function ecrire(db, contenu) {
  const propre = nettoyerTops(contenu);
  const { error } = await db.from("livre_tops").upsert({ id: 1, contenu: propre, updated_at: new Date().toISOString() });
  if (error) return { error };
  revalidatePath("/livre");
  return { contenu: propre };
}

export async function GET(request) {
  if (!(await checkAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const r = await lire(supabaseAdmin());
  if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 });
  return NextResponse.json(r);
}

export async function PUT(request) {
  if (!(await checkAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { contenu } = await request.json().catch(() => ({}));
  const r = await ecrire(supabaseAdmin(), contenu || {});
  if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 });
  return NextResponse.json(r);
}

const SYSTEME = `Tu prépares les pages « tops » du livre de voyage d'un voyageur (un homme, en solo, 100 jours au Mexique et en Amérique centrale), à partir de son carnet.

Pour chaque catégorie, choisis jusqu'à ${PAR_TOP} entrées, de la plus marquante à la moins marquante, en te fondant UNIQUEMENT sur ce qu'il a écrit et sur les repères chiffrés fournis (nuits, jours passés, humeur moyenne de ces jours-là, jours partagés avec une rencontre). N'invente rien : pas de lieu, de plat, de personne ou de détail absent du carnet. Moins de ${PAR_TOP} entrées si le carnet n'en donne pas assez ; liste vide s'il n'y a rien.

Catégories :
${CATEGORIES_TOPS.map((c) => `- "${c.id}" : ${c.consigne}`).join("\n")}

Pour chaque entrée :
- "nom" : court (le lieu, le plat, le prénom, l'expérience en quelques mots), orthographe du carnet ;
- "ou" : la ville ou le lieu, court ;
- "quand" : la date AAAA-MM-JJ du jour concerné (le premier jour s'il y en a plusieurs), ou null ;
- "pourquoi" : une phrase de 25 mots au plus, à la première personne, avec SES mots autant que possible — ce qu'il en a dit, pas un éloge.

Réponds UNIQUEMENT en JSON valide, sans markdown : {${CATEGORIES_TOPS.map((c) => `"${c.id}": [{"nom": "…", "ou": "…", "quand": "AAAA-MM-JJ", "pourquoi": "…"}]`).join(", ")}}`;

export async function POST(request) {
  if (!(await checkAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  const [entries, rencontres, liens] = await Promise.all([
    db.from("entries").select("*").eq("status", "published").order("date", { ascending: true }),
    db.from("rencontres").select("id, prenom, pays, lieu_rencontre, activites, anecdote"),
    db.from("entry_rencontres").select("entry_date, rencontre_id"),
  ]);
  if (entries.error) return NextResponse.json({ error: entries.error.message }, { status: 500 });
  const posts = entries.data || [];
  if (!posts.length) return NextResponse.json({ error: "aucun post publié" }, { status: 400 });
  const reperes = reperesTops(posts, rencontres.data || [], liens.data || []);
  try {
    const raw = await callClaude(SYSTEME, [{
      role: "user",
      content: `=== REPÈRES CHIFFRÉS ===\n${JSON.stringify(reperes)}\n\n=== LE CARNET, JOUR PAR JOUR ===\n${carnetCompact(posts)}`,
    }], 6000);
    const r = await ecrire(db, extractJson(raw));
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 });
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

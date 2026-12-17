import { NextResponse } from "next/server";
import { supabaseAdmin, checkAdmin, callClaude, extractJson } from "../../../lib/server";
import { etapesServeur } from "../../../lib/etapesServeur";
import { donneesCarte, nettoyerPOI } from "../../../lib/carte";
import { carnetCompact } from "../../../lib/tops";

// Les données de la carte (voir lib/carte.js). POST { poi: true } ajoute les
// points d'intérêt cités dans les récits, repérés par Claude étape par étape
// (en parallèle, pour rester sous le temps alloué), avec des coordonnées
// approximatives tirées de sa connaissance des lieux.
export const maxDuration = 300;

const SYSTEME_POI = `Tu lis une partie du carnet d'un voyageur au Mexique et en Amérique centrale, pour préparer une carte de son voyage.

Relève les points d'intérêt qu'il a réellement visités ou fréquentés et qu'il cite : sites archéologiques, monuments, musées, églises, quartiers, marchés, sites naturels, plages, cenotes, lagunes, volcans, randonnées, points de vue, villages, restaurants ou bars qu'il recommande. Pas les villes où il dort (déjà connues), ni ce qu'il a seulement envisagé.

Pour chacun, donne des coordonnées en degrés décimaux, d'après ta connaissance du lieu :
- "certitude" : "haute" pour un lieu connu dont tu connais la position, "moyenne" pour une position approximative (à quelques km), "basse" si tu ne fais que placer le lieu dans sa ville ;
- n'invente pas un lieu qui n'est pas dans le texte.

Au plus 15 points, les plus marquants d'abord. Réponds UNIQUEMENT en JSON valide, sans markdown :
{"poi": [{"nom": "…", "type": "site|monument|musee|nature|plage|cenote|volcan|randonnee|marche|quartier|village|restaurant|bar|autre", "date": "AAAA-MM-JJ", "lieu": "ville ou région", "lat": 0.0, "lng": 0.0, "certitude": "haute|moyenne|basse", "note": "ce qu'il y a fait, en quelques mots"}]}`;

async function poiDeLEtape(posts) {
  if (!posts.length) return [];
  try {
    const raw = await callClaude(SYSTEME_POI, [{ role: "user", content: carnetCompact(posts) }], 3000);
    return extractJson(raw)?.poi || [];
  } catch {
    return []; // une étape en échec n'empêche pas les autres
  }
}

async function lirePosts() {
  const { data, error } = await supabaseAdmin().from("entries")
    .select("date, day_number, titre, lieux, lat, lng, hebergement, km_marche, trajets, ouverture, recit, anecdote, adresse, reflexion, note_humeur, note_energie, note_sociale, note_aventure, status")
    .eq("status", "published").order("date", { ascending: true });
  return { posts: data || [], error };
}

export async function GET(request) {
  if (!(await checkAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { posts, error } = await lirePosts();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(donneesCarte(posts, await etapesServeur()));
}

export async function POST(request) {
  if (!(await checkAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { posts, error } = await lirePosts();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const etapes = await etapesServeur();
  const donnees = donneesCarte(posts, etapes);
  const parEtape = etapes.map((e) => posts.filter((p) => p.date >= e.debut && p.date <= e.fin));
  const resultats = await Promise.all(parEtape.map(poiDeLEtape));
  donnees.points_interet = nettoyerPOI(resultats.flat());
  return NextResponse.json(donnees);
}

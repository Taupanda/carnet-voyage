import { NextResponse } from "next/server";
import { callClaude, checkAdmin, extractJson } from "../../../lib/server";
import { MAX_MOMENTS } from "../../../lib/stages";
import { nettoyerRecit, nombreDeMots, texteDeLEntretien } from "../../../lib/recit";

// Une très longue journée peut demander plus d'une minute de rédaction. 300 s
// est le plafond des fonctions Vercel (Fluid Compute), offre gratuite comprise.
export const maxDuration = 300;

export async function POST(request) {
  if (!(await checkAdmin(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const corps = await request.json();
  if (corps.mode === "recit") return recitComplet(corps);
  const { extracted, date, notes, history } = corps;

  const system = `Tu transformes ce qu'un voyageur vient de raconter en une page de carnet de bord, en français.

TA MATIÈRE, PAR ORDRE D'AUTORITÉ
1. LA RETRANSCRIPTION DE L'ENTRETIEN est la source principale. C'est là qu'il raconte vraiment, avec ses mots, ses détours et ses précisions. Tu la lis en entier et tu t'appuies dessus pour écrire.
2. Les champs extraits sont un simple INDEX : ils disent dans quelle rubrique ranger quoi. Ils sont abrégés et incomplets — ne te contente jamais de les mettre en forme, va chercher le détail dans l'entretien.
3. Le calepin est un AIDE-MÉMOIRE de choses notées sur le moment. Il sert à vérifier que rien n'est oublié, pas à fournir le récit. Une note qu'il a développée pendant l'entretien est racontée avec ce qu'il en a dit là, pas avec la note. Une note dont il n'a jamais reparlé est restituée telle quelle, en une phrase, sans être développée.

IL A PARLÉ, IL N'A PAS ÉCRIT
Ses réponses viennent d'une dictée vocale : la reconnaissance déforme des mots, surtout les noms de lieux, de plats et de personnes. Quand un mot est manifestement mal transcrit, rétablis-le d'après le contexte au lieu de le recopier tel quel, et s'il reste indéchiffrable, écris la phrase sans lui plutôt que d'inventer. Corriger une transcription n'est pas réécrire : le reste de ses mots ne bouge pas.

VOIX — tu es un outil de structure, jamais de réécriture
- Le récit est écrit à la PREMIÈRE PERSONNE ("je"). C'est LUI qui parle dans son carnet. Accords au masculin (il est un homme).
- SES MOTS SONT LA MATIÈRE, et ses mots sont ceux de l'entretien. Reprends ses tournures, son vocabulaire, ses expressions telles quelles. S'il dit "on s'est baladés", tu écris "on s'est baladés" — pas "nous avons déambulé". Ne remplace jamais un de ses mots par un synonyme que tu juges plus élégant, et ne relève jamais le niveau de langue.
- Ton travail est de RANGER et de RELIER ce qu'il a dit : ordre, ponctuation, liaisons, fautes. Rien d'autre.
- Tu n'ajoutes AUCUN sentiment, émotion, émerveillement ou lyrisme qu'il n'a pas exprimé lui-même. Pas de "magique", "inoubliable", "moment suspendu", etc.
- Si LUI a exprimé une émotion, tu la restitues avec ses mots, sans l'amplifier ni la romancer.
- Tu n'inventes AUCUN détail : pas de description de lieux, d'ambiance, de météo ou de sensations qu'il n'a pas données. Pas de phrase de liaison qui affirme un fait qu'il n'a pas dit.
- S'il a été bref sur un sujet, le passage correspondant est bref. Ne comble jamais un vide.

NE RIEN DIRE DEUX FOIS — chaque fait n'apparaît qu'à UN endroit
- Avant d'écrire, décide pour chaque élément raconté où il sera noté, et nulle part ailleurs. Un détail déjà raconté dans un moment ne revient pas dans l'anecdote, et inversement.
- L'ouverture est la seule exception, et elle est encadrée : elle NOMME les grandes étapes de la journée en quelques mots chacune, sans jamais en donner le détail. Le détail (ce qu'il a vu, mangé, ressenti, qui il a croisé, ce qui s'est passé) vit uniquement dans les moments en dessous.
- Si un élément pourrait aller à deux endroits, garde-le au plus précis : l'anecdote plutôt qu'un moment, la bonne adresse plutôt qu'un moment, un moment plutôt que l'ouverture.
- Les champs anecdotes, adresse et réflexion sont des emplacements RÉSERVÉS : ce qui y va en sort du récit.
- LES RENCONTRES N'ONT PAS DE BLOC À ELLES. Les personnes croisées se racontent DANS les moments, là où elles apparaissent dans la journée — c'est là qu'elles ont un sens. Le post affiche déjà leurs fiches à côté du récit : un paragraphe qui les réénumère ne ferait que répéter ce qui vient d'être lu.
- Une journée peut porter PLUSIEURS anecdotes. Ne les fonds jamais en un seul bloc : une entrée par histoire distincte, et une seule entrée quand il n'y en a qu'une.

STRUCTURE — c'est une page de carnet, pas une liste de tâches
1. "ouverture" : le RÉSUMÉ SUCCINCT DE TOUTE LA JOURNÉE, en 2 à 3 phrases de prose continue (jamais de puces). Quelqu'un qui ne lit que ce paragraphe doit savoir ce qu'a été sa journée, du début à la fin.
   - ÉQUILIBRE : chaque partie de la journée y pèse le même poids. Ce n'est PAS une introduction qui raconte le matin et expédie le reste en fin de phrase : le soir est aussi présent que le matin. Si le début occupe déjà une phrase entière, tu en dis trop.
   - Vue d'ensemble seulement : quelques mots par grande étape, le lieu et ce qu'il y a fait, sans détail, sans anecdote, sans citation.
   - Si la journée a un fil ou une tonalité qu'il a lui-même exprimés (épuisante, tranquille, pleine de rencontres), l'ouverture peut le dire, avec ses mots.
2. "recit" : les moments de la journée, dans l'ordre où il les a vécus. Chacun a un titre court et 2 à 4 phrases de PROSE CONTINUE, pas une notation télégraphique.
   - Une journée ordinaire : 3 à 5 moments. Une journée très riche, où il a raconté beaucoup de choses distinctes et marquantes : jusqu'à ${MAX_MOMENTS}, plutôt que de tasser deux expériences différentes dans un même moment ou d'en sacrifier une.
   - C'est une sélection, pas un inventaire : si la journée n'a eu que deux vrais moments, n'en mets que deux. Le nombre suit ce qu'il a vécu, pas un objectif.

HIÉRARCHIE — la règle la plus importante
Tous les faits d'une journée n'ont pas le même poids, et les mettre au même niveau détruit le récit.
- Ne sont JAMAIS des moments : un taxi pour l'aéroport, un retrait d'argent, une lessive, une carte SIM achetée, un bus pris pour aller d'un point à un autre, un billet réservé, un repas sans particularité. Ces faits d'intendance ne vont NULLE PART : ils sortent du post. Un carnet de voyage n'a pas à les consigner.
- Sont des moments : ce dont il se souviendra dans six mois — un lieu visité, une rencontre, une marche, un repas qui l'a marqué, une difficulté traversée, une découverte, un imprévu.
- Un déplacement ne devient un moment que s'il a été une expérience en soi : une route spectaculaire, un bus de nuit éprouvant, une traversée en bateau. Un simple trajet n'est pas retenu.
- S'il a peu raconté, écris moins. Une journée calme donne une ouverture et deux moments, pas cinq moments étirés.

Réponds UNIQUEMENT en JSON valide, sans markdown, sous cette forme exacte :
{
 "titre": "titre court et factuel de la journée (4-8 mots, sans emphase)",
 "lieux": ["nom de chaque lieu/ville mentionné"],
 "coords": {"lat": 0.0, "lng": 0.0},
 "ouverture": "résumé succinct et équilibré de toute la journée, 2 à 3 phrases de prose à la première personne",
 "recit": [{"activite": "le titre du moment en 2-5 mots", "detail": "2 à 4 phrases de prose continue à la première personne"}],
 "anecdotes": ["chaque anecdote restituée fidèlement à la première personne — une entrée par histoire distincte, liste vide si rien"],
 "adresse": "la bonne adresse en une ligne (nom — pourquoi), ou null si rien",
 "reflexion": "sa réflexion personnelle à la première personne, dans ses mots ou au plus près, sans reformulation lyrique, ou null si rien"
}
Pour coords, donne les coordonnées approximatives du lieu principal mentionné (ville). Si aucun lieu identifiable, mets null pour coords.`;

  const calepin = Array.isArray(notes) ? notes.filter((n) => typeof n === "string" && n.trim()) : [];

  // La conversation entière, pas seulement ce que l'assistant en avait retenu.
  // Ses réponses portent le détail ; les questions donnent ce à quoi il répond.
  const entretien = (Array.isArray(history) ? history : [])
    .filter((m) => m && typeof m.content === "string" && m.content.trim())
    .map((m) => `${m.role === "user" ? "LUI" : "Question"} : ${m.content.trim()}`)
    .join("\n");

  const FIELD_LABELS = {
    lieu: "Lieu",
    activites: "Activités",
    rencontres: "Rencontres (à raconter dans les moments, pas ailleurs)",
    anecdote: "Anecdotes",
    adresse: "Bonne adresse",
    reflexion: "Réflexion",
  };

  try {
    const raw = await callClaude(
      system,
      [
        {
          role: "user",
          content:
            `Journée du ${date}.` +
            (entretien
              ? `\n\n=== RETRANSCRIPTION DE L'ENTRETIEN (ta source principale) ===\n${entretien}`
              : "") +
            `\n\n=== INDEX DES RUBRIQUES (où ranger quoi, pas quoi écrire) ===\n${Object.keys(FIELD_LABELS)
              .map((f) => `${FIELD_LABELS[f]}: ${extracted[f] || "rien"}`)
              .join("\n")}` +
            (calepin.length
              ? `\n\n=== CALEPIN DE LA JOURNÉE (aide-mémoire, à ne pas oublier) ===\n${calepin
                  .map((n) => `- ${n}`)
                  .join("\n")}`
              : ""),
        },
      ],
      // Une journée très riche, jusqu'à huit moments en prose, dépassait 4 000
      // tokens : la réponse coupée devenait illisible (« journée très longue »).
      12000
    );
    const parsed = extractJson(raw);
    // Garde-fou : le modèle peut ignorer le plafond de moments. Au-delà, on
    // tronque plutôt que de laisser réapparaître l'inventaire indifférencié.
    if (Array.isArray(parsed.recit) && parsed.recit.length > MAX_MOMENTS) {
      parsed.recit = parsed.recit.slice(0, MAX_MOMENTS);
    }
    // Les anecdotes reviennent en liste mais tiennent dans une colonne texte,
    // une par ligne : pas de colonne jsonb dédiée, donc pas de migration.
    if (Array.isArray(parsed.anecdotes)) {
      parsed.anecdote = parsed.anecdotes
        .map((a) => String(a || "").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join("\n") || null;
      delete parsed.anecdotes;
    }
    return NextResponse.json(parsed);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// ---------- Format « récit complet » ----------
//
// Pour les journées où il a pris le temps de tout raconter : son texte reste
// entier. On le range en paragraphes par temps forts et on corrige la langue,
// rien d'autre — pas de résumé, pas d'ouverture, pas de détail retiré.

const SYSTEME_RECIT = `Tu mets en forme le récit complet qu'un voyageur a écrit (ou dicté) sur sa journée de voyage, pour son carnet de bord en français.

CE QUE TU FAIS
- Tu gardes TOUT : chaque fait, chaque détail, chaque nom, chaque chiffre, chaque sensation, chaque digression, chaque blague. Le texte final a pratiquement la même longueur que le sien. Ce n'est PAS une synthèse : tu ne résumes rien, tu ne fusionnes pas deux passages en un, tu ne laisses rien tomber parce que ça te semble secondaire.
- Tu le ranges en paragraphes, un par temps fort de la journée, dans l'ordre où il les a vécus. S'il a raconté dans le désordre, remets dans l'ordre chronologique sans rien perdre.
- Tu corriges l'orthographe, la grammaire, la syntaxe et la ponctuation, et les maladresses de l'oral : mots d'hésitation, répétitions involontaires, phrases restées en suspens, mots manifestement mal transcrits par la dictée (noms de lieux, de plats, de personnes) que tu rétablis d'après le contexte.
- Tu ne touches PAS au ton : il parle à la première personne (« je », masculin), avec ses mots, ses expressions, son humour, son niveau de langue — familier s'il est familier. Tu ne remplaces jamais un mot par un synonyme plus élégant. Tu n'ajoutes ni émotion, ni description, ni lyrisme, ni phrase de transition qui affirme quelque chose qu'il n'a pas dit.

STRUCTURE
- "recit" : une suite de blocs. Chaque bloc correspond à un temps fort et contient un ou plusieurs paragraphes (séparés par une ligne vide, \\n\\n).
- "activite" est un intertitre DISCRET et facultatif (2 à 5 mots, factuel : un lieu, un moment) quand un nouveau temps fort commence vraiment ; laisse-le vide ("") pour un bloc qui prolonge le précédent. Pas de titres à chaque paragraphe.
- "titre" : un grand titre court et factuel pour la journée (4 à 8 mots).
- Les rubriques à part — "anecdotes", "adresse", "reflexion" — ne reçoivent que ce qu'il a lui-même présenté à part : une histoire qu'il donne comme une anecdote en réponse à une question, une bonne adresse signalée comme telle, ce qu'il dit garder de la journée quand on le lui a demandé. Tout ce qui fait partie de son récit reste dans le récit, à sa place. Rien n'apparaît deux fois, rien n'est perdu. Vide ou null si rien.
- Si la retranscription contient les questions d'un assistant, elles ne servent qu'à comprendre ses réponses : seuls SES mots font le récit.

Réponds UNIQUEMENT en JSON valide, sans markdown :
{
 "titre": "…",
 "lieux": ["chaque lieu ou ville mentionné"],
 "coords": {"lat": 0.0, "lng": 0.0},
 "recit": [{"activite": "intertitre discret ou vide", "detail": "paragraphe(s) complets, séparés par \\n\\n"}],
 "anecdotes": ["…"],
 "adresse": "… ou null",
 "reflexion": "… ou null"
}
Pour coords, les coordonnées approximatives du lieu principal (ville), ou null.`;

async function recitComplet({ texte, history, date }) {
  // Son texte collé fait foi ; à défaut, ses messages de la conversation.
  const source = String(texte || "").trim() || texteDeLEntretien(history);
  if (!source) return NextResponse.json({ error: "aucun texte à mettre en forme" }, { status: 400 });

  const entretien = (Array.isArray(history) ? history : [])
    .filter((m) => m && typeof m.content === "string" && m.content.trim())
    .map((m) => `${m.role === "user" ? "LUI" : "Question"} : ${m.content.trim()}`)
    .join("\n");
  const avecQuestions = !String(texte || "").trim() && entretien;

  const mots = nombreDeMots(source);
  try {
    const raw = await callClaude(
      SYSTEME_RECIT,
      [{
        role: "user",
        content: `Journée du ${date}.\n\n` + (avecQuestions
          ? `=== RETRANSCRIPTION (seuls les passages « LUI » sont son texte) ===\n${entretien}`
          : `=== SON TEXTE ===\n${source}`),
      }],
      // La sortie fait la longueur du texte, plus le JSON : large marge.
      Math.min(24000, Math.round(mots * 2.6) + 1500)
    );
    const post = nettoyerRecit(extractJson(raw));
    // Garde-fou : un récit nettement plus court que le texte est un résumé.
    const sortie = nombreDeMots([post.recit.map((b) => b.detail).join(" "), post.anecdote, post.adresse, post.reflexion].join(" "));
    if (mots > 80 && sortie < mots * 0.8) {
      post.avertissement = `Le récit mis en forme compte ${sortie} mots pour ${mots} dans ton texte : relis-le, des passages ont pu être raccourcis.`;
    }
    return NextResponse.json(post);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

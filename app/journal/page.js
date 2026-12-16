"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import PushButton from "../PushButton";
import { useAuth } from "../AuthProvider";
import { supabaseBrowser } from "../../lib/supabaseClient";
import { fetchMeteo } from "../../lib/weather";
import { compressImage } from "../../lib/compressImage";
import Micro from "../Micro";
import { ajouterTexte } from "../../lib/enregistreur";
import { distanceKm, arrondiKm, normaliseTrajets } from "../../lib/geo";
import DistanceJour from "./DistanceJour";
import { dayNumberOf, todayLocal, afficheJour, decoupeAnecdotes, colleAnecdotes, MAX_MOMENTS } from "../../lib/stages";
import RencontresManager from "./RencontresManager";
import PhotoPicker, { AstucePartage } from "./PhotoPicker";
import Saisie from "./Saisie";
import PanneauRecit from "./PanneauRecit";
import { appelApi } from "../../lib/jeton";
import { nuitPrecedente } from "../../lib/hebergements";
import { FORMAT_RECIT, texteDeLEntretien, MAX_BLOCS_RECIT } from "../../lib/recit";
import { sauverConversation, effacerConversation, conversationsEnCours, apercuConversation } from "../../lib/brouillonJournal";

const KIFF = ["😑", "🙂", "😊", "🤩", "🥳"];
const AVENTURE = ["🛋️", "🚶", "🧗", "🏄", "🌋"];
const EMOJIS = ["😄", "🥰", "😌", "🤩", "😴", "😭", "🤯", "😤", "🥵", "🤒", "🌞", "🌧️", "💃", "🧘", "🍹", "🏖️"];
// Numérotation des jours : source partagée (lib/stages, respecte le MODE TEST).

const emptyExtracted = () => ({ lieu: null, activites: null, rencontres: null, anecdote: null, adresse: null, reflexion: null, photos: null });
// Le jour courant suit le fuseau du voyage, pas celui du navigateur ni UTC.
const todayStr = () => todayLocal();
const dayNumber = (d) => dayNumberOf(d);

// Le jeton vient du cache d'AuthProvider : plus de getSession() par requête,
// et un délai maximal, pour qu'un appel finisse toujours — réponse ou erreur.
// Pourquoi un appel a échoué, en une phrase lisible à l'écran.
async function motifEchec(res) {
  if (res.status === 401) return "session expirée, reconnecte-toi";
  if (res.status === 504 || res.status === 408) return "le serveur a mis trop de temps";
  // Vercel refuse au-delà de 4,5 Mo, avant même notre code, avec une page HTML.
  if (res.status === 413) return "photo trop lourde pour le serveur";
  const detail = await res.json().catch(() => null);
  return detail?.error || `erreur ${res.status}`;
}

function motifLisible(e) {
  if (e?.name === "AbortError") return "délai dépassé";
  if (e instanceof TypeError) return "connexion impossible";
  return e?.message || "cause inconnue";
}

const api = appelApi;

export default function Journal() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = !!user?.email && user.email.toLowerCase() === (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "").toLowerCase();
  const [phase, setPhase] = useState("date");
  const [date, setDate] = useState(todayStr());
  const [entries, setEntries] = useState([]);
  const [entriesLoaded, setEntriesLoaded] = useState(false);
  const [messages, setMessages] = useState([]);
  const [extracted, setExtracted] = useState(emptyExtracted());
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [photos, setPhotos] = useState([]); // array of URLs
  const [noteHumeur, setNoteHumeur] = useState(3);
  const [noteEnergie, setNoteEnergie] = useState(3);
  const [noteSociale, setNoteSociale] = useState(3);
  const [noteAventure, setNoteAventure] = useState(3);
  const [hebergement, setHebergement] = useState("");
  const [kmMarche, setKmMarche] = useState("");
  const [trajets, setTrajets] = useState([]);
  const [estimation, setEstimation] = useState(0);
  const [photoPrincipale, setPhotoPrincipale] = useState(null);
  const [reflexionPrivee, setReflexionPrivee] = useState(false);
  const [post, setPost] = useState(null);
  // Ses propres mots, gardés avec le post : de quoi refaire un récit complet
  // même après l'enregistrement, quand la conversation a été effacée.
  const [entretienSauve, setEntretienSauve] = useState(null);
  const [error, setError] = useState(null);
  const [saisieMode, setSaisieMode] = useState("ia"); // "ia" | "manuel"
  const [inbox, setInbox] = useState([]);
  const [showInbox, setShowInbox] = useState(false);
  const [comments, setComments] = useState([]);
  const [showComments, setShowComments] = useState(false);
  const [showRencontres, setShowRencontres] = useState(false);
  const [allRencontres, setAllRencontres] = useState([]);
  const [linkedRencontres, setLinkedRencontres] = useState([]);
  const [quickRenc, setQuickRenc] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [notesJour, setNotesJour] = useState([]); // le calepin de la journée choisie
  const [envoiPhotos, setEnvoiPhotos] = useState(0); // photos en cours d'envoi
  // Photos arrivées par la galerie : elles n'appartiennent encore à aucune
  // journée. Elles vivent dans une ref, pas dans `photos`, parce qu'openDate()
  // réinitialise `photos` et les effacerait au moment même où l'on choisit le
  // jour auquel les rattacher.
  const partageRef = useRef([]);
  const [partageRecu, setPartageRecu] = useState(0);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      const listRes = await api("/api/entries");
      if (listRes.ok) setEntries(await listRes.json());
      setEntriesLoaded(true);
      const inboxRes = await api("/api/inbox");
      if (inboxRes.ok) setInbox(await inboxRes.json());
      const cmtRes = await api("/api/comments");
      if (cmtRes.ok) setComments(await cmtRes.json());
    })();
  }, [isAdmin]);

  // ?date=AAAA-MM-JJ (lien du rappel du soir) : la journée s'ouvre directement.
  // Le jour du lien fait foi : c'est celui du lieu où l'on se trouve, qui peut
  // différer du « aujourd'hui » de Mexico après 23 h en Basse Californie.
  useEffect(() => {
    if (!isAdmin || !entriesLoaded) return;
    const d = new URLSearchParams(window.location.search).get("date");
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) openDate(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, entriesLoaded]);

  // ouverture automatique d'un panneau via ?panel=
  useEffect(() => {
    if (!isAdmin) return;
    const p = new URLSearchParams(window.location.search).get("panel");
    if (p === "rencontres") setShowRencontres(true);
    else if (p === "comments") setShowComments(true);
  }, [isAdmin]);

  // Deep-link ?date= : ouvre directement ce post pour édition (bouton « Éditer » du blog)
  useEffect(() => {
    if (!isAdmin || !entriesLoaded) return;
    const d = new URLSearchParams(window.location.search).get("date");
    if (d) openDate(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, entriesLoaded]);

  // ---- Photos partagées depuis la galerie (share_target) ----
  // Le bouton de l'app dépend du sélecteur qu'Android veut bien ouvrir. Partir
  // de la galerie contourne la question : on y choisit ses photos avec le
  // multi-sélection du téléphone, « Partager », et elles arrivent ici. Le
  // service worker les a mises de côté ; c'est cette page qui les téléverse,
  // parce qu'elle seule porte la session de l'auteur.
  // Après le deep-link ?date= : openDate() remet `photos` à la valeur du jour
  // ouvert, et écraserait les photos importées si on les téléversait avant.
  useEffect(() => {
    if (!isAdmin || !entriesLoaded) return;
    const combien = Number(new URLSearchParams(window.location.search).get("partage"));
    if (!Number.isFinite(combien) || combien <= 0) return;
    let annule = false;
    (async () => {
      try {
        const cache = await caches.open("carnet-partage");
        const cles = await cache.keys();
        const fichiers = [];
        for (const cle of cles) {
          const res = await cache.match(cle);
          if (!res) continue;
          const blob = await res.blob();
          const nom = decodeURIComponent(res.headers.get("x-nom") || "") || "photo.jpg";
          fichiers.push(new File([blob], nom, { type: blob.type || "image/jpeg" }));
          await cache.delete(cle);
        }
        if (!annule && fichiers.length) await envoyerPhotos(fichiers, { partage: true });
        else if (!annule) setError("Les photos partagées n'ont pas pu être récupérées — réessaie depuis la galerie.");
      } catch (e) {
        if (!annule) setError("Les photos partagées n'ont pas pu être récupérées — réessaie depuis la galerie.");
      }
      // sans ça, un rechargement de la page réimporterait le même partage
      window.history.replaceState({}, "", "/journal");
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, entriesLoaded]);

  // La conversation en cours est écrite sur le téléphone à chaque échange, et à
  // chaque mot du champ de saisie : un retour arrière ou un onglet fermé ne
  // perd plus rien. Seulement pendant la conversation elle-même — ailleurs,
  // `messages` peut encore contenir celle d'un autre jour.
  useEffect(() => {
    if (phase !== "chat" || saisieMode !== "ia") return;
    sauverConversation(date, { messages, extracted, input, photos });
  }, [phase, saisieMode, date, messages, extracted, input, photos]);

  // Les dépenses déjà notées pour la journée, affichées sur l'écran de fin.
  const [depensesJour, setDepensesJour] = useState(null);
  useEffect(() => {
    if (phase !== "saved") return;
    setDepensesJour(null);
    api("/api/depenses")
      .then(async (r) => {
        if (!r.ok) return setDepensesJour({ n: 0, total: 0 });
        const du = (await r.json()).filter((d) => d.date === date);
        setDepensesJour({ n: du.length, total: du.reduce((s, d) => s + Number(d.montant), 0) });
      })
      .catch(() => setDepensesJour({ n: 0, total: 0 }));
  }, [phase, date]);

  const [enCours, setEnCours] = useState([]);
  useEffect(() => { setEnCours(conversationsEnCours()); }, [phase, date]);
  const enCoursDuJour = enCours.find((b) => b.date === date);

  function reprendreConversation(b) {
    openDate(b.date);
    setSaisieMode("ia");
    setMessages(b.messages || []);
    setExtracted(b.extracted || emptyExtracted());
    setPhotos(avecPartage(b.photos || []));
    setInput(b.input || "");
    setError(null);
    setPhase("chat");
  }

  // Passer à la suite avec ce qui a été raconté : quand l'assistant conclut, ou
  // quand on préfère s'arrêter là (conversation reprise, ou assez dit).
  function terminerConversation() {
    api("/api/rencontres").then((r) => r.ok && r.json().then(setAllRencontres)).catch(() => {});
    setPhase("moods");
  }

  function oublierConversation(b) {
    if (!confirm("Effacer cette conversation commencée ? Ce qui a été raconté sera perdu.")) return;
    effacerConversation(b.date);
    setEnCours(conversationsEnCours());
  }

  function startInterview() {
    setSaisieMode("ia");
    setMessages([{ role: "assistant", content: "Alors, cette journée ? Raconte-moi comme tu veux, dans l'ordre que tu veux — je remets tout en forme après." }]);
    setExtracted(emptyExtracted());
    setPhotos([]);
    setNoteHumeur(3);
    setNoteEnergie(3);
    setNoteSociale(3);
    setNoteAventure(3);
    setHebergement(nuitPrecedente(entries, date)?.hebergement || "");
    setKmMarche(""); setTrajets([]); setEstimation(0);
    setPhotoPrincipale(null);
    setReflexionPrivee(false);
    setLinkedRencontres([]);
    setPost(null);
    setError(null);
    setPhase("chat");
  }

  function startManual() {
    setSaisieMode("manuel");
    setPost({ titre: "", lieux: [], coords: null, ouverture: "", recit: [{ activite: "", detail: "" }], anecdote: "", adresse: "", reflexion: "" });
    setError(null);
    setPhase("moods");
  }

  async function loadLinkedRencontres(d) {
    try {
      const [allRes, linkRes] = await Promise.all([
        api("/api/rencontres"),
        api(`/api/entry-rencontres?date=${d}`),
      ]);
      if (allRes.ok) setAllRencontres(await allRes.json());
      if (linkRes.ok) {
        const linked = await linkRes.json();
        setLinkedRencontres(linked.map((r) => r.id));
      }
    } catch {}
  }

  async function createQuickRenc() {
    if (!quickRenc?.prenom.trim()) return;
    setLoading(true);
    try {
      const res = await api("/api/rencontres", { method: "POST", body: JSON.stringify(quickRenc) });
      if (!res.ok) throw new Error(await motifEchec(res));
      const saved = await res.json();
      setAllRencontres((rs) => [saved, ...rs]);
      setLinkedRencontres((ids) => [...ids, saved.id]);
      setQuickRenc(null);
    } catch (e) {
      setError(`La rencontre n'a pas été créée — ${motifLisible(e)}.`);
    }
    setLoading(false);
  }

  // Une journée ouverte repart de ce qu'elle contient en base — sauf pour les
  // photos de la galerie, qui n'attendaient justement qu'un jour où atterrir.
  function avecPartage(base) {
    const enAttente = partageRef.current.filter((u) => !base.includes(u));
    return enAttente.length ? [...base, ...enAttente] : base;
  }

  function openDate(d) {
    setDate(d);
    setError(null);
    const existing = entries.find((e) => e.date === d);
    if (existing) {
      // La conversation en mémoire est celle d'un autre jour : la garder la
      // ferait repartir vers l'IA à la prochaine régénération de ce post.
      setMessages([]);
      setExtracted(existing.raw_extracted || emptyExtracted());
      setNoteHumeur(existing.note_humeur ?? 3);
      setNoteEnergie(existing.note_energie ?? 3);
      setNoteSociale(existing.note_sociale ?? 3);
      setNoteAventure(existing.note_aventure ?? 3);
      setHebergement(existing.hebergement || nuitPrecedente(entries, d)?.hebergement || "");
      setKmMarche(existing.km_marche == null ? "" : String(existing.km_marche));
      setTrajets(normaliseTrajets(existing.trajets).map((t) => ({ mode: t.mode, km: String(t.km) })));
      // Le post existe déjà : ses coordonnées permettent de proposer
      // l'estimation tout de suite, sans attendre une régénération.
      setEstimation(estimationKm(existing.lat != null ? { lat: existing.lat, lng: existing.lng } : null) ?? 0);
      setPhotoPrincipale(existing.photo_principale || null);
      setReflexionPrivee(!!existing.reflexion_privee);
      setPhotos(avecPartage(existing.photos || []));
      loadLinkedRencontres(d);
      loadNotes(d);
      setPost({
        titre: existing.titre,
        lieux: existing.lieux,
        coords: existing.lat ? { lat: existing.lat, lng: existing.lng } : null,
        ouverture: existing.ouverture,
        recit: existing.recit,
        anecdote: existing.anecdote,
        adresse: existing.adresse,
        reflexion: existing.reflexion,
        format: existing.format,
      });
      setEntretienSauve(null);
      api(`/api/entretien?date=${d}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((x) => x?.messages?.length && setEntretienSauve(x.messages))
        .catch(() => {});
      setPhase("summary");
    } else {
      // nouvelle journée : on réinitialise et on demande le mode de saisie
      loadNotes(d);
      setExtracted(emptyExtracted());
      setMessages([]);
      setPhotos(avecPartage([]));
      setNoteHumeur(3); setNoteEnergie(3); setNoteSociale(3); setNoteAventure(3);
      // On dort souvent plusieurs nuits au même endroit : la nuit précédente
      // est proposée, à corriger si on a changé d'endroit.
      setHebergement(nuitPrecedente(entries, d)?.hebergement || ""); setKmMarche(""); setTrajets([]); setPhotoPrincipale(null); setReflexionPrivee(false);
      setLinkedRencontres([]); setPost(null); setEntretienSauve(null);
      setPhase("choose");
    }
  }

  async function handleSend() {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    setError(null);
    const newMessages = [...messages, { role: "user", content: userMsg }];
    setMessages(newMessages);
    setLoading(true);
    try {
      const res = await api("/api/interview", { method: "POST", body: JSON.stringify({ history: newMessages, extracted, photoCount: photos.length, notes: notesJour.map((n) => n.texte) }) });
      if (!res.ok) throw new Error(await motifEchec(res));
      const parsed = await res.json();
      setExtracted((prev) => ({ ...prev, ...parsed.extracted }));
      setMessages((m) => [...m, { role: "assistant", content: parsed.reply }]);
      if (parsed.done) setTimeout(terminerConversation, 600);
    } catch (e) {
      // Le message exact, pas un « souci de connexion » générique : sans lui,
      // une panne côté serveur ressemblait à un simple problème de réseau et
      // il n'y avait rien à rapporter pour la diagnostiquer.
      setError(`L'assistant n'a pas répondu — ${motifLisible(e)}. Ton message est gardé, réessaie.`);
      setMessages((m) => m.slice(0, -1));
      setInput(userMsg);
    } finally {
      setLoading(false);
    }
  }

  function handlePhotos(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    envoyerPhotos(files);
  }

  async function envoyerPhotos(files, { partage = false } = {}) {
    if (!files.length) return;
    setEnvoiPhotos((n) => n + files.length);
    for (const f of files) {
      const c = await compressImage(f);
      const fd = new FormData();
      fd.append("file", c, c.name || f.name);
      fd.append("date", date);
      try {
        const res = await api("/api/upload", { method: "POST", body: fd });
        if (!res.ok) throw new Error(await motifEchec(res));
        const { url } = await res.json();
        if (partage) {
          partageRef.current = [...partageRef.current, url];
          setPartageRecu((n) => n + 1);
        }
        setPhotos((p) => (p.includes(url) ? p : [...p, url]));
      } catch (err) {
        // La cause exacte : un « échec » sans raison ne permettait pas de
        // distinguer une session expirée, un stockage plein ou un réseau coupé.
        setError(`Échec de l'envoi de « ${f.name} » — ${motifLisible(err)}. Réessaie.`);
      } finally {
        setEnvoiPhotos((n) => Math.max(0, n - 1));
      }
    }
  }

  function retirerPhoto(url) {
    setPhotos((p) => p.filter((x) => x !== url));
    setPhotoPrincipale((pp) => (pp === url ? null : pp));
  }

  async function generatePost() {
    setLoading(true);
    setError(null);
    try {
      // L'entretien lui-même part avec : les champs extraits ne sont qu'un
      // index, et tout ce qu'il a raconté sans que l'assistant le recopie mot
      // pour mot y était perdu — d'où des posts qui ne tenaient plus que sur
      // le calepin.
      const res = await api("/api/format", { method: "POST", body: JSON.stringify({ extracted, date, notes: notesJour.map((n) => n.texte), history: messages }), timeout: 290000 }); // une très longue journée peut prendre quelques minutes
      if (!res.ok) throw new Error(await motifEchec(res));
      const genere = await res.json();
      setPost(genere);
      // L'estimation n'est plus posée d'office : elle ne connaît que la distance
      // entre deux points, pas le mode de transport. Elle devient un bouton.
      setEstimation(estimationKm(genere?.coords) ?? 0);
      setPhase("summary");
    } catch (e) {
      setError(`Impossible de générer le post — ${motifLisible(e)}. Ce que tu as raconté est gardé : réessaie.`);
    } finally {
      setLoading(false);
    }
  }

  // Le format « récit complet » : tout son texte, rangé en paragraphes, au
  // lieu d'une ouverture résumée et de moments condensés. Ressentis, distance,
  // photos et rencontres ne bougent pas ; anecdotes, bonne adresse et « ce que
  // je garde » ne sont remplacés que si le récit en apporte.
  async function genererRecit(texte) {
    setLoading(true);
    setError(null);
    try {
      const res = await api("/api/format", {
        method: "POST",
        body: JSON.stringify({ mode: "recit", texte, date, history: messages.length ? messages : entretienSauve || [] }),
        timeout: 290000,
      });
      if (!res.ok) throw new Error(await motifEchec(res));
      const g = await res.json();
      setPost((p) => ({
        ...(p || {}),
        titre: g.titre || p?.titre || "",
        lieux: g.lieux?.length ? g.lieux : p?.lieux || [],
        coords: p?.coords || g.coords || null,
        ouverture: "",
        recit: g.recit,
        anecdote: g.anecdote || p?.anecdote || "",
        adresse: g.adresse || p?.adresse || "",
        reflexion: g.reflexion || p?.reflexion || "",
        format: FORMAT_RECIT,
      }));
      if (!post?.coords && g.coords) setEstimation(estimationKm(g.coords) ?? 0);
      if (g.avertissement) setError(g.avertissement);
      setPhase("summary");
    } catch (e) {
      setError(`Impossible de mettre en forme le récit — ${motifLisible(e)}. Ton texte est gardé : réessaie.`);
    } finally {
      setLoading(false);
    }
  }

  // « 12,5 » comme « 12.5 », et rien plutôt qu'un NaN silencieux.
  function kmNombre(saisie) {
    const t = String(saisie ?? "").trim().replace(",", ".");
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  // Dernière journée géolocalisée avant celle-ci : le point de départ du trajet.
  function estimationKm(coordsDuJour) {
    if (!coordsDuJour) return null;
    const veille = entries
      .filter((e) => e.date < date && e.lat != null && e.lng != null)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!veille) return null;
    return arrondiKm(distanceKm({ lat: veille.lat, lng: veille.lng }, coordsDuJour));
  }

  async function saveEntry(status) {
    setLoading(true);
    setError(null);
    const entry = {
      date,
      day_number: dayNumber(date),
      titre: post.titre,
      lieux: post.lieux,
      lat: post.coords?.lat ?? null,
      lng: post.coords?.lng ?? null,
      ouverture: post.ouverture,
      recit: post.recit,
      anecdote: post.anecdote,
      adresse: post.adresse,
      reflexion: post.reflexion,
      reflexion_privee: reflexionPrivee,
      note_humeur: noteHumeur,
      note_energie: noteEnergie,
      note_sociale: noteSociale,
      note_aventure: noteAventure,
      hebergement: hebergement.trim() || null,
      km_marche: kmNombre(kmMarche),
      // Les trajets vides ou mal saisis ne partent pas en base.
      trajets: trajets
        .map((t) => ({ mode: t.mode, km: kmNombre(t.km) }))
        .filter((t) => t.km != null && t.km > 0),
      photo_principale: photoPrincipale || photos[0] || null,
      photos,
      raw_extracted: extracted,
      status,
      // Récit complet ou post habituel.
      ...(post.format !== undefined ? { format: post.format || null } : {}),
    };
    // météo automatique à partir des coordonnées du lieu
    if (post.coords?.lat) {
      try {
        const m = await fetchMeteo(post.coords.lat, post.coords.lng, date);
        if (m) entry.meteo = m;
      } catch {}
    }
    try {
      let res = await api("/api/entries", { method: "POST", body: JSON.stringify(entry) });
      let avertir = null;
      if (!res.ok) {
        const motif = (await res.json().catch(() => ({}))).error || "";
        // Colonne du récit complet pas encore créée dans Supabase : le post
        // s'enregistre quand même, sans elle, plutôt que d'échouer.
        if (!/format/i.test(motif) || !("format" in entry)) throw new Error(motif);
        delete entry.format;
        res = await api("/api/entries", { method: "POST", body: JSON.stringify(entry) });
        if (!res.ok) throw new Error((await res.json()).error);
        avertir = "Post enregistré, mais sans le format « récit complet » : exécute la migration Supabase du récit (colonne format, table entretiens).";
      }
      const saved = await res.json();
      if (avertir) alert(avertir);
      // La conversation du soir, gardée à part (jamais publique) : de quoi
      // refaire un récit complet plus tard. Sans effet si elle est vide.
      if (messages.some((m) => m.role === "user")) {
        api("/api/entretien", { method: "POST", body: JSON.stringify({ date, messages }) }).catch(() => {});
      }
      // enregistrer les liaisons rencontres
      try {
        await api("/api/entry-rencontres", {
          method: "POST",
          body: JSON.stringify({ entry_date: date, rencontre_ids: linkedRencontres }),
        });
      } catch {}
      setEntries((es) => [saved, ...es.filter((x) => x.date !== date)].sort((a, b) => (a.date < b.date ? 1 : -1)));
      marquerNotesUtilisees(date);
      // rattachées pour de bon : elles ne doivent pas suivre vers un autre jour
      partageRef.current = [];
      setPartageRecu(0);
      // Le post est enregistré : la conversation qui l'a produit peut partir.
      effacerConversation(date);
      setPhase("saved");
    } catch (e) {
      setError("Échec de l'enregistrement : " + e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadNotes(d) {
    try {
      const res = await api(`/api/notes?date=${d}`);
      setNotesJour(res.ok ? await res.json() : []);
    } catch { setNotesJour([]); }
  }

  // Les notes ayant servi à écrire le post sont barrées dans le calepin : ce qui
  // reste debout est ce qui n'a pas été raconté.
  async function marquerNotesUtilisees(d) {
    try {
      await api("/api/notes", { method: "PATCH", body: JSON.stringify({ date: d, utilisee: true }) });
    } catch {}
  }

  async function deleteEntry() {
    if (!confirm("Supprimer définitivement cette journée ?")) return;
    try {
      const res = await api("/api/entries", { method: "DELETE", body: JSON.stringify({ date }) });
      // fetch ne rejette pas sur un 401/500 : sans ce test, la journée disparaissait
      // de l'écran alors qu'elle était toujours en base.
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        throw new Error(detail?.error || `erreur ${res.status}`);
      }
      setEntries((es) => es.filter((x) => x.date !== date));
      setPhase("date");
    } catch (e) {
      setError("Échec de la suppression : " + e.message);
    }
  }

  const dNum = dayNumber(date);

  async function exportData() {
    setExporting(true);
    setError(null);
    try {
      const res = await api("/api/export");
      if (!res.ok) throw new Error("export refusé");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `aventures-maxou-export-${todayStr()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError("Export impossible : " + e.message);
    } finally {
      setExporting(false);
    }
  }

  async function deleteComment(id) {
    if (!confirm("Supprimer ce commentaire ?")) return;
    const res = await api("/api/comments", { method: "DELETE", body: JSON.stringify({ id }) });
    if (res.ok) setComments((cs) => cs.filter((c) => c.id !== id));
  }

  if (authLoading) {
    return (
      <main className="container" style={{ paddingTop: 60 }}>
        <p className="empty">Vérification…</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="container" style={{ paddingTop: 60, maxWidth: 420, textAlign: "center" }}>
        <h1 className="serif" style={{ fontSize: 22, marginBottom: 12 }}>Mode éditeur</h1>
        <p style={{ color: "var(--text2)", marginBottom: 18 }}>Connecte-toi avec ton compte pour continuer.</p>
        <Link href="/connexion" className="btn" style={{ display: "inline-block", textDecoration: "none" }}>Se connecter</Link>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="container" style={{ paddingTop: 60, maxWidth: 420, textAlign: "center" }}>
        <h1 className="serif" style={{ fontSize: 22, marginBottom: 12 }}>Mode éditeur</h1>
        <p style={{ color: "var(--text2)", marginBottom: 18 }}>
          Cet espace est réservé à l'auteur.
        </p>
        <Link href="/" className="btn-secondary" style={{ display: "inline-block", textDecoration: "none" }}>← Retour aux aventures</Link>
      </main>
    );
  }

  return (
    <main className={"jr-shell" + (phase === "summary" ? " jr-large" : "")}>
      <header style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderBottom: "1px solid var(--line)", background: "var(--bg2)" }}>
        <Link href="/atelier" className="mono" style={{ fontSize: 13, color: "var(--muted)", textDecoration: "none" }}>← Menu</Link>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          <div className="serif" style={{ fontSize: 14 }}>Jour {dNum >= 0 ? afficheJour(dNum) : "—"}</div>
          <div style={{ fontSize: 11.5, color: "var(--muted)", textTransform: "capitalize" }}>
            {new Date(date + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}
          </div>
        </div>
        {phase !== "date" && (
          <button className="btn-secondary" style={{ padding: "8px 12px", fontSize: 13 }} onClick={() => setPhase("date")}>🗓️ Calendrier</button>
        )}
      </header>

      {phase === "date" && !showInbox && !showComments && !showRencontres && (
        <div style={{ flex: 1, overflowY: "auto", padding: "24px 20px", display: "flex", flexDirection: "column", gap: 16 }}>
          {enCours.map((b) => (
            <ConversationEnCours key={b.date} b={b} avecDate onReprendre={() => reprendreConversation(b)} onEffacer={() => oublierConversation(b)} />
          ))}
          {(envoiPhotos > 0 || partageRecu > 0) && (
            <p className="partage-banniere">
              {envoiPhotos > 0
                ? `Réception de ${envoiPhotos} photo${envoiPhotos > 1 ? "s" : ""} depuis la galerie…`
                : `${partageRecu} photo${partageRecu > 1 ? "s" : ""} reçue${partageRecu > 1 ? "s" : ""} de la galerie — choisis la journée à laquelle les rattacher.`}
            </p>
          )}
          <h2 className="serif" style={{ fontSize: 19 }}>Quelle journée veux-tu raconter ?</h2>
          <p style={{ fontSize: 13, color: "var(--muted)" }}>Un point doré = une note existe déjà (tape pour la modifier).</p>
          <MiniCalendar date={date} onSelect={openDate} entryDates={entries.map((e) => e.date)} entries={entries} />
          {error && <p className="error">{error}</p>}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/notes" className="btn-secondary" style={{ padding: "8px 12px", fontSize: 13, textDecoration: "none" }}>📝 Calepin</Link>
            <button className="btn-secondary" style={{ padding: "8px 12px", fontSize: 13 }} onClick={() => setShowRencontres(true)}>🤝 Rencontres</button>
            <button className="btn-secondary" style={{ padding: "8px 12px", fontSize: 13 }} onClick={() => setShowComments(true)}>💬 Commentaires{comments.length > 0 ? ` (${comments.length})` : ""}</button>
            <button className="btn-secondary" style={{ padding: "8px 12px", fontSize: 13 }} onClick={exportData} disabled={exporting}>{exporting ? "…" : "⬇️ Export"}</button>
          </div>

          <div style={{ marginTop: 4, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
            <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 10 }}>
              Rappel chaque soir à 20h, et le lendemain soir si la journée est encore vide.
            </p>
            <PushButton role="admin" label="Activer mes rappels" labelDone="Rappels activés ✓" />
          </div>
        </div>
      )}

      {phase === "chat" && notesJour.length > 0 && (
        <details className="notes-rappel">
          <summary>📝 {notesJour.length} note{notesJour.length > 1 ? "s" : ""} de la journée</summary>
          <ul>{notesJour.map((n) => <li key={n.id}>{n.texte}</li>)}</ul>
        </details>
      )}

      {phase === "choose" && (
        <div style={{ flex: 1, overflowY: "auto", padding: "26px 22px", display: "flex", flexDirection: "column", gap: 14 }}>
          <button className="btn-secondary" style={{ alignSelf: "flex-start", padding: "6px 12px", fontSize: 13 }} onClick={() => setPhase("date")}>← Calendrier</button>
          {enCoursDuJour && (
            <ConversationEnCours b={enCoursDuJour} onReprendre={() => reprendreConversation(enCoursDuJour)} onEffacer={() => oublierConversation(enCoursDuJour)} />
          )}
          <h2 className="serif" style={{ fontSize: 20 }}>Comment veux-tu saisir cette journée ?</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>Dans les deux cas tu gardes la main sur le texte final. L'assistant t'aide juste à remplir.</p>
          <button className="mode-card" onClick={startManual}>
            <span className="mode-card-ic">✍️</span>
            <span><span className="mode-card-title">Saisie manuelle</span><span className="mode-card-sub">Je remplis les champs moi-même</span></span>
          </button>
          <button className="mode-card" onClick={startInterview}>
            <span className="mode-card-ic">✨</span>
            <span><span className="mode-card-title">Avec l'assistant IA</span><span className="mode-card-sub">Je raconte, l'IA pré-remplit le journal</span></span>
          </button>
        </div>
      )}

      {showRencontres && <RencontresManager onClose={() => setShowRencontres(false)} />}

      {showComments && (
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 18 }}>
            <h2 className="serif" style={{ fontSize: 19 }}>Commentaires</h2>
            <button className="btn-secondary" style={{ marginLeft: "auto", padding: "8px 14px" }} onClick={() => setShowComments(false)}>
              Fermer
            </button>
          </div>
          {comments.length === 0 && <p className="empty">Aucun commentaire pour l'instant.</p>}
          {comments.map((c) => (
            <div key={c.id} className="pm">
              <div className="pm-head">
                {c.profiles?.avatar_url ? (
                  <img src={c.profiles.avatar_url} alt="" className="avatar" />
                ) : (
                  <span className="avatar avatar-fallback">{(c.profiles?.prenom || "?")[0]?.toUpperCase()}</span>
                )}
                <b>{c.profiles?.prenom || "Quelqu'un"} {c.profiles?.nom || ""}</b>
                <span className="mono" style={{ marginLeft: "auto", fontSize: 11, color: "var(--muted)" }}>
                  jour du {new Date(c.entry_date + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                </span>
              </div>
              <p style={{ color: "var(--text2)", fontSize: 14.5, marginTop: 6 }}>{c.contenu}</p>
              <button
                className="btn-danger"
                style={{ marginTop: 8, padding: "6px 12px", fontSize: 12 }}
                onClick={() => deleteComment(c.id)}
              >
                Supprimer
              </button>
            </div>
          ))}
        </div>
      )}

      {showInbox && (
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 18 }}>
            <h2 className="serif" style={{ fontSize: 19 }}>Mots reçus</h2>
            <button className="btn-secondary" style={{ marginLeft: "auto", padding: "8px 14px" }} onClick={() => setShowInbox(false)}>
              Fermer
            </button>
          </div>
          {inbox.length === 0 && <p className="empty">Aucun mot pour l'instant.</p>}
          {inbox.map((m) => (
            <div key={m.id} className="pm" style={{ opacity: m.lu ? 0.6 : 1 }}>
              <div className="pm-head">
                {m.profiles?.avatar_url ? (
                  <img src={m.profiles.avatar_url} alt="" className="avatar" />
                ) : (
                  <span className="avatar avatar-fallback">{(m.profiles?.prenom || "?")[0]?.toUpperCase()}</span>
                )}
                <b>{m.profiles?.prenom} {m.profiles?.nom}</b>
                <span className="mono" style={{ marginLeft: "auto", fontSize: 11, color: "var(--muted)" }}>
                  {new Date(m.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                </span>
              </div>
              <p style={{ color: "var(--text2)", fontSize: 14.5, marginTop: 6 }}>{m.contenu}</p>
              {!m.lu && (
                <button
                  className="btn-secondary"
                  style={{ marginTop: 8, padding: "6px 12px", fontSize: 12 }}
                  onClick={async () => {
                    await api("/api/inbox", { method: "POST", body: JSON.stringify({ id: m.id }) });
                    setInbox((ms) => ms.map((x) => (x.id === m.id ? { ...x, lu: true } : x)));
                  }}
                >
                  Marquer comme lu
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {phase === "chat" && (
        <>
          <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", padding: "16px 14px" }}>
            {messages.map((m, i) => (
              <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start", marginBottom: 10 }}>
                <div
                  style={{
                    background: m.role === "user" ? "var(--pink)" : "var(--bg3)",
                    color: m.role === "user" ? "#fff" : "var(--text)",
                    padding: "10px 14px",
                    borderRadius: m.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                    maxWidth: "82%",
                    fontSize: 14.5,
                    lineHeight: 1.5,
                  }}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {loading && <div style={{ color: "var(--muted)", fontSize: 13 }}><span className="spin">⏳</span></div>}
            {photos.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                {photos.map((url, i) => (
                  <div key={i} style={{ position: "relative" }}>
                    <img src={url} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8 }} />
                    <button
                      onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                      style={{ position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%", background: "var(--pink)", color: "#fff", border: "none", cursor: "pointer", fontSize: 11 }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {error && <p className="error" style={{ margin: "0 12px 8px" }}>{error}</p>}
          {messages.some((m) => m.role === "user") && !loading && (
            <button className="jr-terminer" onClick={terminerConversation}>Terminer et passer à la suite →</button>
          )}
          <Saisie
            value={input}
            onChange={setInput}
            onSend={handleSend}
            disabled={loading}
            placeholder="Raconte… (ou 🎙️ pour parler)"
            outils={<>
              <PhotoPicker onFiles={handlePhotos} busy={envoiPhotos > 0} compact />
              <Micro
                className="btn-secondary"
                onTexte={(t) => setInput((v) => ajouterTexte(v, t))}
                onErreur={setError}
              />
            </>}
          />
        </>
      )}

      {phase === "moods" && (
        <div style={{ flex: 1, overflowY: "auto", padding: "24px 20px", display: "flex", flexDirection: "column", gap: 20 }}>
          <h2 className="serif" style={{ fontSize: 19 }}>Comment était cette journée ?</h2>
          <NoteScale label="😊 Humeur" value={noteHumeur} onChange={setNoteHumeur} />
          <NoteScale label="⚡ Énergie" value={noteEnergie} onChange={setNoteEnergie} />
          <NoteScale label="🤝 Sociale" value={noteSociale} onChange={setNoteSociale} />
          <NoteScale label="🌋 Aventure" value={noteAventure} onChange={setNoteAventure} />

          <div>
            <label className="lbl">🛏️ Où as-tu dormi ?</label>
            <input className="input" value={hebergement} onChange={(e) => setHebergement(e.target.value)} placeholder="Nom de l'hôtel, hostel, Airbnb…" />
            {hebergement && hebergement === nuitPrecedente(entries, date)?.hebergement && !entries.find((e) => e.date === date)?.hebergement && (
              <p style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 6 }}>Repris de la nuit précédente — corrige si tu as changé d'endroit.</p>
            )}
          </div>

          <DistanceJour
            marche={kmMarche} setMarche={setKmMarche}
            trajets={trajets} setTrajets={setTrajets}
            estimation={estimation}
          />

          <div>
            <label className="lbl">🤝 Rencontres du jour</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {allRencontres.map((r) => {
                const on = linkedRencontres.includes(r.id);
                return (
                  <button
                    key={r.id}
                    onClick={() =>
                      setLinkedRencontres((ids) =>
                        on ? ids.filter((x) => x !== r.id) : [...ids, r.id]
                      )
                    }
                    style={{
                      display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, cursor: "pointer",
                      border: "1.5px solid " + (on ? "var(--accent)" : "var(--line2)"),
                      background: on ? "var(--accent)" : "var(--card)",
                      color: on ? "#fff" : "var(--ink2)", fontSize: 13,
                    }}
                  >
                    {r.photo_url && <img src={r.photo_url} alt="" style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }} />}
                    {r.prenom} {r.nom || ""}
                  </button>
                );
              })}
            </div>
            {quickRenc ? (
              <div style={{ marginTop: 10, padding: 12, border: "1.5px solid var(--accent)", borderRadius: 12, background: "var(--card)" }}>
                <input className="input" placeholder="Prénom *" value={quickRenc.prenom} onChange={(e) => setQuickRenc({ ...quickRenc, prenom: e.target.value })} style={{ marginBottom: 8 }} autoFocus />
                <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                  <input className="input" placeholder="Pays" value={quickRenc.pays} onChange={(e) => setQuickRenc({ ...quickRenc, pays: e.target.value })} />
                  <input className="input" placeholder="Lieu" value={quickRenc.lieu_rencontre} onChange={(e) => setQuickRenc({ ...quickRenc, lieu_rencontre: e.target.value })} />
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setQuickRenc(null)}>Annuler</button>
                  <button className="btn" style={{ flex: 1 }} onClick={createQuickRenc} disabled={loading || !quickRenc.prenom.trim()}>Créer & lier</button>
                </div>
              </div>
            ) : (
              <button
                className="btn-secondary"
                style={{ marginTop: 8, padding: "8px 14px", fontSize: 13 }}
                onClick={() => setQuickRenc({ prenom: "", pays: "", lieu_rencontre: "" })}
              >
                + Nouvelle personne
              </button>
            )}
          </div>

          <div>
            <label className="lbl">Photos de la journée</label>
            <PhotoPicker onFiles={handlePhotos} busy={envoiPhotos > 0} />
            <AstucePartage />
            {envoiPhotos > 0 && <p className="photo-envoi">Envoi de {envoiPhotos} photo{envoiPhotos > 1 ? "s" : ""}…</p>}
          </div>

          {photos.length > 0 && (
            <div>
              <label className="lbl">Photo principale (en tête du post)</label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))", gap: 6 }}>
                {photos.map((url, i) => (
                  <button key={i} onClick={() => setPhotoPrincipale(url)} style={{ position: "relative", padding: 0, border: "none", cursor: "pointer", borderRadius: 8, overflow: "hidden", outline: (photoPrincipale || photos[0]) === url ? "3px solid var(--accent)" : "none" }}>
                    <img src={url} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", display: "block" }} />
                    {(photoPrincipale || photos[0]) === url && (
                      <span style={{ position: "absolute", top: 3, right: 3, background: "var(--accent)", color: "#fff", fontSize: 9, padding: "1px 5px", borderRadius: 4, fontFamily: "var(--police)" }}>★</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <p className="error">{error}</p>}
          {/* Revenir ici depuis le post (pour lier une rencontre, ajouter une
              photo) ne doit pas le régénérer : c'était écraser les retouches,
              et un échec laissait bloqué ici sans retour possible au post. */}
          {saisieMode === "ia" && post ? (
            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
              <button className="btn" onClick={() => { setError(null); setPhase("summary"); }} disabled={loading}>Revenir à mon post →</button>
              <button
                className="btn-secondary"
                style={{ fontSize: 13 }}
                disabled={loading}
                onClick={() => confirm("Régénérer le texte du post ? Tes retouches seront remplacées.") && generatePost()}
              >
                {loading ? "Mise en forme…" : "Régénérer le texte"}
              </button>
            </div>
          ) : (
            <button className="btn" style={{ marginTop: "auto" }} onClick={saisieMode === "manuel" ? () => { setError(null); setPhase("summary"); } : generatePost} disabled={loading}>
              {loading ? "Mise en forme…" : saisieMode === "manuel" ? "Rédiger le post →" : "Voir mon post"}
            </button>
          )}
          {saisieMode === "ia" && (
            <PanneauRecit
              source={texteDeLEntretien(messages.length ? messages : entretienSauve)}
              dejaUnPost={!!post}
              loading={loading}
              onGenerer={genererRecit}
            />
          )}
        </div>
      )}

      {phase === "summary" && post && (
        <div className="jr-scroll">
          {enCoursDuJour && !messages.some((m) => m.role === "user") && (
            <ConversationEnCours b={enCoursDuJour} onReprendre={() => reprendreConversation(enCoursDuJour)} onEffacer={() => oublierConversation(enCoursDuJour)} />
          )}
          <p style={{ fontSize: 12, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>
            {saisieMode === "manuel" ? "Remplis ta journée" : "Aperçu — clique un texte pour le modifier"}
          </p>
          {notesJour.length > 0 && (
            <details className="notes-rappel" open={saisieMode === "manuel"}>
              <summary>📝 {notesJour.length} note{notesJour.length > 1 ? "s" : ""} de la journée — rien d'oublié ?</summary>
              <ul>{notesJour.map((n) => <li key={n.id}>{n.texte}</li>)}</ul>
            </details>
          )}
          <PanneauRecit
            source={texteDeLEntretien(messages.length ? messages : entretienSauve)}
            dejaUnPost
            actif={post.format === FORMAT_RECIT}
            loading={loading}
            onGenerer={genererRecit}
          />
          <EditablePost post={post} setPost={setPost} photos={photos} notes={{ h: noteHumeur, e: noteEnergie, s: noteSociale, a: noteAventure }} dayNum={dNum} distance={{ marche: kmMarche, setMarche: setKmMarche, trajets, setTrajets, estimation }} photoPrincipale={photoPrincipale} setPhotoPrincipale={setPhotoPrincipale} onAjouterPhotos={handlePhotos} onRetirerPhoto={retirerPhoto} envoiPhotos={envoiPhotos} reflexionPrivee={reflexionPrivee} setReflexionPrivee={setReflexionPrivee} />
          {error && <p className="error">{error}</p>}
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn-secondary" style={{ flex: 1 }} onClick={() => saveEntry("draft")} disabled={loading}>Brouillon</button>
            <button className="btn" style={{ flex: 1 }} onClick={() => saveEntry("published")} disabled={loading}>Publier</button>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {/* Ressentis, photos et rencontres se retouchent sans perdre le post :
                avec l'assistant, la seule sortie était « Refaire l'interview »,
                qui effaçait tout, ou le calendrier, qui perdait le post non
                enregistré. */}
            <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setPhase("moods")}>← Ressentis, photos & rencontres</button>
            {saisieMode === "ia" && (
              <button
                className="btn-secondary"
                style={{ flex: 1 }}
                onClick={() => confirm("Refaire l'interview depuis zéro ? La conversation et le post actuels seront effacés.") && startInterview()}
              >
                Refaire l'interview
              </button>
            )}
            {entries.some((e) => e.date === date) && (
              <button className="btn-danger" onClick={deleteEntry}>Supprimer</button>
            )}
          </div>
        </div>
      )}

      {phase === "saved" && (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
          <div style={{ fontSize: 40 }}>✓</div>
          <p className="serif" style={{ fontSize: 19 }}>Journée enregistrée</p>
          {/* Le moment où l'on pense encore à ce qu'on a payé dans la journée. */}
          <div className="rappel-depenses">
            <div style={{ fontWeight: 600 }}>💰 Et les dépenses du jour ?</div>
            <div style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 10px" }}>
              {depensesJour === null ? "…" : depensesJour.n === 0
                ? "Aucune dépense notée pour cette journée."
                : `${depensesJour.n} dépense${depensesJour.n > 1 ? "s" : ""} déjà notée${depensesJour.n > 1 ? "s" : ""} · ${depensesJour.total.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`}
            </div>
            <Link href={`/budget?date=${date}`} className="btn" style={{ display: "inline-block", textDecoration: "none" }}>
              Renseigner les dépenses du {new Date(date + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
            </Link>
          </div>
          <button className="btn-secondary" onClick={() => setPhase("date")}>Retour au calendrier</button>
        </div>
      )}
    </main>
  );
}

// Toutes les sections sont éditables, que le post vienne de l'IA ou d'une saisie
// manuelle. Auparavant un champ laissé vide par l'IA n'était même pas affiché :
// impossible d'ajouter après coup une anecdote qu'elle n'avait pas relevée.
function EditablePost({ post, setPost, photos, notes, dayNum, distance, photoPrincipale, setPhotoPrincipale, onAjouterPhotos, onRetirerPhoto, envoiPhotos = 0, reflexionPrivee, setReflexionPrivee }) {
  const recit = Array.isArray(post.recit) ? post.recit : [];
  const upd = (field, value) => setPost((p) => ({ ...p, [field]: value }));
  const updRecit = (i, k, v) => upd("recit", recit.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const addRecit = () => upd("recit", [...recit, { activite: "", detail: "" }]);
  const delRecit = (i) => upd("recit", recit.filter((_, j) => j !== i));
  // L'ordre des moments est celui du récit : il doit pouvoir être remis d'aplomb
  // quand l'IA n'a pas suivi le fil de la journée.
  // Les anecdotes vivent dans une seule chaîne, une par ligne — et cette chaîne
  // ne peut PAS représenter une anecdote vide : le découpage écarte les lignes
  // blanches, sinon une ligne oubliée ferait une anecdote fantôme sur le blog.
  // Le bouton « + Une autre anecdote » ajoutait donc une ligne qui disparaissait
  // à l'instant même où elle était écrite : rien ne se passait à l'écran.
  //
  // L'éditeur tient donc sa propre liste, où un champ vide a le droit d'exister
  // le temps qu'on le remplisse ; seule la version recollée, sans les vides,
  // remonte au post.
  const [anecdotes, setAnecdotes] = useState(() => {
    const d = decoupeAnecdotes(post.anecdote);
    return d.length ? d : [""];
  });
  // Ce qu'on a écrit en dernier dans le post : sert à distinguer nos propres
  // écritures d'un changement venu d'ailleurs (autre journée ouverte, post
  // régénéré), sans quoi le champ vide serait effacé dès sa création.
  const dernierEcrit = useRef(colleAnecdotes(decoupeAnecdotes(post.anecdote)));
  useEffect(() => {
    if ((post.anecdote || "") === dernierEcrit.current) return;
    const d = decoupeAnecdotes(post.anecdote);
    setAnecdotes(d.length ? d : [""]);
    dernierEcrit.current = post.anecdote || "";
  }, [post.anecdote]);

  const majAnecdotes = (liste) => {
    setAnecdotes(liste.length ? liste : [""]);
    const colle = colleAnecdotes(liste);
    dernierEcrit.current = colle;
    upd("anecdote", colle);
  };
  const updAnecdote = (i, v) => majAnecdotes(anecdotes.map((a, j) => (j === i ? v : a)));
  const addAnecdote = () => majAnecdotes([...anecdotes, ""]);
  const delAnecdote = (i) => majAnecdotes(anecdotes.filter((_, j) => j !== i));

  const moveRecit = (i, delta) => {
    const j = i + delta;
    if (j < 0 || j >= recit.length) return;
    const copie = [...recit];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    upd("recit", copie);
  };

  const ta = (field, value, extra = {}) => (
    <textarea
      className="input"
      style={{ fontSize: 14, lineHeight: 1.5, resize: "vertical", ...extra }}
      rows={Math.max(2, Math.ceil((value || "").length / 45))}
      value={value || ""}
      onChange={(e) => upd(field, e.target.value)}
    />
  );

  return (
    <div className="post-card">
      <div className="post-header">
        <div style={{ flex: 1 }}>
          <div className="post-day">Jour {dayNum >= 0 ? afficheJour(dayNum) : "—"}</div>
          <input className="input serif" style={{ fontSize: 17, marginTop: 4 }} value={post.titre || ""} onChange={(e) => upd("titre", e.target.value)} placeholder="Titre de la journée" />
        </div>
        <div className="post-moods">
          <div className="mood-item"><span className="mood-small">😊{notes.h}</span><span className="mood-caption">humeur</span></div>
          <div className="mood-item"><span className="mood-small">⚡{notes.e}</span><span className="mood-caption">énergie</span></div>
          <div className="mood-item"><span className="mood-small">🤝{notes.s}</span><span className="mood-caption">sociale</span></div>
          <div className="mood-item"><span className="mood-small">🌋{notes.a}</span><span className="mood-caption">aventure</span></div>
        </div>
      </div>

      <div className="post-col-fiche">
      <div className="section">
        <div className="section-head">Lieux</div>
        <input className="input" placeholder="Villes / lieux, séparés par des virgules" value={(post.lieux || []).join(", ")} onChange={(e) => upd("lieux", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))} />
      </div>
      {post.coords?.lat && (
        <div className="map-banner">📍 {post.lieux?.[0]} · {post.coords.lat.toFixed(2)}, {post.coords.lng.toFixed(2)} <span style={{ marginLeft: "auto", fontSize: 10.5, fontStyle: "italic", color: "var(--muted)" }}>carte interactive à venir</span></div>
      )}

      {/* Ici aussi, et pas seulement à la saisie du soir : rouvrir une journée
          déjà publiée pour corriger ses kilomètres ne doit pas obliger à
          repasser par l'écran des ressentis. */}
      {distance && (
        <div className="section">
          <div className="section-head">Distance de la journée</div>
          <DistanceJour
            marche={distance.marche} setMarche={distance.setMarche}
            trajets={distance.trajets} setTrajets={distance.setTrajets}
            estimation={distance.estimation}
          />
        </div>
      )}

      {setPhotoPrincipale && (
        <div className="section">
          <div className="section-head">
            Photos {photos.length > 0 && "— clique celle qui ouvre le post"}
          </div>
          {onAjouterPhotos && <PhotoPicker onFiles={onAjouterPhotos} busy={envoiPhotos > 0} />}
          {onAjouterPhotos && <AstucePartage />}
          {envoiPhotos > 0 && <p className="photo-envoi">Envoi de {envoiPhotos} photo{envoiPhotos > 1 ? "s" : ""}…</p>}
          {photos.length === 0 ? (
            <p className="photo-vide">Aucune photo pour l'instant.</p>
          ) : (
            <div className="photo-pick">
              {photos.map((url, i) => {
                const active = (photoPrincipale || photos[0]) === url;
                return (
                  <div key={i} className={"photo-pick-item" + (active ? " on" : "")}>
                    <button type="button" className="photo-pick-choix" onClick={() => setPhotoPrincipale(url)} aria-pressed={active} aria-label={`Mettre la photo ${i + 1} en tête`}>
                      <img src={url} alt={`Photo ${i + 1}`} />
                    </button>
                    {active && <span className="photo-pick-flag">✓</span>}
                    {onRetirerPhoto && (
                      <button type="button" className="photo-pick-retirer" onClick={() => onRetirerPhoto(url)} aria-label={`Retirer la photo ${i + 1}`}>✕</button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="section"><div className="section-head">Bonne adresse</div>{ta("adresse", post.adresse)}</div>
      </div>

      <div className="post-col-recit">
      {post.format === FORMAT_RECIT ? (
        <div className="section">
          <div className="section-head" style={{ display: "flex", alignItems: "center" }}>
            Le récit complet
            <button
              type="button"
              className="link-btn"
              style={{ marginLeft: "auto", fontSize: 12 }}
              onClick={() => window.confirm("Repasser au format habituel (ouverture + moments) ? Le texte est gardé tel quel, à toi de le raccourcir.") && upd("format", null)}
            >
              format habituel
            </button>
          </div>
          <p style={{ fontSize: 12.5, color: "var(--muted)", margin: "0 0 8px" }}>
            Un bloc par temps fort ; une ligne vide sépare deux paragraphes. L'intertitre est facultatif.
          </p>
          {recit.map((item, i) => (
            <div key={i} className="recit-bloc">
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input className="input" style={{ fontWeight: 600, flex: 1, fontSize: 13.5 }} value={item.activite || ""} onChange={(e) => updRecit(i, "activite", e.target.value)} placeholder="Intertitre (facultatif)" />
                {recit.length > 1 && (
                  <span className="moment-ordre">
                    <button onClick={() => moveRecit(i, -1)} disabled={i === 0} aria-label={`Monter le bloc ${i + 1}`} title="Monter">↑</button>
                    <button onClick={() => moveRecit(i, 1)} disabled={i === recit.length - 1} aria-label={`Descendre le bloc ${i + 1}`} title="Descendre">↓</button>
                  </span>
                )}
                {recit.length > 1 && <button className="cmt-del" onClick={() => window.confirm("Retirer ce bloc du récit ?") && delRecit(i)} aria-label={`Retirer le bloc ${i + 1}`}>✕</button>}
              </div>
              <textarea
                className="input"
                style={{ fontSize: 14, lineHeight: 1.55, resize: "vertical" }}
                rows={Math.max(4, Math.ceil((item.detail || "").length / 42) + (item.detail || "").split("\n").length)}
                value={item.detail || ""}
                onChange={(e) => updRecit(i, "detail", e.target.value)}
              />
            </div>
          ))}
          {recit.length < MAX_BLOCS_RECIT && <button className="btn-secondary" style={{ padding: "8px 14px", fontSize: 13 }} onClick={addRecit}>+ Ajouter un bloc</button>}
        </div>
      ) : (<>
      <div className="section">
        <div className="section-head">Ouverture — le fil de la journée</div>
        {ta("ouverture", post.ouverture)}
      </div>

      <div className="section">
        <div className="section-head">Les moments {recit.length > 0 && `(${recit.length}/${MAX_MOMENTS})`}</div>
        {recit.map((item, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 8 }}>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span className="moment-rang">{i + 1}</span>
              <input className="input" style={{ fontWeight: 700, flex: 1 }} value={item.activite || ""} onChange={(e) => updRecit(i, "activite", e.target.value)} placeholder="Titre du moment" />
              {recit.length > 1 && (
                <span className="moment-ordre">
                  <button onClick={() => moveRecit(i, -1)} disabled={i === 0} aria-label={`Monter le moment ${i + 1}`} title="Monter">↑</button>
                  <button onClick={() => moveRecit(i, 1)} disabled={i === recit.length - 1} aria-label={`Descendre le moment ${i + 1}`} title="Descendre">↓</button>
                </span>
              )}
              {recit.length > 1 && <button className="cmt-del" onClick={() => delRecit(i)} aria-label={`Retirer le moment ${i + 1}`}>✕</button>}
            </div>
            <textarea className="input" style={{ fontSize: 13.5 }} rows={2} value={item.detail || ""} onChange={(e) => updRecit(i, "detail", e.target.value)} placeholder="Détail (facultatif)" />
          </div>
        ))}
        {recit.length < MAX_MOMENTS && <button className="btn-secondary" style={{ padding: "8px 14px", fontSize: 13 }} onClick={addRecit}>+ Ajouter un moment</button>}
      </div>


      </>)}

      <div className="section box-anecdote">
        <div className="section-head">
          {anecdotes.length > 1 ? `Les anecdotes (${anecdotes.length})` : "L'anecdote"}
        </div>
        {anecdotes.map((a, i) => (
          <div key={i} className="anecdote-champ">
            <textarea
              className="input"
              style={{ fontSize: 14, lineHeight: 1.5, resize: "vertical" }}
              rows={Math.max(2, Math.ceil(a.length / 45))}
              value={a}
              placeholder="Une histoire à retenir de la journée…"
              onChange={(e) => updAnecdote(i, e.target.value)}
            />
            {anecdotes.length > 1 && (
              <button className="cmt-del" onClick={() => delAnecdote(i)} aria-label={`Retirer l'anecdote ${i + 1}`}>✕</button>
            )}
          </div>
        ))}
        <button className="btn-secondary" style={{ padding: "7px 13px", fontSize: 12.5, alignSelf: "flex-start" }} onClick={addAnecdote}>
          + Une autre anecdote
        </button>
      </div>
      <div className="section box-reflexion"><div className="section-head">Ce que je garde</div>{ta("reflexion", post.reflexion)}</div>

      {setReflexionPrivee && (
        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
          <input type="checkbox" checked={!!reflexionPrivee} onChange={(e) => setReflexionPrivee(e.target.checked)} style={{ width: 18, height: 18 }} />
          Garder ma réflexion privée (invisible sur le blog)
        </label>
      )}
      </div>
    </div>
  );
}

// Une conversation commencée et pas encore transformée en post.
function ConversationEnCours({ b, avecDate, onReprendre, onEffacer }) {
  const { nombre, extrait } = apercuConversation(b);
  const jour = new Date(b.date + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="conversation-en-cours">
      <div style={{ fontWeight: 600, fontSize: 14 }}>
        💬 Conversation commencée{avecDate ? <> · <span style={{ textTransform: "capitalize" }}>{jour}</span></> : ""}
      </div>
      <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 2 }}>
        {nombre} message{nombre > 1 ? "s" : ""} envoyé{nombre > 1 ? "s" : ""}{extrait ? ` — « ${extrait} »` : ""}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button className="btn" style={{ padding: "8px 16px", fontSize: 13.5 }} onClick={onReprendre}>Reprendre</button>
        <button className="btn-secondary" style={{ padding: "8px 14px", fontSize: 13 }} onClick={onEffacer}>Effacer</button>
      </div>
    </div>
  );
}

function NoteScale({ label, value, onChange }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{label}</span>
        <span className="mono" style={{ fontSize: 13, color: "var(--accent)" }}>{value}/5</span>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => onChange(n)}
            style={{
              flex: 1, padding: "12px 0", borderRadius: 10, cursor: "pointer",
              border: "1.5px solid " + (n <= value ? "var(--accent)" : "var(--line2)"),
              background: n <= value ? "var(--accent)" : "var(--card)",
              color: n <= value ? "#fff" : "var(--muted)",
              fontFamily: "var(--police)", fontSize: 15, fontWeight: 700,
            }}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function Scale({ label, options, value, onChange, low, high }) {
  return (
    <div>
      <p style={{ fontSize: 13.5, color: "var(--muted)", marginBottom: 10 }}>{label}</p>
      <div style={{ display: "flex", gap: 8 }}>
        {options.map((em, i) => (
          <button key={i} onClick={() => onChange(i)} className="btn-secondary" style={{ flex: 1, fontSize: 22, padding: "10px 0", ...(value === i ? { borderColor: "var(--gold)", background: "var(--line)" } : {}) }}>
            {em}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)", marginTop: 4 }}>
        <span>{low}</span><span>{high}</span>
      </div>
    </div>
  );
}

function MiniCalendar({ date, onSelect, entryDates, entries }) {
  const [monthDate, setMonthDate] = useState(() => {
    const d = new Date(date + "T00:00:00");
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayStr();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const dstr = (d) => `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  return (
    <div style={{ background: "var(--bg2)", border: "1px solid var(--line)", borderRadius: 14, padding: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <button className="btn-secondary" style={{ padding: "6px 14px" }} onClick={() => setMonthDate(new Date(year, month - 1, 1))}>‹</button>
        <div className="serif" style={{ fontSize: 15, textTransform: "capitalize" }}>
          {monthDate.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
        </div>
        <button className="btn-secondary" style={{ padding: "6px 14px" }} onClick={() => setMonthDate(new Date(year, month + 1, 1))}>›</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <div key={"h" + i} style={{ textAlign: "center", fontSize: 11, color: "var(--muted)", padding: "4px 0" }}>{d}</div>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <div key={"e" + i} />;
          const ds = dstr(d);
          const entry = entries.find((e) => e.date === ds);
          const isToday = ds === today;
          return (
            <button
              key={ds}
              onClick={() => onSelect(ds)}
              style={{
                position: "relative",
                aspectRatio: "1",
                border: isToday ? "1px solid var(--line2)" : "none",
                borderRadius: 8,
                background: "transparent",
                color: "var(--text)",
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              {d}
              {entry && (
                <span style={{ position: "absolute", bottom: 3, left: "50%", transform: "translateX(-50%)", width: 5, height: 5, borderRadius: "50%", background: entry.status === "published" ? "var(--gold)" : "var(--muted)" }} />
              )}
            </button>
          );
        })}
      </div>
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>● doré = publié · ● gris = brouillon</p>
    </div>
  );
}

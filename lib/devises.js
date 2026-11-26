"use client";
import { useEffect, useState } from "react";

// Les monnaies du voyage et leur taux face à l'euro.
//
// Le convertisseur ne connaissait que le peso. La monnaie suit désormais
// l'étape en cours (champ `devise` des étapes), et peut se changer à la main
// pour un jour de frontière.
//
// La source précédente (Frankfurter, taux de la BCE) ne publie ni le dollar
// bélizéen ni le quetzal : on interroge des sources qui couvrent toutes les
// monnaies, l'une après l'autre. Hors ligne, on garde le dernier taux connu,
// puis un taux de repli approximatif.

export const DEVISES = {
  MXN: { code: "MXN", nom: "Pesos", long: "Pesos mexicains", repli: 19.5, rapides: [50, 100, 200, 500, 1000] },
  BZD: { code: "BZD", nom: "Dollars BZ", long: "Dollars du Belize", repli: 2.3, rapides: [5, 10, 20, 50, 100] },
  GTQ: { code: "GTQ", nom: "Quetzals", long: "Quetzals", repli: 8.9, rapides: [10, 25, 50, 100, 200] },
  USD: { code: "USD", nom: "Dollars US", long: "Dollars américains", repli: 1.15, rapides: [1, 5, 10, 20, 50] },
};
export const CODES = Object.keys(DEVISES);

const CLE_CACHE = "carnet-taux";

// Chaque source rend { taux: { MXN: …, BZD: … } (pour 1 €), date }.
const SOURCES = [
  async () => {
    const d = await (await fetch("https://open.er-api.com/v6/latest/EUR")).json();
    if (d?.result !== "success") throw new Error("open.er-api");
    return { taux: d.rates, date: (d.time_last_update_utc || "").slice(5, 16) };
  },
  async () => {
    const d = await (await fetch("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json")).json();
    if (!d?.eur) throw new Error("currency-api");
    return { taux: Object.fromEntries(Object.entries(d.eur).map(([k, v]) => [k.toUpperCase(), v])), date: d.date };
  },
  async () => {
    const d = await (await fetch("https://api.frankfurter.app/latest?from=EUR")).json();
    if (!d?.rates) throw new Error("frankfurter");
    return { taux: d.rates, date: d.date };
  },
];

// Ne garde que nos monnaies, et seulement des taux plausibles.
export function tauxUtiles(taux) {
  const out = {};
  for (const c of CODES) {
    const v = Number(taux?.[c]);
    if (Number.isFinite(v) && v > 0) out[c] = v;
  }
  return out;
}

function lireCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CLE_CACHE) || "null");
    if (c?.taux) return c;
    // Ancien cache, du temps où seul le peso existait.
    const ancien = JSON.parse(localStorage.getItem("carnet-rate") || "null");
    if (ancien?.rt) return { taux: { MXN: ancien.rt }, date: ancien.date };
  } catch {}
  return null;
}

// { taux(code), date, etat: "chargement" | "direct" | "hors-ligne", actualiser }
export function useTaux() {
  const [etat, setEtat] = useState("chargement");
  const [donnees, setDonnees] = useState({ taux: {}, date: null });

  async function actualiser() {
    setEtat("chargement");
    const cache = lireCache();
    let taux = tauxUtiles(cache?.taux);
    if (cache) setDonnees({ taux, date: cache.date || null });
    let date = null;
    for (const source of SOURCES) {
      try {
        const r = await source();
        // Une source partielle (la BCE n'a ni BZD ni GTQ) complète ce qu'on a,
        // et on interroge la suivante pour le reste.
        taux = { ...taux, ...tauxUtiles(r.taux) };
        date = date || r.date || null;
        if (CODES.every((c) => tauxUtiles(r.taux)[c])) break;
      } catch {}
    }
    if (!date) { setEtat("hors-ligne"); return; }
    setDonnees({ taux, date });
    setEtat("direct");
    try { localStorage.setItem(CLE_CACHE, JSON.stringify({ taux, date })); } catch {}
  }

  useEffect(() => { actualiser(); }, []);

  return {
    taux: (code) => donnees.taux[code] || DEVISES[code]?.repli || 1,
    connu: (code) => !!donnees.taux[code],
    date: donnees.date,
    etat,
    actualiser,
  };
}

// La monnaie du jour : celle de l'étape en cours, pesos par défaut.
export function deviseDeLEtape(etape) {
  return DEVISES[etape?.devise] ? etape.devise : "MXN";
}

// « 12,5 » ou « 12.5 » → 12.5 ; vide ou illisible → null.
export function lireMontant(v) {
  const n = Number(String(v ?? "").replace(/\s/g, "").replace(",", "."));
  return String(v ?? "").trim() === "" || !Number.isFinite(n) ? null : n;
}

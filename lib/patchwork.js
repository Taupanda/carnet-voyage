// Le patchwork : la photo principale de chaque journée, assemblée en une
// seule image. Calculs purs ici, dessin dans app/patchwork/page.js.

import { photosDuJour } from "./recap.js";

// Une entrée par journée qui a au moins une photo, dans l'ordre du voyage.
export function photosPrincipales(entries) {
  return [...(entries || [])]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((e) => ({ date: e.date, jour: e.day_number ?? null, lieu: (e.lieux || [])[0] || "", url: photosDuJour(e)[0] || null }))
    .filter((x) => x.url);
}

export function nomFichier(p) {
  const ext = (p.url.split("?")[0].match(/\.(jpe?g|png|webp|gif|heic)$/i)?.[1] || "jpg").toLowerCase();
  const lieu = String(p.lieu).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `J${String(p.jour ?? 0).padStart(3, "0")}_${p.date}${lieu ? `_${lieu}` : ""}.${ext}`;
}

export const FORMATS = [
  { id: "a4", titre: "A4 portrait", l: 2480, h: 3508 },
  { id: "a4p", titre: "A4 paysage", l: 3508, h: 2480 },
  { id: "carre", titre: "Carré", l: 3000, h: 3000 },
  { id: "a3", titre: "A3 portrait", l: 2923, h: 4134 },
];

// n vignettes dans un cadre L×H sans aucune case vide : le nombre de rangées
// donne des cases proches du carré, puis les photos sont réparties au plus
// égal entre les rangées (une rangée peut en avoir une de plus, avec des cases
// un peu plus étroites). Rend { x, y, l, h } par photo, dans l'ordre.
export function disposerPatchwork(n, L, H, ecart = 0) {
  if (n <= 0) return [];
  const rangees = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * H) / L))));
  const cases = [];
  const h = (H - ecart * (rangees - 1)) / rangees;
  for (let r = 0; r < rangees; r++) {
    const dans = Math.floor(n / rangees) + (r < n % rangees ? 1 : 0);
    const l = (L - ecart * (dans - 1)) / dans;
    for (let c = 0; c < dans; c++) cases.push({ x: c * (l + ecart), y: r * (h + ecart), l, h });
  }
  return cases;
}

// Recadrage « couvrir » : la partie centrale de l'image au format de la case.
export function recadrer(il, ih, cl, ch) {
  const r = cl / ch;
  if (il / ih > r) return { sx: (il - ih * r) / 2, sy: 0, sl: ih * r, sh: ih };
  return { sx: 0, sy: (ih - il / r) / 2, sl: il, sh: il / r };
}

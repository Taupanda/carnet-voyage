"use client";
import { useEffect, useRef } from "react";

// La mise en page finale du livre, faite dans le navigateur parce qu'elle
// dépend de la longueur réelle des textes une fois les polices chargées.
//
// 1. Le récit de chaque journée tient sur sa page, au besoin un peu resserré ;
//    sinon il coule sur autant de pages de suite qu'il faut, coupé entre deux
//    phrases. Avant, il était coupé par blocs entiers : un long moment partait
//    d'un coup sur la page suivante et laissait une page avec le seul titre.
// 2. Les pages sont numérotées dans l'ordre, et leur côté (droite pour les
//    impaires) recalculé : planches en plusieurs pages et pages de suite
//    décalent tout ce qui suit.
// 3. L'index des étapes et le sommaire reçoivent leurs numéros de page.

const MIN = 0.88;           // resserrement maximal d'un récit qui tient presque
const ECHELLE_SUITE = 0.94; // taille d'un récit sur plusieurs pages
const PAS = 0.02;
const MAX_PAGES_JOUR = 20;  // garde-fou

const deborde = (el) => el.scrollHeight > el.clientHeight + 1;

function reduire(corps, min = MIN) {
  let e = 1;
  corps.style.setProperty("--echelle", e);
  while (deborde(corps) && e > min) {
    e = Math.round((e - PAS) * 100) / 100;
    corps.style.setProperty("--echelle", e);
  }
  return !deborde(corps);
}

// « Une phrase. Une autre ! » → ["Une phrase. ", "Une autre ! "]
export function phrases(texte) {
  return String(texte).match(/[^.!?…]+(?:[.!?…]+[»"”)]*\s*|$)/g) || [String(texte)];
}

// Le paragraphe qu'on peut couper dans un bloc : le bloc lui-même s'il est un
// paragraphe, sinon son dernier paragraphe (moment, encadré).
const paragrapheDe = (bloc) => (bloc.matches("p") ? bloc : bloc.querySelector(":scope > p:last-of-type"));

// Remplit le bas de `page` avec le début de `bloc`, coupé entre deux phrases.
// Rend le reste du bloc, ou null si même une phrase ne tient pas.
function couperBloc(bloc, page) {
  const p = paragrapheDe(bloc);
  if (!p) return null;
  const ph = phrases(p.textContent);
  if (ph.length < 2) return null;
  const debut = bloc.cloneNode(true);
  const pd = paragrapheDe(debut);
  page.appendChild(debut);
  let lo = 0, hi = ph.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    pd.textContent = ph.slice(0, mid).join("").trim();
    if (deborde(page)) hi = mid - 1;
    else lo = mid;
  }
  if (lo === 0) { debut.remove(); return null; }
  pd.textContent = ph.slice(0, lo).join("").trim();
  const reste = bloc.cloneNode(true);
  paragrapheDe(reste).textContent = ph.slice(lo).join("").trim();
  // Le titre du moment ou de l'encadré reste avec son début.
  reste.querySelectorAll(":scope > h3, :scope > .encadre-titre").forEach((t) => t.remove());
  reste.classList.add("bloc-suite");
  return reste;
}

function paginer(feuille) {
  const corps = feuille.querySelector(".texte-corps");
  if (!corps || reduire(corps)) return;
  const modele = feuille.closest(".livre-jour")?.querySelector(".feuille-suite");
  if (!modele) return;

  // Les blocs de React restent en place, masqués ; on pagine des copies.
  const originaux = [...corps.children];
  const file = originaux.map((b) => b.cloneNode(true));
  originaux.forEach((b) => b.classList.add("vers-suite"));

  let page = corps, derniere = feuille, poses = 0, nbPages = 1;
  page.style.setProperty("--echelle", ECHELLE_SUITE);
  const nouvelle = () => {
    const f = modele.cloneNode(true);
    f.hidden = false;
    f.classList.replace("feuille-suite", "feuille-suite-posee");
    derniere.after(f);
    derniere = f;
    page = f.querySelector(".texte-corps");
    page.replaceChildren();
    page.style.setProperty("--echelle", ECHELLE_SUITE);
    poses = 0;
    nbPages++;
  };

  while (file.length && nbPages <= MAX_PAGES_JOUR) {
    const b = file.shift();
    page.appendChild(b);
    if (!deborde(page)) { poses++; continue; }
    page.removeChild(b);
    // Page vide et bloc insécable plus grand qu'une page : il reste, tronqué.
    if (!poses) {
      const reste = couperBloc(b, page);
      if (reste) { file.unshift(reste); nouvelle(); continue; }
      page.appendChild(b);
      if (file.length) nouvelle();
      continue;
    }
    const reste = couperBloc(b, page);
    if (reste) { file.unshift(reste); nouvelle(); continue; }
    // Un intertitre ne reste pas seul en bas de page : il suit son texte.
    const dernier = page.lastElementChild;
    if (poses > 1 && dernier?.matches("h3")) { dernier.remove(); file.unshift(b); file.unshift(dernier); }
    else file.unshift(b);
    nouvelle();
  }
}

function numeroter(racine) {
  const pages = [...racine.querySelectorAll(".feuille")].filter((f) => !f.hidden);
  const premiere = new Map();
  const noter = (cle, n) => { if (!premiere.has(cle)) premiere.set(cle, n); };
  pages.forEach((f, i) => {
    const n = i + 1;
    f.classList.toggle("feuille-droite", n % 2 === 1);
    f.classList.toggle("feuille-gauche", n % 2 === 0);
    const folio = f.querySelector(":scope > .folio");
    if (folio) folio.textContent = n === 1 ? "" : String(n);
    const jour = f.closest(".livre-jour");
    if (jour) noter(`j${jour.dataset.jour}`, n);
    // L'étape commence à sa page d'ouverture, sinon à son premier jour.
    const etape = f.closest("[data-etape]")?.dataset.etape;
    if (etape) noter(`e${etape}`, n);
    if (f.dataset.section) noter(`s${f.dataset.section}`, n);
  });
  const poser = (sel, attr, prefixe, format) => racine.querySelectorAll(sel).forEach((el) => {
    const n = premiere.get(prefixe + el.getAttribute(attr));
    el.textContent = n ? format(n) : "";
  });
  poser("[data-page-jour]", "data-page-jour", "j", String);
  poser("[data-page-etape]", "data-page-etape", "e", (n) => `p. ${n}`);
  poser("[data-page-section]", "data-page-section", "s", (n) => `p. ${n}`);
  return pages.length;
}

// Les pages sont de vraies pages A4 (210 × 297 mm), identiques à l'impression :
// c'est ce qui permet de mesurer ici ce qui débordera sur le papier. À l'écran,
// elles sont seulement réduites pour tenir dans la largeur disponible.
export default function Ajusteur({ children }) {
  const zone = useRef(null);
  const feuilles = useRef(null);

  useEffect(() => {
    const z = zone.current;
    const f = feuilles.current;
    let fini = false;
    const echelle = () => {
      const s = Math.min(1, z.clientWidth / f.offsetWidth);
      f.style.transform = s < 1 ? `scale(${s})` : "";
      z.style.height = `${f.offsetHeight * s}px`;
    };
    // Prêt quand les polices sont là (elles décident de la longueur du texte)
    // et que toutes les planches ont lu le format de leurs photos.
    const verifier = async () => {
      if (fini || f.querySelector(".planche[data-attente]")) return;
      fini = true;
      obs.disconnect();
      await document.fonts?.ready;
      for (const feuille of f.querySelectorAll(".feuille-texte")) paginer(feuille);
      window.__livrePages = numeroter(f);
      echelle();
      window.__livrePret = true;
      window.dispatchEvent(new Event("livre-pret"));
    };
    const obs = new MutationObserver(verifier);
    obs.observe(f, { subtree: true, attributes: true, childList: true });
    window.addEventListener("resize", echelle);
    echelle();
    verifier();
    return () => { obs.disconnect(); window.removeEventListener("resize", echelle); };
  }, []);

  return (
    <div ref={zone} className="livre-zone">
      <div ref={feuilles} className="livre-feuilles">{children}</div>
    </div>
  );
}

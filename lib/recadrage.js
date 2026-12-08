// Le calcul du recadrage (voir app/Recadreur.js), à part pour être testé.
//
// Le cadre est un rectangle { l, h } (4:3 pour les rencontres). L'image est
// affichée à l'échelle `echelle`, son coin haut-gauche en `pos` (en pixels,
// relatif au cadre, donc ≤ 0).

export const RAPPORT = 4 / 3; // largeur / hauteur, comme les vignettes et le livre

// La taille du cadre pour une largeur donnée.
export const cadrePour = (largeur, rapport = RAPPORT) => ({ l: largeur, h: Math.round(largeur / rapport) });

// L'échelle à laquelle l'image couvre juste le cadre (zoom 1).
export const echelleCouvrante = (img, cadre) => Math.max(cadre.l / img.l, cadre.h / img.h);

// Position bornée pour que l'image couvre toujours tout le cadre.
export function borner(pos, taille, cadre) {
  return {
    x: Math.min(0, Math.max(cadre.l - taille.l, pos.x)),
    y: Math.min(0, Math.max(cadre.h - taille.h, pos.y)),
  };
}

// La zone de l'image d'origine qui correspond au cadre.
export function zoneSource(pos, echelle, cadre) {
  return {
    sx: Math.max(0, -pos.x / echelle),
    sy: Math.max(0, -pos.y / echelle),
    sl: cadre.l / echelle,
    sh: cadre.h / echelle,
  };
}

// Le calcul du recadrage (voir app/Recadreur.js), à part pour être testé.
//
// L'image est affichée à l'échelle `echelle`, son coin haut-gauche en `pos`
// (en pixels, relatif au cadre carré de côté `cadre`, donc ≤ 0).

// Position bornée pour que l'image couvre toujours tout le cadre.
export function borner(pos, taille, cadre) {
  return {
    x: Math.min(0, Math.max(cadre - taille.l, pos.x)),
    y: Math.min(0, Math.max(cadre - taille.h, pos.y)),
  };
}

// La zone de l'image d'origine qui correspond au cadre.
export function zoneSource(pos, echelle, cadre) {
  return { sx: Math.max(0, -pos.x / echelle), sy: Math.max(0, -pos.y / echelle), cote: cadre / echelle };
}


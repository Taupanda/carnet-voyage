// Le recadrage en 4:3 : l'image couvre toujours le cadre, et la zone exportée
// correspond exactement à ce qu'on voit.
import test from "node:test";
import assert from "node:assert/strict";
import { borner, zoneSource, cadrePour, echelleCouvrante, RAPPORT } from "../lib/recadrage.js";

test("un cadre 4:3, comme les vignettes et le livre", () => {
  assert.equal(RAPPORT, 4 / 3);
  assert.deepEqual(cadrePour(320), { l: 320, h: 240 });
});

test("au zoom 1, l'image couvre juste le cadre, en portrait comme en paysage", () => {
  const cadre = cadrePour(320);
  assert.equal(echelleCouvrante({ l: 4000, h: 3000 }, cadre), 0.08);            // même format : pile
  assert.equal(echelleCouvrante({ l: 3000, h: 4000 }, cadre), 320 / 3000);     // portrait : la largeur commande
  assert.equal(echelleCouvrante({ l: 4000, h: 2000 }, cadre), 240 / 2000);     // panoramique : la hauteur commande
});

test("l'image ne peut pas laisser de vide dans le cadre", () => {
  const cadre = { l: 320, h: 240 };
  const taille = { l: 400, h: 300 };
  assert.deepEqual(borner({ x: 20, y: 10 }, taille, cadre), { x: 0, y: 0 });
  assert.deepEqual(borner({ x: -500, y: -500 }, taille, cadre), { x: -80, y: -60 });
  assert.deepEqual(borner({ x: -40, y: -30 }, taille, cadre), { x: -40, y: -30 });
});

test("la zone source correspond au cadre visible, en 4:3", () => {
  // Photo 4000×3000 affichée à l'échelle 0,1 (400×300), décalée de (-50, -20).
  const z = zoneSource({ x: -50, y: -20 }, 0.1, { l: 320, h: 240 });
  assert.deepEqual(z, { sx: 500, sy: 200, sl: 3200, sh: 2400 });
  assert.equal(z.sl / z.sh, 4 / 3);
});

// Le recadrage : l'image couvre toujours le cadre, et la zone exportée
// correspond exactement à ce qu'on voit.
import test from "node:test";
import assert from "node:assert/strict";
import { borner, zoneSource } from "../lib/recadrage.js";

test("l'image ne peut pas laisser de vide dans le cadre", () => {
  const taille = { l: 400, h: 300 }; // image affichée, cadre de 300
  assert.deepEqual(borner({ x: 20, y: 10 }, taille, 300), { x: 0, y: 0 });
  assert.deepEqual(borner({ x: -500, y: -50 }, taille, 300), { x: -100, y: 0 });
  assert.deepEqual(borner({ x: -40, y: 0 }, taille, 300), { x: -40, y: 0 });
});

test("la zone source correspond au cadre visible", () => {
  // Photo 4000×3000 affichée à l'échelle 0,1 (400×300), décalée de 50 px.
  assert.deepEqual(zoneSource({ x: -50, y: 0 }, 0.1, 300), { sx: 500, sy: 0, cote: 3000 });
  // Zoom ×2 : la zone est deux fois plus petite.
  const z = zoneSource({ x: -200, y: -150 }, 0.2, 300);
  assert.equal(z.cote, 1500);
  assert.equal(z.sx, 1000);
  assert.equal(z.sy, 750);
});

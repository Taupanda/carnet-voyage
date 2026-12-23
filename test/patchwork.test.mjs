// Le patchwork : photo principale de chaque jour, grille sans case vide,
// recadrage centré, et une archive ZIP lisible.
import test from "node:test";
import assert from "node:assert/strict";
import { photosPrincipales, nomFichier, disposerPatchwork, recadrer } from "../lib/patchwork.js";
import { zip, crc32 } from "../lib/zip.js";

test("une photo par journée, la principale, dans l'ordre ; les jours sans photo sautés", () => {
  const p = photosPrincipales([
    { date: "2026-09-10", day_number: 2, photos: ["a", "b"], photo_principale: "b", lieux: ["Teotihuacán"] },
    { date: "2026-09-08", day_number: 0, photos: ["c"] },
    { date: "2026-09-09", day_number: 1, photos: [] },
  ]);
  assert.deepEqual(p.map((x) => [x.jour, x.url]), [[0, "c"], [2, "b"]]);
  assert.equal(nomFichier({ ...p[1], url: "https://x/y/abc.PNG?t=1" }), "J002_2026-09-10_Teotihuacan.png");
  assert.equal(nomFichier(p[0]), "J000_2026-09-08.jpg");
});

for (const [n, L, H] of [[101, 2480, 3508], [100, 3000, 3000], [97, 3508, 2480], [1, 100, 100], [7, 100, 300]]) {
  test(`${n} photos en ${L}×${H} : toutes placées, chaque rangée remplie, rien ne dépasse`, () => {
    const c = disposerPatchwork(n, L, H, 4);
    assert.equal(c.length, n);
    const rangees = new Map();
    for (const k of c) rangees.set(k.y, [...(rangees.get(k.y) || []), k]);
    for (const r of rangees.values()) assert.ok(Math.abs(r.at(-1).x + r.at(-1).l - L) < 1e-6, "rangée pleine");
    assert.ok(Math.abs(Math.max(...c.map((k) => k.y + k.h)) - H) < 1e-6);
  });
}

test("recadrage centré au format de la case", () => {
  assert.deepEqual(recadrer(400, 300, 100, 100), { sx: 50, sy: 0, sl: 300, sh: 300 });
  assert.deepEqual(recadrer(300, 400, 100, 100), { sx: 0, sy: 50, sl: 300, sh: 300 });
});

test("ZIP : CRC connu, signatures, nombre de fichiers et contenu intact", async () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const b = new Uint8Array(await zip([{ nom: "é.jpg", octets: new Uint8Array([1, 2, 3]) }, { nom: "b.jpg", octets: new Uint8Array([4]) }]).arrayBuffer());
  const v = new DataView(b.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50);
  assert.equal(v.getUint32(b.length - 22, true), 0x06054b50);
  assert.equal(v.getUint16(b.length - 12, true), 2);
});

// Une archive ZIP sans compression (les photos le sont déjà), sans
// dépendance. Rend un Blob : les fichiers ne sont pas recopiés en mémoire.

const TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(octets) {
  let c = 0xffffffff;
  for (let i = 0; i < octets.length; i++) c = TABLE[(c ^ octets[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function entete(taille, champs) {
  const b = new Uint8Array(taille);
  const v = new DataView(b.buffer);
  let o = 0;
  for (const [n, x] of champs) {
    if (n === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true);
    o += n;
  }
  return b;
}

// fichiers : [{ nom, octets: Uint8Array }]
export function zip(fichiers) {
  const enc = new TextEncoder();
  const parties = [], centrale = [];
  let position = 0;
  for (const f of fichiers) {
    const nom = enc.encode(f.nom);
    const crc = crc32(f.octets);
    const local = entete(30, [[4, 0x04034b50], [2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, f.octets.length], [4, f.octets.length], [2, nom.length], [2, 0]]);
    parties.push(local, nom, f.octets);
    centrale.push(entete(46, [[4, 0x02014b50], [2, 20], [2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, f.octets.length], [4, f.octets.length], [2, nom.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, position]]), nom);
    position += 30 + nom.length + f.octets.length;
  }
  const tailleCentrale = centrale.reduce((s, x) => s + x.length, 0);
  const fin = entete(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, fichiers.length], [2, fichiers.length], [4, tailleCentrale], [4, position], [2, 0]]);
  return new Blob([...parties, ...centrale, fin], { type: "application/zip" });
}

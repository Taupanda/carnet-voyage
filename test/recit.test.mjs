// Le format « récit complet » : le texte source, le découpage en paragraphes,
// et la réponse de l'IA rendue sûre.
import test from "node:test";
import assert from "node:assert/strict";
import { texteDeLEntretien, paragraphes, nettoyerRecit, nombreDeMots, FORMAT_RECIT } from "../lib/recit.js";

test("le texte source : ses messages seulement, dans l'ordre", () => {
  const t = texteDeLEntretien([
    { role: "assistant", content: "Alors, cette journée ?" },
    { role: "user", content: "  On est partis à 5 h pour l'Acatenango. " },
    { role: "assistant", content: "Et ensuite ?" },
    { role: "user", content: "La montée était terrible." },
    { role: "user", content: "   " },
  ]);
  assert.equal(t, "On est partis à 5 h pour l'Acatenango.\n\nLa montée était terrible.");
  assert.equal(texteDeLEntretien(null), "");
});

test("les paragraphes : séparés par une ligne vide, retours simples recollés", () => {
  assert.deepEqual(paragraphes("Un.\nSuite du un.\n\n\nDeux.\r\n\r\nTrois."), ["Un. Suite du un.", "Deux.", "Trois."]);
  assert.deepEqual(paragraphes(""), []);
});

test("la réponse de l'IA : pas d'ouverture, blocs vides retirés, anecdotes une par ligne", () => {
  const p = nettoyerRecit({
    titre: " Acatenango ", lieux: ["Antigua", "Acatenango"], coords: { lat: "14.5", lng: "-90.87" },
    ouverture: "un résumé qui ne doit pas apparaître",
    recit: [
      { activite: "La montée", detail: "On est partis à 5 h.\n\nLa montée était terrible." },
      { activite: "", detail: "  " },
      { activite: "", detail: "Au sommet, le Fuego crachait." },
    ],
    anecdotes: ["Un chien nous a suivis\n jusqu'en haut.", ""],
    adresse: "", reflexion: "Je garde le Fuego.",
  });
  assert.equal(p.format, FORMAT_RECIT);
  assert.equal(p.ouverture, "");
  assert.equal(p.titre, "Acatenango");
  assert.deepEqual(p.coords, { lat: 14.5, lng: -90.87 });
  assert.deepEqual(p.recit, [
    { activite: "La montée", detail: "On est partis à 5 h.\n\nLa montée était terrible." },
    { activite: "", detail: "Au sommet, le Fuego crachait." },
  ]);
  assert.equal(p.anecdote, "Un chien nous a suivis jusqu'en haut.");
  assert.equal(p.adresse, null);
  assert.equal(p.reflexion, "Je garde le Fuego.");
});

test("compter les mots, accents compris", () => {
  assert.equal(nombreDeMots("Là-haut, l'été était déjà là : 3 812 m !"), 10);
});

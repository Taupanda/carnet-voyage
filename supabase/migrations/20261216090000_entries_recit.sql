-- Le format « récit complet » d'un post, et le texte d'origine qui l'a produit.
--
-- entries.format : null pour le post habituel (ouverture + moments résumés),
-- 'recit' quand le récit reprend tout le texte de l'auteur, en paragraphes.
alter table public.entries add column if not exists format text;

-- La conversation du soir (ses propres mots), gardée avec chaque journée pour
-- pouvoir refaire la mise en forme plus tard. Table à part, et non colonne de
-- `entries` : les pages publiques lisent toutes les colonnes des posts, et ce
-- brouillon privé n'a rien à faire chez les lecteurs.
create table if not exists public.entretiens (
  entry_date date primary key,
  messages   jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
alter table public.entretiens enable row level security;
-- (aucune policy : lecture et écriture via service_role côté serveur)

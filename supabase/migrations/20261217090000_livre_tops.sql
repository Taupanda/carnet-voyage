-- Les tops du voyage pour le livre (expériences, villes, logements, gens,
-- plats…) : proposés par Claude à partir du carnet, retouchés par l'auteur.
-- Une seule ligne (id = 1).
create table if not exists public.livre_tops (
  id         int primary key default 1,
  contenu    jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.livre_tops enable row level security;
-- (aucune policy : lecture et écriture via service_role côté serveur)

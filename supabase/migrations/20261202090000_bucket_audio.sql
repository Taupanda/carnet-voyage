-- Le compartiment privé des longs enregistrements vocaux (au-delà de
-- ~3,5 Mo, le son est déposé ici avant transcription, puis effacé). Le
-- serveur le crée lui-même au besoin ; cette ligne le garantit d'avance.
insert into storage.buckets (id, name, public, file_size_limit)
values ('audio', 'audio', false, 26214400)
on conflict (id) do nothing;

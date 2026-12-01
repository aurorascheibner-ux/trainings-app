-- Trainingsbuch: Tabellen und Schutzregeln
-- In Supabase unter "SQL Editor" einfügen und auf "Run" drücken.
-- Jede Zeile gehört genau einem Konto (user_id). Die Schutzregeln (RLS)
-- sorgen dafür, dass jedes Konto nur seine eigenen Zeilen sehen und ändern kann.

create table if not exists bouldern (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum date not null,
  dauer_min int,
  tops text,            -- "7a:4;7b:1"
  projekte text,        -- gleiches Format
  max_grad text,        -- z. B. "7a+"
  avg_hf int,
  kcal int,
  energie_1_5 smallint check (energie_1_5 between 1 and 5),
  notiz text,
  quelle text
);

create table if not exists kraft (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum date not null,
  uebung text not null,
  satz int,
  wdh int,
  gewicht_kg numeric(6,2),
  dauer_s int,          -- für Haltübungen
  notiz text
);

create table if not exists laufen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum date not null,
  uhrzeit time,
  dauer_s int,
  distanz_km numeric(6,2),
  pace_s_km int,
  avg_hf int,
  max_hf int,
  kcal int,
  hoehenmeter int,
  zone_leicht_min numeric(6,1),
  zone_mittel_min numeric(6,1),
  zone_intensiv_min numeric(6,1),
  zone_hoechst_min numeric(6,1),
  cardio_belastung int,
  splits text,          -- "8:11|9:03|…"
  energie_1_5 smallint check (energie_1_5 between 1 and 5),
  notiz text,
  quelle text
);

create table if not exists rad (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum date not null,
  uhrzeit time,
  dauer_s int,
  distanz_km numeric(6,2),
  avg_kmh numeric(5,1),
  avg_hf int,
  kcal int,
  hoehenmeter int,
  zweck text check (zweck in ('alltag','freizeit')),
  notiz text,
  quelle text
);

create table if not exists ernaehrung (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum date not null,
  lebensmittel text not null,
  menge text,
  kcal int,
  protein_g numeric(6,1),
  notiz text
);
-- Weitere Nährwerte (21.11.2026)
alter table ernaehrung add column if not exists kh_g numeric(6,1);
alter table ernaehrung add column if not exists zucker_g numeric(6,1);
alter table ernaehrung add column if not exists fett_g numeric(6,1);
alter table ernaehrung add column if not exists fett_ges_g numeric(6,1);
alter table ernaehrung add column if not exists ballast_g numeric(6,1);

create table if not exists zyklus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  periode_start date not null,
  periode_ende date,
  notiz text
);

create table if not exists befinden (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum_von date not null,
  datum_bis date,       -- leer = dauert an
  status text not null default 'krank',
  energie_1_5 smallint check (energie_1_5 between 1 and 5),
  notiz text
);

-- Tages-Check im Zyklus: eine Zeile pro Tag
create table if not exists zyklus_tag (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum date not null,
  blutung text,                       -- Keine, Schmierblutung, Leicht, Mittel, Stark
  symptome text[] not null default '{}',
  notiz text,
  unique (user_id, datum)
);

-- Meine Lebensmittel: selbst angelegte und schon gewählte Produkte, Nährwerte pro 100 g
create table if not exists lebensmittel (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  code text,                          -- Strichcode, falls vorhanden
  name text not null,
  marke text,
  kcal numeric(6,1),
  protein_g numeric(6,1),
  kh_g numeric(6,1),
  zucker_g numeric(6,1),
  fett_g numeric(6,1),
  fett_ges_g numeric(6,1),
  ballast_g numeric(6,1),
  portion_g numeric(6,1),             -- 1 Portion = … g
  anzahl int not null default 0,      -- wie oft gegessen (für die Reihenfolge in der Suche)
  zuletzt date
);

-- Schutzregeln: nur eigene Zeilen
do $$
declare t text;
begin
  foreach t in array array['bouldern','kraft','laufen','rad','ernaehrung','zyklus','befinden','zyklus_tag','lebensmittel'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "nur eigene Zeilen" on %I', t);
    execute format('create policy "nur eigene Zeilen" on %I for all to authenticated
                    using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('create index if not exists %I on %I (user_id)', t || '_user_idx', t);
  end loop;
end $$;

-- Reha bei Verletzung (01.12.2026): Vorgaben vom Physio und jeder gemachte Satz
create table if not exists reha_uebung (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  max_kg numeric(6,2),                -- Obergrenze vom Physio, die App schlägt nie mehr vor
  dauer_s int,                        -- Haltezeit pro Satz
  saetze int,
  pro_woche text,                     -- z. B. "2–3"
  notiz text,
  aktiv boolean not null default true,
  sort int not null default 0
);

create table if not exists reha_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  datum date not null,
  uebung_id uuid references reha_uebung on delete set null,
  uebung text not null,
  satz int,
  gewicht_kg numeric(6,2),
  dauer_s int,
  schmerz smallint check (schmerz between 0 and 10)
);

do $$
declare t text;
begin
  foreach t in array array['reha_uebung','reha_log'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "nur eigene Zeilen" on %I', t);
    execute format('create policy "nur eigene Zeilen" on %I for all to authenticated
                    using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('create index if not exists %I on %I (user_id)', t || '_user_idx', t);
  end loop;
end $$;

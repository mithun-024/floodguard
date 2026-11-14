-- FloodGuard AI — Supabase schema. Run in the Supabase SQL editor, then run seed.sql (optional demo data).
create extension if not exists pgcrypto;

create table if not exists public.reports (
  id             uuid primary key default gen_random_uuid(),
  category       text not null,
  severity       text not null check (severity in ('low','moderate','high','critical')),
  description    text default '',
  lat            double precision not null check (lat between -90 and 90),
  lng            double precision not null check (lng between -180 and 180),
  location_label text,
  photo_url      text,
  status         text not null default 'pending' check (status in ('pending','verified','rejected','resolved')),
  is_demo        boolean not null default false,
  reported_at    timestamptz not null default now(),
  expires_at     timestamptz,
  reviewed_at    timestamptz
);
create index if not exists reports_reported_at_idx on public.reports (reported_at desc);
create index if not exists reports_status_idx on public.reports (status);

create table if not exists public.historical_floods (
  id        serial primary key,
  name      text not null,
  lat       double precision not null,
  lng       double precision not null,
  severity  text not null check (severity in ('low','moderate','high','critical')),
  year      int not null,
  source    text not null,
  is_demo   boolean not null default true
);

-- All access goes through the FastAPI backend with the service-role key.
-- RLS is enabled with no public policies, so the anon key cannot read or write these tables directly.
alter table public.reports enable row level security;
alter table public.historical_floods enable row level security;

-- Public bucket for report photographs (uploads are made only by the backend).
insert into storage.buckets (id, name, public) values ('flood-photos', 'flood-photos', true) on conflict (id) do nothing;

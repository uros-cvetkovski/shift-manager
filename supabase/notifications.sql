-- ============================================================
-- OBAVEŠTENJA — pokrenuti JEDNOM u Supabase SQL Editoru.
-- Upis ide preko service_role klijenta (zaobilazi RLS);
-- svaki korisnik čita i menja samo svoja obaveštenja.
-- ============================================================

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_notifications_user
  on public.notifications (user_id, is_read, created_at desc);

alter table public.notifications enable row level security;

-- Korisnik vidi samo svoja obaveštenja.
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = auth.uid());

-- Korisnik može da označi svoja kao pročitana.
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (user_id = auth.uid());

-- Bez insert politike: obaveštenja kreira server preko service_role ključa.

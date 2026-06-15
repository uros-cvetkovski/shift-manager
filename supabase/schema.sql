-- ============================================================
-- ŠEMA BAZE — Aplikacija za smene spasilaca
-- Pokreće se u Supabase SQL Editoru. Bezbedno za ponovno
-- pokretanje nije predviđeno — pokrenuti JEDNOM na praznoj bazi.
-- ============================================================

-- ------------------------------------------------------------
-- 1. PROFILES — podaci o korisnicima (vezano za auth.users)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null default 'worker' check (role in ('manager', 'worker')),
  -- Godine iskustva — koristi se za automatski izbor glavnog spasioca.
  experience integer not null default 0 check (experience >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Automatsko kreiranje profila kad se korisnik registruje.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.email)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- 2. SHIFTS — smene (zatvoreni i otvoreni bazen)
-- ------------------------------------------------------------
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  pool text not null check (pool in ('zatvoreni', 'otvoreni')),
  shift_type text not null check (shift_type in ('prva', 'druga', 'jutarnja', 'dnevna', 'nocna')),
  date date not null,
  start_time time not null,
  end_time time not null,
  max_workers integer not null default 1 check (max_workers > 0),
  notes text,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  -- Razlog otkazivanja (popunjava se kad se smena otkaže).
  cancel_reason text,
  -- Ručno postavljen glavni spasilac (override). NULL = automatski
  -- (spasilac sa najviše iskustva među odobrenima).
  lead_user_id uuid references public.profiles(id),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check (start_time < end_time)
);

create index idx_shifts_date on public.shifts(date);

-- Najviše jedna AKTIVNA smena po bazenu, tipu i danu.
-- Otkazana smena ne blokira kreiranje zamenske za isti termin.
create unique index one_active_shift_per_slot
  on public.shifts (pool, shift_type, date)
  where status = 'active';

-- ------------------------------------------------------------
-- 3. SHIFT_ASSIGNMENTS — prijave radnika na smene
-- ------------------------------------------------------------
create table public.shift_assignments (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  -- Ručna evidencija prisustva: null = neoznačeno (podrazumevano se
  -- računa), true = odradio, false = nije došao (ne ulazi u sate).
  worked boolean,
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (shift_id, user_id)
);

create index idx_assignments_user on public.shift_assignments(user_id);
create index idx_assignments_shift on public.shift_assignments(shift_id);

-- ------------------------------------------------------------
-- 4. SWAP_REQUESTS — zahtevi za zamenu smene
-- ------------------------------------------------------------
create table public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.shift_assignments(id) on delete cascade,
  requester_id uuid not null references public.profiles(id),
  target_user_id uuid references public.profiles(id),
  message text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 5. TIME_OFF_REQUESTS — zahtevi za slobodne dane
-- ------------------------------------------------------------
create table public.time_off_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date_from date not null,
  date_to date not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (date_from <= date_to)
);

-- ------------------------------------------------------------
-- 6. WORK_HOURS_LOG — evidencija odrađenih sati
-- ------------------------------------------------------------
create table public.work_hours_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  assignment_id uuid references public.shift_assignments(id) on delete set null,
  work_date date not null,
  hours numeric(4,2) not null check (hours > 0 and hours <= 24),
  note text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index idx_hours_user_date on public.work_hours_log(user_id, work_date);

-- ============================================================
-- ROW LEVEL SECURITY
-- Princip: sve zaključano; otvaramo samo ono što je potrebno.
-- ============================================================

-- Pomoćna funkcija: da li je trenutni korisnik aktivan menadžer?
-- (security definer da ne upadne u rekurziju RLS provere)
create or replace function public.is_manager()
returns boolean
language sql stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'manager' and is_active
  );
$$;

alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.shift_assignments enable row level security;
alter table public.swap_requests enable row level security;
alter table public.time_off_requests enable row level security;
alter table public.work_hours_log enable row level security;

-- PROFILES: svi ulogovani vide imena (treba za prikaz rasporeda);
-- menja samo menadžer. Niko ne može sam sebi da promeni ulogu.
create policy "profiles_select" on public.profiles
  for select to authenticated using (true);

create policy "profiles_update_manager" on public.profiles
  for update to authenticated using (public.is_manager());

-- SHIFTS: svi ulogovani vide smene; kreira/menja/briše samo menadžer.
create policy "shifts_select" on public.shifts
  for select to authenticated using (true);

create policy "shifts_insert_manager" on public.shifts
  for insert to authenticated with check (public.is_manager());

create policy "shifts_update_manager" on public.shifts
  for update to authenticated using (public.is_manager());

create policy "shifts_delete_manager" on public.shifts
  for delete to authenticated using (public.is_manager());

-- SHIFT_ASSIGNMENTS: radnik vidi svoje prijave + menadžer sve.
-- Radnik se prijavljuje SAMO za sebe i SAMO sa statusom 'pending'.
-- Status menja isključivo menadžer. Radnik može obrisati svoju
-- pending prijavu (odustajanje).
create policy "assignments_select" on public.shift_assignments
  for select to authenticated
  using (user_id = auth.uid() or public.is_manager());

create policy "assignments_insert" on public.shift_assignments
  for insert to authenticated
  with check (
    (user_id = auth.uid() and status = 'pending') or public.is_manager()
  );

create policy "assignments_update_manager" on public.shift_assignments
  for update to authenticated using (public.is_manager());

create policy "assignments_delete" on public.shift_assignments
  for delete to authenticated
  using (
    (user_id = auth.uid() and status = 'pending') or public.is_manager()
  );

-- SWAP_REQUESTS: vide učesnici i menadžer; kreira radnik za sebe;
-- odlučuje menadžer.
create policy "swaps_select" on public.swap_requests
  for select to authenticated
  using (
    requester_id = auth.uid()
    or target_user_id = auth.uid()
    or public.is_manager()
  );

create policy "swaps_insert" on public.swap_requests
  for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending');

create policy "swaps_update_manager" on public.swap_requests
  for update to authenticated using (public.is_manager());

-- TIME_OFF_REQUESTS: radnik vidi i kreira svoje; odlučuje menadžer.
create policy "timeoff_select" on public.time_off_requests
  for select to authenticated
  using (user_id = auth.uid() or public.is_manager());

create policy "timeoff_insert" on public.time_off_requests
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

create policy "timeoff_update_manager" on public.time_off_requests
  for update to authenticated using (public.is_manager());

-- WORK_HOURS_LOG: radnik vidi svoje sate; upisuje/menja samo menadžer.
create policy "hours_select" on public.work_hours_log
  for select to authenticated
  using (user_id = auth.uid() or public.is_manager());

create policy "hours_insert_manager" on public.work_hours_log
  for insert to authenticated with check (public.is_manager());

create policy "hours_update_manager" on public.work_hours_log
  for update to authenticated using (public.is_manager());

create policy "hours_delete_manager" on public.work_hours_log
  for delete to authenticated using (public.is_manager());

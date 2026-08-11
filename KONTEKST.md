# KONTEKST PROJEKTA — Aplikacija za smene spasilaca (Tašmajdan)

> Ovaj fajl služi da se u novom chatu nastavi rad bez gubljenja konteksta.
> Pročitaj ga ceo pre nastavka.

---

## 1. Šta je projekat
Web aplikacija (desktop + mobilni browser) za upravljanje smenama i radnim
satima spasilaca na bazenu Tašmajdan. Jedan **menadžer** kreira smene i
odobrava zahteve; **spasioci (radnici)** se prijavljuju na slobodne smene.
Hibridno korišćenje (kasnije PWA/offline). Tim ~10–50 ljudi.

## 2. Tehnologije
- **Next.js 16** (App Router) + **TypeScript** + **Tailwind CSS v4**
- **Supabase** (PostgreSQL + Auth + RLS) — projekat ref `ituodqfwgzdatwnuunrl`
- Server Components + Server Actions (nema zaseban API sloj osim CSV rute)
- Lokacija: `/Users/uroscvetkovski/Documents/Projekti_prog/shift-manager`
- Pokretanje: `npm run dev` (node se učita preko `~/.zshrc`)
- Provera: `npm run build` (radi se posle svake veće izmene)

## 3. Pravila rada (VAŽNO — poštovati)
- **Git:** lokalni commit posle svake smislene celine. Commit poruke **na
  engleskom**, **bez `Co-Authored-By` trailer-a**.
- Raditi **u manjim celinama** i **detaljno objašnjavati** šta se radi
  (korisnik uči uz projekat).
- **Nula bezbednosnih rizika** je prioritet (RLS, validacija na serveru,
  `service_role` nikad na frontendu).
- Korisnik radi u VS Code; GitHub tek kasnije (za sad samo lokalni git).

## 4. Bezbednosni model
- `.env.local` (van gita): `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- `service_role` ključ se koristi SAMO u `src/lib/supabase/admin.ts`
  (ima `import "server-only"`) i to tek nakon provere da je pozivalac
  menadžer/vlasnik. Koristi se za: kreiranje naloga, upis notifikacija,
  reaktivaciju/otkazivanje prijava (gde RLS blokira radnika).
- RLS na svim tabelama: radnik vidi/menja samo svoje, menadžer sve.

## 5. Nalozi za test
- Menadžer: `roshu9000@gmail.com`
- Radnici (test): npr. `pera@gmail.com` (Pera Peric), „mile zivkovic“ i dr.

## 6. Pravila smena (radno vreme — „izvor istine“: `src/lib/shift-templates.ts`)
- **Zatvoreni bazen:**
  - Prva: pon/sre/pet **06:00–10:00**, uto/čet **06:00–09:00**, vikendom NEMA prve
  - Druga: radnim danima **13:00–18:00**, vikendom **13:00–17:00**
- **Otvoreni bazen (svaki dan):** Jutarnja **06:00–09:00**, Dnevna
  **10:00–19:00**, Noćna **20:30–23:00**
- Najviše **jedna aktivna smena** po (bazen + tip + datum).

## 7. Baza — tabele (def u `supabase/schema.sql`)
- `profiles` (id→auth.users, email, full_name, role manager|worker,
  **experience** int, is_active, created_at) + trigger auto-kreira profil.
- `shifts` (pool, shift_type, date, start_time, end_time, max_workers, notes,
  status active|cancelled, **cancel_reason**, **lead_user_id**, created_by)
- `shift_assignments` (shift_id, user_id, status pending|approved|rejected|
  cancelled, **worked** bool null, decided_by/at) — unique(shift_id,user_id)
- `swap_requests` (assignment_id, requester_id, target_user_id, message,
  status pending|approved|rejected, **target_status** pending|accepted|declined,
  decided_by/at)
- `time_off_requests` (user_id, date_from, date_to, reason, status)
- `work_hours_log` (postoji u šemi; trenutno se sati računaju iz smena, ova
  tabela se ne koristi aktivno)
- `notifications` (user_id, type, title, body, link, is_read, created_at)

### SQL migracije u `supabase/` (pokrenuti u Supabase SQL Editoru)
Sve ispod je VEĆ POKRENUTO na postojećoj bazi. Ako se pravi nova baza,
pokrenuti redom: `schema.sql`, pa `notifications.sql`, `swap-approval.sql`,
`cancel-reason.sql`. (schema.sql već uključuje experience, lead_user_id,
worked, cancel_reason, one_active_shift_per_slot indeks.)

## 8. Šta je implementirano (gotovo)
**Menadžer:**
- Početna = nedeljni kalendar (matrica tip×dan, prekidač bazena, navigacija
  po nedeljama, „Danas radi“ kolone po tipu). Klik na termin = modal sa
  detaljima; „+“ u praznom polju = modal nova smena (vremena se auto-popune).
- Modal smene: prijavljeni po statusu, **prisustvo** ✓ Odradio / ✗ Nije došao,
  **„Svi su bili prisutni“**, **glavni spasilac ⭐** (auto po iskustvu ili
  ručno), **otkaži smenu uz razlog** (greška / loši vremenski uslovi / drugo).
- Istorija (`/shifts`): sve smene, status Predstojeća/U toku/Odrađena/Otkazana
  (+ razlog), filteri bazen/status, Otkaži (uz razlog), Obriši (uz potvrdu).
- Radnici: pretraga (ime/email), filteri status/uloga, sortiranje; kreiranje
  naloga (service_role); **klik na radnika = modal** sa podacima + podešavanje
  iskustva + aktivacija/deaktivacija.
- Odobrenja: prijave na smene, zamene, slobodni dani (Odobri/Odbij).
- Izveštaji: tabela po radniku + **CSV u matričnom formatu** (redovi=spasioci,
  kolone=dani u mesecu, Ukupno) + štampa/PDF (print, crno-belo).

**Radnik:**
- Raspored (`/my-schedule`) = isti kalendar; klik na smenu = modal
  (Prijavi me / Otkaži prijavu / Zatraži zamenu / Otkaži smenu uz razlog).
  Ispod kalendara lista „Moje smene ove sedmice“.
- Slobodne smene (lista), Moji sati (auto obračun), Zahtevi (slobodni dani +
  dolazne zamene sa Prihvati/Odbij).

**Pravila/logika:**
- Smena je „odrađena“ ako joj istekne satnica ILI je **bar jedan** odobreni
  označen kao prisutan. Sati: worked=true uvek se računa; null samo ako je
  satnica istekla; „nije došao“ se ne računa.
- **Zamena traži DVA odobrenja** (kolega prihvati + menadžer odobri);
  ko god odluči drugi, taj pokreće prebacivanje; ne može na kolegu koji već
  radi tu smenu. Otkazivanje uz obavezan razlog.
- **Odobren slobodan dan** blokira prijavu na smene u tom periodu (server +
  kalendar prikaz + skrivanje u „Slobodnim smenama“).

**Obaveštenja (zvono):** prijava→menadžer, zamena→menadžer+kolega,
slobodan dan→menadžer, odluke→radnik, **otkazivanje smene→svi prijavljeni**
(sa razlogom). „Označi sve“ i „Obriši sve“.

**Ostalo:** profil (`/profile`) sa promenom lozinke; avatar meni + zvono u
navigaciji; Tašmajdan logo (`public/logo.png`) + plavi badge (`public/icon.svg`);
svetla tema.

**PWA — Faza 5 (app-shell offline, GOTOVO):** instalabilan PWA + offline
podrška za „ljusku“ aplikacije, BEZ keširanja korisničkih podataka.
- Ikone: `public/icon-{192,512}.png`, `public/icon-maskable.png`,
  `src/app/apple-icon.png` (generisane iz `icon.svg` skriptom
  `scripts/gen-icons.mjs` preko `sharp`); manifest (`src/app/manifest.ts`)
  nudi SVG + PNG + maskable.
- Service worker `public/sw.js` (verzionisan keš `smene-v1`): network-first za
  navigaciju sa offline fallback-om (`public/offline.html`), cache-first za
  `/_next/static/*`. NIKAD ne dira drugi origin (Supabase), POST/Server Actions,
  niti keširaju autentifikovane HTML stranice. Registruje se samo u produkciji
  (`src/components/ServiceWorkerRegister.tsx`, montiran u root layout-u).
- `src/components/OfflineIndicator.tsx`: banner „Nema internet veze“ kad padne mreža.
- VAŽNO: middleware matcher (`src/middleware.ts`) izuzima `sw.js`,
  `offline.html`, `manifest.webmanifest` od auth redirecta (inače SW ne radi).
- Test: `npm run build` pa `PORT=3210 npm run start` (SW radi samo u produkciji),
  pa u DevTools → Application/Network → Offline.

## 9. Ključni fajlovi (orijentir)
- Logika smena: `src/lib/shift-templates.ts`, `src/lib/shift-status.ts`,
  `src/lib/dates.ts`, `src/lib/hours.ts`, `src/lib/calendar-ui.ts`
- Server akcije: `src/lib/{shifts,worker,workers,approvals,attendance,lead,
  notifications,profile,auth}/...`
- Supabase klijenti: `src/lib/supabase/{client,server,admin}.ts`
- Menadžer stranice: `src/app/(manager)/...`; Radnik: `src/app/(worker)/...`
- Navigacija: `src/components/{ManagerNav,WorkerNav,ProfileMenu,NotificationsBell}.tsx`

## 10. Moguće sledeće (ideje, nije obavezno)
- Realtime osvežavanje zvona (Supabase Realtime) umesto pri navigaciji.
- PWA: offline **čitanje** podataka (Opcija 2) — keširati pročitane podatke da
  se vide offline; traži pažljiv per-user keš + brisanje na logout + „stale“
  oznake (auth/RLS osetljivo). App-shell offline je već gotov (vidi sekciju 8).
- Podsetnik pre smene; deploy na Vercel.
- Eventualno ukloniti staru stranicu „Slobodne smene“ (kalendar je pokriva).

## 11. Kako nastaviti u novom chatu
Reci asistentu: „Nastavljamo rad na shift-manager projektu, pročitaj
`KONTEKST.md` u korenu projekta.“ Poštuj pravila iz sekcije 3.

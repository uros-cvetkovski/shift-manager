-- ============================================================
-- Dvostruko odobravanje zamene — pokrenuti JEDNOM u SQL Editoru.
-- status        = odluka menadžera (pending/approved/rejected)
-- target_status = odluka kolege koji preuzima (pending/accepted/declined)
-- Zamena se izvršava tek kad je status='approved' I target_status='accepted'.
-- ============================================================

alter table public.swap_requests
  add column target_status text not null default 'pending'
  check (target_status in ('pending', 'accepted', 'declined'));

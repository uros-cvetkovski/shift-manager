// Izbor glavnog spasioca za smenu.
// Ručno postavljen (lead_user_id) ima prednost ako je taj radnik i dalje
// odobren; inače automatski — odobreni spasilac sa najviše iskustva.

type LeadAssignment = {
  user_id: string;
  status: string;
  user: { experience?: number | null } | null;
};

export function effectiveLeadUserId(
  assignments: LeadAssignment[],
  manualLeadUserId: string | null | undefined
): string | null {
  const approved = assignments.filter(
    (a) => a.status === "approved" && a.user
  );
  if (approved.length === 0) return null;

  // Ručni izbor važi samo ako je taj radnik među odobrenima.
  if (manualLeadUserId && approved.some((a) => a.user_id === manualLeadUserId)) {
    return manualLeadUserId;
  }

  // Automatski: najviše iskustva (prvi po redosledu pri izjednačenju).
  let best = approved[0];
  for (const a of approved) {
    if ((a.user?.experience ?? 0) > (best.user?.experience ?? 0)) {
      best = a;
    }
  }
  return best.user_id;
}

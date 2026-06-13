import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { changePassword } from "@/lib/profile/actions";

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const ERRORS: Record<string, string> = {
  weak: "Nova lozinka mora imati najmanje 8 znakova.",
  mismatch: "Nova lozinka i potvrda se ne poklapaju.",
  same: "Nova lozinka mora biti različita od trenutne.",
  current: "Trenutna lozinka nije tačna.",
  save: "Promena nije uspela. Pokušajte ponovo.",
};

function formatDateSr(dateStr: string): string {
  const d = new Date(dateStr);
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}.`;
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ changed?: string; error?: string }>;
}) {
  const { changed, error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, role, experience, created_at")
    .eq("id", user.id)
    .single();

  if (!profile) redirect("/");

  const isManager = profile.role === "manager";

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900">Moj profil</h1>

      {/* Osnovni podaci */}
      <section className="mt-4 rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
          Podaci
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-zinc-500">Ime i prezime</dt>
            <dd className="font-medium text-zinc-900">{profile.full_name}</dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Email</dt>
            <dd className="font-medium text-zinc-900">{profile.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Uloga</dt>
            <dd className="font-medium text-zinc-900">
              {isManager ? "Menadžer" : "Spasilac"}
            </dd>
          </div>
          {!isManager && (
            <div>
              <dt className="text-sm text-zinc-500">Iskustvo</dt>
              <dd className="font-medium text-zinc-900">
                {profile.experience}{" "}
                {profile.experience === 1 ? "godina" : "godina"}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-zinc-500">Nalog aktivan od</dt>
            <dd className="font-medium text-zinc-900">
              {formatDateSr(profile.created_at)}
            </dd>
          </div>
        </dl>
        {!isManager && (
          <p className="mt-3 text-xs text-zinc-400">
            Ime, email i iskustvo menja menadžer na stranici Radnici.
          </p>
        )}
      </section>

      {/* Promena lozinke */}
      <section className="mt-4 rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
          Promena lozinke
        </h2>

        {changed && (
          <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Lozinka je promenjena. ✅
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {ERRORS[error] ?? ERRORS.save}
          </p>
        )}

        <form action={changePassword} className="mt-3 flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">
              Trenutna lozinka
            </span>
            <input
              type="password"
              name="current_password"
              required
              autoComplete="current-password"
              className={inputCls}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-zinc-700">
                Nova lozinka
              </span>
              <input
                type="password"
                name="new_password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-zinc-700">
                Potvrda nove lozinke
              </span>
              <input
                type="password"
                name="confirm_password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className={inputCls}
              />
            </label>
          </div>
          <div>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
            >
              Promeni lozinku
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

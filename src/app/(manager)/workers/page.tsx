import { createClient } from "@/lib/supabase/server";
import { createWorker, toggleWorkerActive } from "@/lib/workers/actions";

const inputCls =
  "rounded-lg border border-slate-700 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20";

const ERRORS: Record<string, string> = {
  invalid: "Podaci nisu ispravni — ime min. 2 znaka, lozinka min. 8 znakova.",
  exists: "Nalog sa tim emailom već postoji.",
  self: "Ne možete deaktivirati sopstveni nalog.",
  save: "Čuvanje nije uspelo. Pokušajte ponovo.",
};

export default async function WorkersPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string }>;
}) {
  const { created, error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active, created_at")
    .order("created_at");

  const workers = profiles ?? [];

  return (
    <div>
      <h1 className="text-xl font-semibold text-slate-100">Radnici</h1>

      {created && (
        <p className="mt-4 rounded-lg bg-green-500/10 px-3 py-2 text-sm text-green-300">
          Nalog je kreiran. ✅ Prosledite radniku email i lozinku.
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {ERRORS[error] ?? ERRORS.save}
        </p>
      )}

      <details className="mt-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <summary className="cursor-pointer font-medium text-cyan-400">
          ➕ Novi radnik
        </summary>
        <form action={createWorker} className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-slate-300">
              Ime i prezime
            </span>
            <input
              type="text"
              name="full_name"
              required
              minLength={2}
              maxLength={100}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-slate-300">Email</span>
            <input type="email" name="email" required className={inputCls} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-slate-300">
              Početna lozinka
            </span>
            <input
              type="text"
              name="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="off"
              className={inputCls}
            />
          </label>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="rounded-lg bg-red-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-red-700"
            >
              Kreiraj nalog
            </button>
            <p className="mt-2 text-xs text-slate-500">
              Lozinku prosledite radniku lično — preporučite mu da je promeni.
            </p>
          </div>
        </form>
      </details>

      <div className="mt-6 flex flex-col gap-3">
        {workers.map((w) => (
          <div
            key={w.id}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 ${
              !w.is_active ? "opacity-60" : ""
            }`}
          >
            <div>
              <p className="font-medium text-slate-100">
                {w.full_name}
                {w.role === "manager" && (
                  <span className="ml-2 rounded-full bg-cyan-500/15 px-2 py-0.5 text-xs font-medium text-cyan-400">
                    menadžer
                  </span>
                )}
                {!w.is_active && (
                  <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-400">
                    deaktiviran
                  </span>
                )}
              </p>
              <p className="text-sm text-slate-400">{w.email}</p>
            </div>

            {w.id !== user?.id && (
              <form action={toggleWorkerActive}>
                <input type="hidden" name="id" value={w.id} />
                <input
                  type="hidden"
                  name="activate"
                  value={String(!w.is_active)}
                />
                <button
                  type="submit"
                  className={`rounded-lg border px-3 py-1.5 text-sm ${
                    w.is_active
                      ? "border-red-500/30 text-red-400 hover:bg-red-500/100/10"
                      : "border-green-500/30 text-green-300 hover:bg-green-500/100/10"
                  }`}
                >
                  {w.is_active ? "Deaktiviraj" : "Aktiviraj"}
                </button>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

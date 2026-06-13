import { createClient } from "@/lib/supabase/server";
import {
  createWorker,
  toggleWorkerActive,
  setExperience,
} from "@/lib/workers/actions";

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const ERRORS: Record<string, string> = {
  invalid: "Podaci nisu ispravni — ime min. 2 znaka, lozinka min. 8 znakova, iskustvo 0–80.",
  exists: "Nalog sa tim emailom već postoji.",
  self: "Ne možete deaktivirati sopstveni nalog.",
  save: "Čuvanje nije uspelo. Pokušajte ponovo.",
};

export default async function WorkersPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; saved?: string; error?: string }>;
}) {
  const { created, saved, error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, experience, is_active, created_at")
    .order("created_at");

  const workers = profiles ?? [];

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900">Radnici</h1>

      {created && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Nalog je kreiran. ✅ Prosledite radniku email i lozinku.
        </p>
      )}
      {saved && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Sačuvano. ✅
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {ERRORS[error] ?? ERRORS.save}
        </p>
      )}

      <details className="mt-4 rounded-2xl border border-zinc-200 bg-white p-5">
        <summary className="cursor-pointer font-medium text-blue-700">
          ➕ Novi radnik
        </summary>
        <form action={createWorker} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">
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
            <span className="text-sm font-medium text-zinc-700">Email</span>
            <input type="email" name="email" required className={inputCls} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">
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
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">
              Iskustvo (godine)
            </span>
            <input
              type="number"
              name="experience"
              min={0}
              max={80}
              defaultValue={0}
              className={inputCls}
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-blue-700"
            >
              Kreiraj nalog
            </button>
            <p className="mt-2 text-xs text-zinc-400">
              Iskustvo se koristi za automatski izbor glavnog spasioca u smeni.
              Lozinku prosledite radniku lično.
            </p>
          </div>
        </form>
      </details>

      <div className="mt-6 flex flex-col gap-3">
        {workers.map((w) => (
          <div
            key={w.id}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 ${
              !w.is_active ? "opacity-60" : ""
            }`}
          >
            <div>
              <p className="font-medium text-zinc-900">
                {w.full_name}
                {w.role === "manager" && (
                  <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                    menadžer
                  </span>
                )}
                {!w.is_active && (
                  <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-500">
                    deaktiviran
                  </span>
                )}
              </p>
              <p className="text-sm text-zinc-500">{w.email}</p>
            </div>

            <div className="flex items-center gap-3">
              {w.role === "worker" && (
                <form
                  action={setExperience}
                  className="flex items-center gap-1.5"
                >
                  <input type="hidden" name="id" value={w.id} />
                  <label className="text-sm text-zinc-500">Iskustvo</label>
                  <input
                    type="number"
                    name="experience"
                    min={0}
                    max={80}
                    defaultValue={w.experience}
                    className="w-16 rounded-lg border border-zinc-300 px-2 py-1 text-sm text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                  <span className="text-sm text-zinc-400">god.</span>
                  <button
                    type="submit"
                    className="rounded-lg border border-zinc-300 px-2.5 py-1 text-sm text-zinc-700 hover:bg-zinc-100"
                  >
                    Sačuvaj
                  </button>
                </form>
              )}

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
                        ? "border-red-200 text-red-600 hover:bg-red-50"
                        : "border-green-200 text-green-700 hover:bg-green-50"
                    }`}
                  >
                    {w.is_active ? "Deaktiviraj" : "Aktiviraj"}
                  </button>
                </form>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

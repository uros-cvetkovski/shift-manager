import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  createWorker,
  toggleWorkerActive,
  setExperience,
} from "@/lib/workers/actions";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  searchParams: Promise<{
    created?: string;
    saved?: string;
    error?: string;
    q?: string;
    status?: string;
    role?: string;
    sort?: string;
    worker?: string;
  }>;
}) {
  const sp = await searchParams;
  const { created, saved, error } = sp;

  // Filteri (primenjuju se u JS-u nad učitanim profilima).
  const q = (sp.q ?? "").trim();
  const qLower = q.toLowerCase();
  const statusFilter =
    sp.status === "active" || sp.status === "inactive" ? sp.status : "";
  const roleFilter =
    sp.role === "manager" || sp.role === "worker" ? sp.role : "";
  const sort = ["name", "experience", "newest"].includes(sp.sort ?? "")
    ? (sp.sort as "name" | "experience" | "newest")
    : "name";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, experience, is_active, created_at")
    .order("created_at");

  const all = profiles ?? [];

  const filtered = all.filter((w) => {
    if (qLower && !`${w.full_name} ${w.email}`.toLowerCase().includes(qLower)) {
      return false;
    }
    if (statusFilter === "active" && !w.is_active) return false;
    if (statusFilter === "inactive" && w.is_active) return false;
    if (roleFilter && w.role !== roleFilter) return false;
    return true;
  });

  const workers = [...filtered].sort((a, b) => {
    if (sort === "experience") return b.experience - a.experience;
    if (sort === "newest") return b.created_at.localeCompare(a.created_at);
    return a.full_name.localeCompare(b.full_name, "sr");
  });

  const activeFilters = !!q || !!statusFilter || !!roleFilter;

  // Querystring trenutnih filtera — da se sačuvaju pri otvaranju modala.
  const fp = new URLSearchParams();
  if (q) fp.set("q", q);
  if (statusFilter) fp.set("status", statusFilter);
  if (roleFilter) fp.set("role", roleFilter);
  if (sort !== "name") fp.set("sort", sort);
  const filterQS = fp.toString();
  const listHref = `/workers${filterQS ? `?${filterQS}` : ""}`;
  const rowHref = (id: string) =>
    `/workers?${filterQS ? `${filterQS}&` : ""}worker=${id}`;

  // Izabrani radnik za modal.
  const selected =
    sp.worker && UUID_RE.test(sp.worker)
      ? (all.find((w) => w.id === sp.worker) ?? null)
      : null;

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

      {/* Pretraga i filteri */}
      <form
        method="get"
        className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-200 bg-white p-4"
      >
        <label className="flex flex-1 flex-col gap-1" style={{ minWidth: 200 }}>
          <span className="text-sm font-medium text-zinc-700">Pretraga</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Ime, prezime ili email…"
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Status</span>
          <select name="status" defaultValue={statusFilter} className={inputCls}>
            <option value="">Svi</option>
            <option value="active">Aktivni</option>
            <option value="inactive">Deaktivirani</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Uloga</span>
          <select name="role" defaultValue={roleFilter} className={inputCls}>
            <option value="">Sve</option>
            <option value="worker">Spasioci</option>
            <option value="manager">Menadžeri</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Sortiraj</span>
          <select name="sort" defaultValue={sort} className={inputCls}>
            <option value="name">Po imenu (A–Š)</option>
            <option value="experience">Po iskustvu (najviše)</option>
            <option value="newest">Najnoviji prvi</option>
          </select>
        </label>
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Primeni
        </button>
        {activeFilters && (
          <Link
            href="/workers"
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-100"
          >
            Poništi
          </Link>
        )}
      </form>

      <p className="mt-3 text-sm text-zinc-500">
        Prikazano {workers.length} od {all.length}
        {activeFilters && " (filtrirano)"}.
      </p>

      {workers.length === 0 ? (
        <p className="mt-6 text-zinc-500">
          Nema radnika za zadate kriterijume.
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          {workers.map((w) => (
            <Link
              key={w.id}
              href={rowHref(w.id)}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 transition-shadow hover:shadow-md ${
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
              {w.role === "worker" && (
                <span className="text-sm text-zinc-400">
                  {w.experience} god. iskustva
                </span>
              )}
            </Link>
          ))}
        </div>
      )}

      {/* Modal: osnovni podaci radnika */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Link
            href={listHref}
            aria-label="Zatvori"
            className="absolute inset-0 bg-black/40"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-900">
                {selected.full_name}
              </h2>
              <Link
                href={listHref}
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                ✕
              </Link>
            </div>

            <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-zinc-500">Email</dt>
                <dd className="font-medium text-zinc-900">{selected.email}</dd>
              </div>
              <div>
                <dt className="text-sm text-zinc-500">Uloga</dt>
                <dd className="font-medium text-zinc-900">
                  {selected.role === "manager" ? "Menadžer" : "Spasilac"}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-zinc-500">Status</dt>
                <dd className="font-medium text-zinc-900">
                  {selected.is_active ? "Aktivan" : "Deaktiviran"}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-zinc-500">Nalog od</dt>
                <dd className="font-medium text-zinc-900">
                  {new Date(selected.created_at).toLocaleDateString("sr-RS")}
                </dd>
              </div>
            </dl>

            {selected.role === "worker" && (
              <form
                action={setExperience}
                className="mt-4 flex items-end gap-2 border-t border-zinc-100 pt-4"
              >
                <input type="hidden" name="id" value={selected.id} />
                <input type="hidden" name="back" value={rowHref(selected.id)} />
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium text-zinc-700">
                    Iskustvo (godine)
                  </span>
                  <input
                    type="number"
                    name="experience"
                    min={0}
                    max={80}
                    defaultValue={selected.experience}
                    className="w-28 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Sačuvaj
                </button>
              </form>
            )}

            {selected.id !== user?.id && (
              <form
                action={toggleWorkerActive}
                className="mt-4 border-t border-zinc-100 pt-4"
              >
                <input type="hidden" name="id" value={selected.id} />
                <input
                  type="hidden"
                  name="activate"
                  value={String(!selected.is_active)}
                />
                <input type="hidden" name="back" value={rowHref(selected.id)} />
                <button
                  type="submit"
                  className={`rounded-lg border px-4 py-2 text-sm font-medium ${
                    selected.is_active
                      ? "border-red-200 text-red-600 hover:bg-red-50"
                      : "border-green-200 text-green-700 hover:bg-green-50"
                  }`}
                >
                  {selected.is_active ? "Deaktiviraj nalog" : "Aktiviraj nalog"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { login } from "@/lib/auth/actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="flex flex-1 items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-slate-900 p-8 shadow-sm border border-slate-800">
        <h1 className="text-2xl font-semibold text-slate-100">🛟 Smene</h1>
        <p className="mt-1 text-sm text-slate-400">
          Raspored smena spasilaca — prijavite se svojim nalogom.
        </p>

        <form action={login} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-slate-300">Email</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              className="rounded-lg border border-slate-700 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-slate-300">Lozinka</span>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              className="rounded-lg border border-slate-700 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
            />
          </label>

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error === "missing"
                ? "Unesite email i lozinku."
                : "Pogrešan email ili lozinka."}
            </p>
          )}

          <button
            type="submit"
            className="mt-2 rounded-lg bg-red-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-red-700"
          >
            Prijavi se
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500">
          Nemate nalog? Obratite se menadžeru.
        </p>
      </div>
    </div>
  );
}

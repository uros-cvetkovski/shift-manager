import { login } from "@/lib/auth/actions";
import { LifebuoyIcon } from "@/components/icons";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm border border-zinc-200">
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-zinc-900">
          <LifebuoyIcon className="h-7 w-7 text-blue-600" />
          Smene
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Raspored smena spasilaca — prijavite se svojim nalogom.
        </p>

        <form action={login} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">Email</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">Lozinka</span>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error === "missing"
                ? "Unesite email i lozinku."
                : "Pogrešan email ili lozinka."}
            </p>
          )}

          <button
            type="submit"
            className="mt-2 rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-blue-700"
          >
            Prijavi se
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-zinc-400">
          Nemate nalog? Obratite se menadžeru.
        </p>
      </div>
    </div>
  );
}

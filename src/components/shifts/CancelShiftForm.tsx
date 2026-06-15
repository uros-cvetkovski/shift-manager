"use client";

import { useState } from "react";
import { cancelShift } from "@/lib/shifts/actions";

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

export default function CancelShiftForm({
  shiftId,
  back,
}: {
  shiftId: string;
  back?: string;
}) {
  const [type, setType] = useState("greska");

  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium text-red-600">
        Otkaži smenu
      </summary>
      <form action={cancelShift} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="id" value={shiftId} />
        {back && <input type="hidden" name="back" value={back} />}

        <select
          name="reason_type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          className={inputCls}
        >
          <option value="greska">Greška pri pravljenju</option>
          <option value="vreme">Loši vremenski uslovi</option>
          <option value="drugo">Drugo (upišite razlog)</option>
        </select>

        {type === "drugo" && (
          <textarea
            name="reason_other"
            required
            minLength={3}
            maxLength={300}
            rows={2}
            placeholder="Razlog otkazivanja…"
            className={inputCls}
          />
        )}

        <p className="text-xs text-zinc-500">
          Smena se sklanja iz kalendara (ostaje u istoriji), a svi prijavljeni
          dobijaju obaveštenje sa razlogom.
        </p>
        <button
          type="submit"
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
        >
          Potvrdi otkazivanje
        </button>
      </form>
    </details>
  );
}

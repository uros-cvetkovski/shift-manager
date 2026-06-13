"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { createShift } from "@/lib/shifts/actions";
import {
  POOL_LABELS,
  TYPE_LABELS,
  TYPES_BY_POOL,
  templateFor,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { toISODate } from "@/lib/dates";

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function SubmitButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "Čuvam…" : "Sačuvaj smenu"}
    </button>
  );
}

export default function NewShiftForm({
  initialPool,
  initialType,
  initialDate,
}: {
  initialPool?: Pool;
  initialType?: ShiftType;
  initialDate?: string;
}) {
  const startPool = initialPool ?? "zatvoreni";
  const startType =
    initialType && TYPES_BY_POOL[startPool].includes(initialType)
      ? initialType
      : TYPES_BY_POOL[startPool][0];
  const startDate = initialDate ?? toISODate(new Date());
  const startTpl = templateFor(startPool, startType, startDate);

  const [pool, setPool] = useState<Pool>(startPool);
  const [shiftType, setShiftType] = useState<ShiftType>(startType);
  const [date, setDate] = useState(startDate);
  const [start, setStart] = useState(startTpl?.start ?? "06:00");
  const [end, setEnd] = useState(startTpl?.end ?? "10:00");

  function syncTemplate(p: Pool, t: ShiftType, d: string) {
    const tpl = templateFor(p, t, d);
    if (tpl) {
      setStart(tpl.start);
      setEnd(tpl.end);
    }
  }

  function onPoolChange(value: Pool) {
    const firstType = TYPES_BY_POOL[value][0];
    setPool(value);
    setShiftType(firstType);
    syncTemplate(value, firstType, date);
  }

  function onTypeChange(value: ShiftType) {
    setShiftType(value);
    syncTemplate(pool, value, date);
  }

  function onDateChange(value: string) {
    setDate(value);
    if (value) syncTemplate(pool, shiftType, value);
  }

  const noTemplate = !templateFor(pool, shiftType, date);

  return (
    <form action={createShift} className="grid gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">Bazen</span>
        <select
          name="pool"
          value={pool}
          onChange={(e) => onPoolChange(e.target.value as Pool)}
          className={inputCls}
        >
          {(Object.keys(POOL_LABELS) as Pool[]).map((p) => (
            <option key={p} value={p}>
              {POOL_LABELS[p]}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">Tip smene</span>
        <select
          name="shift_type"
          value={shiftType}
          onChange={(e) => onTypeChange(e.target.value as ShiftType)}
          className={inputCls}
        >
          {TYPES_BY_POOL[pool].map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">Datum</span>
        <input
          type="date"
          name="date"
          required
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className={inputCls}
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Od</span>
          <input
            type="time"
            name="start_time"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Do</span>
          <input
            type="time"
            name="end_time"
            required
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className={inputCls}
          />
        </label>
      </div>

      {noTemplate && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">
          Ova smena ne postoji po rasporedu za izabrani dan (npr. zatvoreni
          bazen vikendom nema prvu smenu). Izaberite drugi tip ili datum.
        </p>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">
          Broj spasilaca
        </span>
        <input
          type="number"
          name="max_workers"
          min={1}
          max={20}
          defaultValue={1}
          required
          className={inputCls}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">
          Napomena (opciono)
        </span>
        <input
          type="text"
          name="notes"
          maxLength={500}
          placeholder="npr. pojačana kontrola, takmičenje…"
          className={inputCls}
        />
      </label>

      <div className="sm:col-span-2">
        <SubmitButton disabled={noTemplate} />
      </div>
    </form>
  );
}

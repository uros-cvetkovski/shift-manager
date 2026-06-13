"use client";

import { deleteShift } from "@/lib/shifts/actions";

export default function DeleteShiftButton({ id }: { id: string }) {
  return (
    <form
      action={deleteShift}
      onSubmit={(e) => {
        if (
          !confirm(
            "Trajno obrisati ovu smenu? Brišu se i sve prijave i evidencija prisustva za nju. Ova akcija se ne može poništiti."
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        title="Trajno obriši smenu"
        className="rounded-lg border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
      >
        Obriši
      </button>
    </form>
  );
}

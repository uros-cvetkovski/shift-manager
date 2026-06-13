"use client";

import { PrinterIcon } from "@/components/icons";

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex items-center gap-2 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 print:hidden"
    >
      <PrinterIcon className="h-4 w-4" />
      Štampaj / PDF
    </button>
  );
}

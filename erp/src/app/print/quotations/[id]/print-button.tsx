"use client";
export function PrintButton({ label }: { label: string }) {
  return <button onClick={() => window.print()} className="rounded-md bg-[#1b3a4b] px-4 py-2 text-sm font-semibold text-white">{label}</button>;
}

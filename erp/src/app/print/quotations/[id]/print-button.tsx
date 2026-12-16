"use client";
export function PrintButton({ label }: { label: string }) {
  return <button onClick={() => window.print()} className="rounded-full bg-[#1f3d72] px-4 py-2 text-sm font-semibold text-white">{label}</button>;
}

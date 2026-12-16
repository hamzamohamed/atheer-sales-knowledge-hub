import { PERMISSIONS, PERMISSION_GROUPS, ALL_PERMISSIONS } from "@/lib/auth/permissions";
import type { Locale } from "@/lib/i18n";

export function PermissionCheckboxes({ locale, selected, disabled }: { locale: Locale; selected: string[]; disabled?: boolean }) {
  const set = new Set(selected);
  return (
    <div className="grid max-h-[50vh] gap-x-6 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
      {Object.entries(PERMISSION_GROUPS).map(([g, gl]) => (
        <fieldset key={g} className="mb-2">
          <legend className="mb-1 text-xs font-bold text-muted-foreground">{gl[locale]}</legend>
          {ALL_PERMISSIONS.filter((p) => PERMISSIONS[p].group === g).map((p) => (
            <label key={p} className="flex items-center gap-2 py-0.5 text-sm">
              <input type="checkbox" name="permissions" value={p} defaultChecked={set.has(p)} disabled={disabled} className="size-4 accent-[var(--accent)]" />
              {PERMISSIONS[p][locale]}
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

import { Checkbox } from "@/components/ui/checkbox";
import type { PermissionDescriptor } from "@/schemas/workflows";

/**
 * Grouped permission checkboxes. A permission the actor does not hold themselves is shown but
 * disabled (UI hint only: the backend rejects privilege escalation with 403 regardless).
 */
export function PermissionMatrix({
  catalog,
  selected,
  actorPermissions,
  disabled,
  onChange,
  idPrefix,
}: {
  catalog: readonly PermissionDescriptor[];
  selected: readonly string[];
  actorPermissions: readonly string[];
  disabled: boolean;
  onChange: (next: string[]) => void;
  idPrefix: string;
}) {
  const groups = new Map<string, PermissionDescriptor[]>();
  for (const entry of catalog) groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry]);

  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([group, entries]) => (
        <fieldset key={group} className="space-y-2">
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {group}
          </legend>
          {entries.map((entry) => {
            const id = `${idPrefix}-${entry.key}`;
            const held = actorPermissions.includes(entry.key);
            return (
              <div key={entry.key} className="flex items-start gap-3">
                <Checkbox
                  id={id}
                  checked={selected.includes(entry.key)}
                  disabled={disabled || !held}
                  onCheckedChange={(checked) =>
                    onChange(
                      checked === true
                        ? [...new Set([...selected, entry.key])]
                        : selected.filter((key) => key !== entry.key),
                    )
                  }
                />
                <label htmlFor={id} className="grid gap-0.5 text-sm leading-5">
                  <span>{entry.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {entry.description}
                    {!held ? " (izin ini tidak Anda miliki)" : ""}
                  </span>
                </label>
              </div>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

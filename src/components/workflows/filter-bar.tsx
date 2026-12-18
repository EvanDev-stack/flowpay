import { Filter, RotateCcw, Search } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";

export type FilterOption = { value: string; label: string };

/**
 * Accessible, responsive filter bar for server-driven lists. Search is drafted locally and
 * submitted with Enter or the apply button so the query stays a single server request; the status
 * select applies immediately. All controls have labels and keyboard operable buttons.
 */
export function FilterBar({
  search,
  onSearch,
  status,
  onStatus,
  statusOptions,
  statusLabel = "Status",
  extra,
  onReset,
  searchPlaceholder = "Cari kata kunci…",
}: {
  search: string;
  onSearch: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  statusOptions: readonly FilterOption[];
  statusLabel?: string;
  extra?: React.ReactNode;
  onReset: () => void;
  searchPlaceholder?: string;
}) {
  const [draft, setDraft] = useState(search);
  useEffect(() => setDraft(search), [search]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(draft.trim());
  }

  const hasFilters = search !== "" || status !== "";

  return (
    <form
      aria-label="Filter daftar"
      onSubmit={submit}
      className="grid gap-3 border-y border-border py-4 sm:grid-cols-[1fr_minmax(180px,220px)_auto_auto] sm:items-end"
    >
      <div className="grid gap-2">
        <Label htmlFor="list-search">Pencarian</Label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-2.5 size-4 text-muted-foreground"
          />
          <Input
            id="list-search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={searchPlaceholder}
            className="pl-9"
          />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="list-status">{statusLabel}</Label>
        <NativeSelect
          id="list-status"
          value={status}
          onChange={(event) => onStatus(event.target.value)}
        >
          {statusOptions.map((option) => (
            <option key={option.value || "all"} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {extra}
      <div className="flex gap-2">
        <Button type="submit" variant="outline">
          <Filter aria-hidden="true" /> Terapkan
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!hasFilters}
          onClick={() => {
            setDraft("");
            onSearch("");
            onStatus("");
            onReset();
          }}
        >
          <RotateCcw aria-hidden="true" /> Reset
        </Button>
      </div>
    </form>
  );
}

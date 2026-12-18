import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data/data-table";
import { Pagination } from "@/components/data/pagination";
import { EmptyState, ErrorState, LoadingState, SuccessMessage } from "@/components/states/states";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getDashboardPage, type ResourceField } from "@/config/dashboard-pages";
import { PermissionNotice } from "@/features/layout/dashboard-shell";
import { getErrorMessage, isApiError } from "@/lib/api/errors";
import { useIntentKey } from "@/hooks/use-intent-key";
import { sessionSatisfies } from "@/lib/auth/permissions";
import { useDashboardResource } from "@/hooks/use-dashboard-resource";
import { buildResourcePayload, isHttpUrl, validateResourceFields } from "@/schemas/forms";
import { createRecord, type DashboardArea } from "@/services/resources";
import { updateDashboardProfile } from "@/services/auth";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { SPECIALIZED_PAGES } from "@/features/dashboard/specialized-pages";
import type { ProposedList, ProposedOverview, ProposedRecord } from "@/types/proposed";

const privateFieldName = /(secret|credential|api.?key|password|token|private.?key|hash)/i;

/**
 * Pages with dedicated workflows (secret reveal, approvals, reconciliation...) render their own
 * component; everything else uses the generic list/create page below.
 */
export function DashboardResourcePage({ area, pageKey }: { area: DashboardArea; pageKey: string }) {
  const Specialized = SPECIALIZED_PAGES[`${area}:${pageKey}`];
  return Specialized ? <Specialized /> : <GenericResourcePage area={area} pageKey={pageKey} />;
}

function GenericResourcePage({ area, pageKey }: { area: DashboardArea; pageKey: string }) {
  const definition = getDashboardPage(area, pageKey);
  const session = useDashboardSession();
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  // Visibility follows the permissions the backend put in the session. The backend still
  // authorizes every request; skipping the query for a hidden page only avoids a pointless 403.
  const allowed = definition ? sessionSatisfies(session.data, definition.permission) : false;
  const query = useDashboardResource(
    area,
    pageKey,
    definition?.mode === "overview",
    {
      page,
      ...(search ? { search } : {}),
      ...(status ? { status } : {}),
    },
    allowed && definition?.mode !== "settings",
  );

  if (!definition || session.isPending || !session.data)
    return <LoadingState label="Memuat area dashboard" />;
  if (!allowed) return <PermissionNotice />;
  if (definition.mode === "settings") return <ProfileSettingsPage />;

  const isOverview = definition.mode === "overview";
  const listData =
    query.data && "meta" in query.data ? (query.data as ProposedList<ProposedRecord>) : null;
  const overviewData =
    query.data && "metrics" in query.data ? (query.data as ProposedOverview) : null;
  const rows = isOverview ? (overviewData?.recent_transactions ?? []) : (listData?.data ?? []);
  const columns = createColumns(rows);

  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-primary/30 text-primary">
              {isOverview ? "PROPOSED OVERVIEW" : "PROPOSED API"}
            </Badge>
            <span className="font-mono text-[11px] text-muted-foreground">
              {area === "merchant" ? "MERCHANT" : "ADMIN"}
            </span>
          </div>
          <h1 className="text-2xl font-semibold sm:text-3xl">{definition.title}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{definition.description}</p>
        </div>
        {query.isFetching && query.data ? (
          <span className="text-xs text-muted-foreground">Memperbarui…</span>
        ) : null}
      </header>
      {query.isPending ? <LoadingState label={`Memuat ${definition.title}`} /> : null}
      {query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : null}
      {!query.isPending && !query.error && isOverview && overviewData ? (
        <OverviewContent data={overviewData} />
      ) : null}
      {!query.isPending && !query.error && !isOverview ? (
        <>
          {definition.createFields ? (
            <CreateRecordForm
              area={area}
              pageKey={pageKey}
              fields={definition.createFields}
              onCreated={() => void query.refetch()}
            />
          ) : null}
          <section className="space-y-4">
            <form
              className="flex flex-col gap-3 border-y border-border py-4 sm:flex-row sm:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                setPage(1);
                setSearch(searchText.trim());
              }}
            >
              <div className="grid flex-1 gap-2">
                <Label htmlFor="record-search">Cari data</Label>
                <Input
                  id="record-search"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="Ketik kata kunci"
                />
              </div>
              <div className="grid gap-2 sm:w-48">
                <Label>Status</Label>
                <Select
                  value={status || "all"}
                  onValueChange={(value) => {
                    setStatus(value === "all" ? "" : value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Filter status">
                    <SelectValue placeholder="Semua status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua status</SelectItem>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="SUCCESS">Success</SelectItem>
                    <SelectItem value="FAILED">Failed</SelectItem>
                    <SelectItem value="EXPIRED">Expired</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" variant="outline">
                Terapkan filter
              </Button>
            </form>
            {rows.length ? (
              <div className="overflow-x-auto border-y border-border">
                <DataTable rows={rows} columns={columns} />
              </div>
            ) : (
              <EmptyState
                title="Tidak ada data"
                description="Backend belum mengembalikan catatan untuk filter ini."
              />
            )}
            {listData ? (
              <Pagination
                page={listData.meta.page}
                totalPages={listData.meta.total_pages}
                onPageChange={setPage}
              />
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}

function createColumns(rows: ProposedRecord[]): DataColumn[] {
  const first = rows[0];
  if (!first) return [];
  return Object.keys(first)
    .filter((key) => !privateFieldName.test(key))
    .slice(0, 7)
    .map((key) => ({
      key,
      label: key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
      ...(key === "status" || key === "delivery_status" ? { format: "status" as const } : {}),
      ...(key.endsWith("_at") || key === "created_at" ? { format: "date" as const } : {}),
    }));
}

function OverviewContent({ data }: { data: ProposedOverview }) {
  const columns = createColumns(data.recent_transactions);
  return (
    <div className="space-y-8">
      {data.metrics.length ? (
        <section
          aria-label="Metrik utama"
          className="grid gap-0 border-y border-border sm:grid-cols-2 lg:grid-cols-4"
        >
          {data.metrics.map((metric, index) => (
            <article
              key={metric.key}
              className={`min-w-0 border-border px-5 py-5 ${index % 2 ? "sm:border-l" : ""} ${index > 1 ? "lg:border-l" : ""}`}
            >
              <p className="text-xs text-muted-foreground">{metric.label}</p>
              <p className="mt-2 break-words text-2xl font-semibold tabular-nums">
                {new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(metric.value)}
              </p>
              {metric.change_percent !== undefined ? (
                <p className="mt-2 font-mono text-xs text-muted-foreground">
                  {metric.change_percent > 0 ? "+" : ""}
                  {metric.change_percent}%
                </p>
              ) : null}
            </article>
          ))}
        </section>
      ) : (
        <EmptyState
          title="Metrik belum tersedia"
          description="Backend belum mengembalikan metrik untuk ringkasan ini."
        />
      )}
      {data.series.length ? (
        <section className="border-y border-border py-5">
          <div className="mb-5">
            <h2 className="font-semibold">Aktivitas pembayaran</h2>
            <p className="mt-1 text-xs text-muted-foreground">Rangkaian data dari backend</p>
          </div>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-popover)",
                    borderColor: "var(--color-border)",
                    color: "var(--color-popover-foreground)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="var(--color-chart-1)"
                  fill="var(--color-chart-1)"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : (
        <EmptyState
          title="Grafik belum tersedia"
          description="Backend belum mengembalikan rangkaian data untuk grafik."
        />
      )}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">Aktivitas terbaru</h2>
            <p className="mt-1 text-xs text-muted-foreground">Catatan yang dikirim backend</p>
          </div>
          <Badge variant="outline">PROPOSED</Badge>
        </div>
        {data.recent_transactions.length && columns.length ? (
          <div className="overflow-x-auto border-y border-border">
            <DataTable rows={data.recent_transactions} columns={columns} />
          </div>
        ) : (
          <EmptyState
            title="Belum ada aktivitas"
            description="Backend belum mengembalikan transaksi terbaru."
          />
        )}
      </section>
    </div>
  );
}

function CreateRecordForm({
  area,
  pageKey,
  fields,
  onCreated,
}: {
  area: DashboardArea;
  pageKey: string;
  fields: ResourceField[];
  onCreated: () => void;
}) {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState<unknown>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!fields?.length) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = validateResourceFields(fields, values);
    if (!parsed.success) {
      // Validation is a rejected intent: the corrected submit must start with a fresh key.
      intent.reset();
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0] ?? "form"), issue.message]),
        ),
      );
      return;
    }
    setErrors({});
    setRequestError(null);
    setSuccess(false);
    setBusy(true);
    try {
      await createRecord(area, pageKey, buildResourcePayload(fields, values), {
        idempotencyKey: intent.key,
      });
      intent.commit();
      setSuccess(true);
      setValues({});
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["dashboard-resource", area, pageKey] });
      onCreated();
    } catch (error) {
      // A definitive 4xx releases this intent; network/5xx retries keep the same explicit key.
      if (isApiError(error) && error.status >= 400 && error.status < 500) intent.reset();
      setRequestError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-y border-border py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">
            {pageKey === "webhooks" ? "Konfigurasi endpoint" : "Tindakan"}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Permintaan perubahan diproses backend dan tetap memerlukan otorisasi server.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => setOpen((current) => !current)}>
          {open ? "Tutup formulir" : pageKey === "webhooks" ? "Atur endpoint" : "Tambah data"}
        </Button>
      </div>
      {success ? (
        <div className="mt-4">
          <SuccessMessage>Permintaan berhasil diterima backend.</SuccessMessage>
        </div>
      ) : null}
      {requestError ? (
        <div className="mt-4">
          <ErrorState error={requestError} />
        </div>
      ) : null}
      {open ? (
        <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-2" noValidate>
          {fields.map((field) => (
            <div key={field.name} className="grid gap-2">
              <Label htmlFor={`field-${field.name}`}>{field.label}</Label>
              <Input
                id={`field-${field.name}`}
                type={field.type}
                inputMode={field.type === "number" ? "decimal" : undefined}
                step={field.type === "number" ? (field.integer ? "1" : "any") : undefined}
                aria-required={field.required || undefined}
                aria-invalid={errors[field.name] ? true : undefined}
                aria-describedby={errors[field.name] ? `field-${field.name}-error` : undefined}
                placeholder={field.placeholder}
                value={values[field.name] ?? ""}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
              />
              {errors[field.name] ? (
                <p
                  id={`field-${field.name}-error`}
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {errors[field.name]}
                </p>
              ) : null}
            </div>
          ))}
          <div className="md:col-span-2">
            <Button type="submit" disabled={busy}>
              {busy
                ? "Menyimpan…"
                : pageKey === "webhooks"
                  ? "Simpan konfigurasi"
                  : "Kirim ke backend"}
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

function ProfileSettingsPage() {
  const session = useDashboardSession();
  const queryClient = useQueryClient();
  const profile = session.data?.profile;
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? "");
  const [preferences, setPreferences] = useState(() =>
    JSON.stringify(profile?.preferences ?? {}, null, 2),
  );
  const [error, setError] = useState<unknown>(null);
  const [fieldError, setFieldError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldError("");
    setSaved(false);
    if (displayName.trim().length < 2) {
      setFieldError("Nama tampilan minimal 2 karakter.");
      return;
    }
    if (avatarUrl.trim() && !isHttpUrl(avatarUrl.trim())) {
      setFieldError("Masukkan URL avatar http(s) yang valid.");
      return;
    }
    let parsedPreferences: unknown;
    try {
      parsedPreferences = JSON.parse(preferences);
    } catch {
      setFieldError("Preferensi harus berupa JSON yang valid.");
      return;
    }
    if (
      typeof parsedPreferences !== "object" ||
      parsedPreferences === null ||
      Array.isArray(parsedPreferences)
    ) {
      setFieldError("Preferensi harus berupa objek JSON.");
      return;
    }
    setBusy(true);
    try {
      const updatedProfile = await updateDashboardProfile({
        display_name: displayName.trim(),
        avatar_url: avatarUrl.trim() || null,
        preferences: parsedPreferences as Record<string, unknown>,
      });
      queryClient.setQueryData(["dashboard-session"], (current: typeof session.data | undefined) =>
        current ? { ...current, profile: updatedProfile } : current,
      );
      await queryClient.invalidateQueries({ queryKey: ["dashboard-session"] });
      setSaved(true);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-7">
      <header className="border-b border-border pb-6">
        <Badge variant="outline" className="mb-3 border-primary/30 text-primary">
          PROPOSED PROFILE API
        </Badge>
        <h1 className="text-2xl font-semibold sm:text-3xl">Pengaturan merchant</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Perbarui nama tampilan, avatar, dan preferensi profil yang dikelola backend.
        </p>
      </header>
      <form onSubmit={save} className="grid max-w-2xl gap-5 border-y border-border py-6" noValidate>
        {error ? <ErrorState error={error} /> : null}
        {saved ? <SuccessMessage>Profil berhasil diperbarui.</SuccessMessage> : null}
        <div className="grid gap-2">
          <Label htmlFor="profile-display-name">Nama tampilan</Label>
          <Input
            id="profile-display-name"
            autoComplete="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="profile-avatar">URL avatar</Label>
          <Input
            id="profile-avatar"
            type="url"
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
            placeholder="https://…"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="profile-preferences">Preferensi (JSON)</Label>
          <Textarea
            id="profile-preferences"
            rows={7}
            spellCheck={false}
            value={preferences}
            onChange={(event) => setPreferences(event.target.value)}
            className="font-mono text-xs"
          />
        </div>
        {fieldError ? (
          <p role="alert" className="text-sm text-destructive">
            {fieldError}
          </p>
        ) : null}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? "Menyimpan…" : "Simpan profil"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function ProposedPageStatus({ area, pageKey }: { area: DashboardArea; pageKey: string }) {
  const definition = getDashboardPage(area, pageKey);
  if (!definition) return <p className="text-sm text-muted-foreground">Halaman tidak terdaftar.</p>;
  return (
    <p className="text-xs text-muted-foreground">
      {getErrorMessage(new Error("Endpoint PROPOSED; menunggu persetujuan backend."))}
    </p>
  );
}

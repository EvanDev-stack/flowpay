import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FormField } from "@/components/forms/form-field";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { getErrorMessage } from "@/lib/api/errors";
import { zodFieldErrors } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import { createApiKeyInputSchema, type ApiKey, type ApiKeyIssued } from "@/schemas/workflows";
import { createApiKey, listApiKeys, revokeApiKey, rotateApiKey } from "@/services/api-keys";

const QUERY_KEY = ["merchant-api-keys"] as const;

const STATUS_LABEL: Record<ApiKey["status"], string> = {
  ACTIVE: "Aktif",
  EXPIRING: "Segera kedaluwarsa",
  REVOKED: "Dicabut",
};

export function ApiKeysPage() {
  return (
    <PageFrame area="merchant" pageKey="api-keys">
      {({ can }) => <ApiKeysContent canManage={can("merchant:keys:manage")} />}
    </PageFrame>
  );
}

type Pending = { kind: "revoke"; key: ApiKey } | { kind: "rotate"; key: ApiKey } | null;

function ApiKeysContent({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const keys = useQuery({ queryKey: QUERY_KEY, queryFn: () => listApiKeys(1), retry: false });
  const [createOpen, setCreateOpen] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [graceHours, setGraceHours] = useState("24");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The one-time secret lives ONLY in this state. It is never put in the query cache, storage,
  // a URL, or a log, and it is dropped as soon as the dialog is closed.
  const [issued, setIssued] = useState<{ key: ApiKeyIssued; context: "create" | "rotate" } | null>(
    null,
  );

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
  }

  async function confirmPending() {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    try {
      if (pending.kind === "revoke") {
        await revokeApiKey(pending.key.id);
        toast.success(`Key "${pending.key.name}" dicabut.`);
      } else {
        const hours = graceHours.trim() === "" ? Number.NaN : Number(graceHours);
        const result = await rotateApiKey(pending.key.id, {
          grace_period_hours: Number.isInteger(hours) ? hours : Number.NaN,
        });
        setIssued({ key: result.data, context: "rotate" });
      }
      setPending(null);
      await refresh();
    } catch (error) {
      setActionError(getErrorMessage(error));
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-l-2 border-primary bg-primary/5 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          Secret API key hanya ditampilkan satu kali saat dibuat atau diputar. Backend hanya
          menyimpan prefiks untuk identifikasi.
        </p>
        {canManage ? (
          <Button
            type="button"
            onClick={() => {
              setActionError(null);
              setCreateOpen(true);
            }}
          >
            <Plus aria-hidden="true" /> Buat API key
          </Button>
        ) : null}
      </div>

      <ActionError message={actionError} />
      {keys.isPending ? <LoadingState label="Memuat API keys" /> : null}
      {keys.error ? <ErrorState error={keys.error} onRetry={() => void keys.refetch()} /> : null}
      {keys.data && keys.data.data.length === 0 ? (
        <EmptyState
          title="Belum ada API key"
          description="Buat key pertama untuk memanggil API pembayaran dari server Anda."
        />
      ) : null}
      {keys.data && keys.data.data.length > 0 ? (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Prefiks</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Dibuat</TableHead>
                <TableHead>Terakhir dipakai</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.data.data.map((key) => (
                <TableRow key={key.id}>
                  <TableCell className="font-medium">{key.name}</TableCell>
                  <TableCell className="font-mono text-xs">{key.key_prefix}…</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[0.6875rem]">
                      {STATUS_LABEL[key.status]}
                    </Badge>
                    {key.status === "EXPIRING" && key.expires_at ? (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Berakhir {formatDateTime(key.expires_at)}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>{formatDateTime(key.created_at)}</TableCell>
                  <TableCell>
                    {key.last_used_at ? formatDateTime(key.last_used_at) : "Belum pernah"}
                  </TableCell>
                  <TableCell className="text-right">
                    {canManage && key.status === "ACTIVE" ? (
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label={`Putar key ${key.name}`}
                          onClick={() => {
                            setActionError(null);
                            setGraceHours("24");
                            setPending({ kind: "rotate", key });
                          }}
                        >
                          <RefreshCw aria-hidden="true" /> Putar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          aria-label={`Cabut key ${key.name}`}
                          onClick={() => {
                            setActionError(null);
                            setPending({ kind: "revoke", key });
                          }}
                        >
                          Cabut
                        </Button>
                      </div>
                    ) : canManage && key.status === "EXPIRING" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        aria-label={`Cabut key ${key.name}`}
                        onClick={() => setPending({ kind: "revoke", key })}
                      >
                        Cabut sekarang
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      <CreateKeyDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={async (key) => {
          setCreateOpen(false);
          setIssued({ key, context: "create" });
          await refresh();
        }}
      />

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending?.kind === "revoke" ? "Cabut API key?" : "Putar API key?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.kind === "revoke"
                ? `Key "${pending.key.name}" langsung berhenti berfungsi. Integrasi yang masih memakainya akan gagal. Tindakan ini tidak dapat dibatalkan.`
                : `Key baru akan diterbitkan untuk "${pending?.key.name ?? ""}". Key lama tetap berlaku selama masa tenggang agar Anda sempat mengganti konfigurasi.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pending?.kind === "rotate" ? (
            <FormField
              id="rotate-grace"
              label="Masa tenggang key lama (jam)"
              hint="0 = cabut key lama sekarang. Maksimal 168 jam."
            >
              {(control) => (
                <Input
                  {...control}
                  type="number"
                  min={0}
                  max={168}
                  step={1}
                  inputMode="numeric"
                  value={graceHours}
                  onChange={(event) => setGraceHours(event.target.value)}
                />
              )}
            </FormField>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void confirmPending();
              }}
            >
              {busy ? "Memproses…" : pending?.kind === "revoke" ? "Ya, cabut key" : "Ya, putar key"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SecretRevealDialog issued={issued} onClose={() => setIssued(null)} />
    </div>
  );
}

function CreateKeyDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (key: ApiKeyIssued) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setName("");
      setErrors({});
      setError(null);
    }
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createApiKeyInputSchema.safeParse({ name });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      await onCreated(await createApiKey(parsed.data));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!busy ? onOpenChange(next) : undefined)}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Buat API key</DialogTitle>
            <DialogDescription>
              Beri nama yang menjelaskan tempat key dipakai, misalnya "Server produksi".
            </DialogDescription>
          </DialogHeader>
          <ActionError message={error} />
          <FormField id="api-key-name" label="Nama key" error={errors["name"]}>
            {(control) => (
              <Input
                {...control}
                autoComplete="off"
                maxLength={64}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </FormField>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Membuat…" : "Buat key"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SecretRevealDialog({
  issued,
  onClose,
}: {
  issued: { key: ApiKeyIssued; context: "create" | "rotate" } | null;
  onClose: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    setSaved(false);
    setCopyError(false);
  }, [issued]);

  const secret = issued?.key.secret;

  async function copy() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopyError(false);
      toast.success("Secret disalin ke clipboard.");
    } catch {
      setCopyError(true);
    }
  }

  return (
    <Dialog
      open={issued !== null}
      // Closing is only possible through the explicit confirmation below, so the secret cannot
      // be lost to a stray click or Escape press.
      onOpenChange={() => undefined}
    >
      <DialogContent
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        className="[&>button]:hidden"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound aria-hidden="true" className="size-5" />
            {issued?.context === "rotate" ? "Key baru siap dipakai" : "API key dibuat"}
          </DialogTitle>
          <DialogDescription>
            Simpan secret ini sekarang di pengelola rahasia Anda. Setelah dialog ini ditutup, secret
            tidak dapat ditampilkan lagi, bahkan oleh kami.
          </DialogDescription>
        </DialogHeader>
        {secret ? (
          <div className="space-y-3">
            <Label htmlFor="issued-secret">Secret API key (hanya sekali)</Label>
            <div className="flex gap-2">
              <Input
                id="issued-secret"
                readOnly
                value={secret}
                className="font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button type="button" variant="outline" onClick={() => void copy()}>
                <Copy aria-hidden="true" /> Salin
              </Button>
            </div>
            {copyError ? (
              <p role="alert" className="text-xs text-destructive">
                Tidak dapat menyalin otomatis. Pilih teks lalu salin secara manual.
              </p>
            ) : null}
          </div>
        ) : (
          <ActionError message="Secret tidak dikirim ulang oleh server. Cabut key ini lalu buat yang baru." />
        )}
        <div className="flex items-start gap-2">
          <Checkbox
            id="secret-saved"
            checked={saved}
            onCheckedChange={(value) => setSaved(value === true)}
          />
          <Label htmlFor="secret-saved" className="leading-5">
            Saya sudah menyimpan secret ini di tempat yang aman.
          </Label>
        </div>
        <DialogFooter>
          <Button type="button" disabled={secret ? !saved : false} onClick={onClose}>
            Selesai
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

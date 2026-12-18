import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, LoadingState, SuccessMessage } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { useIntentKey } from "@/hooks/use-intent-key";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { getErrorMessage } from "@/lib/api/errors";
import { isHttpUrl } from "@/schemas/forms";
import { zodFieldErrors } from "@/lib/forms";
import { merchantSettingsInputSchema } from "@/schemas/workflows-stage2";
import { listMerchantSettings, saveMerchantSettings } from "@/services/workflows-stage2";
import { updateDashboardProfile } from "@/services/auth";

export function SettingsPage() {
  return (
    <PageFrame area="merchant" pageKey="settings">
      {() => (
        <div className="grid max-w-3xl gap-6">
          <BusinessSettingsSection />
          <ProfileSection />
        </div>
      )}
    </PageFrame>
  );
}

function BusinessSettingsSection() {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const settings = useQuery({
    queryKey: ["merchant-settings"],
    queryFn: listMerchantSettings,
    retry: false,
  });
  const [values, setValues] = useState({
    business_name: "",
    support_email: "",
    settlement_cutoff: "",
  });
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  if (settings.data && !loaded) {
    const map = Object.fromEntries(settings.data.data.map((row) => [row.key, row.value ?? ""]));
    setValues({
      business_name: map["business_name"] ?? "",
      support_email: map["support_email"] ?? "",
      settlement_cutoff: map["settlement_cutoff"] ?? "",
    });
    setLoaded(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = merchantSettingsInputSchema.safeParse({
      business_name: values.business_name,
      ...(values.support_email ? { support_email: values.support_email } : {}),
      ...(values.settlement_cutoff ? { settlement_cutoff: values.settlement_cutoff } : {}),
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      await saveMerchantSettings(parsed.data, intent.key);
      intent.commit();
      setSaved(true);
      toast.success("Pengaturan bisnis tersimpan (simulasi).");
      await queryClient.invalidateQueries({ queryKey: ["merchant-settings"] });
      setLoaded(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profil bisnis merchant</CardTitle>
      </CardHeader>
      <CardContent>
        {settings.isPending ? <LoadingState label="Memuat pengaturan" /> : null}
        {settings.error ? (
          <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
        ) : null}
        {settings.data ? (
          <form onSubmit={submit} noValidate className="grid gap-4">
            <ActionError message={error} />
            {saved ? <SuccessMessage>Pengaturan bisnis tersimpan.</SuccessMessage> : null}
            <div className="grid gap-2">
              <Label htmlFor="business-name">Nama bisnis</Label>
              <Input
                id="business-name"
                value={values.business_name}
                aria-invalid={errors["business_name"] ? true : undefined}
                onChange={(event) =>
                  setValues((c) => ({ ...c, business_name: event.target.value }))
                }
              />
              {errors["business_name"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["business_name"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="support-email">Email dukungan</Label>
                <Input
                  id="support-email"
                  type="email"
                  value={values.support_email}
                  aria-invalid={errors["support_email"] ? true : undefined}
                  onChange={(event) =>
                    setValues((c) => ({ ...c, support_email: event.target.value }))
                  }
                />
                {errors["support_email"] ? (
                  <p role="alert" className="text-xs text-destructive">
                    {errors["support_email"]}
                  </p>
                ) : null}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="settlement-cutoff">Batas waktu settlement (cutoff)</Label>
                <Input
                  id="settlement-cutoff"
                  value={values.settlement_cutoff}
                  placeholder="mis. 17:00 WIB"
                  onChange={(event) =>
                    setValues((c) => ({ ...c, settlement_cutoff: event.target.value }))
                  }
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Pengaturan disimpan pada backend simulasi dan tidak menggerakkan dana atau jadwal
              settlement sungguhan.
            </p>
            <div>
              <Button type="submit" disabled={busy}>
                {busy ? "Menyimpan…" : "Simpan pengaturan"}
              </Button>
            </div>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ProfileSection() {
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
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profil pengguna yang masuk</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-4" noValidate>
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
      </CardContent>
    </Card>
  );
}

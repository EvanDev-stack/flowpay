import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { PublicShell } from "@/features/layout/public-shell";
import { ErrorState, SuccessMessage } from "@/components/states/states";
import { loginSchema, registerSchema } from "@/schemas/forms";
import { zodFieldErrors } from "@/lib/forms";
import { homePathForRole } from "@/lib/auth/routing";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { getDashboardSession, registerDashboardUser, startDashboardSession } from "@/services/auth";

function AuthFrame({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: React.ReactNode;
}) {
  return (
    <PublicShell>
      <main className="mx-auto grid min-h-[calc(100vh-9rem)] max-w-6xl items-center gap-10 px-5 py-12 sm:px-8 md:grid-cols-[0.8fr_1.2fr]">
        <div className="max-w-sm">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowLeft aria-hidden="true" className="size-4" /> Kembali ke NusaPay
          </Link>
          <p className="mt-10 font-mono text-xs uppercase text-primary">Dashboard NusaPay</p>
          <h1 className="mt-3 text-3xl font-semibold">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{detail}</p>
        </div>
        <section className="mx-auto w-full max-w-md border-y border-border py-7">
          {children}
        </section>
      </main>
    </PublicShell>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const existingSession = useDashboardSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  // A visitor who already has a live backend session goes straight to the area their role owns.
  useEffect(() => {
    if (!busy && existingSession.data) {
      void navigate({ to: homePathForRole(existingSession.data.role), replace: true });
    }
  }, [busy, existingSession.data, navigate]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }
    setFieldErrors({});
    setError(null);
    setBusy(true);
    try {
      // Drop anything cached for a previous identity before a new one is established.
      await queryClient.cancelQueries();
      queryClient.clear();
      await startDashboardSession(parsed.data);
      // The role comes from the session the backend actually issued, never from the form or URL.
      const session = await queryClient.fetchQuery({
        queryKey: ["dashboard-session"],
        queryFn: getDashboardSession,
        staleTime: 0,
      });
      setPassword("");
      await navigate({ to: homePathForRole(session.role), replace: true });
    } catch (requestError) {
      setError(requestError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthFrame
      title="Masuk ke dashboard"
      detail="Sesi dashboard menggunakan cookie aman yang diterbitkan backend. Email dan kata sandi tidak disimpan di browser setelah permintaan selesai."
    >
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md bg-accent text-accent-foreground">
            <KeyRound aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 className="font-semibold">Masuk</h2>
            <p className="text-xs text-muted-foreground">Endpoint autentikasi berstatus PROPOSED</p>
          </div>
        </div>
        {error ? <ErrorState error={error} /> : null}
        <FormField id="login-email" label="Email" error={fieldErrors["email"]}>
          {(control) => (
            <Input
              {...control}
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </FormField>
        <FormField id="login-password" label="Kata sandi" error={fieldErrors["password"]}>
          {(control) => (
            <Input
              {...control}
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </FormField>
        <Button type="submit" disabled={busy}>
          {busy ? "Memeriksa…" : "Masuk"}
        </Button>
        <p className="text-sm text-muted-foreground">
          Belum punya akun?{" "}
          <Link to="/register" className="font-medium text-primary">
            Daftar merchant
          </Link>
        </p>
      </form>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = registerSchema.safeParse({ name: displayName, email, password });
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }
    setFieldErrors({});
    setError(null);
    setSuccess(false);
    setBusy(true);
    try {
      await registerDashboardUser({
        display_name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      setSuccess(true);
      setPassword("");
    } catch (requestError) {
      setError(requestError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthFrame
      title="Buat akun merchant"
      detail="Profil pengguna menyimpan nama tampilan, avatar, dan preferensi melalui backend; peran akses dikelola terpisah."
    >
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <div>
          <h2 className="font-semibold">Pendaftaran merchant</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Konfirmasi email diperlukan sesuai usulan API.
          </p>
        </div>
        {error ? <ErrorState error={error} /> : null}
        {success ? (
          <SuccessMessage>
            Pendaftaran diterima. Periksa email Anda untuk langkah konfirmasi sebelum masuk.
          </SuccessMessage>
        ) : null}
        <FormField id="register-name" label="Nama tampilan" error={fieldErrors["name"]}>
          {(control) => (
            <Input
              {...control}
              autoComplete="name"
              required
              maxLength={100}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          )}
        </FormField>
        <FormField id="register-email" label="Email" error={fieldErrors["email"]}>
          {(control) => (
            <Input
              {...control}
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          id="register-password"
          label="Kata sandi"
          hint="Minimal 12 karakter."
          error={fieldErrors["password"]}
        >
          {(control) => (
            <Input
              {...control}
              type="password"
              autoComplete="new-password"
              required
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </FormField>
        <Button type="submit" disabled={busy}>
          {busy ? "Mengirim…" : "Daftar"}
        </Button>
        <p className="text-sm text-muted-foreground">
          Sudah terdaftar?{" "}
          <Link to="/login" className="font-medium text-primary">
            Masuk
          </Link>
        </p>
      </form>
    </AuthFrame>
  );
}

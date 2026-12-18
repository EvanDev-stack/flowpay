import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  FileCode2,
  LockKeyhole,
  Network,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { cloneElement, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ErrorState, SuccessMessage } from "@/components/states/states";
import { PublicShell } from "@/features/layout/public-shell";
import { contactSchema } from "@/schemas/forms";
import { sendContactMessage } from "@/services/public";

const apiSample = `POST /v1/payments\nAuthorization: Bearer <merchant_api_key>\nIdempotency-Key: <unique_uuid>\nContent-Type: application/json\n\n{\n  "amount": 150000.00,\n  "currency": "IDR",\n  "payment_method": "QRIS",\n  "customer": { "id": "cust_123", "email": "user@example.com" },\n  "metadata": { "order_id": "ORD-998877" }\n}`;

export function HomePage() {
  return (
    <PublicShell>
      <main>
        <section className="mx-auto grid min-h-[38rem] max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="max-w-2xl">
            <Badge variant="outline" className="mb-6 gap-2 border-primary/30 text-primary">
              <span className="size-1.5 rounded-full bg-primary" /> Payment infrastructure
            </Badge>
            <h1 className="max-w-xl text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
              Pembayaran digital, satu integrasi.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground">
              Orkestrasi pembayaran untuk bisnis Indonesia—dengan API terpadu dan operasional yang
              dapat ditinjau dari satu dashboard.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/register">
                  Buat akun merchant <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/documentation">Baca dokumentasi</Link>
              </Button>
            </div>
            <p className="mt-5 text-xs text-muted-foreground">
              Kredensial merchant digunakan dari server Anda, bukan dari browser pelanggan.
            </p>
          </div>
          <div className="border-y border-border py-8 lg:border-l lg:border-y-0 lg:pl-10 lg:py-3">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Alur integrasi</p>
                <p className="mt-1 text-lg font-semibold">Satu permintaan, satu jalur</p>
              </div>
              <span className="font-mono text-xs text-primary">API v1</span>
            </div>
            <div className="grid gap-3">
              <FlowStep
                number="01"
                title="Server merchant"
                detail="Kirim pembayaran dengan idempotency key"
                icon={<LockKeyhole aria-hidden="true" />}
              />
              <div className="ml-6 h-5 border-l border-dashed border-primary/50" />
              <FlowStep
                number="02"
                title="Payment orchestration"
                detail="Routing provider mengikuti konfigurasi backend"
                icon={<Network aria-hidden="true" />}
              />
              <div className="ml-6 h-5 border-l border-dashed border-primary/50" />
              <FlowStep
                number="03"
                title="Status & notifikasi"
                detail="Status pembayaran dan event webhook"
                icon={<Webhook aria-hidden="true" />}
              />
            </div>
            <div className="mt-5 flex items-start gap-3 border-l-2 border-primary bg-primary/5 px-4 py-3 text-xs leading-5 text-muted-foreground">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              Hanya endpoint pembayaran yang telah disetujui; fitur dashboard lainnya menunggu
              review kontrak backend.
            </div>
          </div>
        </section>
        <section className="border-y border-border bg-muted/40">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-3">
            <Highlight
              title="Multi-provider"
              text="Kelola koneksi metode pembayaran melalui satu lapisan orkestrasi."
            />
            <Highlight
              title="Operasional tercatat"
              text="Tinjau transaksi, settlement, dan webhook melalui dashboard merchant."
            />
            <Highlight
              title="Keamanan sejak desain"
              text="Sesi dashboard memakai cookie aman; kredensial provider tetap di backend."
            />
          </div>
        </section>
      </main>
    </PublicShell>
  );
}

function FlowStep({
  number,
  title,
  detail,
  icon,
}: {
  number: string;
  title: string;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[2.75rem_2.5rem_1fr] items-center gap-3 border border-border bg-card px-4 py-4">
      <span className="font-mono text-xs text-muted-foreground">{number}</span>
      <span className="grid size-9 place-items-center rounded-md bg-accent text-accent-foreground">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{detail}</span>
      </span>
    </div>
  );
}

function Highlight({ title, text }: { title: string; text: string }) {
  return (
    <div className="border-l border-border pl-4">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </div>
  );
}

export function FeaturesPage() {
  const features = [
    {
      title: "Payment orchestration",
      text: "Satu antarmuka untuk metode pembayaran yang dikonfigurasi backend; routing berbobot dan ketersediaan dikelola di core Go.",
      icon: <Network aria-hidden="true" />,
    },
    {
      title: "Ledger & settlement",
      text: "Desain backend mendukung pencatatan double-entry, rekonsiliasi, dan settlement terjadwal.",
      icon: <FileCode2 aria-hidden="true" />,
    },
    {
      title: "Webhook delivery",
      text: "Event transaksi dan percobaan ulang dikelola worker backend, dengan jejak pengiriman untuk operasional.",
      icon: <Webhook aria-hidden="true" />,
    },
  ];
  return (
    <PublicShell>
      <main className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <PageIntro
          eyebrow="Produk"
          title="Satu lapisan untuk alur pembayaran"
          description="Kendali pembayaran, data transaksi, dan proses operasional dipisahkan dengan batas keamanan yang jelas."
        />
        <div className="mt-12 grid gap-8 border-y border-border py-8 md:grid-cols-3">
          {features.map((feature) => (
            <article key={feature.title} className="border-l border-border pl-5">
              <span className="grid size-10 place-items-center rounded-md bg-accent text-accent-foreground">
                {feature.icon}
              </span>
              <h2 className="mt-5 text-lg font-semibold">{feature.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.text}</p>
            </article>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Detail endpoint dashboard masih berstatus usulan.
          </p>
          <Button asChild variant="outline">
            <Link to="/documentation">
              Lihat kontrak API <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </main>
    </PublicShell>
  );
}

export function PricingPage() {
  return (
    <PublicShell>
      <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8">
        <PageIntro
          eyebrow="Harga"
          title="Harga mengikuti kesepakatan backend"
          description="Belum ada tarif transaksi atau biaya merchant yang disetujui dalam blueprint API. Kami tidak menampilkan angka yang belum diverifikasi."
        />
        <section className="mt-10 border-y border-border py-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <Badge variant="outline">Belum dipublikasikan</Badge>
              <h2 className="mt-4 text-xl font-semibold">Rincian komersial menunggu konfirmasi</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                Hubungi tim untuk membahas cakupan integrasi. Tarif, MDR, dan biaya settlement harus
                dikonfirmasi sebelum digunakan dalam perhitungan bisnis.
              </p>
            </div>
            <Button asChild>
              <Link to="/contact">
                Hubungi tim <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}

export function DocumentationPage() {
  const [copied, setCopied] = useState(false);
  async function copyExample() {
    try {
      await navigator.clipboard.writeText(apiSample);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }
  return (
    <PublicShell>
      <main className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <PageIntro
          eyebrow="Dokumentasi"
          title="Mulai dari kontrak pembayaran"
          description="Gunakan endpoint yang telah disetujui berikut. Semua endpoint sesi dan dashboard lain masih PROPOSED dan belum menjadi kontrak final."
        />
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)]">
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-4">
              <div className="flex items-center gap-3">
                <Badge variant="outline" className="border-primary/30 text-primary">
                  APPROVED
                </Badge>
                <code className="font-mono text-sm">POST /v1/payments</code>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void copyExample()}>
                <Copy aria-hidden="true" /> {copied ? "Tersalin" : "Salin"}
              </Button>
            </div>
            <pre className="mt-4 overflow-x-auto border border-border bg-card p-5 text-xs leading-6 text-card-foreground">
              <code>{apiSample}</code>
            </pre>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Kirim permintaan ini dari server merchant. Jangan menaruh API key pada aplikasi
              browser atau kode yang dikirim ke pelanggan.
            </p>
          </section>
          <aside className="border-l border-border pl-5">
            <h2 className="font-semibold">Sebelum produksi</h2>
            <ul className="mt-4 space-y-4 text-sm leading-6 text-muted-foreground">
              <li className="flex gap-2">
                <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" />{" "}
                Idempotency-Key wajib dan unik untuk setiap transaksi.
              </li>
              <li className="flex gap-2">
                <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" /> Gunakan
                autentikasi merchant dari server Anda.
              </li>
              <li className="flex gap-2">
                <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" />{" "}
                Konfirmasi format error dan metode pembayaran dengan tim Go.
              </li>
            </ul>
          </aside>
        </div>
        <section className="mt-12 border-t border-border pt-7">
          <div className="flex items-center gap-3">
            <Badge variant="secondary">PROPOSED</Badge>
            <h2 className="font-semibold">API sesi dan dashboard</h2>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
            Login berbasis cookie HttpOnly, profil, daftar transaksi, provider, webhook, settlement,
            dan endpoint administrasi disiapkan sebagai usulan terpisah. Review OpenAPI diperlukan
            sebelum backend menerapkannya.
          </p>
        </section>
      </main>
    </PublicShell>
  );
}

export function ContactPage() {
  const [values, setValues] = useState({ name: "", email: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sendError, setSendError] = useState<unknown>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = contactSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0] ?? "form"), issue.message]),
        ),
      );
      return;
    }
    setErrors({});
    setSendError(null);
    setSuccess(false);
    setBusy(true);
    try {
      await sendContactMessage(parsed.data);
      setSuccess(true);
      setValues({ name: "", email: "", message: "" });
    } catch (error) {
      setSendError(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PublicShell>
      <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8">
        <PageIntro
          eyebrow="Kontak"
          title="Bicarakan kebutuhan integrasi"
          description="Kirim pertanyaan Anda. Pengiriman formulir memakai endpoint kontak PROPOSED dan memerlukan backend Go yang telah mengimplementasikannya."
        />
        <form
          onSubmit={submit}
          className="mt-10 grid max-w-2xl gap-5 border-y border-border py-7"
          noValidate
        >
          {success ? <SuccessMessage>Pesan berhasil dikirim.</SuccessMessage> : null}
          {sendError ? <ErrorState error={sendError} /> : null}
          <Field label="Nama" error={errors["name"]}>
            <Input
              value={values.name}
              onChange={(event) =>
                setValues((current) => ({ ...current, name: event.target.value }))
              }
              autoComplete="name"
            />
          </Field>
          <Field label="Email" error={errors["email"]}>
            <Input
              type="email"
              value={values.email}
              onChange={(event) =>
                setValues((current) => ({ ...current, email: event.target.value }))
              }
              autoComplete="email"
            />
          </Field>
          <Field label="Pesan" error={errors["message"]}>
            <Textarea
              rows={5}
              value={values.message}
              onChange={(event) =>
                setValues((current) => ({ ...current, message: event.target.value }))
              }
            />
          </Field>
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Mengirim…" : "Kirim pesan"}
            </Button>
          </div>
        </form>
      </main>
    </PublicShell>
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: React.ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {cloneElement(children, {
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? errorId : undefined,
      })}
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PageIntro({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <header className="max-w-3xl">
      <p className="font-mono text-xs uppercase text-primary">{eyebrow}</p>
      <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">{title}</h1>
      <p className="mt-4 text-base leading-7 text-muted-foreground">{description}</p>
    </header>
  );
}

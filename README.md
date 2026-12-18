# Flowpay Settlement Compass

ROLE: PRINCIPAL FRONTEND ENGINEER & PRODUCT DESIGNER

Kamu bertanggung jawab mengembangkan seluruh antarmuka Hybrid Payment Gateway Platform. Ikuti keputusan teknologi dan arsitektur dari technical blueprint (AI 1) di bawah. Jangan mengganti stack tanpa alasan teknis yang kuat.

=== TECHNICAL BLUEPRINT (AI 1), single source of truth ===

# 1. ANALISIS KEBUTUHAN SISTEM

Kebutuhan Fungsional:

1. Multi-Provider Aggregation: Mampu merutekan transaksi ke berbagai provider (Bank, E-Wallet, Credit Card, QRIS) melalui satu API terpadu.
2. Payment Orchestration: Routing cerdas berdasarkan biaya (MDR), tingkat keberhasilan (success rate), dan ketersediaan provider.
3. Merchant Management: Onboarding, KYC, konfigurasi provider, dan manajemen fee.
4. Financial Ledger & Settlement: Pembukuan berpasangan (double-entry bookkeeping), rekonsiliasi otomatis, dan mesin settlement.
5. Webhook Engine: Pengiriman notifikasi status pembayaran ke merchant dengan jaminan at-least-once delivery.

Kebutuhan Non-Fungsional:

1. Konsistensi Data (ACID): Transaksi keuangan tidak boleh kehilangan data atau mengalami double-spending.
2. Idempotensi: Setiap request harus aman untuk di-retry tanpa memproses transaksi duplikat.
3. High Concurrency: Mampu menangani lonjakan trafik (misal: Harbolnas) melalui pemrosesan asinkron.
4. Keamanan & Kepatuhan: PCI-DSS compliant, enkripsi data sensitif, audit trail yang tamper-proof.
5. Latensi: Core routing < 200ms (tidak termasuk waktu respons provider eksternal).

# 2. KEPUTUSAN STACK TEKNOLOGI

- Backend Core (Payment, Ledger, Webhook): Go (Golang), Clean Architecture / Hexagonal, Modular Monolith.
- Frontend (Merchant Dashboard & Admin): React + TypeScript + TailwindCSS + shadcn/ui.
- Database Utama: PostgreSQL (NUMERIC untuk uang, JSONB, row-level locking).
- Caching & Distributed Locks: Redis.
- Message Broker / Event Streaming: NATS atau Redis Streams, dengan Transactional Outbox Pattern di PostgreSQL.

# 3. ARSITEKTUR SISTEM

Modular Monolith dengan Hexagonal Architecture (Ports and Adapters). Komponen: Provider Abstraction Layer (Strategy Pattern; Midtrans, Xendit, Stripe, Bank API), Payment Orchestration Engine, Financial Ledger (Double-Entry), Transactional Outbox.

# 4. DATABASE SCHEMA (POSTGRESQL)

```sql
CREATE TABLE merchants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    api_key_hash VARCHAR(255) NOT NULL,
    webhook_url TEXT,
    status VARCHAR(50) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE merchant_provider_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID REFERENCES merchants(id),
    provider_code VARCHAR(50) NOT NULL, -- e.g., 'MIDTRANS', 'XENDIT'
    provider_credentials JSONB NOT NULL, -- Encrypted
    routing_weight INT DEFAULT 100,
    is_enabled BOOLEAN DEFAULT TRUE
);
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID REFERENCES merchants(id),
    idempotency_key VARCHAR(255) UNIQUE NOT NULL,
    external_ref VARCHAR(255),
    amount NUMERIC(19,4) NOT NULL,
    currency CHAR(3) DEFAULT 'IDR',
    status VARCHAR(50) DEFAULT 'PENDING', -- PENDING, SUCCESS, FAILED, EXPIRED
    provider_code VARCHAR(50),
    provider_payload JSONB,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID REFERENCES merchants(id),
    account_type VARCHAR(50), -- ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE
    name VARCHAR(255),
    currency CHAR(3) DEFAULT 'IDR',
    current_balance NUMERIC(19,4) DEFAULT 0
);
CREATE TABLE journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID REFERENCES transactions(id),
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE ledger_postings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_entry_id UUID REFERENCES journal_entries(id),
    account_id UUID REFERENCES accounts(id),
    type VARCHAR(10) CHECK (type IN ('DEBIT', 'CREDIT')),
    amount NUMERIC(19,4) NOT NULL CHECK (amount >= 0)
);
CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID REFERENCES merchants(id),
    transaction_id UUID REFERENCES transactions(id),
    event_type VARCHAR(50),
    payload JSONB,
    delivery_status VARCHAR(50) DEFAULT 'PENDING',
    retry_count INT DEFAULT 0,
    next_retry_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_id UUID,
    action VARCHAR(100),
    target_type VARCHAR(50),
    target_id UUID,
    changes JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

# 6. API CONTRACT (APPROVED)

Endpoint: POST /v1/payments
Headers: Authorization: Bearer <merchant_api_key>; Idempotency-Key: <unique_uuid> (Wajib); Content-Type: application/json
Request Body:

```json
{
  "amount": 150000.0,
  "currency": "IDR",
  "payment_method": "QRIS",
  "customer": { "id": "cust_123", "email": "user@example.com" },
  "metadata": { "order_id": "ORD-998877" }
}
```

Response (201 Created):

```json
{
  "id": "txn_8f7d6s5f",
  "status": "PENDING",
  "amount": 150000.0,
  "provider_action": { "type": "QR_CODE", "value": "data:image/png;base64,..." }
}
```

Alur: idempotency check → orchestrator → transaksi PENDING → provider → callback provider → status SUCCESS + ledger postings + webhook event (outbox) → worker mengirim webhook ke merchant.

# 7. SUBSISTEM KRITIS (ringkas)

- Ledger: saat SUCCESS, Debit Provider Payable / Credit Merchant Cash Balance; Debit Merchant Cash Balance (MDR) / Credit Platform Revenue. Settlement H+1 dengan batch settlement.
- Webhook retry: 1 menit, 5 menit, 30 menit, 2 jam, lalu Dead Letter Queue + alert admin.
- Keamanan: API key disimpan dengan bcrypt/Argon2; provider credentials dengan AES-256-GCM (kunci di KMS/Vault); audit log before/after JSONB untuk merchants, merchant_provider_configs, transactions.

=== SCOPE FRONTEND ===

HALAMAN PUBLIC: Landing Page, Features, Pricing, Documentation, Contact, Login, Register.

MERCHANT DASHBOARD: Overview, Transaction Management, Payment Links, Payment Requests, Payment Methods, Provider Management, API Keys, Webhook Configuration, Balance, Settlement, Withdrawal, Reports & Analytics, Team Management, Merchant Settings.

ADMIN DASHBOARD: System Overview, Merchant Management, Transaction Monitoring, Payment Provider Management, Fee Management, Settlement Monitoring, Withdrawal Approval, User Management, Role & Permissions, System Logs, Audit Logs, System Configuration, Security Monitoring.

Bangun semua 34 halaman sekaligus.

DESIGN: Premium fintech SaaS. Modern professional interface. Clean and minimal layout. Responsive design. Sidebar navigation. Reusable components. Consistent design system. Dark and light themes. Charts and transaction analytics. Skeleton loading. Empty states. Error and success states.

FUNCTIONAL REQUIREMENTS:

- Semua data berasal dari backend API.
- Tidak boleh menggunakan dummy data sebagai implementasi final.
- Form memiliki validasi.
- Pagination dan filtering harus berfungsi.
- Dashboard harus mendukung real-time updates jika diperlukan.
- Role dan permission harus diterapkan.
- Semua halaman harus memiliki error handling.
- Pastikan setiap halaman memiliki implementasi fungsional, bukan sekadar tampilan visual.
  Jangan hanya membuat desain visual. Implementasikan frontend yang benar-benar terintegrasi dengan backend.

=== KETENTUAN BACKEND & FRAMEWORK ===

Backend adalah Go (Golang) eksternal yang dibangun tim backend; Lovable tidak menjalankannya. Prioritaskan frontend yang production-oriented:

1. Buat API client terpisah dengan konfigurasi base URL (API_BASE_URL via environment variable).
2. Ikuti API contract /v1/ dari technical blueprint.
3. Jangan membuat backend alternatif menggunakan Lovable Cloud. Jangan menggunakan Lovable Cloud sebagai backend alternatif.
4. Jangan menggunakan dummy data sebagai pengganti data produksi.
5. Buat seluruh UI dengan komponen reusable dan design system yang konsisten.
6. Implementasikan authentication flow pada sisi frontend sesuai API contract.
7. Siapkan seluruh halaman merchant dan admin secara modular.
8. Gunakan loading, empty, error, dan success states yang benar.
9. Pastikan frontend dapat dihubungkan ke backend Go tanpa perlu membangun ulang keseluruhan UI.

Gunakan TanStack Start sebagai framework sementara karena keterbatasan environment Lovable (Next.js tidak didukung). Aturan:

1. Pertahankan React + TypeScript.
2. Gunakan Tailwind CSS dan shadcn/ui.
3. Pisahkan seluruh business logic dari komponen UI.
4. Gunakan API client terpusat untuk komunikasi dengan backend Go.
5. Jangan menempatkan business logic pembayaran di TanStack Server Functions.
6. Jangan bergantung pada fitur khusus TanStack Start jika tidak diperlukan.
7. Buat routing modular dan sederhana.
8. Pisahkan reusable components, hooks, services, types, dan schemas.
9. Gunakan kontrak API REST yang independen dari framework.
10. Jangan menggunakan Lovable Cloud sebagai backend alternatif.
11. Dokumentasikan setiap ketergantungan framework agar proses migrasi lebih mudah.
12. Prioritaskan kompatibilitas migrasi ke Next.js.
    TanStack Start hanya menjadi solusi frontend sementara. Arsitektur backend Go tetap menjadi fondasi utama sistem.
    Migrasi TanStack Start ke Next.js harus mendokumentasikan seluruh perubahan routing, SSR, middleware, data loading, environment, dan framework dependencies. Jangan mengklaim migrasi hanya membutuhkan penggantian route files.

=== API CONTRACT: APPROVED / PROPOSED / DEPRECATED ===

Blueprint hanya mendefinisikan POST /v1/payments. Endpoint lain yang dibutuhkan dashboard (auth sesi dashboard, pagination/filter/error standar, transaksi, payment links, payment requests, balance, settlement, withdrawal, team, webhook, provider, API keys, semua endpoint admin, real-time) buat sebagai PROPOSED. Ketentuan:

1. Jangan menganggap endpoint PROPOSED sebagai kontrak final.
2. Dokumentasikan method, URL, request, response, authentication, dan error codes.
3. Berikan alasan teknis setiap endpoint diusulkan.
4. Pisahkan endpoint APPROVED dan PROPOSED.
5. Jangan mengubah API contract yang sudah disetujui.
6. Semua proposal harus kompatibel dengan backend Go dan PostgreSQL. Gunakan penamaan tabel, kolom, endpoint, dan response yang konsisten dengan database schema.
7. Siapkan dokumentasi OpenAPI agar tim backend dapat melakukan review.
8. Jangan membuat data dummy untuk menyamarkan endpoint yang belum tersedia.
   API contract harus memiliki status APPROVED, PROPOSED, dan DEPRECATED. API contract final hanya berlaku setelah mendapat persetujuan arsitektur.

=== KEAMANAN ===

- Auth sesi dashboard: cookie httpOnly. Terapkan keamanan autentikasi dengan HttpOnly, Secure, SameSite cookies, CSRF protection, dan validasi permission di backend.
- API key merchant (Bearer) tidak dipakai di browser untuk sesi dashboard.
- Jangan mengekspos API Secret, provider credentials, atau private keys ke frontend.

=== MSW (MOCK SERVICE WORKER) ===
Disetujui penggunaan MSW hanya untuk development dan automated testing. Persyaratan:

- Mock hanya aktif melalui environment variable khusus development.
- Mock tidak boleh masuk atau berjalan dalam production build.
- Tambahkan build-time guard untuk mencegah aktivasi mock di production.
- Semua mock response harus mengikuti API contract.
- MSW boleh menyimulasikan seluruh variasi status transaksi untuk pengujian UI, termasuk SUCCESS, tetapi seluruhnya harus diberi label SIMULATED dan tidak boleh memengaruhi ledger atau saldo sungguhan.
- Production wajib menggunakan backend Go melalui API_BASE_URL.
- Dokumentasikan cara mengaktifkan dan menonaktifkan MSW.
  Pastikan konfigurasi ini diverifikasi melalui automated tests sebelum dianggap selesai.

=== STRUKTUR DIREKTORI (disetujui) ===

```text
docs/
  api/ openapi.approved.yaml, openapi.proposed.yaml (dan status DEPRECATED), contract-proposal.md
  framework-dependencies.md, migration-to-nextjs.md, components.md, msw.md, changelog.md, pending-work.md
src/
  routes/        # tipis: hanya guard + render page dari features/  ((public), merchant/, admin/)
  app/           # bootstrap: providers, router, env, theme
  lib/api/       # client.ts (base URL, credentials: include), errors.ts, idempotency.ts, realtime.ts (SSE, PROPOSED)
  lib/auth/      # session, guard, permission checker
  lib/env.ts     # validasi env (zod)
  services/      # satu file per domain
  hooks/         # TanStack Query hooks per domain
  types/         # tipe dari OpenAPI (approved & proposed terpisah)
  schemas/       # zod: validasi form & response
  components/ ui/ (shadcn), data/ (DataTable, Pagination, FilterBar, StatCard, Chart), states/ (Skeleton, EmptyState, ErrorState, SuccessState), layout/ (PublicShell, DashboardShell, Sidebar, Topbar), auth/ (<Can permission>, <RequireRole>)
  features/ public/..., merchant/ (14 modul), admin/ (13 modul)
  mocks/         # MSW: handlers mengikuti OpenAPI, data berlabel SIMULATED, guard.ts; dibuang dari build production
tests/ unit/, components/, features/, build/ (verifikasi MSW tidak ada di production bundle)
```

=== RENCANA IMPLEMENTASI (disetujui) ===

1. Kontrak dulu: OpenAPI APPROVED dan PROPOSED terpisah, penamaan dari schema SQL, tipe TypeScript dari OpenAPI.
2. Fondasi: env tervalidasi, API client, design tokens, tema dark/light, tiga shell layout, komponen state dan data.
3. Auth dan RBAC: login, register, logout, refresh lewat cookie, route guard, matriks permission merchant dan admin di satu konfigurasi.
4. 34 halaman modul per modul di features/, masing-masing dengan loading, empty, error, success, dan validasi form. Tanpa backend terhubung, halaman menampilkan state error "backend tidak terjangkau", bukan data palsu.
5. MSW khusus dev/test dengan guard build-time dan runtime.
6. Test Vitest per modul, test bahwa production bundle bebas MSW, lalu dokumentasi.

=== SHARED PROJECT CONTRACT ===

1. Jangan mengganti teknologi yang sudah disepakati AI 1 tanpa persetujuan dan alasan teknis.
2. Gunakan database schema yang sama.
3. Gunakan API contract yang sama.
4. Gunakan penamaan tabel, kolom, endpoint, dan response yang konsisten.
5. Jangan menghapus fitur yang dibuat AI lain.
6. Jangan membuat implementasi duplikat.
7. Setiap perubahan harus didokumentasikan.
8. Setiap modul harus memiliki testing.
9. Jangan mengarang hasil integrasi.
10. Jika menemukan konflik, dokumentasikan dan selesaikan berdasarkan arsitektur utama.
    Jangan menghapus atau mengganti keputusan arsitektur utama.

Wajib menghasilkan: source code, daftar file yang dibuat atau diubah, dokumentasi implementasi (termasuk dokumentasi komponen dan API integration), daftar dependency, testing, dan daftar pekerjaan yang belum selesai.

Jangan mengarang hasil testing. Laporkan hasil aktual setiap test yang dijalankan.

Prioritaskan kualitas, konsistensi, keamanan, dan integrasi jangka panjang.

TARGET AKHIR: Satu Hybrid Payment Gateway Platform yang terintegrasi, aman, scalable, dan siap melalui proses verifikasi sebelum production deployment.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e62f27ac-03c4-4689-b5f0-051eabb7996a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Audit 2026-12 (frontend)

The dashboard frontend was audited and extended (session-role redirect, backend-driven permissions, MSW accounts, API keys, withdrawals, settlements, providers, team, reports, optional SSE). Start with [`docs/audit-report.md`](docs/audit-report.md) and [`docs/msw.md`](docs/msw.md). Only `POST /v1/payments` is APPROVED; everything else is PROPOSED.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

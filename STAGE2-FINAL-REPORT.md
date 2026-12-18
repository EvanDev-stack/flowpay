# Stage 2 — Advanced Fintech Frontend Engineering: Laporan Gabungan

Proyek: FlowPay Settlement Compass (dashboard simulasi berbahasa Indonesia, TanStack Router + React + TypeScript + Tailwind + shadcn/ui).
Tanggal verifikasi: 2026-12-17. Semua data berasal dari MSW `SIMULATED`; tidak ada pembayaran, settlement, atau pergerakan dana nyata. Laporan ini menggabungkan hasil audit halaman, changelog, sisa pekerjaan, inventaris file, dan bukti pengujian dalam satu berkas.

## 1. Ringkasan eksekutif

- Tidak ada rebuild dan tidak ada fitur Stage 1 yang dihapus. Pekerjaan menumpuk di atas kode yang diterima.
- Seluruh halaman dashboard yang tadinya generik kini memiliki fungsi frontend khusus: daftar, filter, pencarian, drawer detail, dialog konfirmasi, ekspor, dan state lengkap (loading/empty/error/sukses).
- Idempotensi eksplisit per intent diterapkan di UI, transport, dan simulasi; lifecycle didokumentasikan.
- Kontrak yang sudah disetujui tidak diubah: hanya `POST /v1/payments` yang APPROVED; seluruh endpoint Stage 2 berstatus PROPOSED.
- Verifikasi akhir: `tsc` bersih, ESLint 0 error, Vitest **203 passed / 0 skipped (19 file)**, produksi build sukses.

## 2. Peta kepatuhan terhadap 10 persyaratan Stage 2

| # | Persyaratan | Status | Bukti |
| --- | --- | --- | --- |
| 1 | Audit seluruh halaman dan temukan pengguna `GenericResourcePage` | Selesai | Bagian 3; registry `src/features/dashboard/specialized-pages.tsx`; fallback hanya cadangan. |
| 2 | Ubah 14 halaman target menjadi workflow khusus | Selesai | Bagian 3 dan 4. |
| 3 | Perbaiki mekanisme idempotensi | Selesai | Bagian 5; `use-intent-key.ts`, `idempotency.ts`, `idempotent-request.ts`, `runIdempotent` di `mocks/http.ts`. |
| 4 | UX: filter lanjutan, pagination server-side, search, drawer, dialog, bulk action, export, state lengkap | Selesai | Bagian 6. |
| 5 | Aksesibilitas dan layout responsif | Sebagian besar selesai; audit formal sisa | Label terasosiasi, `aria-invalid`/`aria-describedby`, tombol keyboard-operable, grid `sm:`/`lg:`; uji layar/keyboard visual dicatat di bagian 9. |
| 6 | Pertahankan kontrak yang disetujui; endpoint baru PROPOSED | Selesai | `docs/api/openapi.approved.yaml` tidak berubah; `openapi.proposed.yaml` memuat operasi baru; `api-contract-coverage.test.ts` menjaga aturan. |
| 7 | Mock tetap SIMULATED/dev-only | Selesai | Label `SIMULATED`, `data_mode=SIMULATED`, nama file `simulated-*.csv`; MSW hanya di development/test. |
| 8 | Jangan mensimulasikan pembayaran/settlement sungguhan | Selesai | Handler hanya mengubah state in-memory; teks halaman menegaskan tidak ada dana nyata; angka hanya ditampilkan dari backend simulasi. |
| 9 | Test otomatis untuk tiap workflow baru | Selesai | 36 test Stage 2: 17 layanan, 15 UI, 4 lifecycle kunci. |
| 10 | Perbarui `audit-report.md`, `changelog.md`, `pending-work.md` | Selesai | Berkas berdiri sendiri tetap diperbarui; laporan ini menggabungkan intinya. |

## 3. Audit halaman

`src/features/dashboard/specialized-pages.tsx` memetakan `${area}:${pageKey}` ke komponen khusus. `GenericResourcePage` hanya fallback bila sebuah key tidak terdaftar; tidak ada lagi halaman bisnis target yang memakainya.

### Merchant (14 halaman)

| Halaman | Komponen | Fungsi utama |
| --- | --- | --- |
| Overview | `OverviewContent` | Metrik SIMULATED, grafik aktivitas, transaksi terbaru (read-only). |
| Transactions | `TransactionsPage area="merchant"` | List server, search, filter status/metode, bulk centang, ekspor, drawer detail, pagination. |
| Payment Links | `PaymentLinksPage` | Dialog terbitkan (kunci intent), validasi, drawer, cancel via dialog, ekspor. |
| Payment Requests | `PaymentRequestsPage` | Dialog buat, validasi email/jumlah/deskripsi, drawer, cancel, ekspor. |
| Payment Methods | `PaymentMethodsPage` | Katalog read-only + drawer detail; tanpa aksi mutasi. |
| Providers | `MerchantProvidersPage` | Status dan bobot 0–100, peringatan provider terakhir. |
| API Keys | `ApiKeysPage` | Secret sekali tampil, revoke, rotate dengan masa tenggang. |
| Webhooks | `WebhooksPage` | Form URL https-only, daftar event, retry FAILED via dialog, drawer, ekspor. |
| Balance | `BalancePage` | Kartu akun read-only, buku besar berfilter, ekspor, drawer; angka dari backend. |
| Settlements | `MerchantSettlementsPage` | Detail dan rekonsiliasi yang diizinkan. |
| Withdrawals | `MerchantWithdrawalsPage` | List/filter/ekspor, dialog pengajuan dengan kunci intent, drawer; status `PENDING_APPROVAL`. |
| Reports | `ReportsPage` | Antrean, polling, ekspor blob berizin. |
| Team | `TeamPage` | Undang, suspend, hapus; proteksi owner dan diri sendiri. |
| Settings | `SettingsPage` | Profil bisnis dengan kunci intent + form profil yang dipertahankan. |

### Admin (13 halaman)

| Halaman | Komponen | Fungsi utama |
| --- | --- | --- |
| Overview | `OverviewContent` | Metrik platform, grafik, aktivitas terbaru (read-only). |
| Merchants | `AdminMerchantsPage` | List/filter/ekspor, dialog daftar, suspend/activate via dialog, drawer; 409 state salah. |
| Transactions | `TransactionsPage area="admin"` | Pemantauan lintas merchant, filter, ekspor, drawer. |
| Providers | `AdminProvidersPage` | Status-only dari konteks admin. |
| Fees | `AdminFeesPage` | List/filter/ekspor, dialog aturan (tarif 0–100), drawer editor; 422 di luar batas. |
| Settlements | `AdminSettlementsPage` | Rekonsiliasi dan penyelesaian selisih. |
| Withdrawals | `AdminWithdrawalsPage` | Detail, risiko, timeline, approve/reject beralasan. |
| Users | `AdminUsersPage` | List/filter/ekspor, undangan, suspend/activate, editor peran; diri sendiri 403 `SELF_FORBIDDEN`. |
| Roles | `AdminRolesPage` | Matriks peran dan izin. |
| System Logs | `AdminSystemLogsPage` | Read-only; filter level/layanan, drawer metadata, ekspor. |
| Audit Logs | `AdminAuditLogsPage` | Read-only; filter/search/ekspor, drawer before/after JSON. |
| Configuration | `AdminConfigurationPage` | Grup kontrol bertipe data, simpan dengan kunci intent; kunci tak dikenal 422 `UNKNOWN_KEY`. |
| Security | `AdminSecurityPage` | Filter severity/status, drawer, acknowledge OPEN; auditor tanpa tombol aksi. |

### Halaman publik dan shell

`/login`, `/register`, `/`, `/pricing`, `/features`, `/contact`, `/documentation` adalah komponen khusus; layout `admin.tsx`/`merchant.tsx` membungkus dashboard; `/merchant` dan `/admin` redirect ke overview.

## 4. Workflow dan aturan transisi simulasi

- Payment link: cancel hanya `ACTIVE`/`PENDING`; status lain → 409 `INVALID_STATE`.
- Payment request: cancel hanya `PENDING`/`OVERDUE`; duplicate cancel → 409.
- Webhook event: retry hanya `FAILED`; sukses/gagal berulang → 409.
- Merchant: suspend hanya `ACTIVE`; activate hanya `SUSPENDED`/`PENDING`; transisi salah → 409.
- Fee: tarif `0 < rate <= 100`; di luar itu 422.
- User: PATCH pada akun sendiri → 403 `SELF_FORBIDDEN`.
- Configuration: kunci tak dikenal → 422 `UNKNOWN_KEY`.
- Security: acknowledge hanya `OPEN`; ulang → 409; auditor tanpa izin `admin:security:manage` → 403.
- Unknown `sim_probe*` ID → 404; validasi payload → 422; tidak ada handler baru yang menjawab 501 pada probe kontrak.

## 5. Idempotensi — lifecycle kunci intent

1. **Intent dibuat** — dialog/dialog aksi baru menerbitkan UUID baru lewat `createIdempotencyKey()` melalui `useIntentKey()`. Satu intent = satu kunci; kunci tidak pernah dihitung dari body, jadi payload identik pada dua intent berbeda tetap punya kunci berbeda.
2. **In flight / retry** — transport `idempotentRequest` mengirim `Idempotency-Key`; kegagalan transient (network, 5xx, 408, 425, 429) mempertahankan kunci yang sama. Simulasi `runIdempotent` menyimpan `account|method|path|key` dan memutar ulang body dengan `Idempotent-Replay: true`.
3. **Commit (2xx)** — `intent.commit()` merotasi kunci; submit berikutnya walaupun sama persis mendapat kunci baru.
4. **Rejected (4xx/validasi)** — `intent.reset()` menerbitkan kunci baru sehingga korigasi tidak pernah melekat ke kunci lama yang ditolak.

Bukti test:
- Dua payload identik dengan kunci berbeda → dua baris tersimpan, ID berbeda (`stage4-services.test.ts`).
- Hook: kunci stabil saat render ulang, berubah setelah `commit()` dan `reset()`, format tak valid ditolak (`stage4-intent-key.test.tsx`).
- Transport implicit fallback tetap melindungi pemanggil yang belum meneruskan kunci eksplisit (`idempotency-and-safety.test.tsx`).
- Daftar mutasi finansial/rahasia yang wajib membawa kunci dijaga oleh `mustHaveKey` di `api-contract-coverage.test.ts`.

Catatan backend: dedupe sisi server untuk POST generic (links/requests/merchants/fees/users) masih pekerjaan backend; UI sudah mengirim kunci eksplisit dan dua kunci berbeda menghasilkan dua efek di simulasi.

## 6. UX, state, aksesibilitas, dan responsif

- **Filter/search:** `FilterBar` dengan pencarian yang dikirim saat Enter/tombol Terapkan; select status/metode/tipe langsung berlaku; tombol Reset.
- **Pagination server-side:** query key memuat `page`, `search`, filter; meta `page`/`total_pages` dari backend simulasi.
- **Detail drawer:** `DetailSheet` Radix dengan judul, deskripsi ID, dan `DetailItem`; setiap workflow memuat data sendiri lewat query terpisah.
- **Konfirmasi:** `ConfirmDialog` untuk cancel link/request, retry webhook, suspend/activate merchant, acknowledge security, dan aksi penarikan.
- **Bulk action:** centang baris pada daftar transaksi; ekspor baris terpilih/halaman sesuai implementasi halaman.
- **Export:** `ExportButton` membangun CSV di sisi klien; kolom pertama `data_mode=SIMULATED`, nama file `simulated-*.csv`; tidak ada jaringan saat unduh.
- **State:** `LoadingState`, `ErrorState` dengan tombol ulang, `EmptyState`, pesan sukses, dan toast sonner untuk aksi berhasil/gagal.
- **A11y:** label terasosiasi (`htmlFor`), `aria-invalid` + `aria-describedby`, role `alert`, tombol dan form keyboard-operable, fokus Radix, badge status berteks bukan warna saja.
- **Responsif:** grid `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`, tabel `overflow-x-auto`, sidebar mobile Sheet, drawer penuh di layar kecil.

## 7. Kontrak API dan batasan simulasi

- Endpoint baru ada di `src/lib/api/endpoints.ts` dengan `status: "PROPOSED"` dan didokumentasikan di `docs/api/openapi.proposed.yaml`.
- `docs/api/openapi.approved.yaml` tidak diubah; hanya `POST /v1/payments` APPROVED.
- Tes kontrak: setiap operasi terdaftar terdokumentasi, tidak membalas 501 pada probe, literal `/v1/` hanya di registry/mock/test/route tree, mutasi finansial/rahasia membawa kunci, dan YAML terbuka serta semua referensi internal teratasi.
- Mock MSW hanya aktif di development/test dan dikecualikan dari bundle produksi (`production-bundle.test.ts`).
- Tidak ada angka dana yang dihitung ulang di browser; saldo, fee, net, dan settlement ditampilkan apa adanya dari response.

## 8. Inventaris berubah (delta Stage 2)

### Halaman workflow (`src/features/workflows/`)
`transactions-page.tsx`, `payment-links-page.tsx`, `payment-requests-page.tsx`, `payment-methods-page.tsx`, `balance-page.tsx`, `webhooks-page.tsx`, `settings-page.tsx`, `merchant-withdrawals-page.tsx`, `admin-merchants-page.tsx`, `admin-fees-page.tsx`, `admin-users-page.tsx`, `admin-configuration-page.tsx`, `admin-audit-logs-page.tsx`, `admin-security-page.tsx`, `admin-system-logs-page.tsx`, `shared.tsx`.
Registrasi: `src/features/dashboard/specialized-pages.tsx`; `src/features/dashboard/resource-page.tsx` (form generic kini memakai `useIntentKey`).

### Layanan, schema, dan tipe
`src/services/workflows-stage2.ts`, `src/services/withdrawals.ts`, `src/services/resources.ts`; `src/schemas/workflows-stage2.ts`, `src/schemas/workflows.ts`.

### Mock dan state simulasi
`src/mocks/handlers/stage2.ts`, `src/mocks/handlers.ts`, `src/mocks/fixtures-stage2.ts`, `src/mocks/state.ts`, `src/mocks/http.ts`, `src/mocks/fixtures-domain.ts`.

### Idempotensi dan registry
`src/lib/api/idempotency.ts`, `src/lib/api/idempotent-request.ts`, `src/hooks/use-intent-key.ts`, `src/lib/api/endpoints.ts`, `src/lib/auth/permissions.ts`.

### Kontrak dan dokumentasi
`docs/api/openapi.proposed.yaml`, `docs/idempotency.md`, `docs/audit-report.md`, `docs/changelog.md`, `docs/pending-work.md`.

### Test
`src/test/stage4-services.test.ts` (17), `src/test/stage4-ui.test.tsx` (15), `src/test/stage4-intent-key.test.tsx` (4), `src/test/forms-and-routes.test.tsx` (disesuaikan), `src/test/api-contract-coverage.test.ts` (`mustHaveKey` diperluas).

## 9. Perintah verifikasi dan hasil aktual

```sh
node_modules/.bin/tsc --noEmit     # bersih, 0 error
node_modules/.bin/eslint .         # 0 error, 7 warning pre-existing (react-refresh pada komponen UI bawaan)
node_modules/.bin/vitest run       # 19 file passed; 203 passed, 0 skipped
npm run build                     # vite/nitro ✓ built; MSW/fixture tidak masuk bundle produksi
```

Ringkasan test Stage 2:
- `stage4-services.test.ts` — 17 passed (scoping list, 404 detail, persistensi create, transisi cancel/retry/suspend/activate/acknowledge, 403 auditor, 422 unknown-key/batas tarif, dua payload identik kunci berbeda, pengajuan withdrawal simulasi).
- `stage4-ui.test.tsx` — 15 passed (dialog validasi, aksi konfirmasi, drawer, ekspor, read-only, proteksi baris diri sendiri, PermissionNotice auditor).
- `stage4-intent-key.test.tsx` — 4 passed (kunci berbeda per intent, stabil saat retry, rotate commit/reset, tolak format invalid).

## 10. Sisa pekerjaan (bukan untuk diselesaikan di simulasi ini)

1. **Backend dedupe idempotensi:** POST generic links/requests/merchants/fees/users harus menyimpan dan memutar ulang kunci server-side; tentukan respons replay, header, retensi, dan aturan key dengan body berbeda.
2. **Persetujuan kontrak:** approve 24 operasi PROPOSED; finalisasi skema, kode error, pagination, filter, CSRF, cookie, dan kepemilikan tabel.
3. **Izin dan state machine:** konfirmasi permission catalog baru dan aturan 409/422/403 di backend Go.
4. **Verifikasi live:** staging Go, end-to-end cookie/CSRF/auth, redaksi field sensitif, CORS/TLS, dan review deployment.
5. **Hardening frontend:** evaluasi penghapusan fallback `GenericResourcePage`, pelarian error jaringan di drawer, dan uji formal keyboard/screen-reader/visual mobile (jsdom belum menggantinya).
6. **SSE:** klien tetap nonaktif (`VITE_ENABLE_SSE`) sampai kontrak stream disetujui.

## 11. Batasan bukti

- Tidak ada backend Go live; seluruh klaim perilaku adalah terhadap MSW in-memory dan belum membuktikan kompatibilitas produksi.
- Test UI berjalan di jsdom; belum ada pass browser nyata untuk pembaca layar atau viewport fisik.
- Angka keuangan adalah fabrikasi dan tidak boleh dipakai sebagai dasar keputusan bisnis nyata.

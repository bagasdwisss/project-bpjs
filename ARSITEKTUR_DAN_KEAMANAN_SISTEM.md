# Arsitektur & Keamanan Sistem — Intelly BPJSTK

> **Dokumen Teknis Menyeluruh (Enterprise Architecture & Defense-in-Depth Security Specification)**  
> **Sistem**: Intelly BPJSTK — Platform Absensi, Penilaian, Akuisisi BPU, Sertifikasi Kriptografis & Asisten AI Pemagangan BPJS Ketenagakerjaan  
> **Versi Dokumen**: 2.0 (Sinkron dengan codebase produksi `main`)  
> **Target Runtime**: Vercel Serverless + Edge CDN & Neon Cloud PostgreSQL  

---

## Daftar Isi

1. [Ringkasan Eksekutif & Tech Stack](#1-ringkasan-eksekutif--tech-stack)
2. [Arsitektur Sistem Menyeluruh](#2-arsitektur-sistem-menyeluruh)
   - [2.1 Diagram Topologi Full-Stack](#21-diagram-topologi-full-stack)
   - [2.2 Arsitektur Frontend (SPA, Performa & Isolasi UI)](#22-arsitektur-frontend-spa-performa--isolasi-ui)
   - [2.3 Arsitektur Backend (Consolidated Serverless & Modular Routers)](#23-arsitektur-backend-consolidated-serverless--modular-routers)
   - [2.4 Arsitektur Basis Data (Neon PostgreSQL, Pooling & Resilience)](#24-arsitektur-basis-data-neon-postgresql-pooling--resilience)
   - [2.5 Arsitektur Multi-Provider AI Agent (`Tanya BPJSTK AI`)](#25-arsitektur-multi-provider-ai-agent-tanya-bpjstk-ai)
3. [Arsitektur Keamanan Berlapis (Defense-in-Depth)](#3-arsitektur-keamanan-berlapis-defense-in-depth)
   - [3.1 Alur Pipeline Middleware Keamanan (15 Lapis)](#31-alur-pipeline-middleware-keamanan-15-lapis)
   - [3.2 Layer 1 — Perimeter, HTTP Header Hardening & TLS Fingerprinting](#32-layer-1--perimeter-http-header-hardening--tls-fingerprinting)
   - [3.3 Layer 2 — Anti-Abuse, Rate Limiting, PoW, Honeytoken & Canary Traps](#33-layer-2--anti-abuse-rate-limiting-pow-honeytoken--canary-traps)
   - [3.4 Layer 3 — Autentikasi, Manajemen Sesi, Single-Session & RBAC](#34-layer-3--autentikasi-manajemen-sesi-single-session--rbac)
   - [3.5 Layer 4 — Integritas Transaksi, Anti-Replay & Anti-Fraud Lapangan](#35-layer-4--integritas-transaksi-anti-replay--anti-fraud-lapangan)
   - [3.6 Layer 5 — Kriptografi Lanjut, Sertifikasi PQC, OCSP & Merkle Audit Chain](#36-layer-5--kriptografi-lanjut-sertifikasi-pqc-ocsp--merkle-audit-chain)
   - [3.7 Layer 6 — Privasi & Kepatuhan UU PDP (UU No. 27 Tahun 2022)](#37-layer-6--privasi--kepatuhan-uu-pdp-uu-no-27-tahun-2022)
   - [3.8 Layer 7 — Keamanan Sisi Klien (Client-Side Runtime Guard) & Guardrail AI](#38-layer-7--keamanan-sisi-klien-client-side-runtime-guard--guardrail-ai)
4. [Matriks Ancaman & Mitigasi (OWASP & Domain BPJSTK)](#4-matriks-ancaman--mitigasi-owasp--domain-bpjstk)
5. [Manajemen Rahasia (Environment Variables) & Hardening Produksi](#5-manajemen-rahasia-environment-variables--hardening-produksi)
6. [Verifikasi & Audit Pengujian Keamanan End-to-End](#6-verifikasi--audit-pengujian-keamanan-end-to-end)

---

## 1. Ringkasan Eksekutif & Tech Stack

**Intelly BPJSTK** adalah aplikasi web *full-stack* bergaya **Neo-Dark Bento AI** yang mengintegrasikan pengelolaan pemagangan BPJS Ketenagakerjaan (Presensi GPS/Selfie, Akuisisi Peserta BPU, Penilaian & Bobot Dinamis, Penerbitan Sertifikat Resmi Anti-Fraud, Forensik Audit, dan Asisten AI Regulasi) untuk 3 peran utama: **Peserta (`role_id = 1`)**, **Koordinator (`role_id = 2`)**, dan **Administrator (`role_id = 3`)**.

### Inventaris Teknologi Aktual (`package.json`)

| Lapisan | Teknologi & Versi | Peran Arsitektural |
| :--- | :--- | :--- |
| **Frontend Core** | React `19.1.1`, React Router `7.9.3`, Vite `7.1.7` | SPA reaktif, routing multi-role, code-splitting & prefetching |
| **UI & Visualisasi** | Tailwind CSS `4.1.14` (`@tailwindcss/vite`), Lucide React `0.545.0`, Chart.js `4.5.0` | Desain natif Neo-Dark Bento AI, SVG gauge/heatmap & kanvas grafik |
| **HTTP & Utilitas Klien** | Axios `1.12.2`, QRCode `1.5.4`, SheetJS `xlsx 0.18.5` | Interseptor auth/telemetry, deduplikasi GET, export Excel, QR ISO-18004 |
| **Backend Runtime** | Node.js ESM, Express `5.3.0`, CORS `2.8.6` | Consolidated Serverless Function (`api/index.js` → `server/app.js`) |
| **Autentikasi & Kriptografi** | `jsonwebtoken 9.0.3`, `bcryptjs 3.0.3`, Node `crypto` + WebCrypto API | JWT HS256, password hashing, HMAC-SHA256, SHA3-256/512, AES-256-GCM |
| **Basis Data** | PostgreSQL (`pg 8.23.1`) pada **Neon Cloud** | 61 tabel relasional, Connection Pool + Circuit Breaker + RLS + BRIN |
| **AI Engine** | Vercel AI SDK (`ai 7.0.170`), `@ai-sdk/google 4.0.118`, Zod `4.6.7` | Multi-provider `ToolLoopAgent` (Google AI Studio → AI Gateway → Deterministic Planner) |
| **Hosting & Automasi** | Vercel Edge Network, Vercel Serverless Functions, Vercel Cron (`vercel.json`) | CDN statis `immutable` 1 tahun, auto-deploy Git, Cron Auto-Alfa harian |

---

## 2. Arsitektur Sistem Menyeluruh

### 2.1 Diagram Topologi Full-Stack

```mermaid
flowchart TD
    subgraph Client["Klien — Browser / PWA (React 19 + Vite 7)"]
        UI["UI Neo-Dark Bento AI\n(35+ Halaman, Portal Modals, Skeletons)"]
        RG["Runtime Integrity Guard\n(Anti-MonkeyPatch & Anti-Script Injection)"]
        SEC_C["Client Security Engine\n(Device FP, HMAC Signer, PoW Solver,\nAES-256-GCM Backup, Photo Sanitizer)"]
        CACHE_C["API Layer (src/services/api.js)\n(30s GET Cache, In-Flight Dedup,\nIndexedDB Offline Queue & DLQ)"]
    end

    subgraph Edge["Vercel Edge Network & Routing (vercel.json)"]
        CDN["Static Assets CDN\n(/assets/* -> max-age=31536000, immutable)"]
        SPA["SPA Rewrite\n(/((?!assets/).*) -> /index.html no-cache)"]
        CRON["Vercel Cron Job\n(0 11 * * * UTC / 18:00 WIB -> /api/cron/auto-absence)"]
    end

    subgraph Serverless["Consolidated Serverless API (api/index.js -> server/app.js)"]
        MW["15-Layer Enterprise Middleware Pipeline\n(Correlation -> Telemetry -> Honeytoken -> CSP/HSTS ->\nCompression -> RateLimit/Jail -> CORS -> TLS FP ->\nEdgeGeo -> ETag -> Maintenance -> Deobfuscator -> Idempotency)"]
        AUTH["Auth & RBAC Gate\n(authenticateToken + requireRole + deviceGuard + HMAC + PoW)"]
        ROUTERS["15 Modular Express Routers\n(auth, dashboard, attendance, grading, users, peserta,\nscores, batches, events, notifications, forum, documents, admin, features)"]
        AI["Multi-Provider AI Agent\n(server/utils/bpjstkAgent.js — 7 RBAC Tools)"]
    end

    subgraph Data["Neon Cloud PostgreSQL (61 Tabel)"]
        POOL["Self-Healing Pooler (max=10, 20s Leak Auto-Drain)\n+ 3-State Circuit Breaker (5 fails -> 15s OPEN)"]
        DB["PostgreSQL Engine\n(RLS Policies, Merkle Audit Chain, BRIN Indexes,\nQuery Cost Guard 2.5s, Advisory Locks, Indonesian tsvector FTS)"]
    end

    UI --> CACHE_C
    SEC_C --> CACHE_C
    RG -.-> UI
    CACHE_C -->|"HTTPS + TLS + Security Headers"| Edge
    Edge --> CDN
    Edge --> SPA
    Edge -->|"/api/*"| MW
    CRON -->|"Bearer CRON_SECRET"| MW
    MW --> AUTH
    AUTH --> ROUTERS
    ROUTERS --> AI
    ROUTERS --> POOL
    AI --> POOL
    POOL --> DB
```

---

### 2.2 Arsitektur Frontend (SPA, Performa & Isolasi UI)

Frontend dibangun di bawah `src/` dengan pemisahan tanggung jawab ketat antara tampilan, konteks state, layanan API, dan utilitas keamanan:

1. **Strategi Code-Splitting & Instant Loading**:
   - **Eager Login Route**: Komponen [Login.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Auth/Login.jsx) dimuat langsung di [App.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/App.jsx) agar `/login` tampil instan pada *frame* pertama tanpa fallback `<Suspense>` maupun skeleton.
   - **Chunking Terisolasi ([vite.config.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/vite.config.js))**: Memisahkan dependensi berat menjadi `vendor-react`, `vendor-icons`, `vendor-charts` (`chart.js`), `vendor-docs` (`xlsx`/export), `vendor-qr`, dan `vendor-utils`, sehingga halaman non-grafik tidak mengunduh Chart.js (~199 kB).
   - **Deduplicated Route Prefetching ([routePrefetch.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/routePrefetch.js))**:
     - Prefetch saat *hover/focus/touch* menu di [Sidebar.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Layout/Sidebar.jsx).
     - Prefetch spekulatif chunk Dashboard sesuai prefix ID (`PES`/`KO`/`ADM`) ketika pengguna mengetik di [Login.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Auth/Login.jsx).
     - Idle prefetch (`requestIdleCallback`) 4 rute teratas per role di [Layout.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Layout/Layout.jsx).
   - **Auto-Retry Stale Chunk ([lazyRetry.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/lazyRetry.js) & [ChunkErrorBoundary.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Common/ChunkErrorBoundary.jsx))**: Menangani error chunk pasca-deploy baru secara otomatis.

2. **Zero-Blocking Auth Hydration & API Layer**:
   - [AuthContext.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/context/AuthContext.jsx) menghidrasi profil pengguna secara sinkron dari `localStorage` dan koordinator dari `sessionStorage` pada boot (`0ms` blocking gate), lalu melakukan revalidasi latar belakang secara paralel.
   - [api.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/services/api.js) menerapkan **In-Flight Request Deduplication** (menggabungkan request GET identik yang bersamaan), **In-Memory GET Cache (30s TTL)** dengan invalidasi otomatis saat mutasi (`POST`/`PUT`/`DELETE`/`PATCH`), timeout 20 detik, serta **Dead Letter Queue (DLQ)** + **IndexedDB Offline Attendance Queue** ([offlineQueue.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/offlineQueue.js), [deadLetterQueue.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/deadLetterQueue.js), [backgroundSync.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/backgroundSync.js)) untuk ketahanan operasional lapangan tanpa sinyal.

3. **Zero-Stutter Native 4K Media Pipeline**:
   - [HdWorkersAnimation.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Login/HdWorkersAnimation.jsx) menampilkan poster 4K WebP instan ([bpjstk-hero-poster.webp](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/assets/bpjstk-hero-poster.webp)) sembari mengunduh video 4K UHD `+faststart` ([bpjstk-hero.mp4](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/assets/bpjstk-hero.mp4), `3840×2160`, PSNR `39.25 dB`, tanpa audio) ke dalam **RAM Blob URL** (`URL.createObjectURL`), lalu memutar 100% dari memori tanpa buffering jaringan dan tanpa *CSS filter GPU readback*.

4. **Portal Modal, Global Scroll Lock & Isolasi Cetak**:
   - Semua modal dirender lewat `ReactDOM.createPortal(..., document.body)` dan dikunci global melalui CSS `:has([aria-modal="true"])` di [src/index.css](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/index.css) + `MutationObserver` *wheel/touchmove guard* di [Layout.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Layout/Layout.jsx) agar layar latar belakang tidak dapat di-scroll saat modal terbuka.
   - **Isolasi Cetak & Pemindaian**: UI aplikasi 100% natif Neo-Dark (`#09090B` / `#121216` / `#18181D`), sedangkan sertifikat resmi ([CompanyCertificateModal.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Common/CompanyCertificateModal.jsx), [certificateDownloader.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/certificateDownloader.js)), laporan cetak ([attendancePrintBuilder.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/attendancePrintBuilder.js)), kanvas tanda tangan ([SignatureCaptureInput.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/components/Admin/SignatureCaptureInput.jsx)), dan *quiet-zone* QR/Barcode tetap terisolasi dalam mode terang (*Print-Ready Light*).

---

### 2.3 Arsitektur Backend (Consolidated Serverless & Modular Routers)

Untuk mematuhi batas *Serverless Function* Vercel sekaligus menjaga struktur kode modular, seluruh backend dikonsolidasikan melalui satu titik masuk [api/index.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/api/index.js) yang mengekspor instance Express dari [server/app.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/app.js).

#### Peta 15 Sub-Router Modular (`server/routes/`)

| File Router | Prefix Mount | Ruang Lingkup Fungsional |
| :--- | :--- | :--- |
| `auth.js` | `/api/auth`, `/api` | Login, logout, profil, ganti sandi, session-check, SSE session-stream, refresh token rotation |
| `dashboard.js` | `/api/dashboard` | Agregasi KPI Peserta, Koordinator, Administrator (paralel `Promise.all` penuh) |
| `attendance.js` | `/api/attendance`, `/api/participant/attendance` | Check-in/out GPS + selfie, izin/cuti multi-hari, pengaturan jam kerja, hari libur, lokasi kantor |
| `users.js` | `/api/users`, `/api/coordinator/participants` | Manajemen akun RBAC, profil binaan, progress, kunjungan lapangan, daftar koordinator |
| `peserta.js` | `/api/participant`, `/api/coordinator` | Akuisisi pekerja BPU, bukti bayar & sosialisasi, verifikasi pembayaran anti-self-approve |
| `grading.js` | `/api/grading` | Konfigurasi bobot/target/cutoff grade dinamis, input penilaian, kalkulasi skor & predikat |
| `scores.js` | `/api/participant/scores`, `/api/coordinator/scores` | Transkrip nilai, analisis statistik performa & distribusi grade |
| `batches.js` | `/api/admin/batches` | Manajemen gelombang (batch) & sinkronisasi peserta transaksional |
| `modules.js` | `/api/admin/modules` | Pengelolaan modul/komponen evaluasi pemagangan |
| `events.js` | `/api/events` | Kalender jadwal kegiatan, seminar, dan sosialisasi |
| `notifications.js` | `/api/notifications` | Notifikasi personal, broadcast terjadwal (Biasa / Sangat Penting), *dismissal tracking* |
| `forum.js` | `/api/forum` | Forum diskusi bimbingan antar peserta & koordinator |
| `documents.js` | `/api/documents`, `/api/participant/documents` | Unggah/unduh dokumen biner & penghitung unduhan |
| `admin.js` | `/api/admin`, `/api/coordinator` | Monitoring forensik, laporan, backup, geofence, pengaturan instansi & penandatangan sertifikat |
| `features.js` | `/api/features`, `/api` | Sertifikat HMAC/PQC/OCSP, AI Agent `/api/ai/ask`, Digital ID Card TOTP, Whistleblowing, Time-Bank, MBKM, Canary, PoW, RLS, BRIN, Sandbox, Telemetri, WhatsApp, FTS |

#### Automasi Terjadwal & Real-Time Streams
- **Vercel Cron ([vercel.json](file:///d:/Tugas%20Akhir/code/ProjectBPJS/vercel.json))**: Menjalankan `GET /api/cron/auto-absence` setiap hari pukul `11:00 UTC` (`18:00 WIB`), dilindungi `CRON_SECRET` atau JWT Admin, untuk mengeksekusi engine `runAutoAbsenceCheck` ([autoAbsenceManager.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/autoAbsenceManager.js)) yang menggunakan `pg_try_advisory_lock(84729201)` dan `INSERT ... ON CONFLICT DO NOTHING` (menghindari duplikat Alfa dan menghormati hari libur/cuti disetujui).
- **Server-Sent Events (SSE)**:
  - `/api/auth/session-stream`: Push *zero-latency kickout* instan saat akun login di perangkat lain.
  - `/api/coordinator/presence-stream`: Stream kehadiran real-time peserta binaan untuk koordinator.

---

### 2.4 Arsitektur Basis Data (Neon PostgreSQL, Pooling & Resilience)

Seluruh persistensi berada pada **Neon Cloud PostgreSQL** dengan 61 tabel (`neon_schema.sql`) serta skema *self-bootstrapping* (`ensureCoreSchema()` di [server/db.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/db.js)).

#### Kelompok 61 Tabel PostgreSQL

| Domain | Tabel Utama |
| :--- | :--- |
| **Identitas & Organisasi (6)** | `roles`, `users`, `batches`, `user_batches`, `placement_options`, `identity_duplicate_cases` |
| **Operasional & Evaluasi Magang (10)** | `attendance_records`, `leave_requests`, `modules`, `progress`, `scores`, `peserta`, `certificates`, `time_bank_ledger`, `events`, `documents` |
| **Komunikasi & Konten (6)** | `notifications`, `broadcast_messages`, `broadcast_dismissals`, `forum_topics`, `forum_messages`, `direct_messages`, `digital_brochures`, `knowledge_base_documents` |
| **Konfigurasi Sistem (7)** | `attendance_settings`, `holidays`, `grading_settings`, `bpu_rates`, `leave_settings`, `geofence_locations`, `system_settings` |
| **Keamanan, Kriptografi & Intrusi (15)** | `activity_logs`, `honeytoken_traps`, `jailed_ips`, `pg_shadow_tokens`, `storage_canary_traps`, `security_incident_alerts`, `refresh_token_families`, `refresh_token_reuse_logs`, `certificate_revocation_list`, `ephemeral_impersonation_sessions`, `user_anti_phishing_tokens`, `upload_tickets`, `pow_challenges`, `whistleblowing_reports`, `csp_violation_reports` |
| **Audit, Storage, & Observabilitas (15)** | `cdc_score_diffs`, `pending_approvals`, `report_logs`, `backup_logs`, `system_telemetry_logs`, `idempotency_keys`, `archived_messages`, `archived_activity_logs`, `tiered_storage_registry`, `tombstone_purge_logs`, `attendance_partition_registry`, `storage_deduplication_registry`, `staging_sandbox_snapshots`, `jsonb_overflow_attributes`, `whatsapp_notification_dispatches` |

#### Pola Ketahanan & Optimasi Basis Data
1. **Self-Healing Connection Pooler ([server/db.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/db.js#L35-L93))**:
   - Pool berukuran `max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 10000`, koneksi SSL TLS ke Neon.
   - Memantau setiap *leased client* via event `acquire`/`release`/`remove`; apabila koneksi ditahan > `20.000 ms` (potensi *connection leak*), monitor otomatis memanggil `client.release(true)` untuk memutus soket dan memulihkan slot pool.
2. **Database Circuit Breaker 3-State ([server/db.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/db.js#L99-L176))**:
   - State machine `CLOSED` → `OPEN` (setelah `5` kegagalan berturut-turut, *fast-fail* HTTP `503` selama `15 detik`) → `HALF_OPEN` (mengizinkan 1 query probe untuk pemulihan otomatis ke `CLOSED`).
3. **Query Cost Guard ([queryCostGuard.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/queryCostGuard.js))**:
   - Membatasi eksekusi query berat menggunakan `SET LOCAL statement_timeout` (default `2.500 ms`, dibatalkan otomatis dengan kode PostgreSQL `57014` jika melebihi budget, sekaligus mencatat *slow query* > `500 ms`).
4. **Efisiensi Penyimpanan & Indeks**:
   - **BRIN Indexes** pada kolom *append-only timestamp* untuk menghemat ukuran indeks (~88% dibanding B-Tree).
   - **Tiered Cold Storage Archival** ([archivalWorker.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/archivalWorker.js), [tieredStorage.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/tieredStorage.js)) memindahkan log/pesan lama ke tabel arsip.
   - **SHA-256 Storage Deduplication** ([fileDeduplicator.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/fileDeduplicator.js)) menghindari duplikasi byte berkas identik.
   - **Unique Constraints Anti-Race** (`idx_attendance_user_date_uniq`, `idx_progress_user_id_uniq`, `idx_user_batches_user_batch_uniq`, `idx_tiered_storage_entity_uniq`, `idx_broadcast_dismissal_uniq`).
   - **PostgreSQL Native Indonesian FTS** ([indonesianFts.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/indonesianFts.js)) berbasis `tsvector` untuk pencarian basis pengetahuan regulasi.

---

### 2.5 Arsitektur Multi-Provider AI Agent (`Tanya BPJSTK AI`)

Engine [bpjstkAgent.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/bpjstkAgent.js) menerapkan **3-Tier Failover Architecture** yang menjamin asisten AI selalu tersedia dengan akses data live berbasis RBAC:

1. **Tier 1 — Direct Google AI Studio (`GEMINI_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY`)**: Menggunakan `@ai-sdk/google` + `ToolLoopAgent` langsung ke Gemini tanpa bergantung kartu kredit gateway.
2. **Tier 2 — Vercel AI Gateway (`AI_GATEWAY_API_KEY` / `VERCEL_OIDC_TOKEN`)**: Failover otomatis ke gateway jika konfigurasi gateway aktif.
3. **Tier 3 — Autonomous Deterministic Planner Agent**: Apabila kedua provider LLM eksternal tidak dikonfigurasi, habis kuota, atau mengalami gangguan jaringan, sistem tetap menjawab akurat menggunakan planner lokal + pencarian FTS `knowledge_base_documents` + kalkulator tarif live `bpu_rates` + eksekusi 7 tool RBAC langsung ke PostgreSQL Neon.

---

## 3. Arsitektur Keamanan Berlapis (Defense-in-Depth)

### 3.1 Alur Pipeline Middleware Keamanan (15 Lapis)

Setiap request HTTP ke API melewati urutan middleware deterministik di [server/app.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/app.js) sebelum menyentuh logika bisnis:

```mermaid
sequenceDiagram
    autonumber
    participant C as Klien (Browser/PWA)
    participant MW1 as Lapis 1-6 (Correlation, Telemetry,<br/>Honeytoken, CSP/HSTS, Compression, RateLimit)
    participant MW2 as Lapis 7-13 (CORS, TLS FP, EdgeGeo,<br/>ETag, Maintenance, Deobfuscator, Idempotency)
    participant AUTH as Lapis 14-15 (JWT Auth, Single-Session,<br/>RBAC, DeviceGuard, HMAC, PoW)
    participant DB as Neon PostgreSQL (RLS + Merkle Audit)

    C->>MW1: HTTPS Request + Bearer JWT + Security Headers
    MW1->>MW1: Inject X-Correlation-ID & start hrtime
    MW1->>DB: Cek jailed_ips & Honeytoken Trap Path
    alt IP di-Jail / Sentuh Honeytoken
        MW1-->>C: 403 ACCESS_PROHIBITED_HONEYTOKEN (+ 24h DB Jail)
    end
    MW1->>MW1: Pasang CSP, HSTS, Permissions-Policy & cek Sliding-Window (200/min)
    MW1->>MW2: Lolos Perimeter
    MW2->>MW2: Cek TLS/Sec-CH-UA Fingerprint, Tag Geo, Cek 304 ETag, Maintenance Mode
    MW2->>MW2: Deobfuscate payload & verifikasi X-Idempotency-Key
    MW2->>AUTH: Lolos Transport
    AUTH->>DB: Verifikasi JWT, status Aktif, & current_session_token
    AUTH->>AUTH: Verifikasi Role (RBAC), x-device-fingerprint, HMAC Nonce/TimeDrift, PoW
    AUTH->>DB: Eksekusi Query (RLS Context + Parameterized SQL)
    DB-->>AUTH: Hasil Query + Catat Merkle Hash Chain Log
    AUTH-->>C: 200 OK (PII Masked sesuai UU PDP + Brotli/Gzip)
```

---

### 3.2 Layer 1 — Perimeter, HTTP Header Hardening & TLS Fingerprinting

| Kontrol Keamanan | Implementasi Aktual | File Sumber |
| :--- | :--- | :--- |
| **Penyembunyian Stack** | `app.disable('x-powered-by')` mencegah *technology fingerprinting* Express | [server/app.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/app.js#L53) |
| **Content Security Policy (CSP)** | `default-src 'self'`, `frame-ancestors 'self'`, `base-uri 'self'`, `form-action 'self'`, pelaporan pelanggaran ke `report-uri /api/security/csp-report` | [securityHeaders.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/securityHeaders.js#L4-L18) |
| **Permissions-Policy Strict** | `camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), display-capture=(self)` | [securityHeaders.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/securityHeaders.js#L21-L24) |
| **HSTS & Clickjacking** | `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` | [securityHeaders.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/securityHeaders.js#L27-L40) |
| **Cross-Origin Isolation** | `Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Resource-Policy: same-site` | [securityHeaders.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/securityHeaders.js#L42-L43) |
| **TLS / JA3 / JA4 Consistency Guard** | Menghasilkan *deterministic fingerprint* SHA-256 (`httpVersion\|method\|sortedHeaderKeys`), mendeteksi 11 signature alat scraper (`curl/`, `python-requests`, `scrapy`, `go-http-client`, dll.), serta memeriksa konsistensi browser Chrome vs header `sec-ch-ua` & `sec-fetch-mode` (`x-strict-enforce-tls` → HTTP `403`) | [tlsFingerprintMiddleware.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/tlsFingerprintMiddleware.js) |
| **Distributed Tracing & Edge Geo** | Menyuntikkan `X-Correlation-ID` pada setiap request & menandai lokasi jaringan via `X-Edge-Geo-Tagged` | [correlationMiddleware.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/correlationMiddleware.js), [edgeGeoTagger.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/edgeGeoTagger.js) |

---

### 3.3 Layer 2 — Anti-Abuse, Rate Limiting, PoW, Honeytoken & Canary Traps

1. **Sliding-Window Rate Limiter & Brute-Force IP Jailing ([rateLimiter.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/rateLimiter.js))**:
   - Batas global: **200 request / menit / IP** (mengembalikan `429 RATE_LIMIT_EXCEEDED` + header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`).
   - **Auto IP Jail**: Jika 1 IP gagal autentikasi **10 kali dalam 15 menit**, IP otomatis di-jail selama **30 menit** (`403 IP_JAILED`, `X-Jail-Status: ACTIVE`).
2. **Per-Account Brute-Force Lockout ([auth.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/routes/auth.js#L21-L57))**:
   - Pasangan `IP + unique_id` yang gagal login **5 kali** langsung dikunci selama **15 menit** (`429 Too Many Requests`).
3. **Cryptographic Proof-of-Work Challenge-Response ([powRateLimiter.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/powRateLimiter.js) & [powSolver.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/powSolver.js))**:
   - Menerbitkan tantangan SHA-256 (`prefix` 12-byte random + `difficulty` 1–6 digit nol di awal hash, TTL `180s`) yang disimpan secara durable di tabel PostgreSQL `pow_challenges`.
   - Verifikasi menggunakan *atomic SQL consume* (`UPDATE pow_challenges SET used = TRUE WHERE challenge_id = $1 AND used = FALSE`) agar aman di lingkungan serverless multi-instance Vercel dan anti-replay.
4. **Early Intrusion Honeytoken Traps ([honeytokenMiddleware.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/honeytokenMiddleware.js))**:
   - Memasang **17 endpoint jebakan** (`/wp-admin`, `/wp-login.php`, `/phpmyadmin`, `/.env`, `/.git/config`, `/database_dump.sql`, `/api/v1/debug-db`, `/api/pg_shadow_tokens`, dll.) serta deteksi probe SQLi terhadap tabel umpan `pg_shadow_tokens`.
   - Penyerang yang menyentuh jalur jebakan otomatis dicatat ke `honeytoken_traps`, di-ban **24 jam** di tabel PostgreSQL `jailed_ips` (dengan cache lokal 15 detik), dan memicu `dispatchIncidentAlert` tingkat `CRITICAL`.
5. **Decoy File Canary Traps ([canaryStorage.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/canaryStorage.js))**:
   - Endpoint umpan `/storage/confidential/:filename` dan `/api/storage/canary/:filename` menyajikan berkas PDF/CSV umpan bertanda *CanaryToken*, mencatat IP & User-Agent ke `storage_canary_traps` dan `activity_logs`, serta mengirim peringatan eksfiltrasi `CRITICAL`.

---

### 3.4 Layer 3 — Autentikasi, Manajemen Sesi, Single-Session & RBAC

| Mekanisme | Detail Implementasi | File Sumber |
| :--- | :--- | :--- |
| **Password Hashing & Anti-Enumeration** | Verifikasi sandi dengan `bcryptjs`. Apabila `unique_id` tidak ditemukan, server tetap menjalankan `bcrypt.compare(password, DUMMY_HASH)` agar waktu respons konstan (*constant-time*) sehingga penyerang tidak dapat menebak akun terdaftar. | [server/routes/auth.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/routes/auth.js#L25-L108) |
| **JWT HS256 & Verifikasi Status Live** | Token ditandatangani dengan `JWT_SECRET` (masa berlaku `7 hari`). Setiap request terproteksi memverifikasi keberadaan pengguna & memastikan `status === 'Aktif'` langsung ke DB. | [server/middleware/auth.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/auth.js#L17-L74) |
| **Single-Session & Zero-Latency Kickout** | Setiap login menghasilkan `sessionToken = crypto.randomUUID()` baru yang menimpa `users.current_session_token`. Sesi lama langsung diputus di 4 kanal: (1) Server-side token mismatch (`401 CONCURRENT_LOGIN_DETECTED`), (2) SSE Push `/api/auth/session-stream`, (3) Cross-tab `BroadcastChannel`, (4) `window.storage` listener + fallback polling 10 detik. | [auth.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/auth.js#L51-L60), [deviceGuard.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/deviceGuard.js#L48-L79), [AuthContext.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/context/AuthContext.jsx#L183-L282) |
| **Device Fingerprint Hijacking Guard** | Header `x-device-fingerprint` dari [deviceFingerprint.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/deviceFingerprint.js) dicocokkan terhadap sidik jari sesi aktif. Perubahan sidik jari mendadak memicu alert `SECURITY_ALERT_SESSION_HIJACK` ke Merkle Audit Log dan mengembalikan `401 SESSION_HIJACK_DETECTED`. | [deviceGuard.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/deviceGuard.js#L81-L130) |
| **Dynamic Inactivity Auto-Logout** | Pelacakan aktivitas murni lokal (*zero network heartbeat*, default 15 menit, dapat diubah Admin melalui `attendance_settings.inactivity_timeout_minutes`). Memblokir request baru & otomatis mengarahkan ke `/login?reason=idle_timeout` bila idle melewati batas. | [AuthContext.jsx](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/context/AuthContext.jsx#L105-L180), [api.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/services/api.js#L31-L43) |
| **Refresh Token Family & Reuse Detection** | Tabel `refresh_token_families` & `refresh_token_reuse_logs` melacak rotasi refresh token; penggunaan ulang token lama langsung mencabut seluruh keluarga token sesi (*token theft containment*). | `server/routes/features.js`, `neon_schema.sql` |
| **RBAC 3-Role & Anti-IDOR** | Middleware `requireRole(...)` memvalidasi peran berdasarkan `role_name` & `role_id` (`1: Peserta`, `2: Koordinator`, `3: Administrator`). Endpoint sensitif memverifikasi kepemilikan data (`req.user.user_id` & `coordinator_id`), memblokir *self-approval* pembayaran BPU oleh peserta, dan mewajibkan `x-security-pin` / otorisasi sandi untuk aksi destruktif/penerbitan sertifikat. | [auth.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/auth.js#L88-L117), `server/routes/peserta.js`, `server/routes/admin.js` |
| **Zero-Trust Ephemeral Impersonation** | Admin dapat mengaudit akun pengguna selama maksimal **15 menit** (`imp_` + 24-byte random hex), wajib mengisi alasan minimal 5 karakter, dicatat pada `ephemeral_impersonation_sessions` lengkap dengan `session_audit_log`, dan dapat diakhiri seketika. | [ephemeralImpersonation.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/ephemeralImpersonation.js) |
| **Protected DB Init & Maintenance Bypass** | Endpoint `/api/init-db` diblokir total kecuali membawa `x-init-key` yang cocok dengan `process.env.INIT_DB_KEY`. Mode pemeliharaan (`maintenanceMiddleware.js`) memblokir non-admin (`503 MAINTENANCE_MODE_ACTIVE`) namun tetap mengizinkan Administrator masuk untuk pemulihan. | [server/app.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/app.js#L189-L198), [maintenanceMiddleware.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/maintenanceMiddleware.js) |

---

### 3.5 Layer 4 — Integritas Transaksi, Anti-Replay & Anti-Fraud Lapangan

1. **Time-Stamped HMAC-SHA256 Request Signing ([hmacVerifyMiddleware.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/hmacVerifyMiddleware.js) & [requestSigner.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/requestSigner.js))**:
   - Kanonikalisasi payload: `METHOD:URL:TIMESTAMP:NONCE:JSON_BODY`.
   - **Time-Drift Check**: Menolak request jika selisih waktu klien–server > `120.000 ms` (2 menit) → `403 REQUEST_TIMESTAMP_EXPIRED`.
   - **Anti-Replay Nonce Cache**: Nonce hanya berlaku 1 kali dalam jendela 2 menit → pengulangan paket langsung ditolak `403 REPLAY_ATTACK_DETECTED`.
   - **Timing-Safe Verification**: Perbandingan tanda tangan memakai `crypto.timingSafeEqual` untuk mencegah *timing side-channel attacks*.
2. **Idempotency Key Engine ([idempotencyMiddleware.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/idempotencyMiddleware.js))**:
   - Header `X-Idempotency-Key` disimpan di tabel `idempotency_keys` sehingga klik ganda atau retry jaringan buruk tidak menciptakan transaksi presensi/pembayaran ganda.
3. **Polymorphic Request Deobfuscation ([payloadDeobfuscator.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/payloadDeobfuscator.js) & [payloadObfuscator.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/payloadObfuscator.js))**:
   - Mendukung dekripsi/deobfuskasi payload sensitif dengan *ephemeral salt* (`x-payload-obfuscated`, `x-ephemeral-salt`, `x-payload-timestamp`).
4. **Sistem Anti-Fraud Presensi & Lapangan**:
   - **Geofencing Multi-Titik (Haversine)**: Validasi koordinat GPS terhadap radius resmi kantor/titik lapangan (`geofence_locations`) + deteksi lokasi palsu (*mock GPS*).
   - **NTP Authoritative TrueTime ([trueTime.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/trueTime.js) & [jakartaTime.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/jakartaTime.js))**: Waktu presensi dan batas terlambat mengacu pada jam server authoritative `Asia/Jakarta` (WIB), kebal manipulasi jam perangkat pengguna.
   - **Liveness Selfie & Forensic Watermarking ([photoSanitizer.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/photoSanitizer.js))**: Menangkap swafoto kamera langsung, memverifikasi sensor gerak perangkat (`SensorMotionChecker`), membersihkan metadata EXIF berbahaya, dan menyematkan watermark kriptografis + timestamp.
   - **Impossible Travel Velocity Detector ([velocityDetector.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/velocityDetector.js))**: Menghitung kecepatan perpindahan geografis antar login/presensi berturut-turut untuk mendeteksi pemalsuan lokasi atau berbagi akun lintas kota.
   - **Network Proximity Telemetry ([networkProximityValidator.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/networkProximityValidator.js))**: Verifikasi sinyal proksimitas jaringan operasional.
   - **Signed Upload Tickets (`upload_tickets`)**: Penerbitan tiket unggah ber-signature dan berbatas waktu (`expires_at`, `used = FALSE`) untuk mencegah unggah tanpa otorisasi.

---

### 3.6 Layer 5 — Kriptografi Lanjut, Sertifikasi PQC, OCSP & Merkle Audit Chain

| Subsistem Kriptografi | Algoritma & Standar | Mekanisme Proteksi | File Sumber |
| :--- | :--- | :--- | :--- |
| **Merkle Hash Chain Audit Trail** | `SHA-256`, `GENESIS_HASH = '0'*64`, PostgreSQL `pg_advisory_xact_lock(84729333)` | Setiap baris `activity_logs` menyegel `prev_hash\|#\|user_id\|#\|activity_type\|#\|details\|#\|isoTs`. Verifikasi 2 lapis mendeteksi baris tanpa hash (`UNHASHED_RECORD_DETECTED`), penghapusan/penyisipan baris (`LOG_CHAIN_BROKEN`), perubahan isi langsung di DB (`LOG_CONTENT_TAMPERED`), inflasi skor/progress di luar `[0,100]`, serta eskalasi `role_id` ilegal. | [merkleAudit.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/merkleAudit.js) |
| **Sertifikat Resmi & Anti-Fraud** | `HMAC-SHA256`, aturan `1 Peserta = 1 Sertifikat`, otorisasi kata sandi Koordinator | Mencegah penerbitan sertifikat ganda (`400`). Koreksi wajib melalui alur *Reissue Request* yang diverifikasi Administrator untuk menghapus bersih data lama sebelum terbit ulang. Verifikasi publik di `/verify-certificate/:certNumber`. | [cryptoSign.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/cryptoSign.js), `server/routes/features.js` |
| **Post-Quantum Hybrid Signing (PQC)** | Hybrid Classical (`Ed25519/HMAC-SHA256`) + **NIST FIPS 204 ML-DSA-65 (Dilithium3)** (`SHA3-256` & `SHA3-512`, dimensi lattice `6×5`, Security Level 3 192-bit) | Memberikan segel hibrida tahan komputasi klasik maupun kuantum dengan verifikasi `crypto.timingSafeEqual`. | [pqcCrypto.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/pqcCrypto.js) |
| **OCSP & CRL Real-Time** | **RFC 6960 (OCSP)** & **RFC 5280 (CRL v2)**, HMAC-SHA256 responder signature | Memeriksa status pencabutan sertifikat (`GOOD` vs `REVOKED`) secara real-time terhadap tabel `certificate_revocation_list`. | [ocspManager.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/ocspManager.js) |
| **Digital ID Card Rolling QR** | TOTP-style **60-detik** `HMAC-SHA256` (`userId:uniqueId:timeStep`, 24-hex) + toleransi 1 step skew + `timingSafeEqual` | QR Code berputar otomatis tiap 60 detik agar tangkapan layar (*screenshot*) ID Card tidak dapat dipalsukan atau dipakai ulang di lapangan. | [dynamicIdQr.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/dynamicIdQr.js) |
| **Zero-Knowledge Encrypted Backup** | WebCrypto **`AES-256-GCM`** + **`PBKDF2-SHA256`** (`100.000` iterasi, 16-byte salt, 12-byte IV) + `SHA-256` plaintext checksum | Enkripsi & dekripsi berkas `.zkbak` dilakukan **100% di browser klien**; server tidak pernah melihat passphrase admin. | [cryptoBackup.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/cryptoBackup.js) |
| **CDC Diff & Whistleblowing** | Immutable score diff (`cdc_score_diffs`) & Blind Ticketing (`WB-YYYY-XXXXXX`) | Mencatat setiap perubahan nilai (sebelum/sesudah) & memungkinkan laporan pelanggaran anonim tanpa membocorkan identitas pelapor. | [cdcDiff.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/cdcDiff.js), `server/routes/features.js` |

---

### 3.7 Layer 6 — Privasi & Kepatuhan UU PDP (UU No. 27 Tahun 2022)

1. **Native PostgreSQL Row-Level Security / RLS ([rlsManager.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/rlsManager.js))**:
   - Mengaktifkan `ENABLE ROW LEVEL SECURITY` beserta kebijakan isolasi `policy_isolate_<table>` pada 4 tabel multi-tenant utama: `attendance_records`, `leave_requests`, `scores`, dan `peserta`.
   - Helper `withRlsContext(userId, isAdmin, callback)` mengikat sesi transaksi PostgreSQL dengan `set_config('app.current_user_id', ..., true)` dan `set_config('app.is_admin', ..., true)` untuk isolasi data langsung di level mesin database.
2. **HMAC-SHA256 Blind Indexing ([blindIndex.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/blindIndex.js))**:
   - Menghitung indeks buta deterministik satu arah (`32-char hex HMAC-SHA256`) pada `peserta.nik_blind_index` sehingga pencarian eksak NIK dapat dilakukan tanpa mengekspos atau mengindeks plaintext NIK.
3. **Dynamic PII Masking ([pdpMasking.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/pdpMasking.js) & [src/utils/pdpMasking.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/pdpMasking.js))**:
   - Menyembunyikan data pribadi sensitif secara otomatis bagi non-Administrator (`NIK: 320101******7890`, `HP: 0812****7890`, `Email: a***n@bpjstk.go.id`) serta dilengkapi kelas CSS `.pii-masked` (*blur-to-reveal on hover*) untuk melindungi privasi dari *shoulder surfing*.
4. **Cryptographic Tombstone Erasure ([tombstonePurger.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/tombstonePurger.js))**:
   - Mendukung hak penghapusan data pribadi (*Right to Erasure*) dengan pencatatan bukti pemusnahan di `tombstone_purge_logs`.
5. **Email Authenticity Governance ([emailBimiManager.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/emailBimiManager.js))**:
   - Audit kepatuhan kebijakan `DMARC (p=reject)`, `DKIM`, dan `BIMI (v=BIMI1)` guna mencegah *email spoofing* mengatasnamakan BPJS Ketenagakerjaan.

---

### 3.8 Layer 7 — Keamanan Sisi Klien (Client-Side Runtime Guard) & Guardrail AI

1. **Client-Side Runtime Anti-Tamper & DOM Integrity Guard ([runtimeIntegrityGuard.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/src/utils/runtimeIntegrityGuard.js))**:
   - **Native API Monkey-Patch Detector** (interval 15 detik): Memverifikasi `window.fetch` tidak dibajak dan `navigator.geolocation.getCurrentPosition` tidak dimodifikasi oleh ekstensi *mock GPS*.
   - **DOM Script Injection Blocker (`MutationObserver`)**: Menghapus otomatis setiap elemen `<script>` eksternal yang tidak berasal dari `window.location.origin`, `blob:`, `jsdelivr.net`, atau `googleapis.com`, lalu melaporkan insiden ke `/api/security/tamper-alert`.
   - **Subresource Integrity Generator ([sriGenerator.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/sriGenerator.js))**: Mendukung verifikasi hash SRI aset statis.
2. **Keamanan & RBAC Guardrails pada AI Agent ([bpjstkAgent.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/utils/bpjstkAgent.js))**:
   - **Strict Role-Scoped Tool Injection**: Tool yang diikat ke sesi AI bergantung mutlak pada `req.user` terverifikasi JWT dari server—bukan input teks pengguna:
     - *Peserta* hanya dapat memanggil tool miliknya sendiri (`get_my_internship_summary`, `calculate_bpu_contribution`, `search_bpjstk_regulations`, dll.).
     - *Koordinator* hanya dapat mencari status peserta binaan di bawah `coordinator_id`-nya (`search_mentee_status`).
     - *Administrator* memperoleh akses tool agregasi sistem.
   - **Schema Validation**: Setiap parameter tool divalidasi ketat dengan **Zod `4.6.7`**, seluruh query SQL di dalam tool menggunakan *parameterized queries* (`$1, $2`), dan tidak ada tool mutasi destruktif yang dibuka ke model LLM.

---

## 4. Matriks Ancaman & Mitigasi (OWASP & Domain BPJSTK)

| Kategori Ancaman | Skenario Serangan | Mekanisme Mitigasi di Intelly BPJSTK | File Implementasi |
| :--- | :--- | :--- | :--- |
| **A01 — Broken Access Control / IDOR** | Peserta mencoba mengakses nilai/presensi peserta lain atau menyetujui sendiri pembayaran BPU | `authenticateToken` + `requireRole` + pengecekan kepemilikan `user_id`/`coordinator_id` + PostgreSQL RLS + blokir *self-approve* BPU | `middleware/auth.js`, `utils/rlsManager.js`, `routes/peserta.js` |
| **A02 — Cryptographic Failures** | Kebocoran sandi, pemalsuan sertifikat, backup terbuka | `bcryptjs`, HMAC-SHA256, PQC Hybrid ML-DSA-65, AES-256-GCM Zero-Knowledge Backup (`PBKDF2 100k`), HSTS 1 tahun | `routes/auth.js`, `utils/pqcCrypto.js`, `src/utils/cryptoBackup.js` |
| **A03 — Injection (SQLi / XSS)** | Injeksi SQL pada form pencarian / injeksi `<script>` DOM | 100% *Parameterized SQL* (`$1, $2`), React auto-escaping, CSP strict, `MutationObserver` script blocker, Honeytoken `pg_shadow_tokens` | `server/db.js`, `securityHeaders.js`, `runtimeIntegrityGuard.js`, `honeytokenMiddleware.js` |
| **A04 — Insecure Design (Fraud Magang)** | Fake GPS, ubah jam HP, sertifikat ganda, foto galeri palsu | Haversine Geofence, NTP TrueTime WIB, Liveness Selfie + Sensor Motion + Watermark, Impossible Travel Velocity, aturan 1 Peserta = 1 Sertifikat + OCSP | `photoSanitizer.js`, `trueTime.js`, `velocityDetector.js`, `ocspManager.js` |
| **A05 — Security Misconfiguration** | Pengungkapan teknologi, init-db publik, clickjacking | `x-powered-by` nonaktif, `INIT_DB_KEY` wajib untuk `/init-db`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy` ketat | `server/app.js`, `securityHeaders.js` |
| **A07 — Auth & Session Hijacking** | Credential stuffing, pencurian JWT, login ganda, sesi idle | Rate limit 200/min, Lockout 5× (15m), IP Jail 10× (30m), PoW SHA-256, Single-Session SSE Kickout, Device Fingerprint Guard, Idle Auto-Logout, Refresh Token Reuse Detection | `rateLimiter.js`, `powRateLimiter.js`, `deviceGuard.js`, `AuthContext.jsx` |
| **A08 — Data & Log Tampering** | Oknum mengubah skor atau menghapus log langsung di database | Append-Only Merkle Hash Chain SHA-256 (`pg_advisory_xact_lock`) + Layer-2 Anomaly Cross-Check + CDC Score Diffs + HMAC Request Signing Anti-Replay | `merkleAudit.js`, `cdcDiff.js`, `hmacVerifyMiddleware.js` |
| **A09 — Insufficient Logging & Monitoring** | Intrusi / scraping / eksfiltrasi tidak terdeteksi | 17 Honeytoken Traps, Decoy File Canary Traps, TLS/JA4 Scraper Detector, Distributed `X-Correlation-ID`, Telemetry Tracker, Incident Alerting | `honeytokenMiddleware.js`, `canaryStorage.js`, `tlsFingerprintMiddleware.js`, `incidentNotifier.js` |
| **A10 — Availability & DoS** | Banjir request, query lambat mematikan DB, koneksi pool bocor | Sliding-Window Rate Limiter, Database Circuit Breaker (`5 fails -> 15s OPEN`), Query Cost Guard (`2.5s statement_timeout`), Self-Healing Pooler (`20s` auto-drain) | `server/db.js`, `queryCostGuard.js`, `rateLimiter.js` |
| **Privasi (UU PDP No. 27/2022)** | Eksposur NIK, telepon, email & hak penghapusan data | Dynamic PII Masking (backend + CSS `.pii-masked`), HMAC Blind Index `nik_blind_index`, Tombstone Erasure | `pdpMasking.js`, `blindIndex.js`, `tombstonePurger.js` |

---

## 5. Manajemen Rahasia (Environment Variables) & Hardening Produksi

Untuk lingkungan produksi (**Vercel Project Settings → Environment Variables**), pastikan seluruh variabel rahasia berikut dikonfigurasi dengan nilai acak kuat (minimal 32–64 byte hex) agar tidak memakai nilai fallback pengembangan lokal:

| Variabel Environment | Wajib | Fungsi Keamanan / Arsitektur |
| :--- | :---: | :--- |
| `DATABASE_URL` | **Wajib** | Connection string Neon PostgreSQL Pooler dengan `?sslmode=require` |
| `JWT_SECRET` | **Wajib** | Kunci rahasia penandatanganan JWT HS256 (wajib unik & rotasi berkala) |
| `HMAC_SHARED_SECRET` | **Wajib** | Kunci bersama HMAC-SHA256 untuk anti-replay request signing |
| `BLIND_INDEX_SECRET` | **Wajib** | Salt rahasia HMAC-SHA256 untuk `nik_blind_index` (UU PDP) |
| `PQC_MASTER_SEED` | **Wajib** | Master seed deterministik untuk tanda tangan sertifikat PQC Hybrid ML-DSA-65 |
| `ID_CARD_SECRET_KEY` | **Wajib** | Kunci rahasia rolling TOTP 60-detik QR Digital ID Card |
| `INIT_DB_KEY` | **Wajib** | Kunci administratif pelindung endpoint `/api/init-db` |
| `CRON_SECRET` | **Wajib** | Bearer token otorisasi Vercel Cron `/api/cron/auto-absence` |
| `GEMINI_API_KEY` | Disarankan | Kunci Google AI Studio untuk Tier-1 `Tanya BPJSTK AI` |
| `AI_GATEWAY_API_KEY` | Opsional | Kunci fallback Tier-2 Vercel AI Gateway |
| `POW_BYPASS_SECRET` | Opsional | Rahasia bypass PoW khusus untuk *automated CI/E2E runner* (jangan ekspos ke klien) |

### Catatan Hardening Lanjutan yang Direkomendasikan untuk Skala Enterprise Nasional
1. **Strict CORS Origin Whitelist**: Pada [server/app.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/app.js#L86-L88), `origin: true` mempermudah preview deployment Vercel; untuk lingkungan produksi instansi tertutup, kunci ke daftar domain resmi (`['https://project-bpjs.vercel.app', 'https://portal.bpjsketenagakerjaan.go.id']`).
2. **CSP Nonce-Based**: Pertimbangkan menyingkirkan `'unsafe-inline'`/`'unsafe-eval'` dari `script-src` di [securityHeaders.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/middleware/securityHeaders.js#L8) dengan memanfaatkan nonce per-request pada edge proxy.
3. **Distributed Redis Rate Limit Store**: `rateLimiter.js` dan `seenNonces` pada `hmacVerifyMiddleware.js` saat ini menyimpan state in-memory per instance serverless; menambahkan store terpusat (seperti Upstash Redis) akan menyinkronkan rate-limit dan anti-replay nonce secara global lintas region/instance Vercel (catatan: `jailed_ips`, `pow_challenges`, `idempotency_keys`, dan `current_session_token` **sudah durable di PostgreSQL**).
4. **TLS Certificate Verification DB**: Pada [server/db.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/server/db.js#L20-L22), ubah `ssl: { rejectUnauthorized: false }` menjadi verifikasi CA penuh (`sslmode=verify-full` dengan CA root Neon) guna menghilangkan peringatan keamanan `pg-connection-string`.

---

## 6. Verifikasi & Audit Pengujian Keamanan End-to-End

Seluruh arsitektur dan kontrol keamanan di atas diverifikasi secara otomatis melalui test suite [scripts/test_e2e.js](file:///d:/Tugas%20Akhir/code/ProjectBPJS/scripts/test_e2e.js) yang mengeksekusi **92 skenario pengujian lintas 10 tahap** langsung terhadap API server dan Neon Cloud PostgreSQL:

| Tahap Pengujian | Cakupan Arsitektur & Keamanan yang Diverifikasi | Status |
| :--- | :--- | :---: |
| **Tahap 1 — Infrastruktur** | `/api/health` (DB + Circuit Breaker `CLOSED`), `X-Correlation-ID`, `X-Content-Type-Options: nosniff` | **PASS** |
| **Tahap 2 — Autentikasi & Multi-Role** | Proteksi kredensial salah (`401`), Login Admin/Koordinator/Peserta, validasi sesi aktif | **PASS** |
| **Tahap 3 — Alur Administrator** | Telemetri P95, BRIN Index (~88.4% hemat), Zstandard log, **Merkle Hash Chain UTUH & VALID**, Geofence, Tarif BPU, Broadcast | **PASS** |
| **Tahap 4 — Sertifikasi & Anti-Fraud** | Early Warning Drop-Off, Sertifikat HMAC-SHA256, **Blokir Sertifikat Ganda (`400`)**, Reissue Request + Admin Purge, Verifikasi Publik | **PASS** |
| **Tahap 5–7 — Peserta, Privasi & Kriptografi** | NTP TrueTime WIB, Whistleblowing Blind Ticketing, PII Masking UU PDP, Blind Indexing, PQC Hybrid ML-DSA-65, PoW Challenge-Response, Honeytoken & Canary Traps, RLS Policy Enforcement, Query Cost Guard | **PASS** |
| **Tahap 8 — Resilient Web & Field Ops** | Idempotency Key, PWA Background Sync, SSE Presence Stream, Cache Fallback, Edge Geo Tagging, Digital ID Card Rolling QR, Dossier PDF | **PASS** |
| **Tahap 9 — Continuity & Cybersecurity** | Time-Bank, MBKM Converter, Kuota Cuti, Auto-Alfa Engine, **OCSP RFC 6960 (`GOOD`/`REVOKED`)**, **Zero-Trust Ephemeral Impersonation**, Email DMARC/DKIM/BIMI, WhatsApp Webhook, Duplicate Identity, Indonesian FTS, SHA-256 Deduplication, Zero-Copy Staging Sandbox | **PASS** |
| **Tahap 10 — Audit Regresi & Hardening** | Auto-Absence Cron, Transactional Batch Sync, Multi-Day Leave Override, Real Binary Document Download, **IDOR (`403`), Security PIN (`401`/`403`), Password Policy (`400`), Anti Self-Approve BPU**, Forensic Audit Logs, dan **RBAC Multi-Tool AI Agent** | **PASS** |

> **Rekapitulasi Pengujian Terakhir**: **92 / 92 PASS (`0` gagal)** — `npm run build` sukses dengan **0 error**.

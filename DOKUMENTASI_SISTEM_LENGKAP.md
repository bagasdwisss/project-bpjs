# Dokumentasi Menyeluruh Sistem Informasi Absensi, Penilaian, Akuisisi BPU, dan Pemagangan BPJS Ketenagakerjaan (`ProjectBPJS`)

> **Versi Dokumen:** 1.0 (Produksi & Enterprise Grade)  
> **Nama Aplikasi:** Intelly BPJSTK — Sistem Informasi Absensi, Penilaian, dan Operasional Pemagangan BPJS Ketenagakerjaan  
> **Arsitektur:** React 19 + Vite (SPA/PWA) • Express 5 Serverless API • Neon Serverless PostgreSQL • Multi-Tool AI Agent (`Vercel AI SDK v7` + `@ai-sdk/google`) • Vercel Cloud Hosting  

---

## Daftar Isi

1. [Ringkasan Eksekutif & Tujuan Sistem](#1-ringkasan-eksekutif--tujuan-sistem)
2. [Arsitektur Sistem & Tech Stack](#2-arsitektur-sistem--tech-stack)
3. [Struktur Direktori & Organisasi Kode](#3-struktur-direktori--organisasi-kode)
4. [Sistem Peran & Hak Akses (Multi-Role RBAC)](#4-sistem-peran--hak-akses-multi-role-rbac)
5. [Rincian Lengkap Fitur Bisnis & Operasional](#5-rincian-lengkap-fitur-bisnis--operasional)
6. [BPJSTK Smart Agent (Arsitektur Multi-Tool AI Agent)](#6-bpjstk-smart-agent-arsitektur-multi-tool-ai-agent)
7. [Arsitektur Keamanan Siber, Kepatuhan UU PDP & Forensik](#7-arsitektur-keamanan-siber-kepatuhan-uu-pdp--forensik)
8. [Skema Basis Data Neon PostgreSQL & Rekayasa Performa](#8-skema-basis-data-neon-postgresql--rekayasa-performa)
9. [Katalog Modular API Endpoints](#9-katalog-modular-api-endpoints)
10. [Sistem Desain UI/UX, Responsivitas & Ketahanan Offline (PWA)](#10-sistem-desain-uiux-responsivitas--ketahanan-offline-pwa)
11. [Instalasi, Konfigurasi Environment, Deployment Vercel & Pengujian E2E](#11-instalasi-konfigurasi-environment-deployment-vercel--pengujian-e2e)

---

## 1. Ringkasan Eksekutif & Tujuan Sistem

**Sistem Informasi Absensi dan Penilaian BPJS Ketenagakerjaan (`ProjectBPJS` / Intelly BPJSTK)** adalah platform web *full-stack* tingkat *enterprise* yang dirancang untuk mengelola seluruh siklus operasional program pemagangan dan pelatihan di lingkungan BPJS Ketenagakerjaan — mulai dari presensi harian berbasis geolokasi dan swafoto, pelaporan akuisisi kepesertaan Pekerja Bukan Penerima Upah (BPU), penilaian progres dan modul, hingga penerbitan sertifikat digital resmi yang dapat diverifikasi secara publik melalui kode QR kriptografis.

### Permasalahan yang Diselesaikan
1. **Integritas Presensi Lapangan & Kantor:** Mencegah manipulasi jam perangkat (*clock tampering*), pemalsuan lokasi (*Fake GPS*), dan penggunaan foto ulang melalui sinkronisasi jam server (NTP), validasi radius multi-titik (*geofencing*), swafoto langsung (*liveness*) ber-watermark kriptografis, serta penegakan **Auto-Alfa** otomatis.
2. **Transparansi Akuisisi BPU & Penilaian:** Menghubungkan capaian lapangan peserta (Kunjungan BPU, Akuisisi BPU, Kunjungan PU, Video Viralisasi, Seminar, Sosialisasi) langsung ke kalkulasi skor berbobot dinamis dan sistem peringatan dini (*Early Warning Drop-Off*).
3. **Anti-Fraud Sertifikat Kelulusan:** Menerapkan aturan ketat **1 Peserta = 1 Sertifikat**, otorisasi kata sandi koordinator, protokol koreksi/reissue berbasis persetujuan Administrator (*hapus bersih dari database*), segel tanda tangan digital **HMAC-SHA256 / PQC Hybrid**, serta daftar pencabutan sertifikat (**OCSP/CRL**).
4. **Asistensi Regulasi & Data Live Berbasis AI:** Menyediakan **Tanya BPJSTK AI (`BPJSTK Smart Agent`)** yang mampu menjawab regulasi 5 Program BPJSTK, menyimulasikan iuran BPU menggunakan tarif live dari database, serta menampilkan data operasional pengguna sesuai hak akses RBAC.
5. **Keamanan & Skalabilitas Serverless:** Dirancang agar 100% kompatibel dengan **Vercel Serverless Functions (Hobby/Pro Plan)** menggunakan pola *Single Consolidated Serverless Function* (`api/index.js`) dan **Neon Serverless PostgreSQL**, dilengkapi pertahanan siber berlapis (*defense-in-depth*) dan kepatuhan **UU PDP No. 27 Tahun 2022**.

---

## 2. Arsitektur Sistem & Tech Stack

### Diagram Arsitektur High-Level

```mermaid
flowchart TD
    subgraph Client ["Client Layer (Browser / Mobile PWA)"]
        UI["React 19 + Vite + Tailwind CSS v4"]
        SecClient["Client Security & Offline Utils\n(TrueTime NTP, Device FP, PoW Solver,\nIndexedDB Offline Queue, Photo Sanitizer)"]
        UI <--> SecClient
    end

    subgraph Edge ["Vercel Edge & Hosting"]
        CDN["Vercel Global CDN\n(Immutable Assets + SPA Rewrite)"]
        Cron["Vercel Cron Job\n(0 11 * * * UTC -> /api/cron/auto-absence)"]
    end

    subgraph Backend ["Serverless API Layer (api/index.js -> server/app.js)"]
        MW["15-Layer Enterprise Middleware Pipeline\n(Correlation ID, Honeytoken, CSP/HSTS, Compression,\nRate Limiter, TLS/JA3 Guard, Edge Geo, ETag 304,\nMaintenance, Deobfuscator, Idempotency)"]
        Routes["15 Modular Express 5 Routers\n(Auth, Attendance, Users, Peserta, Grading,\nScores, Batches, Modules, Events, Documents,\nForum, Notifications, Dashboard, Admin, Features)"]
        AI["BPJSTK Smart Agent\n(ToolLoopAgent + 7 RBAC Tools)"]
        DBPool["Self-Healing PG Pool +\nDatabase Circuit Breaker"]
        MW --> Routes
        Routes --> AI
        Routes --> DBPool
        AI --> DBPool
    end

    subgraph External ["External & Data Services"]
        Neon[("Neon Serverless PostgreSQL\n61 Tabel • 5 Views • 1 Materialized View\nBRIN, Partial Index, GIN FTS, RLS")]
        LLM["Google AI Studio (Gemini 2.5 Flash)\n/ Vercel AI Gateway\n/ Deterministic Planner Fallback"]
    end

    Client <-->|"HTTPS / JSON / SSE"| Edge
    Edge -->|"Rewrite /api/*"| MW
    Cron --> MW
    DBPool <-->|"SSL Pooled Connection"| Neon
    AI <-->|"Tool-Calling"| LLM
```

### Rincian Tech Stack

| Lapisan | Teknologi & Pustaka Utama | Versi / Catatan |
|---|---|---|
| **Frontend Core** | React, React DOM, React Router DOM, Vite | React `19.1.1`, Router `7.9.3`, Vite `7.1.7` |
| **Styling & UI** | Tailwind CSS (`@tailwindcss/vite`), Lucide React, FontAwesome, Bootstrap/React-Bootstrap, Flatpickr | Tailwind `4.1.14`, Lucide `0.545.0`, desain *Bento Modern* |
| **Visualisasi & Dokumen** | Chart.js (`react-chartjs-2`), SheetJS (`xlsx`), `qrcode` (ISO/IEC 18004) | Grafik performa, ekspor Excel, QR lokal tanpa layanan pihak ke-3 |
| **Backend Runtime** | Node.js (ES Modules), Express 5, CORS, Dotenv | Express `5.3.0`, *Single Serverless Entry* (`api/index.js`) |
| **Autentikasi & Kriptografi** | `jsonwebtoken` (JWT), `bcryptjs`, Node `crypto` (HMAC-SHA256, AES-256-GCM, PBKDF2, Merkle Chain) | Multi-layer signing & validasi sesi tunggal |
| **AI & Agent Engine** | Vercel AI SDK (`ai`), `@ai-sdk/google`, `zod` | `ai ^7.0.170`, `@ai-sdk/google ^4.0.118`, `zod ^4.6.7` |
| **Basis Data** | Neon Serverless PostgreSQL (`pg` connection pool) | `pg ^8.23.1` dengan *Circuit Breaker* & *Leak Auto-Drain* |
| **Deployment & Otomasi** | Vercel (Frontend CDN + Serverless API + Vercel Cron) | Konfigurasi di `vercel.json` |

---

## 3. Struktur Direktori & Organisasi Kode

```text
ProjectBPJS/
├── api/
│   └── index.js                      # Single Consolidated Serverless Entry Point (Vercel)
├── server/
│   ├── app.js                        # Aplikasi Express 5 pusat, pipeline 15 middleware, mounting router
│   ├── db.js                         # Pool PostgreSQL Neon, Self-Healing Leak Detector, Circuit Breaker, ensureCoreSchema()
│   ├── middleware/ (15 file)         # Lapisan keamanan, caching, kompresi, tracing, rate-limiting, & deception
│   ├── routes/ (15 file)             # Router modular REST API & SSE
│   └── utils/ (48 file)              # Engine bisnis, AI Agent, kriptografi, optimasi DB, & otomasi operasional
├── src/
│   ├── App.jsx                       # Definisi seluruh rute SPA (Publik, Peserta, Koordinator, Admin) + Lazy Retry
│   ├── index.css                     # Design tokens Tailwind v4, gaya Bento Card, proteksi layout & tipografi global
│   ├── context/ (3 file)             # AuthContext (JWT, idle auto-logout), DashboardContext, ToastContext
│   ├── hooks/ (2 file)               # useAuth, useAutoSaveForm
│   ├── pages/ (2 file)               # DigitalIdCardPage, MenteeAttendancePage
│   ├── services/ (12 file)           # Lapisan klien HTTP Axios (api.js + 11 service domain)
│   ├── utils/ (21 file)              # Kriptografi klien, OCR (Nota & KTM), PWA/Offline Queue, TrueTime, QR, Print A4
│   └── components/
│       ├── Admin/ (15 file)          # Dashboard, User, Batch, Schedule, Office, Grading, BPU, Reports, Monitoring, Backup, Broadcast, dll.
│       ├── Auth/ (1 file)            # Login.jsx
│       ├── Common/ (28 file)         # TanyaBPJSBot, CompanyCertificateModal, VerifyCertificate, CommandPalette, Modal, Whistleblowing, dll.
│       ├── Coordinator/ (11 file)    # Dashboard, Participants, BpuAcquisitions, Grading, Certificates, Analysis, MenteeAttendance, dll.
│       ├── Layout/ (5 file)          # Layout, Sidebar, Header, ChangePasswordModal, Layout.css
│       ├── Login/ (5 file)           # Komponen visual halaman login (video hero, logo, form card)
│       └── Participant/ (10 file)    # Dashboard, Attendance, Scores, Calendar, Progress, AcquisitionResult, DigitalIdCard, Documents, Forum, Notifications
├── scripts/ (16 file)                # Skrip inisialisasi DB, migrasi fitur, seeding KB, & E2E test suite (test_e2e.js)
├── public/                           # Aset publik (logo BPJSTK, video latar)
├── neon_schema.sql                   # Skema lengkap 61 tabel, 5 views, 1 materialized view, indeks & data awal
├── vercel.json                       # Header caching, SPA rewrites, API routing, dan Vercel Cron
└── vite.config.js                    # Konfigurasi Vite, proxy dev, & manual chunk splitting produksi
```

---

## 4. Sistem Peran & Hak Akses (Multi-Role RBAC)

Sistem membagi pengguna ke dalam **3 peran terotentikasi** (`roles` table) ditambah **akses publik terbatas** untuk verifikasi sertifikat dan pelaporan anonim. Setiap rute dilindungi di sisi frontend oleh `ProtectedRoute` (`src/components/ProtectedRoute.jsx`) dan di sisi backend oleh middleware JWT + RBAC (`server/middleware/auth.js`).

### 4.1. Akses Publik (Tanpa Login)
| Rute Frontend | Komponen | Fungsi |
|---|---|---|
| `/login` | `Login` | Autentikasi multi-role, deteksi role otomatis, pengumuman aktif, & akses pelaporan anonim |
| `/verify-certificate` & `/verify-certificate/:certNumber` | `VerifyCertificate` | Verifikasi publik keaslian e-sertifikat melalui nomor sertifikat / QR Code (validasi HMAC & OCSP/CRL) |

### 4.2. Peran Peserta Magang (`role_id = 1`, `Peserta`)
*Berlaku untuk seluruh penempatan (`Kantor` maupun `Lapangan`).*

| Kategori Menu | Rute Frontend | Fitur Utama |
|---|---|---|
| **General** | `/participant/dashboard` | Ringkasan presensi, skor, progres target, jadwal terdekat, dan notifikasi |
| | `/participant/id-card` | Kartu Identitas Magang Digital dengan **Dynamic Rotating QR Code** |
| | `/participant/attendance` | Presensi harian (Geofence + Selfie + Anti-Fake GPS + Offline Queue) & pengajuan Izin/Sakit |
| | `/participant/scores` | Transkrip nilai modul, nilai progres, dan pratinjau/unduh Sertifikat Resmi |
| | `/participant/calendar` | Kalender kegiatan & jadwal pelatihan |
| | `/participant/progress` | Pelacakan capaian 6 metrik KPI magang terhadap target |
| | `/participant/acquisition-result` | Input akuisisi BPU (dengan OCR nota & KTM), unggah bukti bayar & sosialisasi |
| **Tools** | `/participant/brochures` | Katalog Brosur Digital edukasi program BPJSTK BPU |
| | `/participant/documents` | Basis dokumen & materi pelatihan (unggah/unduh biner) |
| | `/participant/forum` | Forum diskusi bersama koordinator & sesama peserta |
| | `/participant/notifications` | Pusat notifikasi pribadi & pengingat |
| | *Modal Global* | **Chat Bimbingan** (`LiveChatModal`), **Tanya BPJSTK AI**, **Whistleblowing Anonim** |

### 4.3. Peran Koordinator Pembimbing (`role_id = 2`, `Koordinator`)
| Kategori Menu | Rute Frontend | Fitur Utama |
|---|---|---|
| **General** | `/coordinator/dashboard` | Ringkasan anak didik binaan, **Early Warning Drop-Off**, antrean verifikasi, & statistik |
| | `/coordinator/participants` | Manajemen & detail profil peserta bimbingan + unduh **PDF Evaluation Dossier** & **Ekspor MBKM** |
| | `/coordinator/bpu-acquisitions` | Verifikasi & persetujuan bukti akuisisi/pembayaran BPU peserta |
| | `/coordinator/grading` | Penilaian progres 6 KPI & penilaian per modul pembelajaran (dengan *CDC Score Diff* audit) |
| | `/coordinator/certificates` | Penerbitan sertifikat tunggal & massal (3 desain tema), pengajuan koreksi/reissue ke Admin |
| | `/coordinator/analysis` | Analisis metrik performa anak didik dengan visualisasi grafik |
| **Tools** | `/coordinator/mentee-attendance` (alias `/coordinator/attendance`) | Monitoring absensi anak didik, persetujuan Izin/Sakit multi-hari, trigger Auto-Alfa, & **Cetak Rekap Resmi A4** |
| | `/coordinator/calendar` | Pengelolaan agenda & jadwal kegiatan batch |
| | `/coordinator/brochures` | Katalog Brosur BPU |
| | `/coordinator/forum` | Forum Diskusi & moderasi topik |
| | `/coordinator/reminders` | Pengingat terjadwal & broadcast khusus anak didik |
| | `/coordinator/templates` | Manajemen template penilaian/komunikasi |
| | *Modal Global* | **Chat Bimbingan**, **Tanya BPJSTK AI** |

### 4.4. Peran Administrator (`role_id = 3`, `Administrator`)
| Kategori Menu | Rute Frontend | Fitur Utama |
|---|---|---|
| **General** | `/admin/dashboard` | Pusat komando sistem: KPI lintas batch, komparasi koordinator, telemetri, & status keamanan |
| | `/admin/users` | CRUD akun (Admin/Koordinator/Peserta), penetapan pembimbing, penempatan, & reset sandi |
| | `/admin/batches` | Manajemen gelombang pelatihan, *start-fresh*, & penetapan peserta ke batch secara transaksional |
| | `/admin/work-schedule` | Konfigurasi jam masuk/tepat waktu/pulang (WIB), toleransi keterlambatan, kunci weekend, idle timeout, kuota izin, & hari libur nasional |
| | `/admin/office-location` | Manajemen **Multi-Titik Geofencing** (Kantor Cabang & Titik Lapangan: Pasar, UMKM, Industri) |
| | `/admin/grading-settings` | Pengaturan target & bobot 6 KPI, batas Grade (A/B/C/D), serta **Profil Kop Surat & Penandatangan Sertifikat** (Kepala Cabang & Mentor + tanda tangan digital) |
| | `/admin/bpu-calculator` | Konfigurasi tarif resmi JKK, JKM, JHT, santunan kematian, & beasiswa BPU |
| | `/admin/reports` | Generator laporan rekapitulasi, riwayat laporan, & ekspor kolumnar (Excel / Parquet-DuckDB) |
| | `/admin/monitoring` | Log aktivitas forensik, verifikasi **Merkle Chain**, anomali keamanan, honeytoken traps, jailed IPs, canary traps, persetujuan reissue sertifikat, persetujuan *Dual Approval*, & tiket Whistleblowing |
| **Tools** | `/admin/import-export` | Import massal akun via Excel (`.xlsx`) & ekspor basis data pengguna |
| | `/admin/backup` | Snapshot basis data Neon, ekspor terenkripsi **AES-256-GCM**, Cold Archival, VACUUM, Tombstone Purge, & Staging Sandbox |
| | `/admin/broadcast` | Pengiriman pengumuman global/per-role dengan mode tampilan (`toast` / `popup`) & penjadwalan |

---

## 5. Rincian Lengkap Fitur Bisnis & Operasional

### 5.1. Autentikasi, Manajemen Sesi & Anti-Hijacking
- **JWT + Refresh Token Family Rotation:** Menggunakan akses token JWT bertanda tangan dengan pelacakan keluarga refresh token (`refresh_token_families`) dan deteksi penggunaan ulang token (*reuse detection*) yang langsung mencabut seluruh sesi bila terjadi pencurian token.
- **Proteksi Sesi Tunggal (Single Active Session):** Setiap login memperbarui `current_session_token` di tabel `users`. Login dari perangkat lain otomatis membatalkan sesi lama dan terdeteksi melalui `/api/auth/session-check` maupun SSE `/api/auth/session-stream`.
- **Dynamic Inactivity Auto-Logout:** Waktu *idle* dapat dikonfigurasi dinamis oleh Admin (`attendance_settings.inactivity_timeout_minutes`, default 15 menit) tanpa membebani jaringan (*zero-heartbeat client tracker*).
- **Device Fingerprinting & Impossible Travel:** Memeriksa sidik jari perangkat (`x-device-fingerprint`) dan kecepatan perpindahan geografis antar-login (`velocityDetector.js` + `/api/auth/geo-heartbeat`).

### 5.2. Sistem Presensi Cerdas & Penegakan Auto-Alfa
- **Multi-Titik Geofencing:** Menggunakan perhitungan jarak koordinat terhadap seluruh titik aktif di tabel `geofence_locations` (Kantor Cabang + lokasi binaan lapangan) dengan radius kustom per lokasi.
- **Swafoto Langsung & Sanitasi Klien (`photoSanitizer.js` + `adaptiveCamera.js`):**
  - Kompresi adaptif menyesuaikan kecepatan jaringan seluler di lapangan.
  - Menyisipkan *cryptographic watermark* (waktu server WIB, koordinat, dan tanda tangan integritas) langsung pada kanvas sebelum diunggah.
  - Pengumpulan telemetri sensor & jaringan (`networkProximity.js`) untuk mendeteksi *mock location* / Fake GPS.
- **Sinkronisasi Waktu Otoritatif (`trueTime.js` + `/api/time/sync`):** Mengukur selisih jam perangkat terhadap jam server NTP (`Asia/Jakarta` / WIB) sehingga manipulasi jam HP tidak dapat mengakali batas keterlambatan.
- **Auto-Alfa Otomatis (`autoAbsenceManager.js`):**
  - Dijalankan otomatis setiap hari melalui **Vercel Cron** (`0 11 * * *` UTC = 18:00 WIB) pada `/api/cron/auto-absence` serta dapat dipicu manual oleh Koordinator/Admin melalui `/api/attendance/trigger-auto-absence`.
  - Menghormati konfigurasi hari kerja, penguncian akhir pekan, daftar hari libur nasional (`holidays`), serta pengajuan izin/sakit.
- **Pengajuan Izin/Sakit Multi-Hari & Kuota Bulanan:**
  - Peserta dapat mengajukan Izin, Sakit (dengan bukti surat dokter), atau Cuti dengan batas kuota bulanan dinamis (default 3x/bulan).
  - Ketika Koordinator menyetujui izin multi-hari (`PUT /api/leaves/:id/status`), sistem secara transaksional memperbarui/menimpa catatan `Alfa` pada seluruh rentang tanggal tersebut menjadi `Izin` atau `Sakit`.
- **Cetak Rekap Presensi Resmi A4 (`attendancePrintBuilder.js`):** Membangun dokumen HTML cetak A4 lengkap (Kop Surat Instansi, ringkasan per peserta, log harian, dan kolom tanda tangan) dalam *hidden iframe* terisolasi — bukan sekadar tangkapan layar web.
- **Time-Bank Overtime & Comp-Time Ledger:** Pencatatan jam lembur lapangan peserta (mis. sosialisasi akhir pekan) ke buku besar `time_bank_ledger` yang dapat diklaim sebagai kompensasi cuti.

### 5.3. Akuisisi BPU, OCR Cerdas & Kalkulator Iuran Dinamis
- **Formulir Akuisisi BPU (`AcquisitionResult.jsx`):** Peserta mencatat calon peserta BPU (Nama, NIK, Telepon, Pekerjaan, Email, Program `JKK`/`JKM`/`JHT`, Periode, Biaya), mengunggah bukti pembayaran dan bukti sosialisasi.
- **Validasi Anti Self-Approve & Verifikasi Koordinator:** Peserta tidak dapat menyetujui status pembayaran dirinya sendiri (`anti self-approve` divalidasi di backend); verifikasi dilakukan oleh Koordinator melalui `/api/coordinator/acquisitions/:id/verify`.
- **Client-Side OCR (`clientOcrExtractor.js` & `ktmOcrExtractor.js`):**
  - Ekstraksi heuristik resi/nota transfer bank & e-wallet di sisi klien (anti-nota palsu) untuk memvalidasi nominal resmi BPU.
  - Pemindai KTM (*Kartu Tanda Mahasiswa*) berbasis *High-Pass Contrast Canvas* untuk pengisian formulir otomatis (`KtmScannerModal.jsx`).
- **Kalkulator Iuran BPU Dinamis:** Seluruh persentase JKK, tarif flat JKM, persentase JHT, nilai santunan kematian (Rp 42.000.000), dan beasiswa maksimal (Rp 174.000.000) dibaca langsung dari tabel `bpu_rates` yang dapat diubah Admin sewaktu-waktu.

### 5.4. Penilaian, Early Warning & Konversi Akademik MBKM
- **6 KPI Dinamis (`grading_settings`):** Kunjungan BPU, Hasil Akuisisi BPU, Kunjungan PU, Video Viralisasi, Kehadiran Seminar, dan Kehadiran Sosialisasi — masing-masing memiliki target dan bobot persentase dinamis yang otomatis menghitung `total_poin`, `nilai`, dan `grade` (A/B/C/D/E).
- **CDC Score Diff Audit (`cdc_score_diffs`):** Setiap perubahan nilai modul oleh koordinator merekam selisih (*delta*) sebelum-sesudah secara forensik.
- **Early Warning Drop-Off (`/api/coordinator/early-warning`):** Menganalisis performa anak didik secara otomatis untuk menandai peserta yang berisiko tidak lulus (*Perhatian* vs *Optimal*).
- **Automated MBKM Converter (`mbkmConverter.js`):** Mengonversi logbook jam kerja dan nilai magang ke format rekomendasi konversi SKS standar **MBKM Kemendikbudristek**.
- **One-Click Batch PDF Evaluation Dossier (`pdfDossierGenerator.js`):** Menghasilkan berkas evaluasi komprehensif per peserta lengkap dengan segel verifikasi.

### 5.5. Sistem Sertifikat Digital Resmi (3 Tema, Anti-Fraud & OCSP/CRL)
1. **Tiga Jenis & Desain Visual Resmi (`CompanyCertificateModal.jsx` & `certificateDownloader.js`):**
   - **Sertifikat Kelulusan (Completion):** Tema *Emerald Classic BPJSTK* (Hijau Zamrud & Emas Klasik).
   - **Sertifikat Prestasi (Achievement):** Tema *Royal Gold & Navy Elite* dengan ornamen stempel dinas emas.
   - **Sertifikat Partisipasi (Participation):** Tema *Modern Geometric Platinum* (Slate & Sian Teal).
2. **Aturan Anti-Fraud (1 Peserta = 1 Sertifikat):**
   - Satu peserta hanya boleh memiliki satu sertifikat aktif. Penomoran sertifikat menggunakan komputasi `MAX(sequence) + 1` berbasis regex (`BPJSTK/MAGANG/YYYY/NNN`) sehingga bebas bentrok (*unique constraint collision*).
   - Penerbitan tunggal maupun massal wajib melewati **verifikasi kata sandi login Koordinator**.
3. **Protokol Koreksi / Reissue (*Hapus Bersih*):**
   - Jika terjadi kesalahan data (mis. salah ketik nama), Koordinator mengajukan permohonan koreksi (`/api/certificates/request-reissue`).
   - Administrator meninjau alasan di menu Monitoring; jika disetujui (`/api/admin/certificates/approve-reissue`), sertifikat lama dihapus bersih dari database sehingga slot peserta terbuka kembali untuk diterbitkan ulang.
4. **Kriptografi, QR Code & OCSP/CRL:**
   - Setiap sertifikat memiliki tanda tangan kriptografis **HMAC-SHA256** (serta dukungan penandatanganan hibrida **Post-Quantum Cryptography / PQC ML-DSA** melalui `/api/certificates/pqc-sign`), kode QR standar **ISO/IEC 18004** yang dirender 100% lokal di browser (`qrMatrix.js`), serta dukungan pencabutan sertifikat waktu-nyata melalui **OCSP & CRL** (`certificate_revocation_list`).
   - Kop surat, nama instansi, Kepala Cabang, Mentor penandatangan, serta gambar tanda tangan digital tersimpan terpusat di `system_settings`.

### 5.6. Komunikasi, Pelaporan & Whistleblowing Anonim
- **Live Chat Internal (`LiveChatModal.jsx`):** Komunikasi langsung antara Peserta dan Koordinator (`direct_messages`).
- **Forum Diskusi:** Topik *sticky* dan utas komentar terbuka untuk konsultasi lapangan.
- **Broadcast Multi-Prioritas:** Admin dapat mengirim pengumuman terjadwal (`Biasa` / `Penting` / `Sangat Penting`) dengan opsi tampil di layar login dan status *dismiss* per pengguna (`broadcast_dismissals`).
- **Whistleblowing & Konseling Anonim (`WhistleblowingModal.jsx`):** Sistem pengaduan *blind ticketing* (`WB-...`) yang terisolasi tanpa menyimpan identitas pelapor, memungkinkan pelacakan status tiket secara anonim dan tindak lanjut oleh Administrator.
- **Global Command Palette (`Ctrl+K` / `Cmd+K`):** Pencarian cepat lintas fitur dan navigasi dengan dukungan *fuzzy search* berbasis algoritma **Levenshtein Distance**.

---

## 6. BPJSTK Smart Agent (Arsitektur Multi-Tool AI Agent)

Fitur **Tanya BPJSTK AI** (`src/components/Common/TanyaBPJSBot.jsx` + `server/utils/bpjstkAgent.js`) dibangun menggunakan pola **Multi-Provider Tool-Calling Agent** yang selalu memanggil tool data/kalkulator asli sebelum menjawab — memastikan tidak ada halusinasi angka iuran, jadwal, nilai, atau status peserta.

### Diagram Alur Eksekusi Agent

```mermaid
sequenceDiagram
    actor User as Pengguna (Peserta/Koor/Admin)
    participant UI as TanyaBPJSBot.jsx
    participant API as POST /api/ai/ask
    participant Agent as bpjstkAgent.js
    participant LLM as Tier 1: Gemini Direct / Tier 2: AI Gateway / Tier 3: Deterministic Planner
    participant Tools as 7 RBAC Tools
    participant DB as Neon PostgreSQL

    User->>UI: Kirim pertanyaan + riwayat chat
    UI->>API: POST /api/ai/ask (JWT Bearer)
    API->>Agent: runBpjstkAgent(user, question, history)
    Agent->>LLM: ToolLoopAgent (maks 6 langkah) / Planner
    LLM->>Tools: Panggil 1..N tool sesuai maksud & RBAC
    Tools->>DB: Query real-time (bpu_rates, attendance, progress, kb_docs, dll.)
    DB-->>Tools: Hasil data terverifikasi
    Tools-->>LLM: Output terstruktur + executionTrace
    LLM-->>Agent: Jawaban Markdown terformat Bahasa Indonesia
    Agent-->>UI: { answer, topic, engine, model, toolsUsed }
    UI-->>User: Render teks aman (bold, heading, bullet, tombol salin)
```

### Arsitektur 3-Tier Provider Fallback
1. **Prioritas 1 — Google AI Studio Direct (`@ai-sdk/google`):** Aktif otomatis apabila `GEMINI_API_KEY` (atau `GOOGLE_GENERATIVE_AI_API_KEY`) tersedia. Menggunakan `ToolLoopAgent` dari Vercel AI SDK v7 dengan model default `gemini-2.5-flash` (gratis tanpa kartu kredit).
2. **Prioritas 2 — Vercel AI Gateway:** Aktif apabila `AI_GATEWAY_API_KEY` atau `VERCEL_OIDC_TOKEN` tersedia, menggunakan model default `google/gemini-3-flash`.
3. **Prioritas 3 — Autonomous Deterministic Planner Agent (`deterministic-planner-v3`):** Mesin cadangan mandiri 100% lokal + Neon DB yang otomatis mengambil alih apabila kedua provider LLM tidak tersedia atau kuota habis, tetap mengeksekusi 7 tool asli secara paralel.

### Daftar 7 Tool RBAC Terintegrasi Database
| No | Nama Tool | Hak Akses | Fungsi & Sumber Data |
|---|---|---|---|
| 1 | `lookup_bpjs_regulation` | Semua Role | Mencari regulasi 5 Program BPJSTK (JKK, JKM, JHT, JP, JKP), STMB, BPU, & SOP magang melalui PostgreSQL Full-Text Search (`knowledge_base_documents`) + korpus kurasi + tarif `bpu_rates`. |
| 2 | `calculate_bpu_contribution` | Semua Role | Menghitung simulasi iuran BPU 2 Program (JKK+JKM) atau 3 Program (JKK+JKM+JHT) untuk 1–12 bulan berdasarkan upah dan tarif live `bpu_rates`. |
| 3 | `get_my_internship_summary` | Semua Role (terisolasi per peran) | **Peserta:** absensi bulan berjalan, progres, nilai modul, sertifikat, izin. **Koordinator:** jumlah binaan, antrean izin/BPU, peserta butuh perhatian (<75). **Admin:** akun aktif, presensi hari ini, anomali 24 jam, antrean reissue. |
| 4 | `get_attendance_schedule_and_geofence` | Semua Role | Mengambil jam operasional WIB, toleransi terlambat, batas Auto-Alfa, kuota izin bulanan, hari libur terdekat (`holidays`), dan daftar titik geofence aktif. |
| 5 | `get_grading_targets_and_rules` | Semua Role | Mengambil target 6 aktivitas magang, bobot penilaian %, ambang batas grade A/B/C, serta profil kop surat & penandatangan sertifikat resmi. |
| 6 | `check_leave_and_certificate_status` | Semua Role (terisolasi per peran) | **Peserta:** sisa kuota izin, riwayat izin, & status sertifikat pribadi. **Koordinator/Admin:** antrean izin pending & permohonan koreksi sertifikat. |
| 7 | `search_mentee_status` | **Hanya Koordinator & Admin** | Mencari profil, capaian KPI, nilai/grade, dan status sertifikat berdasarkan nama/`unique_id` atau daftar semua (`ALL`). Ditolak otomatis untuk Peserta. |

---

## 7. Arsitektur Keamanan Siber, Kepatuhan UU PDP & Forensik

Sistem mengimplementasikan pendekatan **Defense-in-Depth** pada sisi jaringan, aplikasi, klien, hingga basis data.

### 7.1. Pipeline 15 Middleware Global (`server/app.js`)
Setiap permintaan HTTP melewati urutan lapisan proteksi berikut:
1. `app.disable('x-powered-by')` — Menyembunyikan sidik jari framework server.
2. `correlationMiddleware` — Menyuntikkan `X-Correlation-ID` unik untuk *distributed tracing*.
3. **Latency Telemetry Hook** — Mencatat latensi permintaan presisi nanodetik (`process.hrtime.bigint()`) ke `telemetryTracker.js`.
4. `honeytokenMiddleware` — Menangkap akses ilegal ke jalur jebakan (seperti `/.env`, `/api/v1/shadow-tokens`, jalur admin palsu), mencatat di `honeytoken_traps`, dan langsung melakukan **IP Jailing** (`403 Forbidden`).
5. `securityHeadersMiddleware` — Menerapkan header keamanan ketat: *Content-Security-Policy (CSP)*, *Strict-Transport-Security (HSTS)*, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, dan pelaporan pelanggaran CSP (`/api/security/csp-report`).
6. `compressionMiddleware` — Kompresi payload HTTP adaptif menggunakan **Brotli / Gzip**.
7. `slidingWindowRateLimiter` — Pembatasan laju *sliding window* (200 req/menit) + pemblokiran otomatis *brute-force* login.
8. **CORS Whitelist Headers** — Konfigurasi header khusus keamanan (`x-device-fingerprint`, `x-security-pin`, `x-signature`, `x-nonce`, `x-idempotency-key`, `x-pow-nonce`, dll.).
9. `tlsFingerprintMiddleware` — Deteksi inkonsistensi TLS/JA3/JA4 & pemblokiran bot/scraper otomatis.
10. `edgeGeoTaggerMiddleware` — Penyisipan metadata geolokasi dari header Edge CDN Vercel/Cloudflare tanpa latensi API eksternal (`X-Edge-Geo-Tagged`).
11. `etagCacheMiddleware` — Mesin *HTTP 304 Not Modified* berbasis Strong ETag untuk menghemat bandwidth & beban DB.
12. `maintenanceMiddleware` — Saklar *Maintenance Mode* dinamis dari database dengan pengecualian bypass khusus Administrator.
13. `payloadDeobfuscatorMiddleware` — Dekripsi *ephemeral polymorphic payload* untuk melindungi muatan sensitif.
14. `idempotencyMiddleware` — Mencegah transaksi ganda (*duplicate submission*) melalui header `X-Idempotency-Key` yang disimpan di tabel `idempotency_keys`.
15. **Auth, Device Guard, HMAC & PoW Middleware** — Diterapkan per-endpoint kritis untuk otentikasi JWT, validasi sidik jari perangkat, tanda tangan anti-replay (`hmacVerifyMiddleware.js`), dan tantangan CPU **Proof-of-Work** (`powRateLimiter.js`).

### 7.2. Kriptografi, Deception & Forensik
| Mekanisme | Implementasi | Manfaat Keamanan |
|---|---|---|
| **Merkle Hash Chain Audit Trail** | `server/utils/merkleAudit.js` | Setiap baris `activity_logs` menyimpan `prev_hash` dan `current_hash` (SHA-256). Endpoint `/api/admin/audit-trail/verify` membuktikan tidak ada log historis yang diubah/dihapus diam-diam. |
| **Dual Approval / Two-Person Control** | `pending_approvals` + `SecurityPinModal.jsx` | Operasi administratif berisiko tinggi memerlukan verifikasi **Master Security PIN** atau persetujuan orang kedua. |
| **SQLi Honeypot & Decoy Canary Traps** | `pg_shadow_tokens` & `storage_canary_traps` (`/storage/confidential/:file`) | Mendeteksi upaya *SQL Injection* atau eksfiltrasi dokumen rahasia umpan dan memicu peringatan insiden (`security_incident_alerts`). |
| **Post-Quantum Cryptography (PQC) Hybrid** | `server/utils/pqcCrypto.js` | Skema tanda tangan hibrida siap standar NIST FIPS 204 (ML-DSA / Dilithium) untuk sertifikat jangka panjang. |
| **Dynamic SRI & Runtime Integrity Guard** | `sriGenerator.js` & `runtimeIntegrityGuard.js` | Memverifikasi integritas aset skrip dan mencegah manipulasi DOM/runtime di browser. |
| **Automated Incident Webhook** | `incidentNotifier.js` | Pencatatan & pengiriman alert insiden keamanan (Telegram/Discord/Email) untuk kejadian kritis. |

### 7.3. Kepatuhan UU PDP No. 27 Tahun 2022
- **PII Data Masking (`pdpMasking.js` backend & frontend):** Penyembunyian sebagian digit NIK, nomor telepon, dan email pada tampilan non-esensial.
- **HMAC Blind Indexing (`blindIndex.js`):** Pencarian NIK peserta di database melalui hash terindeks (`nik_blind_index`) tanpa mengekspos nilai plaintext dalam kueri.
- **Zero-Knowledge Encrypted Backup (`cryptoBackup.js`):** Ekspor cadangan basis data dapat dienkripsi langsung di sisi klien menggunakan **AES-256-GCM + PBKDF2** berbasis passphrase Administrator.
- **Zero-Trust Ephemeral Impersonation (`ephemeralImpersonation.js`):** Sesi bantuan teknis terbatas waktu yang selalu diaudit penuh (`ephemeral_impersonation_sessions`).

---

## 8. Skema Basis Data Neon PostgreSQL & Rekayasa Performa

Database dikelola secara terpusat di **`neon_schema.sql`** (diperkuat *auto-ensure* ringan di `server/db.js`) yang terdiri atas **61 Tabel**, **5 PostgreSQL Views**, dan **1 Materialized View**.

### Diagram Relasi Entitas Inti (ERD Konseptual)

```mermaid
erDiagram
    roles ||--o{ users : "memiliki peran"
    users ||--o{ users : "coordinator_id membimbing"
    batches ||--o{ user_batches : "berisi"
    users ||--o{ user_batches : "terdaftar di"
    batches ||--o{ modules : "memiliki"
    users ||--o| progress : "capaian KPI"
    users ||--o{ scores : "nilai modul"
    modules ||--o{ scores : "dinilai pada"
    users ||--o{ attendance_records : "presensi harian"
    geofence_locations ||--o{ attendance_records : "titik lokasi"
    users ||--o{ leave_requests : "mengajukan izin"
    users ||--o{ peserta : "akuisisi BPU"
    users ||--o{ certificates : "menerima sertifikat"
    users ||--o{ documents : "mengunggah"
    users ||--o{ notifications : "menerima"
    users ||--o{ direct_messages : "chat bimbingan"
    forum_topics ||--o{ forum_messages : "berisi pesan"
```

### Pengelompokan 61 Tabel Database
1. **Manajemen Pengguna, Batch & Akademik (9 tabel):** `roles`, `users`, `batches`, `user_batches`, `modules`, `progress`, `scores`, `cdc_score_diffs`, `placement_options`.
2. **Presensi, Lokasi, Libur, Izin & Lembur (6 tabel):** `attendance_records`, `attendance_settings`, `holidays`, `geofence_locations`, `leave_requests`, `leave_settings`, `time_bank_ledger` *(7 tabel operasional waktu & lokasi)*.
3. **Akuisisi BPU, Sertifikasi & Brosur (5 tabel):** `peserta`, `bpu_rates`, `certificates`, `certificate_revocation_list`, `digital_brochures`.
4. **Komunikasi, Agenda, Dokumen & Knowledge Base (9 tabel):** `events`, `notifications`, `forum_topics`, `forum_messages`, `direct_messages`, `broadcast_messages`, `broadcast_dismissals`, `documents`, `knowledge_base_documents`.
5. **Konfigurasi, Pengaduan, Laporan & Backup (7 tabel):** `grading_settings`, `system_settings`, `pending_approvals`, `whistleblowing_reports`, `report_logs`, `backup_logs`, `whatsapp_notification_dispatches`.
6. **Keamanan Siber, Anti-Fraud & Identitas (12 tabel):** `activity_logs`, `honeytoken_traps`, `jailed_ips`, `refresh_token_families`, `refresh_token_reuse_logs`, `pg_shadow_tokens`, `security_incident_alerts`, `storage_canary_traps`, `csp_violation_reports`, `user_anti_phishing_tokens`, `ephemeral_impersonation_sessions`, `identity_duplicate_cases`.
7. **Skalabilitas, Penyimpanan & Ketahanan Serverless (12 tabel):** `idempotency_keys`, `upload_tickets`, `pow_challenges`, `system_telemetry_logs`, `jsonb_overflow_attributes`, `archived_messages`, `archived_activity_logs`, `tiered_storage_registry`, `tombstone_purge_logs`, `attendance_partition_registry`, `storage_deduplication_registry`, `staging_sandbox_snapshots`.

> **Views (5):** `coordinator_view`, `view_dropdown_koordinator`, `view_koordinator`, `view_users_with_coordinator_name`, `user_data_with_coordinator_name`.  
> **Materialized View (1):** `mv_batch_performance_summary` (agregasi performa lintas batch & koordinator).

### Rekayasa Performa & Skalabilitas Basis Data
- **Database Circuit Breaker (`server/db.js`):** Melindungi aplikasi dari *cascading failure* apabila koneksi cloud Neon terganggu (state `CLOSED` → `OPEN` setelah 5 kegagalan → `HALF_OPEN` probe otomatis setelah 15 detik).
- **Self-Healing Connection Pooler:** Memantau koneksi yang dipinjam (`activeLeasedClients`) dan otomatis memutus (*auto-drain*) koneksi bocor yang melewati 20 detik.
- **Indeks Khusus PostgreSQL:**
  - **BRIN Indexes** pada `attendance_records(attendance_date)`, `activity_logs(created_at)`, dan tabel arsip untuk menghemat ruang indeks time-series hingga >85%.
  - **Partial Indexes** untuk subset data aktif (`MENUNGGU PEMBAYARAN`, peserta `Aktif`, status `Hadir`).
  - **GIN Full-Text Search Index** pada `knowledge_base_documents(search_vector)`.
  - **Keyset Cursor Pagination** (`idx_attendance_id_desc`) untuk streaming riwayat presensi bebas *offset lag*.
- **Optimasi Penyimpanan & Eksekusi:** Kompresi TOAST (`EXTENDED`), *In-Memory Bloom Filter* untuk cek duplikasi NIK/ID instan, *Adaptive JSONB Normalization*, *Tiered Storage Lifecycle* (Hot/Warm/Cold Glacier), *SHA-256 File De-duplication*, *Range Partitioning Registry*, *Tombstone Batch Purging*, *Query Cost Budgeting & Statement Timeout Guard*, *PostgreSQL Row-Level Security (RLS)*, *Advisory Migration Lock Guard*, serta *Zero-Copy Staging Sandbox*.

---

## 9. Katalog Modular API Endpoints

Seluruh endpoint di-mount di bawah prefix `/api` (dengan fallback `/` untuk kompatibilitas rewrite) melalui `server/app.js`.

| Modul Router | File Sumber | Prefix Utama | Ringkasan Endpoint Utama |
|---|---|---|---|
| **Infrastruktur & Cron** | `server/app.js` | `/api` | `GET /health`, `ALL /init-db` (dilindungi `INIT_DB_KEY`), `ALL /cron/auto-absence` (Vercel Cron / `CRON_SECRET`), `GET /storage/confidential/:filename` (Canary) |
| **Autentikasi & Sesi** | `routes/auth.js` | `/api/auth` | `POST /login`, `GET /me`, `POST /logout`, `POST /change-password`, `GET/PUT /profile`, `GET /session-check`, `GET /session-stream` (SSE), `POST /geo-heartbeat` |
| **Dashboard** | `routes/dashboard.js` | `/api/dashboard` | `GET /participant`, `GET /coordinator`, `GET /admin` |
| **Pengguna** | `routes/users.js` | `/api/users` | `GET/POST /`, `POST /import` (Excel), `GET /coordinators`, `GET /by-coordinator/:id`, `GET/PUT /:id`, `DELETE /:id`, `GET/PUT /:id/progress`, `GET /progress/summary` |
| **Presensi** | `routes/attendance.js` | `/api/attendance` & `/api/participant/attendance` | `GET /`, `GET /cursor` (Keyset), `POST /check-in`, `GET /statistics`, `GET /office`, `GET /settings`, `GET /holidays`, `GET /participant/:id`, `POST /trigger-auto-absence` |
| **Akuisisi BPU / Peserta** | `routes/peserta.js` | `/api/participant` & `/api/coordinator` | `GET /progress`, `GET /acquisition-result`, `POST/GET/PUT/DELETE /peserta`, `POST /acquisition-result/:id/upload-payment-proof`, `POST .../upload-socialization-proof`, `PUT .../confirm-payment`, `GET /acquisitions`, `PUT /acquisitions/:id/verify`, `GET /search-blind-index` |
| **Penilaian KPI** | `routes/grading.js` | `/api/grading` | `GET/PUT /configuration`, `GET /coordinators`, `GET /participants`, `GET /participants/without-progress`, `POST /participants/create-progress`, `PUT /participants/:progressId/progress`, `PUT /participants/:progressId/scores` |
| **Nilai Modul** | `routes/scores.js` | `/api/participant/scores` & `/api/coordinator/scores` | `GET/POST /`, `GET /statistics`, `GET /participant/:id`, `PUT/DELETE /:id`, `GET /:id/cdc-history` |
| **Batch & Modul** | `routes/batches.js`, `routes/modules.js` | `/api/admin/batches`, `/api/admin/modules` | CRUD Batch, `POST /:id/start-fresh`, `POST /:id/assign-users`, CRUD Modul Pembelajaran |
| **Agenda & Forum** | `routes/events.js`, `routes/forum.js` | `/api/events`, `/api/forum` | CRUD Event kalender, `GET/POST /topics`, `GET/POST /topics/:id/messages` |
| **Dokumen** | `routes/documents.js` | `/api/documents` | `GET /`, `POST /upload`, `GET /:id/download` (biner + counter), `DELETE /:id` |
| **Notifikasi & Broadcast** | `routes/notifications.js` | `/api/notifications` | `GET /`, `GET /unread-count`, `PUT /:id/read`, `PUT /mark-all-read`, pengingat koordinator, `POST/GET/DELETE /admin/broadcast/*`, `GET /broadcasts/active`, `POST /broadcasts/:id/dismiss` |
| **Admin Operasional** | `routes/admin.js` | `/api/admin` | `GET /monitoring/*`, `POST /reports/generate`, `GET /reports/history`, `GET/POST /backup/*`, `GET/PUT /attendance-settings`, `GET/PUT /geofence/office`, CRUD `/holidays` |
| **Enterprise, AI, Sertifikat & Keamanan** | `routes/features.js` *(120+ endpoint)* | `/api` & `/api/features` | **AI:** `POST /ai/ask`; **Sertifikat:** `/certificates/*`, `/admin/certificates/*`, `pqc-sign/verify`, `ocsp-check`, `crl`; **Izin:** `/leaves/*`; **Chat:** `/messages/*`; **Geofence & BPU:** `/geofences`, `/bpu/rates`, `/placements`, `/brochures`; **Whistleblowing:** `/whistleblowing/*`; **Time-Bank & MBKM:** `/time-bank/*`, `/coordinator/mbkm-export/:userId`, `/coordinator/dossier/generate/:userId`, `/participant/digital-id-card`; **Keamanan & DB Ops:** `/admin/audit-trail/verify`, `/admin/security/*`, `/security/pow/*`, `/security/csp-report`, `/admin/database/*`, `/admin/storage/*`, `/admin/impersonate/*`, `/admin/identity-duplicates`, `/search/knowledge-base`, `/search/fuzzy`, `/reports/columnar-export`, `/admin/print/batch-qr-sheet` |

---

## 10. Sistem Desain UI/UX, Responsivitas & Ketahanan Offline (PWA)

### 10.1. Bahasa Desain "Bento Modern" (`src/index.css`)
- **Palet Warna Resmi:**
  - Kanvas Utama: `#F5F4F0` (*Warm Alabaster*)
  - Kartu Permukaan: `#FFFFFF` dengan border halus `#EAE9E4` & radius `22px`–`28px`
  - Kontras Utama / Sidebar: `#121214` (*Pitch Black*)
  - Aksen Identitas BPJSTK: `#008F4C` (*Emerald Green*)
  - Aksen Pastel Bento: Kuning `#FCE373`, Pink `#F5C6EC`, Hijau `#B8C96E`, Biru `#BDD4F2`
- **Tipografi:** `Plus Jakarta Sans` & `Inter` dengan proteksi global agar tombol, badge, dan tab tidak pernah gepeng atau memotong suku kata secara acak (`:where(button:not(.multiline)) { white-space: nowrap; }`, `shrink-0`, serta `min-w-0 flex-1` pada judul).
- **Isolasi Modal & Portal:** Seluruh modal inti (`Modal.jsx`, `CompanyCertificateModal.jsx`, modal penerbitan sertifikat) dirender via `ReactDOM.createPortal(..., document.body)` untuk menghindari jebakan *CSS stacking context*, mengunci scroll latar, serta otomatis menyembunyikan tombol floating *Tanya BPJSTK AI* saat modal aktif.

### 10.2. Optimasi Performa Frontend & Ketahanan Offline
- **Code Splitting & Auto-Retry (`vite.config.js` + `lazyRetry.js` + `ChunkErrorBoundary.jsx`):** Setiap halaman dimuat secara *lazy* dengan pemecahan bundel vendor (`vendor-react`, `vendor-docs`, `vendor-qr`, `vendor-utils`) dan mekanisme *auto-retry* apabila ada *stale chunk* pasca-deploy baru.
- **PWA Smart Update Nudge (`PwaUpdateNudge.jsx`):** Memberi tahu pengguna saat versi aplikasi baru tersedia dengan protokol `SKIP_WAITING`.
- **Offline Attendance Queue & Background Sync (`offlineQueue.js`, `backgroundSync.js`, `deadLetterQueue.js`):**
  - Saat peserta lapangan kehilangan sinyal, presensi disimpan aman di **IndexedDB** lokal.
  - Sinkronisasi ulang dilakukan otomatis saat koneksi kembali dengan dukungan *Dead Letter Queue (DLQ)* dan *exponential backoff*, disertai *Stateless Cache-First Fallback* (`/api/system/cache-fallback/:key`).

---

## 11. Instalasi, Konfigurasi Environment, Deployment Vercel & Pengujian E2E

### 11.1. Variabel Lingkungan (`.env`)
| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | **Ya** | Connection string Neon PostgreSQL (mode pooled, `?sslmode=require`) |
| `JWT_SECRET` | **Ya** | Kunci rahasia penandatanganan JWT (minimal 32 karakter acak untuk produksi) |
| `VITE_API_URL` | Opsional | Default `/api` |
| `GEMINI_API_KEY` | Opsional | API Key gratis dari Google AI Studio untuk mengaktifkan LLM penuh pada **Tanya BPJSTK AI** |
| `GEMINI_MODEL` | Opsional | Default `gemini-2.5-flash` |
| `AI_GATEWAY_API_KEY` | Opsional | Alternatif provider melalui Vercel AI Gateway |
| `INIT_DB_KEY` | Opsional | Kunci otorisasi khusus jika ingin memanggil endpoint `/api/init-db` |
| `CRON_SECRET` | Opsional | Token otorisasi untuk pemicu otomatis `/api/cron/auto-absence` |

### 11.2. Perintah Pengembangan & Produksi (`package.json`)
```bash
# 1. Instalasi dependensi
npm install

# 2. Inisialisasi skema lengkap & data awal Neon PostgreSQL
npm run db:init

# 3. Menjalankan backend lokal (Port 5000) & frontend Vite (Port 3000)
npm run server
npm run dev

# 4. Build produksi (dist/)
npm run build

# 5. Menjalankan seluruh rangkaian 92 pengujian End-to-End
npm run test:e2e
```

### 11.3. Konfigurasi Deployment Vercel (`vercel.json`)
- **Single Serverless API:** Seluruh permintaan `/api/(.*)` diarahkan ke `/api/index.js` sehingga tetap hemat dan mematuhi batas fungsi Serverless Vercel Hobby Plan.
- **SPA Routing:** Seluruh rute non-aset diarahkan ke `/index.html` dengan header `no-cache, no-store, must-revalidate`, sementara `/assets/(.*)` di-cache `immutable` selama 1 tahun.
- **Penjadwalan Cron Otomatis:** `/api/cron/auto-absence` dijalankan otomatis setiap hari pukul `11:00 UTC` (`18:00 WIB`).

### 11.4. Cakupan Pengujian End-to-End (`scripts/test_e2e.js`)
Sistem dilengkapi skrip verifikasi otomatis menyeluruh yang mencakup **10 Tahap (92 Skenario Uji — 100% PASS)**:
1. **Tahap 1 — Infrastruktur & Healthcheck (3 uji):** Health + Circuit Breaker, `X-Correlation-ID`, Header Hardening.
2. **Tahap 2 — Autentikasi & Multi-Role (5 uji):** Proteksi kredensial salah, Login Admin/Koordinator/Peserta, Session Check.
3. **Tahap 3 — Alur Kerja Administrator (8 uji):** Telemetri, BRIN Index, Log Zstd, Verifikasi Merkle Chain, Geofence, Jam Kerja, Tarif BPU, Broadcast.
4. **Tahap 4 — Alur Kerja Koordinator & Sertifikat (9 uji):** Anak didik, Early Warning, Terbit Sertifikat HMAC, Blokir Sertifikat Ganda, Pengajuan Reissue, Monitoring Admin, Approve Hapus Bersih, Terbit Ulang Prestasi, Verifikasi Publik.
5. **Tahap 5 — Alur Kerja Peserta & Whistleblowing (5 uji):** NTP TrueTime, Transkrip Nilai, Kirim/Lacak/Resolusi Tiket Anonim.
6. **Tahap 6 — Honeytoken & IP Jailing (2 uji):** Deteksi akses ilegal `/.env` & perekaman log jebakan.
7. **Tahap 7 — 15 Fitur Enterprise & Hardening Tahap 1 (15 uji):** SQLi Honeypot, Migration Lock Guard, Self-Healing Pooler, Incident Alerts, Impossible Travel, Blind Indexing, Cursor Pagination, SRI, ETag 304, TOAST, Materialized View, JSONB Overflow, Fuzzy Search, Polymorphic Obfuscation, Clean Purge.
8. **Tahap 8 — 22 Fitur Enterprise & Skalabilitas Tahap 2 (22 uji):** TLS/JA3 Guard, CSP Report, PQC Hybrid Signing, Canary Traps, Proof-of-Work, RLS, Bloom Filter, Partial Indexes, Partitioning, Parquet/DuckDB Export, AVIF Transcoding, Tombstone Purge, Query Cost Guard, Tiered Storage, Adaptive Camera, Idempotency Key, PWA Sync, SSE Presence, Offline Fallback, Edge Geo Tagging, Digital ID Card Rotating QR, PDF Dossier.
9. **Tahap 9 — 15 Fitur Kontinuitas Operasional & Otomasi (15 uji):** Time-Bank Ledger, MBKM Converter, Kuota Izin 3x, Auto-Alfa, OCSP/CRL, Ephemeral Impersonation, Email DMARC/DKIM/BIMI, WhatsApp Cloud Webhook, Duplicate Identity Resolution, PostgreSQL FTS `tsvector`, SHA-256 Deduplication, Zero-Copy Staging Sandbox, Print-Ready Batch QR, PWA Update Nudge, KTM OCR Autofill.
10. **Tahap 10 — Audit Regresi, Keamanan & AI Agent (8 uji):** Auto-Absence Cron, Transactional Batch Assign, Grading UPSERT, Multi-Day Leave Override Alfa, Upload/Download Biner Dokumen, Security Hardening (IDOR/PIN/Password/Anti Self-Approve BPU), Forensic Audit Logs WIB, dan BPJSTK Multi-Tool AI Agent.

### 11.5. Akun Default Pengujian (`neon_schema.sql`)
| Peran | Unique ID | Nama | Penempatan | Kata Sandi Default |
|---|---|---|---|---|
| **Administrator** | `ADM001` | Admin Sistem | — | `password123` |
| **Koordinator** | `KO001` | Fedro | — | `password123` |
| **Koordinator** | `KO002` / `KO003` / `KO004` | Afiyah / Fizka / Paramitha | — | `password123` |
| **Peserta Magang** | `PES001` | Arthur (Binaan `KO001`) | Lapangan | `password123` |
| **Peserta Magang** | `PES002` | Widi Iskandar Rangkuti (Binaan `KO001`) | Kantor | `password123` |
| **Peserta Magang** | `PES003` | Adinda Putri Anggraini (Binaan `KO003`) | Kantor | `password123` |
| **Peserta Magang** | `PES004` | Novita Monic Simanungkalit (Binaan `KO001`) | Lapangan | `password123` |

---
*Dokumentasi ini disusun langsung berdasarkan inspeksi menyeluruh terhadap kode sumber aktual pada repositori `ProjectBPJS`.*

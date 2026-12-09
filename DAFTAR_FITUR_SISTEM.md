# Daftar Lengkap Fitur Sistem — Intelly BPJSTK (`ProjectBPJS`)

> **Nama Sistem:** Intelly BPJSTK — Sistem Informasi Absensi, Penilaian, Akuisisi BPU, Sertifikasi Kriptografis & Asisten AI Pemagangan BPJS Ketenagakerjaan  
> **Lingkungan Produksi:** `https://project-bpjs.vercel.app` (React 19 + Vite 7 • Express 5 Serverless • Neon Cloud PostgreSQL • Vercel AI SDK v7)  
> **Cakupan Dokumen:** Inventaris lengkap seluruh fitur fungsional, fitur per peran pengguna, asisten AI, utilitas lintas halaman, ketahanan offline/PWA, serta kapabilitas keamanan dan backend *enterprise* yang aktif pada codebase produksi.

---

## Daftar Isi

1. [Ringkasan Cakupan Sistem](#1-ringkasan-cakupan-sistem)
2. [Fitur Autentikasi, Sesi Zero-Trust & Akses Publik](#2-fitur-autentikasi-sesi-zero-trust--akses-publik)
3. [Fitur Portal Peserta Magang (`Peserta`)](#3-fitur-portal-peserta-magang-peserta)
4. [Fitur Portal Koordinator Pembimbing (`Koordinator`)](#4-fitur-portal-koordinator-pembimbing-koordinator)
5. [Fitur Portal Administrator (`Administrator`)](#5-fitur-portal-administrator-administrator)
6. [Fitur Asisten AI (`Tanya BPJSTK AI`)](#6-fitur-asisten-ai-tanya-bpjstk-ai)
7. [Fitur Utilitas & Interaksi Global Lintas Peran](#7-fitur-utilitas--interaksi-global-lintas-peran)
8. [Fitur UI/UX, Responsivitas, Performa & Ketahanan Offline (PWA)](#8-fitur-uiux-responsivitas-performa--ketahanan-offline-pwa)
9. [Fitur Keamanan Siber, Anti-Fraud & Kepatuhan UU PDP](#9-fitur-keamanan-siber-anti-fraud--kepatuhan-uu-pdp)
10. [Fitur Backend Enterprise, Otomasi & Optimasi Basis Data](#10-fitur-backend-enterprise-otomasi--optimasi-basis-data)

---

## 1. Ringkasan Cakupan Sistem

| Kategori | Cakupan Aktual pada Codebase |
| :--- | :--- |
| **Peran Pengguna (RBAC)** | 3 Peran: **Peserta** (`role_id = 1`), **Koordinator** (`role_id = 2`), **Administrator** (`role_id = 3`) + Akses Publik Verifikasi Sertifikat |
| **Halaman Antarmuka (SPA)** | **37 Rute Terdaftar** (`2` Publik, `11` Peserta, `12` Koordinator, `12` Administrator) |
| **Modul API Backend** | **15 Router Modular Express 5** + **15 Lapis Pipeline Middleware Keamanan & Optimasi** |
| **Asisten AI Terintegrasi** | **Tanya BPJSTK AI (`BPJSTK Smart Agent`)** dengan **7 RBAC Tools** langsung ke database |
| **Otomasi Terjadwal** | Vercel Cron harian (`/api/cron/auto-absence`) pukul **18:00 WIB** untuk penegakan Auto-Alfa |
| **Basis Data & Ketahanan** | Neon Serverless PostgreSQL (RLS aktif, BRIN, Partial Index, Materialized View, Circuit Breaker) + IndexedDB Offline Queue |

---

## 2. Fitur Autentikasi, Sesi Zero-Trust & Akses Publik

### 2.1 Halaman Login (`/login`)
- **Deteksi Peran Otomatis:** Mengenali prefiks ID (`PES...`, `KO...`, `ADM...`) saat pengguna mengetik sekaligus melakukan *route prefetching* halaman dashboard tujuan agar transisi pasca-login instan.
- **Latar Video 4K Tanpa Stuttering:** Memuat video hero resolusi 4K ke RAM-blob (`HdWorkersAnimation`) untuk pemutaran mulus tanpa *buffering* berulang.
- **Zero-Skeleton Eager Load & Animasi Halus:** Dimuat secara *eager* (tanpa skeleton loading), dilengkapi animasi bertahap untuk teks/kontainer dan animasi tombol *Masuk Sekarang* saat diklik pada desktop.
- **Modal Layanan Resmi 175:** Akses cepat informasi bantuan dan Call Center resmi BPJS Ketenagakerjaan (`175`) langsung dari bilah navigasi login.

### 2.2 Autentikasi Multi-Faktor (TOTP MFA) Wajib untuk Admin & Koordinator
- **Enrolmen QR Code TOTP:** Pada login pertama, Administrator dan Koordinator diarahkan memindai kode QR autentikator (Google Authenticator / Authy / Microsoft Authenticator) atau menyalin kunci manual.
- **Verifikasi 6-Digit OTP & 8 Kode Pemulihan (*Recovery Codes*):** Menghasilkan 8 kode pemulihan sekali pakai yang di-hash di database sebagai cadangan jika perangkat autentikator hilang.
- **Reset MFA oleh Administrator:** Endpoint khusus (`POST /api/auth/mfa/reset/:userId`) bagi Admin untuk mereset konfigurasi MFA akun yang kehilangan akses perangkat.

### 2.3 Manajemen Sesi Zero-Trust & Proteksi Brute-Force
- **Access Token Pendek (15 Menit) + HttpOnly Refresh Cookie:** Token akses hanya disimpan di memori (bukan `localStorage`), sedangkan token penyegaran disimpan pada cookie `HttpOnly; Secure; SameSite=Strict` dengan rotasi otomatis dan revokasi keluarga token (*Refresh Token Family Revocation*).
- **Penguncian Login Durable (*Persistent Lockout*):** Penghitung kegagalan login (maksimal 5× gagal) disimpan permanen di tabel PostgreSQL (`login_lockouts`) per akun dan per IP sehingga tidak hilang saat serverless *cold-start* dan tidak mengunci rekan sekantor di WiFi yang sama.
- **Single-Session Stream & Geo-Heartbeat:** Memantau keaktifan sesi secara real-time (`/api/auth/session-stream`) dan mencatat anomali lokasi login (`/api/auth/geo-heartbeat`).
- **Ubah Kata Sandi Mandiri:** Modal `ChangePasswordModal` yang dapat diakses dari menu profil oleh seluruh peran.

### 2.4 Verifikasi Sertifikat Digital Publik (`/verify-certificate` & `/verify-certificate/:certNumber`)
- Dapat diakses **tanpa login** melalui pemindaian kode QR pada sertifikat cetak maupun digital.
- Menampilkan identitas penerima, jenis sertifikat, nomor registrasi resmi, stempel tanda tangan kriptografis (**HMAC-SHA256 & PQC Hybrid**), serta status pencabutan real-time (**OCSP / CRL**).

---

## 3. Fitur Portal Peserta Magang (`Peserta`)

| No | Fitur & Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| 1 | **Dashboard Peserta** (`/participant/dashboard`) | Ringkasan kehadiran bulan berjalan, capaian progres target, nilai/grade terkini, grafik performa Neo-Dark Bento, jadwal terdekat, dan pintasan cepat ke presensi & akuisisi BPU. |
| 2 | **ID Card Digital Dinamis** (`/participant/id-card`) | Kartu tanda pengenal magang digital dilengkapi kode QR **berotasi dinamis** (*time-bound dynamic QR*) untuk mencegah penyalahgunaan tangkapan layar kartu. |
| 3 | **Absensi Harian, Geofencing & Izin/Sakit** (`/participant/attendance`) | • **Check-in Kantor & Lapangan:** Validasi koordinat GPS (rumus *Haversine*) terhadap lokasi kantor cabang / titik geofence lapangan aktif.<br>• **Swafoto Langsung (*Liveness*) & Sanitasi Foto:** Pengambilan kamera adaptif (`adaptiveCamera`), penghapusan metadata EXIF sensitif + stempel watermark (`photoSanitizer`).<br>• **Anti-Manipulasi Waktu:** Sinkronisasi jam server **TrueTime NTP** untuk mencegah perubahan jam perangkat.<br>• **Catatan Kegiatan Lapangan & Riwayat:** Daftar riwayat presensi terbaru berdampingan dengan jadwal **Hari Libur Nasional & Cuti Bersama**.<br>• **Workflow Pengajuan Izin & Sakit:** Form pengajuan izin/sakit dengan pelacakan kuota izin bulanan, unggah bukti surat dokter, dan status persetujuan koordinator.<br>• **Mode Offline:** Presensi tetap tersimpan ke antrean lokal IndexedDB saat sinyal terputus dan disinkronkan otomatis saat daring kembali. |
| 4 | **Pelaporan Akuisisi BPU** (`/participant/acquisition-result`) | • Pencatatan data calon/peserta **BPU (Bukan Penerima Upah)** baru lengkap dengan validasi dan **Blind Index NIK**.<br>• **Pemindai OCR KTM/KTP (`KtmScannerModal`):** Ekstraksi teks identitas otomatis langsung di sisi klien (`clientOcrExtractor` / `ktmOcrExtractor`).<br>• Unggah bukti pembayaran iuran & foto bukti sosialisasi lapangan, konfirmasi pembayaran, serta pelacakan status verifikasi oleh Koordinator. |
| 5 | **Nilai & Sertifikat Magang** (`/participant/scores`) | Rincian nilai per komponen dan bobot dinamis, kalkulasi nilai akhir & predikat huruf (A/B/C/D/E), serta pratinjau dan unduh **E-Sertifikat Resmi** (`CompanyCertificateModal`) lengkap dengan QR verifikasi (`QRCodeModal`). |
| 6 | **Progress Target Magang** (`/participant/progress`) | Pelacakan visual capaian 6 metrik target magang aktif: **Kunjungan BPU**, **Akuisisi BPU**, **Kunjungan PU**, **Video Viralisasi**, **Seminar**, dan **Sosialisasi**. |
| 7 | **Jadwal & Kalender** (`/participant/calendar`) | Tampilan kalender bulanan interaktif yang menampilkan agenda magang, jadwal evaluasi, dan hari libur nasional resmi. |
| 8 | **Katalog Brosur Digital BPU** (`/participant/brochures`) | Galeri materi edukasi & brosur digital resmi program BPJSTK untuk mendukung kegiatan sosialisasi dan akuisisi di lapangan. |
| 9 | **Basis Dokumen & Modul** (`/participant/documents`) | Repositori materi pelatihan, SOP, dan formulir magang; mendukung pencarian teks penuh bahasa Indonesia (**Indonesian FTS**), unggah, dan unduh dokumen. |
| 10 | **Forum Diskusi** (`/participant/forum`) | Ruang diskusi terstruktur antar peserta dan koordinator untuk tanya jawab kendala lapangan, pengumuman tim, dan berbagi praktik terbaik. |
| 11 | **Pusat Notifikasi** (`/participant/notifications`) | Daftar lengkap pemberitahuan sistem (persetujuan izin, hasil verifikasi BPU, penerbitan sertifikat, pengingat koordinator, dan broadcast admin) dengan status baca/belum dibaca. |

---

## 4. Fitur Portal Koordinator Pembimbing (`Koordinator`)

| No | Fitur & Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| 1 | **Dashboard Koordinator & Early Warning AI** (`/coordinator/dashboard`) | Ikhtisar seluruh peserta binaan, ringkasan antrean verifikasi (presensi, izin, BPU), serta **AI Early Warning Drop-Off** untuk mendeteksi dini peserta dengan tren kehadiran atau akuisisi menurun. |
| 2 | **Data Peserta Binaan** (`/coordinator/participants`) | Daftar lengkap anak didik binaan beserta filter status/batch, progres target, nilai/grade, serta modal **Detail Peserta (`ParticipantDetails`)** yang menampilkan profil, rekap presensi, dan performa komprehensif. |
| 3 | **Absensi Anak Didik & Verifikasi** (`/coordinator/mentee-attendance`) | • Matriks kehadiran seluruh anak didik binaan.<br>• Pemeriksaan foto selfie, titik koordinat GPS, dan catatan harian.<br>• Persetujuan / penolakan pengajuan izin dan sakit.<br>• Pemicu manual **Auto-Alfa** bagi peserta yang melewati batas jam kerja.<br>• Cetak rekap presensi siap print (`attendancePrintBuilder`). |
| 4 | **Verifikasi Akuisisi BPU** (`/coordinator/bpu-acquisitions`) | Audit hasil akuisisi BPU peserta binaan, pratinjau bukti pembayaran & dokumentasi sosialisasi, serta aksi persetujuan (*approve*) atau penolakan (*reject*) dengan catatan. |
| 5 | **Penilaian Peserta & Riwayat Perubahan (CDC)** (`/coordinator/grading`) | Input dan pembaruan skor peserta berdasarkan komponen bobot aktif, kalkulasi grade otomatis, serta pelacakan **Change Data Capture (CDC Diff History)** untuk setiap perubahan nilai demi akuntabilitas audit. |
| 6 | **Manajemen & Penerbitan Sertifikat** (`/coordinator/certificates`) | • Penerbitan 3 jenis sertifikat resmi: **Kelulusan (*Completion*)**, **Prestasi (*Achievement*)**, dan **Partisipasi (*Participation*)**.<br>• **Penerbitan Massal (*Bulk Issue*)** untuk peserta yang memenuhi syarat.<br>• **Proteksi Anti-Fraud:** Aturan ketat **1 Peserta = 1 Sertifikat** dan otorisasi ulang kata sandi Koordinator sebelum menerbitkan.<br>• **Pengajuan Koreksi / Reissue:** Jika ada kesalahan data, Koordinator mengajukan permohonan reissue yang wajib disetujui Administrator. |
| 7 | **Analisis Metrik & Performa** (`/coordinator/analysis`) | Visualisasi analitik pencapaian target, distribusi nilai, tren kehadiran, dan perbandingan kinerja antar peserta binaan. |
| 8 | **Template Evaluasi** (`/coordinator/templates`) | Pembuatan, penyaringan kategori, dan pengelolaan template catatan evaluasi agar umpan balik kepada peserta lebih cepat dan konsisten. |
| 9 | **Pengingat & Broadcast Binaan** (`/coordinator/reminders`) | Pengiriman pengingat langsung kepada anak didik binaan serta konfigurasi aturan pengingat otomatis. |
| 10 | **Agenda & Jadwal** (`/coordinator/calendar`) | Pengelolaan dan pemantauan kalender agenda bimbingan serta hari libur nasional. |
| 11 | **Katalog Brosur BPU** (`/coordinator/brochures`) | Akses dan pengelolaan referensi materi brosur sosialisasi BPU untuk dibagikan kepada peserta binaan. |
| 12 | **Forum Diskusi** (`/coordinator/forum`) | Moderasi dan partisipasi aktif pada diskusi bimbingan bersama seluruh peserta. |

---

## 5. Fitur Portal Administrator (`Administrator`)

| No | Fitur & Rute | Kemampuan Utama |
| :--- | :--- | :--- |
| 1 | **Dashboard Administrator** (`/admin/dashboard`) | Pusat kendali eksekutif berisi total pengguna aktif, status keamanan 24 jam (*Security Pulse*), statistik anomali, metrik kesehatan server & database Neon, dan log aktivitas terbaru. |
| 2 | **Kelola Pengguna** (`/admin/users`) | CRUD lengkap akun Peserta, Koordinator, dan Administrator (`UserModal`), pengaturan penempatan (**Kantor** / **Lapangan**), pemetaan Koordinator pembimbing, filter berdasarkan peran, status aktif/nonaktif, dan reset MFA. |
| 3 | **Kelola Batch Magang** (`/admin/batches`) | Pembuatan dan pengelolaan gelombang (*batch*) magang, penugasan peserta ke batch secara massal, serta fitur **Start Fresh** untuk memulai periode batch baru secara bersih. |
| 4 | **Jadwal Kerja & Hari Libur** (`/admin/work-schedule`) | Pengaturan jam masuk, batas tepat waktu, jam pulang, batas otomatis **Auto-Alfa (WIB)**, kuota izin bulanan, serta CRUD **Hari Libur Nasional & Cuti Bersama** (yang otomatis menonaktifkan presensi & Auto-Alfa pada tanggal libur). |
| 5 | **Lokasi Kantor & Geofencing** (`/admin/office-location`) | Konfigurasi koordinat lintang/bujur kantor cabang utama, radius validasi GPS (meter) berbasis algoritma *Haversine*, serta pengelolaan titik lokasi geofence aktif. |
| 6 | **Bobot Nilai & Pengaturan Sertifikat** (`/admin/grading-settings`) | • Konfigurasi target numerik 6 aktivitas magang dan persentase bobot penilaian.<br>• Pengaturan ambang batas *cut-off* predikat nilai (A/B/C/D/E).<br>• Pengaturan profil penandatangan resmi, **Kanvas Tanda Tangan Digital (`SignatureCaptureInput`)**, dan pratinjau langsung tampilan sertifikat. |
| 7 | **Pengaturan Kalkulator BPU** (`/admin/bpu-calculator`) | Pengelolaan tarif resmi iuran BPU (JKK, JKM, JHT) dan tabel manfaat secara dinamis di database, dilengkapi **Simulator Kalkulator Live** untuk menguji hasil perhitungan secara langsung. |
| 8 | **Laporan Sistem** (`/admin/reports`) | Generator laporan resmi berdasarkan jenis laporan, rentang tanggal, dan batch; mendukung ekspor CSV/Excel (dengan proteksi *CSV Formula Injection*) serta arsip riwayat laporan yang dapat diunduh ulang. |
| 9 | **Pusat Monitoring & Audit Forensik** (`/admin/monitoring`) | Konsol observabilitas terpadu dengan **6 Tab Khusus**:<br>1. **Audit Forensik:** Log aktivitas lengkap, filter mutasi data & anomali, serta verifikasi integritas **Merkle Audit Trail**.<br>2. **Telemetri & Database:** Pemantauan latensi API (P95), *cold-start* Vercel, penggunaan memori/storage Neon, dan status efisiensi indeks **BRIN**.<br>3. **Honeytoken & Jailed IP:** Daftar jebakan penyusup (*honeytoken traps*) yang terpicu, daftar IP yang diblokir otomatis, serta tombol *Unban IP*.<br>4. **Whistleblowing Anonim:** Kotak masuk laporan pengaduan anonim terisolasi beserta form respons tindak lanjut status laporan.<br>5. **Komparasi Batch & Wilayah:** Analisis perbandingan kinerja lintas batch dan unit kerja.<br>6. **Monitoring & Anti-Fraud Sertifikat:** Audit penerbitan sertifikat (termasuk deteksi penerbitan di luar jam kerja), persetujuan/penolakan permohonan koreksi (*reissue*), serta eksekusi *purge* bersih sertifikat bermasalah. |
| 10 | **Import / Export Massal** (`/admin/import-export`) | Impor akun pengguna massal melalui file Excel/CSV (dengan validasi duplikat) dan ekspor dataset operasional sistem. |
| 11 | **Backup & Restore Zero-Knowledge** (`/admin/backup`) | • **Enkripsi Sisi Klien (AES-256-GCM):** Pembuatan berkas cadangan terenkripsi *Zero-Knowledge* menggunakan *passphrase* admin sehingga server tidak pernah mengetahui kunci dekripsinya.<br>• Pembuatan snapshot database, daftar riwayat backup, pemulihan (*restore*), peringatan arsip data lama (`ArchivalAlertModal`), serta pemicu **Cold Storage Archival** & **VACUUM Maintenance**. |
| 12 | **Broadcast Pengumuman** (`/admin/broadcast`) | Pengiriman pengumuman global berbentuk pop-up ke target peran tertentu (Semua / Peserta / Koordinator), pengaturan jadwal & batas waktu penayangan, pratinjau langsung, dan riwayat broadcast aktif. |

---

## 6. Fitur Asisten AI (`Tanya BPJSTK AI`)

Diakses melalui tombol mengambang **Tanya BPJSTK AI** (`TanyaBPJSBot.jsx`) dari seluruh halaman portal setelah login, didukung arsitektur **Multi-Provider `ToolLoopAgent`** (`server/utils/bpjstkAgent.js`):

- **Rantai Fallback 3 Tingkat:** Google AI Studio (`Gemini 2.5 Flash`) → Vercel AI Gateway → *Deterministic Planner Fallback* (tetap menjawab secara akurat menggunakan data database meski kuota LLM sedang habis).
- **7 RBAC Live Tools:**
  1. `lookup_bpjs_regulation`: Mencari regulasi resmi 5 Program BPJSTK (JKK, JKM, JHT, JP, JKP), BPU, STMB, klaim, geofencing, Auto-Alfa, dan sertifikat dari Knowledge Base PostgreSQL.
  2. `calculate_bpu_contribution`: Menghitung simulasi iuran BPU secara presisi menggunakan tarif aktif dari tabel `bpu_rates` (Paket 2 Program JKK+JKM atau 3 Program JKK+JKM+JHT untuk 1–12 bulan).
  3. `get_my_internship_summary`: Mengambil ringkasan data operasional real-time sesuai peran pengguna yang login (Peserta: absensi, progres, nilai, sertifikat; Koordinator: ringkasan anak didik & antrean verifikasi; Admin: statistik sistem, anomali 24 jam, dan antrean reissue).
  4. `get_attendance_schedule_and_geofence`: Mengambil jadwal jam kerja resmi, batas Auto-Alfa WIB, hari libur terdekat, kuota izin bulanan, dan titik geofence aktif.
  5. `get_grading_targets_and_rules`: Mengambil target pencapaian magang, bobot penilaian %, batas kelulusan grade, dan profil penandatangan sertifikat.
  6. `check_leave_and_certificate_status`: Mengecek status pengajuan izin/sakit, sisa kuota izin, dan status sertifikat / antrean reissue.
  7. `search_mentee_status`: *(Khusus Koordinator & Administrator — otomatis ditolak untuk Peserta)* Mencari profil, kehadiran, progres, nilai, dan status sertifikat anak didik berdasarkan nama, `unique_id`, atau seluruh daftar aktif (`ALL`).

---

## 7. Fitur Utilitas & Interaksi Global Lintas Peran

- **Command Palette (`Ctrl+K` / `⌘K` — `CommandPaletteModal`):** Pencarian cepat lintas menu dan entitas menggunakan *Typo-Tolerant Fuzzy Search* (algoritma jarak *Levenshtein*).
- **Live Chat Bimbingan (`LiveChatModal`):** Obrolan internal langsung antara Peserta dan Koordinator pembimbing dari sidebar (*Tools → Chat Bimbingan*).
- **Kalkulator Simulasi Iuran BPU (`CalculatorModal`):** Modal simulasi cepat iuran dan rincian manfaat program BPU untuk membantu edukasi lapangan.
- **Kanal Whistleblowing & Konseling Anonim (`WhistleblowingModal`):** Sarana pengaduan pelanggaran atau konseling secara anonim yang menerbitkan kode tiket pelacakan terisolasi tanpa menyimpan identitas pelapor pada tiket publik.
- **Dual-Control Security PIN (`SecurityPinModal`):** Verifikasi PIN keamanan master (prinsip *Two-Person / Dual Control*) untuk tindakan kritis tertentu.
- **Broadcast Pop-up Otomatis (`BroadcastPopup`):** Menampilkan pengumuman prioritas dari Administrator saat pengguna masuk, dengan aksi tutup permanen (*dismiss*) per pengguna.
- **Mode Pemeliharaan Dinamis (`MaintenanceOverlay`):** Saklar *maintenance mode* real-time dari server dengan layar pemeliharaan otomatis bagi pengguna umum serta *whitelist bypass* khusus Administrator.
- **Indikator Telemetri Header (`Header.jsx`):** Pemantauan langsung status koneksi (*Online/Offline*), jumlah antrean gagal sinkronisasi (**Dead Letter Queue**), peringatan manipulasi jam perangkat (**TrueTime NTP Drift**), dan *badge* notifikasi belum dibaca.
- **Navigasi Cepat (`ScrollToTopButton`):** Tombol mengambang *Ke Atas* yang muncul otomatis saat halaman digulir jauh ke bawah.

---

## 8. Fitur UI/UX, Responsivitas, Performa & Ketahanan Offline (PWA)

- **Sistem Desain Neo-Dark Bento AI:** Antarmuka gelap obsidian (`#09090B` / `#121216` / `#18181D`) dengan aksen resmi BPJSTK Emerald (`#008F4C` / `#10B981`) dan Violet AI (`#8B5CF6`), tata letak grid simetris, serta portal modal terkunci tanpa *background scroll bleed*.
- **Responsif Penuh Multi-Perangkat:** Teruji tanpa *horizontal overflow* di seluruh rentang layar mulai dari smartphone kecil (`320px`), smartphone standar (`375px`), tablet portrait/landscape (`768px`/`1024px`), laptop (`1024px`/`1280px`), hingga monitor desktop lebar (`1440px+`).
- **Optimasi Kecepatan Muat:**
  - *Code-splitting* per rute dengan `lazyRetry` + `ChunkErrorBoundary` (tahan terhadap pembaruan chunk pasca-deploy).
  - *Route Prefetching* saat hover/focus/touch pada tautan sidebar dan input login.
  - Sistem **Skeleton Loading** seragam di seluruh halaman data (kecuali `/login` yang dimuat langsung tanpa skeleton).
  - Cache GET sisi klien 30 detik + deduplikasi request *in-flight* + HTTP `304 Not Modified` berbasis Strong ETag + kompresi Brotli/Gzip.
- **Ketahanan Offline & PWA:**
  - **Offline Queue (`IndexedDB`) & Background Sync:** Menyimpan operasi penting (seperti presensi lapangan) saat perangkat luring dan mengirim ulang otomatis ketika jaringan pulih.
  - **Dead Letter Queue (DLQ):** Menampung permintaan yang gagal permanen untuk pemulihan terkontrol.
  - **PWA Smart Update Nudge (`PwaUpdateNudge`):** Notifikasi pembaruan versi aplikasi non-intrusif ketika Service Worker baru siap aktif.

---

## 9. Fitur Keamanan Siber, Anti-Fraud & Kepatuhan UU PDP

1. **HTTP Header Hardening & Strict CSP (A1):** `Content-Security-Policy` ketat tanpa `'unsafe-inline'` maupun `'unsafe-eval'`, `Strict-Transport-Security` (HSTS), `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, dan pelaporan pelanggaran CSP otomatis.
2. **Isolasi Data Native PostgreSQL RLS (A2):** Kebijakan `FORCE ROW LEVEL SECURITY` pada tabel data inti dengan peran non-owner `app_runtime` (tanpa hak `BYPASSRLS`) untuk mencegah kebocoran lintas akun (IDOR).
3. **Fail-Fast Secret Guard (A5):** Validasi otomatis panjang dan kekuatan rahasia lingkungan (`scripts/validate_env.mjs` & `server/config/secrets.js`) yang menolak build/start di produksi apabila secret kosong atau menggunakan nilai default.
4. **Pertahanan Intrusi & Anti-Bot:**
   - **Sliding-Window Rate Limiter & IP Jailing** + **Cryptographic Proof-of-Work (PoW) Challenge**.
   - **Honeytoken Traps** (endpoint admin palsu) & **Storage Canary Decoy Traps** (`/storage/confidential/*`) yang otomatis mencatat dan memenjarakan IP penyerang.
   - **TLS Fingerprint / JA3-JA4 Guard** & **Client-Side Runtime Integrity Guard** (anti *monkey-patch* & anti injeksi skrip).
5. **Integritas Transaksi & Anti-Replay:**
   - **HMAC Request Signing** (`x-signature`, `x-timestamp`, `x-nonce`) dan **Idempotency Key Engine** untuk mencegah transaksi ganda.
   - **Polymorphic Payload Obfuscation** dan **Device Fingerprint Guard**.
   - **Velocity Detector** untuk mendeteksi perpindahan lokasi (*impossible travel*) yang tidak wajar.
6. **Kriptografi Lanjut & Audit Anti-Tampering:**
   - **Append-Only Merkle Audit Chain:** Setiap log aktivitas terikat hash kriptografis berantai sehingga manipulasi historis langsung terdeteksi.
   - **Sertifikat PQC Hybrid Signature + OCSP/CRL:** Tanda tangan digital tahan kuantum hibrida serta protokol status pencabutan sertifikat online.
7. **Kepatuhan UU PDP No. 27 Tahun 2022:**
   - **PII Encryption (AES-256-GCM)**, **NIK Blind Index** (pencarian NIK terenkripsi tanpa membuka teks asli), serta **PDP Data Masking** otomatis pada tampilan/API non-berwenang.

---

## 10. Fitur Backend Enterprise, Otomasi & Optimasi Basis Data

Selain fitur yang terhubung langsung ke halaman utama, backend (`server/routes/features.js` & `server/utils/`) menyediakan rangkaian kapabilitas *enterprise* berikut:

| Kelompok | Daftar Fitur Backend Enterprise |
| :--- | :--- |
| **Otomasi Operasional & Dokumen** | • **Auto-Absence Cron Engine:** Penetapan status *Alfa* otomatis setiap hari kerja pukul 18:00 WIB (mengecualikan akhir pekan, hari libur nasional, dan izin disetujui).<br>• **Time-Bank Overtime & Comp-Time Ledger:** Pencatatan jam lembur dan klaim cuti pengganti (*comp-time*).<br>• **MBKM / Kemendikbudristek Converter:** Konversi otomatis logbook & capaian magang ke format penilaian MBKM.<br>• **One-Click Batch PDF Evaluation Dossier:** Kompilasi berkas evaluasi PDF kolektif per batch.<br>• **Print-Ready Batch QR Generator:** Pembuatan lembar cetak kode QR massal ukuran A4/A3 lengkap dengan *crop marks*. |
| **Integrasi Komunikasi & Identitas** | • **WhatsApp Business Cloud API Webhook:** Pengiriman notifikasi template resmi & penerimaan webhook WhatsApp.<br>• **Verified Email Compliance (DMARC, DKIM & BIMI):** Profil kepatuhan email resmi berlogo merek.<br>• **Automated Duplicate Identity Resolution:** Deteksi cepat duplikat NIK/NIM menggunakan **Bloom Filter** dan alur resolusi identitas ganda.<br>• **Zero-Trust Ephemeral Impersonation:** Sesi impersonasi sementara beraudit ketat untuk dukungan teknis Admin. |
| **Media, Penyimpanan & Ekspor** | • **Direct-to-Cloud Pre-Signed Upload:** Unggahan berkas terotentikasi dengan tanda tangan sementara.<br>• **Storage File Deduplication (SHA-256):** Penghapusan duplikasi file berdasarkan hash konten.<br>• **Adaptive AVIF Transcoder:** Optimalisasi ukuran gambar presensi/dokumen.<br>• **Vectorised Columnar Export (Parquet/DuckDB):** Ekspor analitik berformat kolumnar.<br>• **Tiered Storage Lifecycle & Cold Archival:** Migrasi data historis ke penyimpanan dingin + **Dead Data Tombstoning & Batch Purge**. |
| **Performa & Ketahanan Database** | • **Self-Healing PG Connection Pool & 3-State Circuit Breaker:** Pemulihan otomatis kebocoran koneksi dan perlindungan *fail-fast* saat gangguan jaringan database.<br>• **Query Cost Budgeting & Slow Query Auto-Cancel Guard:** Mencegah kueri berat membebani database.<br>• **BRIN Indexing, Partial Indexes & Automated Range Partitioning:** Penghematan ruang penyimpanan dan percepatan kueri log/presensi berskala besar.<br>• **Materialized View Scheduler & Adaptive JSONB Normalization:** Agregasi performa batch ultra-cepat dan pemadatan struktur JSONB/TOAST.<br>• **Zero-Copy Staging Sandbox & Migration Lock Guard:** Pembuatan lingkungan staging terisolasi dan pengaman migrasi skema.<br>• **Distributed Tracing (`X-Correlation-ID`), Telemetry Latency Tracker & Incident Alert Webhook:** Pelacakan request ujung-ke-ujung dan pengiriman notifikasi insiden keamanan. |

---

> **Dokumen Pendukung Lainnya di Repositori:**  
> - [DOKUMENTASI_SISTEM_LENGKAP.md](DOKUMENTASI_SISTEM_LENGKAP.md) — Panduan menyeluruh sistem, skema database, katalog API, dan panduan deployment.  
> - [ARSITEKTUR_DAN_KEAMANAN_SISTEM.md](ARSITEKTUR_DAN_KEAMANAN_SISTEM.md) — Spesifikasi mendalam arsitektur teknis dan keamanan berlapis (*defense-in-depth*).

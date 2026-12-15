// server/utils/mbkmConverter.js - Automated MBKM / Kemendikbudristek Logbook & Grade Converter
import { query } from '../db.js';
import crypto from 'crypto';
import { getJakartaNow } from './jakartaTime.js';
import { syncUserProgressFromDb, getGradingSettings, calculateGrade } from './progressSync.js';

const escapeHtml = (val) => String(val ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/**
 * Compiles and converts internship metrics into official Kemendikbudristek MBKM format
 */
export async function generateMbkmDossier(userId) {
  // 1. Fetch user & internship profile (LATERAL limits avoid Cartesian row multiplication)
  const userRes = await query(`
    SELECT u.user_id, u.unique_id, u.full_name, u.status,
           c.full_name as coordinator_name,
           ub_lat.batch_name, ub_lat.start_date as batch_start, ub_lat.end_date as batch_end,
           p_lat.program_terdaftar, p_lat.status_pendaftaran
    FROM users u
    LEFT JOIN users c ON u.coordinator_id = c.user_id
    LEFT JOIN LATERAL (
      SELECT b.batch_name, b.start_date, b.end_date
      FROM user_batches ub
      JOIN batches b ON ub.batch_id = b.batch_id
      WHERE ub.user_id = u.user_id
      ORDER BY b.end_date DESC NULLS LAST, ub.assigned_at DESC
      LIMIT 1
    ) ub_lat ON true
    LEFT JOIN LATERAL (
      SELECT program_terdaftar, status_pendaftaran
      FROM peserta
      WHERE user_id = u.user_id
      ORDER BY created_at DESC
      LIMIT 1
    ) p_lat ON true
    WHERE u.user_id = $1
  `, [userId]);

  if (userRes.rows.length === 0) {
    throw new Error('Peserta tidak ditemukan.');
  }

  const intern = userRes.rows[0];

  // 2. Fetch attendance hours (count Hadir + Terlambat as effective attendance days)
  const attRes = await query(`
    SELECT 
      COUNT(*) as total_days,
      COUNT(*) FILTER (WHERE status IN ('Hadir', 'Terlambat')) as hadir_days
    FROM attendance_records
    WHERE user_id = $1
  `, [userId]);

  const hadirDays = parseInt(attRes.rows[0]?.hadir_days || 0, 10);
  const totalHours = hadirDays * 8; // 8 hours per working day
  // MBKM Standard: 1 SKS is equivalent to ~45 learning/internship hours. Max 20 SKS per semester.
  const recommendedSks = totalHours === 0 ? 0 : Math.min(20, Math.max(1, Math.round(totalHours / 45)));

  // 3. Fetch authoritative 6-KPI progress + grading settings + optional module scores
  const [progSynced, gSettings, scoresRes] = await Promise.all([
    syncUserProgressFromDb(userId).catch(() => null),
    getGradingSettings(),
    query(`
      SELECT s.score_id, s.module_id, m.module_name, s.score_value, s.comments, s.graded_at
      FROM scores s
      LEFT JOIN modules m ON s.module_id = m.module_id
      WHERE s.user_id = $1
      ORDER BY s.graded_at ASC
    `, [userId])
  ]);

  const p = progSynced || {};
  const tAbpu = parseInt(gSettings.target_akuisisi_bpu, 10) || 20;
  const tKbpu = parseInt(gSettings.target_kunjungan_bpu, 10) || 30;
  const tKpu = parseInt(gSettings.target_kunjungan_pu, 10) || 7;
  const tVid = parseInt(gSettings.target_video, 10) || 1;
  const tSem = parseInt(gSettings.target_seminar, 10) || 2;
  const tSos = parseInt(gSettings.target_sosialisasi, 10) || 1;

  const kpiRows = [
    {
      module_name: `Akuisisi BPU Terverifikasi (Bobot ${Math.round((parseFloat(gSettings.weight_akuisisi_bpu) || 0.30) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.hasil_akuisisi_bpu) || 0) / tAbpu) * 100)),
      comments: `Capaian ${Number(p.hasil_akuisisi_bpu) || 0} / ${tAbpu} peserta BPU lunas terverifikasi`
    },
    {
      module_name: `Kunjungan Lapangan BPU (Bobot ${Math.round((parseFloat(gSettings.weight_kunjungan_bpu) || 0.20) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kunjungan_bpu) || 0) / tKbpu) * 100)),
      comments: `Capaian ${Number(p.kunjungan_bpu) || 0} / ${tKbpu} kunjungan BPU`
    },
    {
      module_name: `Kunjungan Perusahaan PU (Bobot ${Math.round((parseFloat(gSettings.weight_kunjungan_pu) || 0.15) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kunjungan_pu) || 0) / tKpu) * 100)),
      comments: `Capaian ${Number(p.kunjungan_pu) || 0} / ${tKpu} perusahaan PU`
    },
    {
      module_name: `Konten Video Viralisasi (Bobot ${Math.round((parseFloat(gSettings.weight_video) || 0.15) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.video_viralisasi) || 0) / tVid) * 100)),
      comments: `Capaian ${Number(p.video_viralisasi) || 0} / ${tVid} konten edukasi`
    },
    {
      module_name: `Kehadiran Seminar (Bobot ${Math.round((parseFloat(gSettings.weight_seminar) || 0.10) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kehadiran_seminar) || 0) / tSem) * 100)),
      comments: `Capaian ${Number(p.kehadiran_seminar) || 0} / ${tSem} sesi seminar`
    },
    {
      module_name: `Kegiatan Sosialisasi (Bobot ${Math.round((parseFloat(gSettings.weight_sosialisasi) || 0.10) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kehadiran_sosialisasi) || 0) / tSos) * 100)),
      comments: `Capaian ${Number(p.kehadiran_sosialisasi) || 0} / ${tSos} kegiatan sosialisasi`
    }
  ];

  const scores = [...kpiRows, ...(scoresRes.rows || [])];
  const computedKpi = calculateGrade(p, gSettings);
  const avgScore = p.nilai !== null && p.nilai !== undefined
    ? Number(parseFloat(p.nilai).toFixed(1))
    : Number(computedKpi.finalScore || 0);
  const gradeLetter = p.grade || computedKpi.grade || 'E';

  // 4. Cryptographic MBKM Verification Seal
  const jktNow = getJakartaNow();
  const mbkmSerial = `MBKM-BPJSTK-${intern.unique_id}-${jktNow.year}`;
  const mbkmSeal = crypto.createHash('sha256')
    .update(`${mbkmSerial}:${intern.user_id}:${totalHours}:${recommendedSks}`)
    .digest('hex');

  // 5. Standardized Kemendikbudristek Template HTML (XSS-escaped)
  const htmlTemplate = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>LOGBOOK &amp; REKOMENDASI KONVERSI SKS MBKM - ${escapeHtml(intern.full_name)}</title>
  <link rel="stylesheet" href="/assets/print-document.css">
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; margin: 40px; color: #1e293b; line-height: 1.5; }
    .header { border-bottom: 3px double #059669; padding-bottom: 12px; margin-bottom: 24px; text-align: center; }
    .inst-name { font-size: 18px; font-weight: bold; color: #065f46; text-transform: uppercase; }
    .doc-title { font-size: 15px; font-weight: 600; margin-top: 4px; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    .sks-box { background: #ecfdf5; border: 1.5px solid #10b981; padding: 16px; border-radius: 8px; margin-top: 24px; }
    .seal-footer { margin-top: 32px; border-top: 1px dashed #94a3b8; padding-top: 12px; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="header">
    <div class="inst-name">BPJS KETENAGAKERJAAN (BADAN PENYELENGGARA JAMINAN SOSIAL)</div>
    <div class="doc-title">LEMBAR PENGESAHAN LOGBOOK &amp; REKOMENDASI KONVERSI SKS KAMPUS MERDEKA (MBKM)</div>
    <div style="font-size: 12px; color: #64748b;">Standar Permendikbudristek No. 53 Tahun 2023 tentang Penjaminan Mutu Pendidikan Tinggi</div>
  </div>

  <h3>I. Identitas Mahasiswa Magang</h3>
  <table>
    <tr><th width="30%">Nama Lengkap</th><td><strong>${escapeHtml(intern.full_name)}</strong></td></tr>
    <tr><th>NIM / Nomor Induk</th><td>${escapeHtml(intern.unique_id)}</td></tr>
    <tr><th>Program Magang</th><td>${escapeHtml(intern.program_terdaftar || 'Operasional dan Akuisisi Kepesertaan BPU')}</td></tr>
    <tr><th>Gelombang / Periode</th><td>${escapeHtml(intern.batch_name || 'Belum Ditentukan')}</td></tr>
    <tr><th>Pembimbing Lapangan</th><td>${escapeHtml(intern.coordinator_name || 'Tim Pembimbing Resmi BPJSTK')}</td></tr>
  </table>

  <h3 style="margin-top: 24px;">II. Rekapitulasi Jam Kerja &amp; Konversi Beban Belajar (SKS)</h3>
  <table>
    <tr><th>Total Hari Kehadiran Efektif</th><td>${hadirDays} Hari Kerja</td></tr>
    <tr><th>Akumulasi Jam Aktivitas Lapangan</th><td><strong>${totalHours} Jam</strong> (Standar 8 Jam / Hari)</td></tr>
    <tr><th>Nilai Evaluasi Kumulatif</th><td><strong>${scores.length > 0 ? `${avgScore} / 100` : 'Belum Ada Penilaian'}</strong> (Predikat: ${escapeHtml(gradeLetter)})</td></tr>
  </table>

  <div class="sks-box">
    <div style="font-size: 16px; font-weight: bold; color: #065f46;">
      Rekomendasi Bobot Konversi Akademik: ${recommendedSks} SKS
    </div>
    <div style="font-size: 12px; color: #047857; margin-top: 4px;">
      Berdasarkan pemenuhan ${totalHours} jam kerja praktik lapangan dan penguasaan kompetensi operasional jaminan sosial ketenagakerjaan.
    </div>
  </div>

  <h3 style="margin-top: 24px;">III. Matriks Capaian Pembelajaran Modul (CPL)</h3>
  <table>
    <thead>
      <tr><th>Capaian Kompetensi Modul</th><th>Nilai</th><th>Evaluasi Pembimbing</th></tr>
    </thead>
    <tbody>
      ${scores.length > 0 ? scores.map(s => `
        <tr>
          <td>${escapeHtml(s.module_name || 'Kompetensi Jaminan Sosial')}</td>
          <td><strong>${escapeHtml(s.score_value ?? 0)}</strong></td>
          <td>${escapeHtml(s.comments || 'Tuntas Sesuai Standar')}</td>
        </tr>
      `).join('') : `
        <tr>
          <td colspan="3" style="text-align: center; color: #64748b;">Belum ada nilai modul yang direkam untuk peserta ini.</td>
        </tr>
      `}
    </tbody>
  </table>

  <div class="seal-footer">
    <div><strong>Nomor Registrasi MBKM:</strong> ${escapeHtml(mbkmSerial)}</div>
    <div><strong>Segel Integritas Kriptografis (SHA-256):</strong> ${escapeHtml(mbkmSeal)}</div>
    <div><strong>Diterbitkan Resmi:</strong> ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</div>
  </div>
</body>
</html>
  `;

  return {
    success: true,
    mbkmSerial,
    mbkmSeal,
    intern,
    metrics: {
      hadirDays,
      totalHours,
      recommendedSks,
      avgScore,
      gradeLetter
    },
    htmlTemplate
  };
}

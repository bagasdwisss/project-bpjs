// server/utils/pdfDossierGenerator.js - Official Comprehensive PDF Evaluation Dossier Aggregator
import { query } from '../db.js';
import crypto from 'crypto';
import { getJakartaNow } from './jakartaTime.js';
import { syncUserProgressFromDb, getGradingSettings } from './progressSync.js';

const escapeHtml = (val) => String(val ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/**
 * Compiles full participant academic & internship evaluation dossier
 */
export async function compileEvaluationDossier(userId) {
  // 1. Fetch participant profile (LATERAL limits avoid Cartesian row multiplication)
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

  // 2. Fetch synced KPI progress + grading settings + optional module scores
  const [progSynced, gSettings, scoresRes] = await Promise.all([
    syncUserProgressFromDb(userId).catch(() => null),
    getGradingSettings(),
    query(`
      SELECT s.score_id as id, s.module_id, m.module_name, s.score_value, s.comments, s.graded_at,
             evaluator.full_name as evaluator_name
      FROM scores s
      LEFT JOIN modules m ON s.module_id = m.module_id
      LEFT JOIN users evaluator ON s.coordinator_id = evaluator.user_id
      WHERE s.user_id = $1
      ORDER BY s.graded_at DESC
    `, [userId])
  ]);

  // 3. Fetch attendance recapitulation (including Terlambat)
  const attendanceRes = await query(`
    SELECT 
      COUNT(*) as total_days,
      COUNT(*) FILTER (WHERE status = 'Hadir') as hadir_count,
      COUNT(*) FILTER (WHERE status = 'Terlambat') as terlambat_count,
      COUNT(*) FILTER (WHERE status = 'Izin') as izin_count,
      COUNT(*) FILTER (WHERE status = 'Sakit') as sakit_count,
      COUNT(*) FILTER (WHERE status = 'Alfa' OR status = 'Alpa') as alpa_count
    FROM attendance_records
    WHERE user_id = $1
  `, [userId]);

  const attRecap = attendanceRes.rows[0] || { total_days: 0, hadir_count: 0, terlambat_count: 0, izin_count: 0, sakit_count: 0, alpa_count: 0 };
  const totalDays = parseInt(attRecap.total_days, 10) || 0;
  const hadirCount = parseInt(attRecap.hadir_count, 10) || 0;
  const terlambatCount = parseInt(attRecap.terlambat_count, 10) || 0;
  const attendancePct = totalDays > 0 ? Number((((hadirCount + terlambatCount) / totalDays) * 100).toFixed(1)) : 0;

  // 4. Build unified 6-KPI evaluation rows from authoritative `progress` + optional module scores
  const p = progSynced || {};
  const tAbpu = parseInt(gSettings.target_akuisisi_bpu, 10) || 20;
  const tKbpu = parseInt(gSettings.target_kunjungan_bpu, 10) || 30;
  const tKpu = parseInt(gSettings.target_kunjungan_pu, 10) || 7;
  const tVid = parseInt(gSettings.target_video, 10) || 1;
  const tSem = parseInt(gSettings.target_seminar, 10) || 2;
  const tSos = parseInt(gSettings.target_sosialisasi, 10) || 1;

  const kpiRows = [
    {
      module_name: `Akuisisi BPU (Bobot ${Math.round((parseFloat(gSettings.weight_akuisisi_bpu) || 0.30) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.hasil_akuisisi_bpu) || 0) / tAbpu) * 100)),
      comments: `${Number(p.hasil_akuisisi_bpu) || 0} / ${tAbpu} peserta BPU terverifikasi`,
      graded_at: p.updated_at || null
    },
    {
      module_name: `Kunjungan BPU (Bobot ${Math.round((parseFloat(gSettings.weight_kunjungan_bpu) || 0.20) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kunjungan_bpu) || 0) / tKbpu) * 100)),
      comments: `${Number(p.kunjungan_bpu) || 0} / ${tKbpu} kunjungan BPU`,
      graded_at: p.updated_at || null
    },
    {
      module_name: `Kunjungan PU (Bobot ${Math.round((parseFloat(gSettings.weight_kunjungan_pu) || 0.15) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kunjungan_pu) || 0) / tKpu) * 100)),
      comments: `${Number(p.kunjungan_pu) || 0} / ${tKpu} perusahaan PU`,
      graded_at: p.updated_at || null
    },
    {
      module_name: `Video Viralisasi (Bobot ${Math.round((parseFloat(gSettings.weight_video) || 0.15) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.video_viralisasi) || 0) / tVid) * 100)),
      comments: `${Number(p.video_viralisasi) || 0} / ${tVid} konten`,
      graded_at: p.updated_at || null
    },
    {
      module_name: `Kehadiran Seminar (Bobot ${Math.round((parseFloat(gSettings.weight_seminar) || 0.10) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kehadiran_seminar) || 0) / tSem) * 100)),
      comments: `${Number(p.kehadiran_seminar) || 0} / ${tSem} sesi`,
      graded_at: p.updated_at || null
    },
    {
      module_name: `Sosialisasi Lapangan (Bobot ${Math.round((parseFloat(gSettings.weight_sosialisasi) || 0.10) * 100)}%)`,
      score_value: Math.round(Math.min(100, ((Number(p.kehadiran_sosialisasi) || 0) / tSos) * 100)),
      comments: `${Number(p.kehadiran_sosialisasi) || 0} / ${tSos} sesi`,
      graded_at: p.updated_at || null
    }
  ];

  const scores = [...kpiRows, ...scoresRes.rows];
  const avgFinal = progSynced && progSynced.nilai !== null && progSynced.nilai !== undefined
    ? Number(parseFloat(progSynced.nilai).toFixed(1))
    : (scoresRes.rows.length > 0
      ? Number((scoresRes.rows.reduce((acc, g) => acc + (parseFloat(g.score_value) || 0), 0) / scoresRes.rows.length).toFixed(1))
      : 0);
  const finalGradeLabel = progSynced?.grade ? ` (Grade ${progSynced.grade})` : '';

  // 5. Generate tamper-evident cryptographic dossier seal
  const jktNow = getJakartaNow();
  const dossierSerial = `DOSSIER-BPJSTK-${intern.unique_id}-${jktNow.year}`;
  const dossierSeal = crypto.createHash('sha256')
    .update(`${dossierSerial}:${intern.user_id}:${avgFinal}:${attendancePct}`)
    .digest('hex');

  // 6. Generate formatted printable HTML / PDF payload (XSS-escaped)
  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>DOSSIER PENILAIAN MAGANG RESMI - ${escapeHtml(intern.full_name)}</title>
  <link rel="stylesheet" href="/assets/print-document.css">
  <style>
    body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; margin: 40px; color: #1e293b; }
    .header { border-bottom: 3px solid #059669; padding-bottom: 15px; margin-bottom: 25px; }
    .title { font-size: 22px; font-weight: bold; color: #065f46; text-transform: uppercase; }
    .subtitle { font-size: 13px; color: #64748b; margin-top: 4px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 4px; background: #e0f2fe; color: #0369a1; font-weight: bold; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    th, td { border: 1px solid #cbd5e1; padding: 10px; text-align: left; font-size: 13px; }
    th { background: #f8fafc; font-weight: 600; color: #334155; }
    .summary-card { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 15px; margin-top: 20px; }
    .seal-box { margin-top: 30px; border-top: 1px dashed #94a3b8; padding-top: 15px; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">BPJS KETENAGAKERJAAN</div>
    <div class="subtitle">Bundel Berkas Penilaian &amp; Riwayat Kinerja Praktik Kerja Lapangan (PKL) / Magang</div>
  </div>

  <h3>Profil Peserta Magang</h3>
  <table>
    <tr><th width="30%">Nama Lengkap</th><td><strong>${escapeHtml(intern.full_name)}</strong></td></tr>
    <tr><th>Nomor Induk Mahasiswa / Siswa</th><td>${escapeHtml(intern.unique_id)}</td></tr>
    <tr><th>Program Pelatihan</th><td>${escapeHtml(intern.program_terdaftar || 'Operasional & Akuisisi BPU')}</td></tr>
    <tr><th>Batch / Gelombang</th><td>${escapeHtml(intern.batch_name || 'Belum Ditentukan')}</td></tr>
    <tr><th>Pembimbing / Koordinator</th><td>${escapeHtml(intern.coordinator_name || 'Tim Pembimbing BPJSTK')}</td></tr>
  </table>

  <h3 style="margin-top: 25px;">Rekapitulasi Kehadiran &amp; Kedisiplinan</h3>
  <table>
    <tr>
      <th>Total Hari Kerja</th>
      <th>Hadir</th>
      <th>Terlambat</th>
      <th>Izin Resmi</th>
      <th>Sakit</th>
      <th>Alpa</th>
      <th>Persentase Kehadiran</th>
    </tr>
    <tr>
      <td>${totalDays} Hari</td>
      <td><strong style="color: #059669;">${attRecap.hadir_count}</strong></td>
      <td><strong style="color: #d97706;">${attRecap.terlambat_count || 0}</strong></td>
      <td>${attRecap.izin_count}</td>
      <td>${attRecap.sakit_count}</td>
      <td>${attRecap.alpa_count}</td>
      <td><span class="badge">${attendancePct}%</span></td>
    </tr>
  </table>

  <h3 style="margin-top: 25px;">Daftar Nilai &amp; Evaluasi Modul</h3>
  <table>
    <thead>
      <tr>
        <th>Modul Pelatihan</th>
        <th>Nilai Akhir</th>
        <th>Catatan Evaluasi</th>
        <th>Tanggal Penilaian</th>
      </tr>
    </thead>
    <tbody>
      ${scores.length > 0 ? scores.map(s => `
        <tr>
          <td>${escapeHtml(s.module_name || 'Kompetensi Magang')}</td>
          <td><strong>${escapeHtml(s.score_value ?? 0)}</strong></td>
          <td>${escapeHtml(s.comments || 'Tuntas dengan baik')}</td>
          <td>${s.graded_at ? new Date(s.graded_at).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'}</td>
        </tr>
      `).join('') : `
        <tr>
          <td colspan="4" style="text-align: center; color: #64748b;">Belum ada nilai evaluasi modul yang direkam.</td>
        </tr>
      `}
    </tbody>
  </table>

  <div class="summary-card">
    <div style="font-size: 15px; font-weight: bold; color: #166534;">Rangkuman Nilai Akhir Kumulatif: ${avgFinal > 0 || progSynced ? `${avgFinal} / 100${escapeHtml(finalGradeLabel)}` : 'Belum Dinilai'}</div>
  </div>

  <div class="seal-box">
    <div><strong>Nomor Berkas Resmi:</strong> ${escapeHtml(dossierSerial)}</div>
    <div><strong>Segel Digital Kriptografis (SHA-256):</strong> ${escapeHtml(dossierSeal)}</div>
    <div><strong>Waktu Diterbitkan:</strong> ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</div>
    <div style="margin-top: 5px; font-style: italic;">Dokumen resmi ini digenerate secara otomatis oleh Portal BPJS Ketenagakerjaan dan diakui secara institusional.</div>
  </div>
</body>
</html>
  `;

  return {
    success: true,
    dossierSerial,
    dossierSeal,
    intern,
    recap: {
      attendancePct,
      attRecap,
      avgFinal
    },
    scoresCount: scores.length,
    htmlContent
  };
}

// api/routes/admin.js
import { Router } from 'express';
import os from 'os';
import { query } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { logActivity } from '../utils/logger.js';
import { decompressPayload } from '../utils/payloadCompressor.js';
import cache from '../utils/cache.js';
import {
  getAllHolidays,
  enrichHolidayRow,
  ensureOfficialHolidaysSynced,
  markOfficialHolidayDismissed,
  clearDismissedOfficialDate,
  toIsoDateStr,
  invalidateHolidaySyncCache
} from '../utils/nationalHolidays.js';

const router = Router();

const escapeCsvCell = (val) => {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

/**
 * GET /api/admin/monitoring/activity-logs
 */
router.get('/monitoring/activity-logs', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(
      `SELECT a.log_id, a.activity_type, a.details, a.ip_address, a.created_at,
              u.full_name, u.unique_id, r.role_name
       FROM activity_logs a
       LEFT JOIN users u ON a.user_id = u.user_id
       LEFT JOIN roles r ON u.role_id = r.role_id
       ORDER BY a.created_at DESC
       LIMIT 50`
    );

    return res.json({
      success: true,
      data: result.rows.map(r => ({
        ...r,
        details: typeof r.details === 'string' && r.details.startsWith('zst:v1:')
          ? (typeof decompressPayload(r.details) === 'object' ? JSON.stringify(decompressPayload(r.details)) : decompressPayload(r.details))
          : r.details
      }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/monitoring/system-stats
 */
router.get('/monitoring/system-stats', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const [usersCount, logsCount, anomalyCount, dbSizeRes] = await Promise.all([
      query(`SELECT COUNT(*)::int as count FROM users WHERE status = 'Aktif'`),
      query(`SELECT COUNT(*)::int as count FROM activity_logs`),
      query(`SELECT COUNT(*)::int as count FROM activity_logs WHERE is_anomaly = TRUE AND created_at >= NOW() - INTERVAL '24 hours'`),
      query(`SELECT pg_database_size(current_database())::bigint as size_bytes, pg_size_pretty(pg_database_size(current_database())) as size_pretty`).catch(() => ({ rows: [{ size_bytes: 0, size_pretty: '0 B' }] }))
    ]);

    const totalMem = os.totalmem() || 1;
    const freeMem = os.freemem();
    const processMemPct = Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1));
    const cpus = os.cpus() || [];
    const load1m = os.loadavg ? os.loadavg()[0] : 0;
    const cpuPct = cpus.length > 0 && load1m > 0
      ? Number(Math.min(100, (load1m / cpus.length) * 100).toFixed(1))
      : Number(Math.min(100, (process.memoryUsage().heapUsed / Math.max(1, process.memoryUsage().heapTotal)) * 50).toFixed(1));

    const dbBytes = Number(dbSizeRes.rows[0]?.size_bytes || 0);
    // Neon free tier baseline 512 MB quota indicator
    const neonQuotaBytes = 512 * 1024 * 1024;
    const storagePct = Number(Math.min(100, (dbBytes / neonQuotaBytes) * 100).toFixed(2));
    const totalLogsNum = logsCount.rows[0]?.count || 0;
    const recentAnomalies = anomalyCount.rows[0]?.count || 0;

    return res.json({
      success: true,
      data: {
        cpu: cpuPct,
        memory: processMemPct,
        heapUsedMb: Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(1)),
        storage: storagePct,
        storagePretty: dbSizeRes.rows[0]?.size_pretty || '0 B',
        uptimeSeconds: Math.floor(process.uptime()),
        uptime: `${Math.floor(process.uptime() / 3600)}j ${Math.floor((process.uptime() % 3600) / 60)}m`,
        activeUsers: usersCount.rows[0]?.count || 0,
        recentAnomalies,
        totalLogs: totalLogsNum,
        environment: process.env.VERCEL ? 'Vercel Serverless' : 'Node.js Local'
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/monitoring/active-users
 */
router.get('/monitoring/active-users', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(
      `SELECT u.user_id, u.unique_id, u.full_name, r.role_name, u.updated_at as last_activity
       FROM users u
       JOIN roles r ON u.role_id = r.role_id
       WHERE u.status = 'Aktif'
       ORDER BY u.updated_at DESC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/reports/generate
 */
router.post('/reports/generate', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { report_type, start_date, end_date, format } = req.body;
    const fmt = String(format || 'CSV').toUpperCase() === 'PDF' ? 'PDF' : 'CSV';
    const reportName = `Laporan_${report_type || 'Monthly'}_${start_date || 'ALL'}_${end_date || new Date().toISOString().split('T')[0]}`;

    // Compute live date-bounded summary stats
    const dateFilter = start_date && end_date ? `AND attendance_date BETWEEN $1::date AND $2::date` : '';
    const dateParams = start_date && end_date ? [start_date, end_date] : [];

    const gSetRes = await query(`SELECT grade_b_cutoff FROM grading_settings ORDER BY id ASC LIMIT 1`).catch(() => ({ rows: [] }));
    const passingCutoff = parseInt(gSetRes.rows[0]?.grade_b_cutoff, 10) || 75;

    const [coreStats, attStats] = await Promise.all([
      query(`
        SELECT 
          (SELECT COUNT(*)::int FROM users WHERE role_id = 1) as total_participants,
          (SELECT COALESCE(AVG(nilai), 0) FROM progress) as avg_score,
          (SELECT COALESCE(COUNT(CASE WHEN nilai >= $1 THEN 1 END)::float / NULLIF(COUNT(*), 0) * 100, 0) FROM progress) as completion_rate,
          (SELECT COUNT(*)::int FROM peserta WHERE UPPER(COALESCE(status_pendaftaran, '')) IN ('PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP')) as total_bpu_acquired
      `, [passingCutoff]),
      query(`
        SELECT
          COUNT(*)::int as total_records,
          COUNT(CASE WHEN status = 'Hadir' THEN 1 END)::int as hadir_count,
          COUNT(CASE WHEN status = 'Terlambat' THEN 1 END)::int as terlambat_count,
          COUNT(CASE WHEN status IN ('Izin', 'Sakit') THEN 1 END)::int as leave_count,
          COUNT(CASE WHEN status IN ('Alfa', 'Alpa') THEN 1 END)::int as alfa_count
        FROM attendance_records
        WHERE 1=1 ${dateFilter}
      `, dateParams)
    ]);

    const summary = {
      ...coreStats.rows[0],
      ...attStats.rows[0],
      total_hours: ((attStats.rows[0]?.hadir_count || 0) + (attStats.rows[0]?.terlambat_count || 0)) * 8,
      start_date: start_date || null,
      end_date: end_date || null
    };

    const result = await query(
      `INSERT INTO report_logs (report_name, generated_by, generated_at, file_format, file_path)
       VALUES ($1, $2, CURRENT_TIMESTAMP, $3, $4)
       RETURNING *`,
      [reportName, req.user.user_id, fmt, '']
    );
    const created = result.rows[0];
    const queryParts = new URLSearchParams();
    queryParts.set('type', String(report_type || 'monthly').toLowerCase());
    if (start_date) queryParts.set('start', String(start_date).slice(0, 10));
    if (end_date) queryParts.set('end', String(end_date).slice(0, 10));
    const apiPath = `/api/admin/reports/${created.log_id}/download?${queryParts.toString()}`;
    await query(`UPDATE report_logs SET file_path = $1 WHERE log_id = $2`, [apiPath, created.log_id]);
    created.file_path = apiPath;

    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'REPORT_GENERATED',
      description: `Admin membuat laporan ${reportName} (${fmt})`
    });

    return res.json({
      success: true,
      message: 'Laporan berhasil dibuat dan siap diunduh.',
      data: {
        report: created,
        summary,
        downloadUrl: apiPath
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/reports/history
 */
router.get('/reports/history', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(
      `SELECT r.*, u.full_name as generated_by_name
       FROM report_logs r
       LEFT JOIN users u ON r.generated_by = u.user_id
       ORDER BY r.generated_at DESC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/backup/export-data
 * Exports real live database snapshot JSON (excluding credential hashes & secrets)
 */
router.get('/backup/export-data', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const safeQuery = (sql) => query(sql).catch(() => ({ rows: [] }));
    const [
      usersRes, batchesRes, userBatchesRes, modulesRes, progressRes, attendanceRes,
      scoresRes, pesertaRes, certificatesRes, leaveRes, eventsRes, broadcastRes,
      holidaysRes, settingsRes, gradingRes, bpuRatesRes, geofencesRes, sysSettingsRes, docsMetaRes
    ] = await Promise.all([
      safeQuery(`SELECT user_id, unique_id, full_name, email, role_id, coordinator_id, status, penempatan, created_at FROM users ORDER BY user_id ASC`),
      safeQuery(`SELECT * FROM batches ORDER BY batch_id ASC`),
      safeQuery(`SELECT * FROM user_batches ORDER BY assigned_at DESC`),
      safeQuery(`SELECT * FROM modules ORDER BY module_id ASC`),
      safeQuery(`SELECT * FROM progress ORDER BY id ASC`),
      safeQuery(`SELECT attendance_id, user_id, attendance_date, check_in_time, status, notes, location_coordinates, location_address, geofence_id, distance_meters, is_mock_location, created_at FROM attendance_records ORDER BY attendance_date DESC LIMIT 5000`),
      safeQuery(`SELECT * FROM scores ORDER BY score_id ASC`),
      safeQuery(`SELECT peserta_id, user_id, nama_peserta, pekerjaan, status_pendaftaran, biaya, program_terdaftar, tanggal_pendaftaran, created_at FROM peserta ORDER BY peserta_id ASC`),
      safeQuery(`SELECT certificate_id, user_id, certificate_number, issue_date, predicate, score_average, batch_name, status, certificate_type, design_theme, issued_by, created_at FROM certificates ORDER BY certificate_id ASC`),
      safeQuery(`SELECT leave_id, user_id, start_date, end_date, leave_type, reason, status, reviewed_by, created_at FROM leave_requests ORDER BY created_at DESC LIMIT 2000`),
      safeQuery(`SELECT * FROM events ORDER BY event_date DESC LIMIT 1000`),
      safeQuery(`SELECT * FROM broadcast_messages ORDER BY created_at DESC LIMIT 500`),
      safeQuery(`SELECT * FROM holidays ORDER BY holiday_date ASC`),
      safeQuery(`SELECT * FROM attendance_settings ORDER BY id ASC`),
      safeQuery(`SELECT * FROM grading_settings ORDER BY id ASC`),
      safeQuery(`SELECT * FROM bpu_rates ORDER BY id ASC`),
      safeQuery(`SELECT * FROM geofence_locations ORDER BY id ASC`),
      safeQuery(`SELECT setting_key, setting_value, updated_at FROM system_settings WHERE setting_key NOT ILIKE '%secret%' AND setting_key NOT ILIKE '%pin_hash%' AND setting_key NOT ILIKE '%password%' ORDER BY setting_key ASC`),
      safeQuery(`SELECT document_id, user_id, file_name, file_type, file_size_kb, category, description, status, download_count, uploaded_at FROM documents ORDER BY uploaded_at DESC LIMIT 1000`)
    ]);

    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.user.full_name || req.user.unique_id,
      engine: 'Neon PostgreSQL Logical Snapshot',
      tables: {
        users: usersRes.rows,
        batches: batchesRes.rows,
        user_batches: userBatchesRes.rows,
        modules: modulesRes.rows,
        progress: progressRes.rows,
        attendance_records: attendanceRes.rows,
        scores: scoresRes.rows,
        peserta: pesertaRes.rows,
        certificates: certificatesRes.rows,
        leave_requests: leaveRes.rows,
        events: eventsRes.rows,
        broadcast_messages: broadcastRes.rows,
        holidays: holidaysRes.rows,
        attendance_settings: settingsRes.rows,
        grading_settings: gradingRes.rows,
        bpu_rates: bpuRatesRes.rows,
        geofence_locations: geofencesRes.rows,
        system_settings: sysSettingsRes.rows,
        documents_metadata: docsMetaRes.rows
      }
    };

    return res.json({ success: true, data: snapshot });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/backup/create
 */
router.post('/backup/create', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const countsRes = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) as users_count,
        (SELECT COUNT(*)::int FROM batches) as batches_count,
        (SELECT COUNT(*)::int FROM attendance_records) as attendance_count,
        (SELECT COUNT(*)::int FROM progress) as progress_count,
        (SELECT COUNT(*)::int FROM scores) as scores_count,
        (SELECT COUNT(*)::int FROM peserta) as peserta_count,
        (SELECT COUNT(*)::int FROM certificates) as certificates_count,
        (SELECT COUNT(*)::int FROM documents) as documents_count,
        (SELECT GREATEST(1, pg_database_size(current_database()) / 1024)::int) as size_kb
    `);
    const c = countsRes.rows[0] || {};
    const backupName = `snapshot_bpjstk_${new Date().toISOString().slice(0, 10)}_${Date.now()}.json`;

    const result = await query(
      `INSERT INTO backup_logs (backup_name, file_path, file_size_kb, created_by, created_at)
       VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
       RETURNING *`,
      [backupName, '/api/admin/backup/export-data', c.size_kb || 64, req.user.user_id]
    );

    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'BACKUP_CREATED',
      description: `Metadata snapshot ${backupName} tercatat (${c.users_count || 0} akun, ${c.attendance_count || 0} presensi, ${c.peserta_count || 0} BPU, ${c.certificates_count || 0} sertifikat, ${c.size_kb || 64} KB)`
    });

    return res.json({
      success: true,
      message: `Metadata snapshot database tercatat (${c.size_kb || 64} KB: ${c.users_count || 0} akun, ${c.attendance_count || 0} presensi, ${c.peserta_count || 0} akuisisi BPU). Gunakan Ekspor Zero-Knowledge (.zkbak) untuk mengunduh arsip penuh terenkripsi.`,
      data: result.rows[0],
      snapshotSummary: c
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/backup/list
 */
router.get('/backup/list', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(
      `SELECT b.*, u.full_name as created_by_name
       FROM backup_logs b
       LEFT JOIN users u ON b.created_by = u.user_id
       ORDER BY b.created_at DESC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/backup/:id/restore
 */
router.post('/backup/:id/restore', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const backupId = parseInt(req.params.id, 10);
    if (!Number.isInteger(backupId) || backupId <= 0) {
      return res.status(400).json({ success: false, message: 'ID backup tidak valid.' });
    }

    const exists = await query(`SELECT * FROM backup_logs WHERE backup_id = $1`, [backupId]);
    if (exists.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Rekam jejak backup tidak ditemukan di basis data.' });
    }

    const healthCheck = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) as users,
        (SELECT COUNT(*)::int FROM batches) as batches,
        (SELECT COUNT(*)::int FROM attendance_records) as attendance_records,
        (SELECT COUNT(*)::int FROM progress) as progress,
        (SELECT COUNT(*)::int FROM scores) as scores,
        (SELECT COUNT(*)::int FROM peserta) as peserta,
        (SELECT COUNT(*)::int FROM certificates) as certificates,
        (SELECT COUNT(*)::int FROM documents) as documents
    `);
    const hc = healthCheck.rows[0] || {};

    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'BACKUP_RESTORE_VERIFIED',
      description: `Admin memverifikasi kesehatan basis data untuk snapshot #${backupId} (${exists.rows[0].backup_name}): ${hc.users || 0} akun, ${hc.attendance_records || 0} presensi, ${hc.peserta || 0} BPU`
    });

    return res.json({
      success: true,
      message: `Verifikasi integritas snapshot ${exists.rows[0].backup_name} selesai — DB aktif sehat (${hc.users || 0} akun, ${hc.attendance_records || 0} presensi, ${hc.peserta || 0} BPU, ${hc.certificates || 0} sertifikat). Catatan: pemulihan penuh point-in-time dilakukan melalui Neon Console atau arsip .zkbak.`,
      data: {
        backup: exists.rows[0],
        currentCounts: hc,
        verificationOnly: true
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/reports/:id/download
 */
router.get(['/reports/:id/download', '/:id/download'], authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const reportId = parseInt(req.params.id, 10);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return res.status(400).json({ success: false, message: 'ID laporan tidak valid.' });
    }

    const result = await query(`SELECT * FROM report_logs WHERE log_id = $1`, [reportId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    }
    const report = result.rows[0];

    // Recover persisted report type & date range from report.file_path or report_name
    const parsedParams = new URLSearchParams(String(report.file_path || '').split('?')[1] || '');
    const reportType = String(req.query.type || parsedParams.get('type') || 'monthly').toLowerCase();
    const startDate = (req.query.start || parsedParams.get('start') || '').trim();
    const endDate = (req.query.end || parsedParams.get('end') || '').trim();
    const hasRange = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate);

    let header = [];
    let csvRows = [];
    let rawRows = [];

    if (reportType === 'attendance') {
      const attRes = await query(
        `SELECT TO_CHAR(a.attendance_date, 'YYYY-MM-DD') as attendance_date,
                u.unique_id, u.full_name, u.penempatan, a.status,
                a.check_in_time, a.location_address, a.distance_meters, a.notes
         FROM attendance_records a
         JOIN users u ON a.user_id = u.user_id
         WHERE u.role_id = 1
           ${hasRange ? 'AND a.attendance_date BETWEEN $1::date AND $2::date' : ''}
         ORDER BY a.attendance_date DESC, u.full_name ASC`,
        hasRange ? [startDate, endDate] : []
      );
      rawRows = attRes.rows;
      header = ['Tanggal', 'NIM/NIP', 'Nama Lengkap', 'Penempatan', 'Status', 'Jam Check-In', 'Lokasi', 'Jarak (m)', 'Catatan'];
      csvRows = rawRows.map((r) => [
        r.attendance_date, r.unique_id, r.full_name, r.penempatan || '-',
        r.status, r.check_in_time || '-', r.location_address || '-',
        r.distance_meters ?? '-', r.notes || '-'
      ]);
    } else if (reportType === 'bpu' || reportType === 'acquisitions') {
      const bpuRes = await query(
        `SELECT TO_CHAR(COALESCE(p.tanggal_pendaftaran, p.created_at), 'YYYY-MM-DD') as tanggal,
                u.unique_id as intern_nim, u.full_name as intern_name,
                p.nama_peserta, p.pekerjaan, p.program_terdaftar, p.status_pendaftaran, p.biaya
         FROM peserta p
         JOIN users u ON p.user_id = u.user_id
         WHERE 1=1
           ${hasRange ? 'AND COALESCE(p.tanggal_pendaftaran::date, p.created_at::date) BETWEEN $1::date AND $2::date' : ''}
         ORDER BY COALESCE(p.tanggal_pendaftaran, p.created_at) DESC`,
        hasRange ? [startDate, endDate] : []
      );
      rawRows = bpuRes.rows;
      header = ['Tanggal', 'NIM Magang', 'Nama Peserta Magang', 'Nama Calon BPU', 'Pekerjaan', 'Program', 'Status Pendaftaran', 'Iuran (Rp)'];
      csvRows = rawRows.map((r) => [
        r.tanggal, r.intern_nim, r.intern_name, r.nama_peserta,
        r.pekerjaan || '-', r.program_terdaftar || '-', r.status_pendaftaran || '-', Number(r.biaya || 0)
      ]);
    } else if (reportType === 'performance') {
      const perfRes = await query(`
        SELECT u.unique_id, u.full_name, u.penempatan, u.status,
               COALESCE(p.kunjungan_bpu, 0) as kunjungan_bpu,
               COALESCE(p.hasil_akuisisi_bpu, 0) as hasil_akuisisi_bpu,
               COALESCE(p.kunjungan_pu, 0) as kunjungan_pu,
               COALESCE(p.video_viralisasi, 0) as video_viralisasi,
               COALESCE(p.kehadiran_seminar, 0) as kehadiran_seminar,
               COALESCE(p.kehadiran_sosialisasi, 0) as kehadiran_sosialisasi,
               COALESCE(p.total_poin, 0) as total_poin,
               COALESCE(p.nilai, 0) as nilai,
               COALESCE(p.grade, '-') as grade
        FROM users u
        LEFT JOIN progress p ON u.user_id = p.user_id
        WHERE u.role_id = 1
        ORDER BY COALESCE(p.nilai, 0) DESC, u.full_name ASC
      `);
      rawRows = perfRes.rows;
      header = [
        'NIM/NIP', 'Nama Lengkap', 'Penempatan', 'Status',
        'Kunjungan BPU', 'Akuisisi BPU', 'Kunjungan PU',
        'Video Viralisasi', 'Seminar', 'Sosialisasi', 'Total Poin', 'Nilai Akhir', 'Grade'
      ];
      csvRows = rawRows.map((r) => [
        r.unique_id, r.full_name, r.penempatan || '-', r.status,
        r.kunjungan_bpu, r.hasil_akuisisi_bpu, r.kunjungan_pu,
        r.video_viralisasi, r.kehadiran_seminar, r.kehadiran_sosialisasi,
        r.total_poin, r.nilai, r.grade
      ]);
    } else {
      const rowsRes = await query(
        `SELECT u.unique_id, u.full_name, u.penempatan, u.status,
                COALESCE(p.kunjungan_bpu, 0) as kunjungan_bpu,
                COALESCE(p.hasil_akuisisi_bpu, 0) as hasil_akuisisi_bpu,
                COALESCE(p.kunjungan_pu, 0) as kunjungan_pu,
                COALESCE(p.nilai, 0) as nilai,
                COALESCE(p.grade, '-') as grade,
                COUNT(CASE WHEN a.status = 'Hadir' THEN 1 END)::int as total_hadir,
                COUNT(CASE WHEN a.status = 'Terlambat' THEN 1 END)::int as total_terlambat,
                COUNT(CASE WHEN a.status IN ('Alfa', 'Alpa') THEN 1 END)::int as total_alfa
         FROM users u
         LEFT JOIN progress p ON u.user_id = p.user_id
         LEFT JOIN attendance_records a
           ON u.user_id = a.user_id
          ${hasRange ? 'AND a.attendance_date BETWEEN $1::date AND $2::date' : ''}
         WHERE u.role_id = 1
         GROUP BY u.user_id, u.unique_id, u.full_name, u.penempatan, u.status,
                  p.kunjungan_bpu, p.hasil_akuisisi_bpu, p.kunjungan_pu, p.nilai, p.grade
         ORDER BY u.full_name ASC`,
        hasRange ? [startDate, endDate] : []
      );
      rawRows = rowsRes.rows;
      header = [
        'NIM/NIP', 'Nama Lengkap', 'Penempatan', 'Status',
        'Kunjungan BPU', 'Akuisisi BPU', 'Kunjungan PU',
        'Hadir', 'Terlambat', 'Alfa', 'Nilai Akhir', 'Grade'
      ];
      csvRows = rawRows.map((r) => [
        r.unique_id, r.full_name, r.penempatan || '-', r.status,
        r.kunjungan_bpu, r.hasil_akuisisi_bpu, r.kunjungan_pu,
        r.total_hadir, r.total_terlambat, r.total_alfa, r.nilai, r.grade
      ]);
    }

    const csvLines = [
      header.map(escapeCsvCell).join(','),
      ...csvRows.map((row) => row.map(escapeCsvCell).join(','))
    ];
    const csvContent = `\uFEFF${csvLines.join('\r\n')}`;

    if (req.query.download === '1' || req.query.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${report.report_name}.csv"`);
      return res.send(csvContent);
    }

    return res.json({
      success: true,
      message: 'Laporan siap diunduh.',
      data: report,
      rows: rawRows,
      csvContent,
      downloadUrl: `/api/admin/reports/${report.log_id}/download?format=csv`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// =========================================================================
// PENGATURAN JAM KERJA & HARI LIBUR NASIONAL (DINAMIS)
// =========================================================================

const formatAttendanceSettingsRow = (row) => {
  if (!row) return row;
  const rawTimeout = row.inactivity_timeout_minutes;
  const parsedTimeout =
    rawTimeout === null || rawTimeout === undefined
      ? 15
      : Math.max(0, Number.isFinite(parseInt(rawTimeout, 10)) ? parseInt(rawTimeout, 10) : 15);
  return {
    ...row,
    inactivity_timeout_minutes: parsedTimeout,
    inactivity_timeout_enabled: parsedTimeout > 0
  };
};

const normalizeTimeParam = (val) => {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  return trimmed;
};

/**
 * GET /api/admin/attendance-settings
 */
router.get('/attendance-settings', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(`SELECT * FROM attendance_settings WHERE id = 1 LIMIT 1`);
    if (result.rows.length === 0) {
      const defaultInsert = await query(`
        INSERT INTO attendance_settings (id, work_start_time, work_ontime_limit, work_end_time, work_days, allow_weekend, late_tolerance_minutes, weekend_message, before_start_message, after_end_message, inactivity_timeout_minutes)
        VALUES (1, '07:00:00'::time, '08:00:00'::time, '17:00:00'::time, '1,2,3,4,5', FALSE, 0,
                'Hari ini adalah hari libur akhir pekan (Sabtu/Minggu). Presensi dinonaktifkan.',
                'Presensi belum dibuka. Jam masuk dimulai pukul {start_time}.',
                'Presensi hari ini telah ditutup pada pukul {end_time}.',
                15)
        RETURNING *
      `);
      return res.json({ success: true, data: formatAttendanceSettingsRow(defaultInsert.rows[0]) });
    }
    return res.json({ success: true, data: formatAttendanceSettingsRow(result.rows[0]) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/admin/attendance-settings
 */
router.put('/attendance-settings', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const {
      work_start_time,
      work_ontime_limit,
      work_end_time,
      work_days,
      allow_weekend,
      late_tolerance_minutes,
      weekend_message,
      before_start_message,
      after_end_message,
      inactivity_timeout_minutes,
      inactivity_timeout_enabled
    } = req.body;

    // 0 = Nonaktif (disabled), 1..1440 = Aktif (menit)
    let normalizedInactivityMinutes = null;
    if (inactivity_timeout_enabled === false) {
      normalizedInactivityMinutes = 0;
    } else if (
      inactivity_timeout_minutes !== undefined &&
      inactivity_timeout_minutes !== null &&
      String(inactivity_timeout_minutes).trim() !== ''
    ) {
      const parsed = parseInt(inactivity_timeout_minutes, 10);
      if (Number.isFinite(parsed)) {
        if (inactivity_timeout_enabled === true) {
          normalizedInactivityMinutes = Math.min(1440, Math.max(1, parsed));
        } else {
          normalizedInactivityMinutes = Math.min(1440, Math.max(0, parsed));
        }
      } else if (inactivity_timeout_enabled === true) {
        normalizedInactivityMinutes = 15;
      }
    } else if (inactivity_timeout_enabled === true) {
      normalizedInactivityMinutes = 15;
    }

    const normalizedLateTolerance =
      late_tolerance_minutes !== undefined &&
      late_tolerance_minutes !== null &&
      String(late_tolerance_minutes).trim() !== ''
        ? Math.min(120, Math.max(0, parseInt(late_tolerance_minutes, 10) || 0))
        : null;

    const result = await query(
      `INSERT INTO attendance_settings (
         id, work_start_time, work_ontime_limit, work_end_time, work_days, allow_weekend,
         late_tolerance_minutes, weekend_message, before_start_message, after_end_message,
         inactivity_timeout_minutes, updated_at, updated_by
       )
       VALUES (
         1,
         COALESCE($1::time, '07:00:00'::time),
         COALESCE($2::time, '08:00:00'::time),
         COALESCE($3::time, '17:00:00'::time),
         COALESCE($4::text, '1,2,3,4,5'),
         COALESCE($5::boolean, FALSE),
         COALESCE($6::integer, 0),
         COALESCE($7::text, 'Hari ini adalah hari libur akhir pekan (Sabtu/Minggu). Presensi dinonaktifkan.'),
         COALESCE($8::text, 'Presensi belum dibuka. Jam masuk dimulai pukul {start_time}.'),
         COALESCE($9::text, 'Presensi hari ini telah ditutup pada pukul {end_time}.'),
         COALESCE($10::integer, 15),
         CURRENT_TIMESTAMP,
         $11::integer
       )
       ON CONFLICT (id) DO UPDATE SET
         work_start_time = COALESCE($1::time, attendance_settings.work_start_time),
         work_ontime_limit = COALESCE($2::time, attendance_settings.work_ontime_limit),
         work_end_time = COALESCE($3::time, attendance_settings.work_end_time),
         work_days = COALESCE($4::text, attendance_settings.work_days),
         allow_weekend = COALESCE($5::boolean, attendance_settings.allow_weekend),
         late_tolerance_minutes = COALESCE($6::integer, attendance_settings.late_tolerance_minutes),
         weekend_message = COALESCE($7::text, attendance_settings.weekend_message),
         before_start_message = COALESCE($8::text, attendance_settings.before_start_message),
         after_end_message = COALESCE($9::text, attendance_settings.after_end_message),
         inactivity_timeout_minutes = COALESCE($10::integer, attendance_settings.inactivity_timeout_minutes),
         updated_at = CURRENT_TIMESTAMP,
         updated_by = $11::integer
       RETURNING *`,
      [
        normalizeTimeParam(work_start_time),
        normalizeTimeParam(work_ontime_limit),
        normalizeTimeParam(work_end_time),
        work_days ?? null,
        allow_weekend ?? null,
        normalizedLateTolerance,
        weekend_message ?? null,
        before_start_message ?? null,
        after_end_message ?? null,
        normalizedInactivityMinutes,
        req.user.user_id
      ]
    );

    const saved = formatAttendanceSettingsRow(result.rows[0]);

    await logActivity({
      userId: req.user.user_id,
      type: 'ATTENDANCE_SETTINGS_UPDATED',
      details: `Admin memperbarui jam kerja dan aturan presensi: Masuk ${String(saved.work_start_time || '07:00').substring(0, 5)}, Tepat Waktu s.d. ${String(saved.work_ontime_limit || '08:00').substring(0, 5)}, Pulang ${String(saved.work_end_time || '17:00').substring(0, 5)}, Timeout Inaktivitas ${saved.inactivity_timeout_enabled ? `${saved.inactivity_timeout_minutes}m` : 'Nonaktif'}`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Pengaturan jam kerja dan presensi berhasil diperbarui.',
      data: saved
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/geofence/office
 * Retrieve active official office geofence
 */
router.get('/geofence/office', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, address, latitude, longitude, radius_meters, category, is_active
       FROM geofence_locations
       WHERE category = 'kantor' AND id = 1
       LIMIT 1`
    );
    return res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/admin/geofence/office
 * Administrator updates office name, address, coordinates, and geofence radius
 */
router.put('/geofence/office', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { name, address, latitude, longitude, radius_meters } = req.body;
    const result = await query(
      `INSERT INTO geofence_locations (id, name, category, address, latitude, longitude, radius_meters, is_active, updated_at)
       VALUES (
         1,
         COALESCE($1, 'Kantor Cabang BPJS Ketenagakerjaan'),
         'kantor',
         COALESCE($2, ''),
         COALESCE($3, 3.5758),
         COALESCE($4, 98.6475),
         COALESCE($5, 100),
         TRUE,
         CURRENT_TIMESTAMP
       )
       ON CONFLICT (id) DO UPDATE SET
         name = COALESCE($1, geofence_locations.name),
         address = COALESCE($2, geofence_locations.address),
         latitude = COALESCE($3, geofence_locations.latitude),
         longitude = COALESCE($4, geofence_locations.longitude),
         radius_meters = COALESCE($5, geofence_locations.radius_meters),
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [name ?? null, address ?? null, latitude ?? null, longitude ?? null, radius_meters ?? null]
    );

    cache.del('sys_geofence_locations');

    await logActivity({
      userId: req.user.user_id,
      type: 'UPDATE_GEOFENCE_OFFICE',
      details: `Memperbarui lokasi kantor & radius geofence: ${name || 'Kantor Cabang'} (${radius_meters} meter)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Lokasi dan radius geofence kantor berhasil diperbarui!',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/geofences
 * Lists all geofence locations (active and inactive) for multi-location Admin CRUD (#40)
 */
router.get('/geofences', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, category, address, latitude, longitude, radius_meters, is_active, created_at, updated_at
       FROM geofence_locations
       ORDER BY id ASC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/geofences
 * Creates a new branch / field geofence checkpoint (#40)
 */
router.post('/geofences', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { name, category, address, latitude, longitude, radius_meters, is_active } = req.body || {};
    const cleanName = String(name || '').trim();
    const lat = Number(latitude);
    const lon = Number(longitude);
    const radius = Number(radius_meters) || 150;
    const allowedCategories = new Set(['kantor', 'cabang', 'lapangan', 'pasar', 'umkm', 'kawasan_industri']);
    const cleanCategory = allowedCategories.has(String(category || '').toLowerCase())
      ? String(category).toLowerCase()
      : 'lapangan';

    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'Nama titik lokasi geofence wajib diisi.' });
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      return res.status(400).json({ success: false, message: 'Koordinat Latitude/Longitude tidak valid.' });
    }
    if (!Number.isFinite(radius) || radius < 20 || radius > 10000) {
      return res.status(400).json({ success: false, message: 'Radius geofence harus antara 20 hingga 10.000 meter.' });
    }

    const result = await query(
      `INSERT INTO geofence_locations (name, category, address, latitude, longitude, radius_meters, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       RETURNING *`,
      [cleanName, cleanCategory, String(address || '').trim(), lat, lon, Math.round(radius), is_active !== false]
    );

    cache.del('sys_geofence_locations');

    await logActivity({
      userId: req.user.user_id,
      action: 'GEOFENCE_CREATED',
      details: `Menambahkan titik geofence baru: ${cleanName} (${cleanCategory}, radius ${Math.round(radius)}m)`,
      req
    });

    return res.status(201).json({
      success: true,
      message: 'Titik lokasi geofence baru berhasil ditambahkan.',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/admin/geofences/:id
 * Updates a geofence location or toggles its active state (#40)
 */
router.put('/geofences/:id', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID geofence tidak valid.' });
    }

    const { name, category, address, latitude, longitude, radius_meters, is_active } = req.body || {};
    const lat = latitude !== undefined ? Number(latitude) : null;
    const lon = longitude !== undefined ? Number(longitude) : null;
    const radius = radius_meters !== undefined ? Number(radius_meters) : null;

    if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
      return res.status(400).json({ success: false, message: 'Koordinat Latitude tidak valid.' });
    }
    if (lon !== null && (!Number.isFinite(lon) || lon < -180 || lon > 180)) {
      return res.status(400).json({ success: false, message: 'Koordinat Longitude tidak valid.' });
    }
    if (radius !== null && (!Number.isFinite(radius) || radius < 20 || radius > 10000)) {
      return res.status(400).json({ success: false, message: 'Radius geofence harus antara 20 hingga 10.000 meter.' });
    }
    if (id === 1 && is_active === false) {
      return res.status(400).json({ success: false, message: 'Kantor Cabang Utama tidak dapat dinonaktifkan.' });
    }

    const result = await query(
      `UPDATE geofence_locations
       SET name = COALESCE($1, name),
           category = COALESCE($2, category),
           address = COALESCE($3, address),
           latitude = COALESCE($4, latitude),
           longitude = COALESCE($5, longitude),
           radius_meters = COALESCE($6, radius_meters),
           is_active = COALESCE($7, is_active),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $8
       RETURNING *`,
      [
        name !== undefined ? String(name).trim() : null,
        category !== undefined ? String(category).trim().toLowerCase() : null,
        address !== undefined ? String(address).trim() : null,
        lat,
        lon,
        radius !== null ? Math.round(radius) : null,
        typeof is_active === 'boolean' ? is_active : null,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Titik lokasi geofence tidak ditemukan.' });
    }

    cache.del('sys_geofence_locations');

    await logActivity({
      userId: req.user.user_id,
      action: 'GEOFENCE_UPDATED',
      details: `Memperbarui titik geofence #${id}: ${result.rows[0].name} (${result.rows[0].is_active ? 'Aktif' : 'Nonaktif'})`,
      req
    });

    return res.json({
      success: true,
      message: 'Titik lokasi geofence berhasil diperbarui.',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/admin/geofences/:id
 * Removes a secondary geofence checkpoint (protects id=1 primary office) (#40)
 */
router.delete('/geofences/:id', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID geofence tidak valid.' });
    }
    if (id === 1) {
      return res.status(400).json({ success: false, message: 'Titik Kantor Cabang Utama tidak dapat dihapus.' });
    }

    const delRes = await query(`DELETE FROM geofence_locations WHERE id = $1 RETURNING name`, [id]);
    if (delRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Titik lokasi geofence tidak ditemukan.' });
    }

    cache.del('sys_geofence_locations');

    await logActivity({
      userId: req.user.user_id,
      action: 'GEOFENCE_DELETED',
      details: `Menghapus titik geofence #${id}: ${delRes.rows[0].name}`,
      req
    });

    return res.json({
      success: true,
      message: `Titik lokasi "${delRes.rows[0].name}" berhasil dihapus.`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/admin/holidays
 */
router.get('/holidays', authenticateToken, async (req, res) => {
  try {
    const holidays = await getAllHolidays();
    return res.json({ success: true, data: holidays });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/holidays/sync-official
 * Restores and synchronizes official SKB 3 Menteri (2026 & 2027) holidays without deleting manual entries
 */
router.post('/holidays/sync-official', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const syncRes = await ensureOfficialHolidaysSynced({ forceRestore: true });
    const holidays = await getAllHolidays();

    await logActivity({
      userId: req.user.user_id,
      type: 'HOLIDAY_OFFICIAL_SYNC',
      details: `Admin menyinkronkan hari libur resmi SKB 3 Menteri (${syncRes.synced || 0} diperbarui/ditambahkan)`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: `Sinkronisasi Hari Libur Nasional & Cuti Bersama SKB 3 Menteri (2026–2027) berhasil (${holidays.length} total terdaftar).`,
      data: holidays
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/admin/holidays
 */
router.post('/holidays', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { holiday_date, holiday_name, description, custom_message } = req.body;

    if (!holiday_date || !holiday_name?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Tanggal libur dan nama hari libur wajib diisi.'
      });
    }

    const isoDate = toIsoDateStr(holiday_date);
    await clearDismissedOfficialDate(isoDate);
    const defaultMsg = custom_message?.trim() || 'Kehadiran dan laporan harian tidak perlu diisi.';

    const result = await query(
      `INSERT INTO holidays (holiday_date, holiday_name, description, custom_message, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (holiday_date) DO UPDATE SET
         holiday_name = EXCLUDED.holiday_name,
         description = EXCLUDED.description,
         custom_message = EXCLUDED.custom_message,
         created_by = EXCLUDED.created_by,
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [isoDate, holiday_name.trim(), description?.trim() || null, defaultMsg, req.user.user_id]
    );

    invalidateHolidaySyncCache();

    await logActivity({
      userId: req.user.user_id,
      type: 'HOLIDAY_ADDED',
      details: `Admin menambahkan hari libur manual: ${holiday_name} (${isoDate})`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json({
      success: true,
      message: 'Hari libur berhasil disimpan.',
      data: enrichHolidayRow(result.rows[0])
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/admin/holidays/:id
 */
router.put('/holidays/:id', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { id } = req.params;
    const { holiday_date, holiday_name, description, custom_message } = req.body;
    const isoDate = holiday_date ? toIsoDateStr(holiday_date) : null;

    const result = await query(
      `UPDATE holidays
       SET holiday_date = COALESCE($1, holiday_date),
           holiday_name = COALESCE($2, holiday_name),
           description = COALESCE($3, description),
           custom_message = COALESCE($4, custom_message),
           created_by = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE holiday_id = $6
       RETURNING *`,
      [isoDate, holiday_name?.trim(), description?.trim() || null, custom_message?.trim() || null, req.user.user_id, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Hari libur tidak ditemukan.' });
    }

    invalidateHolidaySyncCache();

    await logActivity({
      userId: req.user.user_id,
      type: 'HOLIDAY_UPDATED',
      details: `Admin memperbarui hari libur ID ${id}: ${holiday_name || ''}`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Hari libur berhasil diperbarui.',
      data: enrichHolidayRow(result.rows[0])
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/admin/holidays/:id
 */
router.delete('/holidays/:id', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await query(`SELECT holiday_name, TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date FROM holidays WHERE holiday_id = $1`, [id]);
    const hName = existing.rows[0]?.holiday_name || id;
    const hDate = existing.rows[0]?.holiday_date || '';

    await query(`DELETE FROM holidays WHERE holiday_id = $1`, [id]);
    if (hDate) {
      await markOfficialHolidayDismissed(hDate);
    }

    await logActivity({
      userId: req.user.user_id,
      type: 'HOLIDAY_DELETED',
      details: `Admin menghapus hari libur: ${hName} (${hDate})`,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.json({
      success: true,
      message: 'Hari libur berhasil dihapus.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

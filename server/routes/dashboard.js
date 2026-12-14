// api/routes/dashboard.js
import { Router } from 'express';
import { query } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { runAutoAbsenceCheck } from '../utils/autoAbsenceManager.js';
import { getJakartaNow } from '../utils/jakartaTime.js';
import { syncUserProgressFromDb } from '../utils/progressSync.js';

const router = Router();

/**
 * GET /api/dashboard/participant
 * Parallelized via Promise.all to eliminate 10x sequential DB roundtrip waterfalls.
 */
router.get('/participant', authenticateToken, requireRole('Peserta'), async (req, res) => {
  try {
    const userId = req.user.user_id;
    const jakartaNow = getJakartaNow();
    const todayDateStr = jakartaNow.dateStr;
    const currentMonth = jakartaNow.month;
    const currentYear = jakartaNow.year;

    // Trigger passive auto-absence check without blocking the dashboard response
    runAutoAbsenceCheck().catch(() => {});

    const [
      attendanceRes,
      todayAttRes,
      scoreRes,
      rankRes,
      progRes,
      gSetRes,
      recentScoresRes,
      eventsRes,
      modulesRes,
      notifRes,
      coordRes,
      weeklyTrendRes
    ] = await Promise.all([
      query(
        `SELECT 
           COUNT(*) as total,
           COUNT(CASE WHEN status = 'Hadir' THEN 1 END) as hadir,
           COUNT(CASE WHEN status = 'Izin' THEN 1 END) as izin,
           COUNT(CASE WHEN status = 'Sakit' THEN 1 END) as sakit,
           COUNT(CASE WHEN status IN ('Alfa', 'Alpa') THEN 1 END) as alfa,
           COUNT(CASE WHEN status = 'Terlambat' THEN 1 END) as terlambat
         FROM attendance_records
         WHERE user_id = $1
           AND EXTRACT(MONTH FROM attendance_date) = $2
           AND EXTRACT(YEAR FROM attendance_date) = $3`,
        [userId, currentMonth, currentYear]
      ),
      query(
        `SELECT a.attendance_id, a.attendance_date, a.check_in_time, a.status, a.notes,
                a.location_address, a.distance_meters, a.geofence_id, g.name AS geofence_name
         FROM attendance_records a
         LEFT JOIN geofence_locations g ON a.geofence_id = g.id
         WHERE a.user_id = $1 AND a.attendance_date = $2::date
         ORDER BY a.created_at DESC
         LIMIT 1`,
        [userId, todayDateStr]
      ),
      query(
        `SELECT 
           COALESCE(AVG(score_value), 0) as avg_score,
           COALESCE(MAX(score_value), 0) as max_score,
           COALESCE(MIN(score_value), 0) as min_score,
           COUNT(*) as total_scores
         FROM scores
         WHERE user_id = $1`,
        [userId]
      ),
      query(
        `SELECT user_id, COALESCE(nilai, 0) as avg_s
         FROM progress
         ORDER BY avg_s DESC`
      ),
      syncUserProgressFromDb(userId).then((row) => ({ rows: row ? [row] : [] })).catch(() => query(`SELECT * FROM progress WHERE user_id = $1 LIMIT 1`, [userId])),
      query(`SELECT * FROM grading_settings ORDER BY id ASC LIMIT 1`),
      query(
        `SELECT s.score_id, s.score_value, s.graded_at, s.comments, m.module_name
         FROM scores s
         LEFT JOIN modules m ON s.module_id = m.module_id
         WHERE s.user_id = $1
         ORDER BY s.graded_at DESC, s.created_at DESC
         LIMIT 4`,
        [userId]
      ),
      query(
        `SELECT event_id, event_title, event_description, start_datetime, end_datetime
         FROM events
         WHERE end_datetime >= CURRENT_TIMESTAMP - INTERVAL '1 day'
         ORDER BY start_datetime ASC
         LIMIT 3`
      ),
      query(
        `SELECT m.module_id, m.module_name, s.score_value
         FROM modules m
         LEFT JOIN scores s ON m.module_id = s.module_id AND s.user_id = $1
         ORDER BY m.module_id ASC`,
        [userId]
      ),
      query(
        `SELECT COUNT(*) as unread FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
        [userId]
      ),
      query(
        `SELECT c.user_id, c.unique_id, c.full_name, c.penempatan
         FROM users u
         JOIN users c ON u.coordinator_id = c.user_id
         WHERE u.user_id = $1`,
        [userId]
      ),
      query(
        `WITH weeks AS (
           SELECT generate_series(0, 5) AS idx
         ),
         bounds AS (
           SELECT idx,
                  (DATE_TRUNC('week', $2::date) - ((5 - idx) * INTERVAL '7 days'))::date AS week_start,
                  (DATE_TRUNC('week', $2::date) - ((5 - idx) * INTERVAL '7 days') + INTERVAL '6 days')::date AS week_end
           FROM weeks
         )
         SELECT b.idx,
                TO_CHAR(b.week_start, 'DD Mon') AS label,
                COUNT(p.peserta_id)::int AS cumulative_bpu
         FROM bounds b
         LEFT JOIN peserta p
           ON p.user_id = $1
          AND UPPER(COALESCE(p.status_pendaftaran, '')) IN ('PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP')
          AND COALESCE(p.tanggal_pendaftaran::date, p.created_at::date) <= b.week_end
         GROUP BY b.idx, b.week_start
         ORDER BY b.idx ASC`,
        [userId, todayDateStr]
      ).catch(() => ({ rows: [] }))
    ]);

    const attRow = attendanceRes.rows[0];
    const totalAtt = parseInt(attRow.total, 10) || 0;
    const hadir = parseInt(attRow.hadir, 10) || 0;
    const terlambat = parseInt(attRow.terlambat, 10) || 0;
    const rate = totalAtt > 0 ? Math.round(((hadir + terlambat) / totalAtt) * 100) : 0;

    const attendanceStats = {
      total: totalAtt,
      present: hadir,
      permission: parseInt(attRow.izin, 10) || 0,
      sick: parseInt(attRow.sakit, 10) || 0,
      absent: parseInt(attRow.alfa, 10) || 0,
      late: parseInt(attRow.terlambat, 10) || 0,
      rate
    };

    const sRow = scoreRes.rows[0];
    let rank = 1;
    const totalParticipants = rankRes.rows.length || 1;
    for (let i = 0; i < rankRes.rows.length; i++) {
      if (rankRes.rows[i].user_id === userId) {
        rank = i + 1;
        break;
      }
    }

    const scoreStats = {
      average: parseFloat(parseFloat(sRow.avg_score).toFixed(1)),
      max: parseFloat(sRow.max_score),
      min: parseFloat(sRow.min_score),
      total: parseInt(sRow.total_scores, 10),
      rank,
      totalParticipants
    };

    const progRow = progRes.rows[0] || {
      kunjungan_bpu: 0,
      hasil_akuisisi_bpu: 0,
      kunjungan_pu: 0,
      video_viralisasi: 0,
      kehadiran_seminar: 0,
      kehadiran_sosialisasi: 0,
      total_poin: 0,
      nilai: 0,
      grade: 'E'
    };

    const gSettings = gSetRes.rows[0] || {
      target_kunjungan_bpu: 30,
      target_akuisisi_bpu: 20,
      target_kunjungan_pu: 7,
      target_video: 1,
      target_seminar: 2,
      target_sosialisasi: 1
    };

    const coordinator = coordRes.rows[0] || null;
    const todayAttendance = todayAttRes.rows[0] || null;

    return res.json({
      success: true,
      data: {
        coordinator,
        todayDate: todayDateStr,
        todayAttendance,
        stats: {
          attendance: attendanceStats,
          averageScore: scoreStats.average,
          maxScore: scoreStats.max,
          minScore: scoreStats.min,
          totalScores: scoreStats.total,
          rank: scoreStats.rank,
          totalParticipants: scoreStats.totalParticipants,
          completedModules: modulesRes.rows.filter(m => m.score_value !== null).length,
          totalModules: modulesRes.rows.length,
          akuisisiBPU: progRow.hasil_akuisisi_bpu,
          hasilAkuisisiBPU: progRow.hasil_akuisisi_bpu,
          targetAkuisisi: parseInt(gSettings.target_akuisisi_bpu, 10) || 20,
          kunjunganBPU: progRow.kunjungan_bpu,
          targetKunjunganBPU: parseInt(gSettings.target_kunjungan_bpu, 10) || 30,
          kunjunganPU: progRow.kunjungan_pu,
          videoViralisasi: progRow.video_viralisasi,
          kehadiranSeminar: progRow.kehadiran_seminar,
          kehadiranSosialisasi: progRow.kehadiran_sosialisasi,
          totalPoin: progRow.total_poin,
          nilai: progRow.nilai,
          grade: progRow.grade
        },
        gradingConfig: gSettings,
        recentScores: recentScoresRes.rows,
        weeklyTrend: (weeklyTrendRes.rows || []).map((w, i, arr) => ({
          label: i === arr.length - 1 ? 'Minggu Ini' : w.label,
          value: parseInt(w.cumulative_bpu, 10) || 0
        })),
        upcomingEvents: eventsRes.rows,
        modules: modulesRes.rows,
        unreadNotifications: parseInt(notifRes.rows[0].unread, 10) || 0
      }
    });
  } catch (error) {
    console.error('Participant dashboard error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data dashboard peserta: ' + error.message
    });
  }
});

/**
 * GET /api/dashboard/coordinator
 * Parallelized via Promise.all to cut latency by ~5x.
 */
router.get('/coordinator', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    runAutoAbsenceCheck().catch(() => {});
    const isAdmin = req.user.role === 'Administrator' || req.user.role_id === 3;
    const requestedCoordId = req.query.coordinator_id ? parseInt(req.query.coordinator_id, 10) : null;
    const coordinatorId = isAdmin && requestedCoordId ? requestedCoordId : req.user.user_id;

    const scopeFilter = isAdmin && !requestedCoordId ? `u.role_id = 1` : `u.coordinator_id = $1 AND u.role_id = 1`;
    const scopeParams = isAdmin && !requestedCoordId ? [] : [coordinatorId];
    const todayDateStr = getJakartaNow().dateStr;
    const dateParamIdx = scopeParams.length + 1;
    const scopeWithDateParams = [...scopeParams, todayDateStr];

    const [
      gSetRes,
      participantsRes,
      attRes,
      pendingLeaveRes,
      activitiesRes,
      eventsRes,
      notifRes,
      activeBatchRes,
      weeklyBpuRes,
      heatmapRes
    ] = await Promise.all([
      query(`SELECT target_akuisisi_bpu FROM grading_settings ORDER BY id ASC LIMIT 1`),
      query(
        `SELECT u.user_id, u.unique_id, u.full_name, u.status, u.penempatan,
                p.hasil_akuisisi_bpu, p.kunjungan_bpu, p.kunjungan_pu, p.total_poin, p.nilai, p.grade
         FROM users u
         LEFT JOIN progress p ON u.user_id = p.user_id
         WHERE ${scopeFilter}
         ORDER BY u.full_name ASC`,
        scopeParams
      ),
      query(
        `SELECT
           COUNT(*)::int as total,
           COUNT(CASE WHEN a.status = 'Hadir' THEN 1 END)::int as hadir,
           COUNT(CASE WHEN a.status = 'Terlambat' THEN 1 END)::int as terlambat,
           COUNT(CASE WHEN a.status IN ('Alfa', 'Alpa') THEN 1 END)::int as alfa
         FROM attendance_records a
         JOIN users u ON a.user_id = u.user_id
         WHERE ${scopeFilter}`,
        scopeParams
      ),
      query(
        `SELECT COUNT(*)::int as pending_leaves
         FROM leave_requests l
         JOIN users u ON l.user_id = u.user_id
         WHERE l.status = 'Pending' AND ${scopeFilter}`,
        scopeParams
      ),
      query(
        `SELECT a.log_id, a.activity_type, a.details, a.created_at, u.full_name
         FROM activity_logs a
         JOIN users u ON a.user_id = u.user_id
         WHERE u.coordinator_id = $1 OR u.user_id = $1
         ORDER BY a.created_at DESC
         LIMIT 6`,
        [coordinatorId]
      ),
      query(
        `SELECT event_id, event_title, event_description, start_datetime, end_datetime
         FROM events
         WHERE end_datetime >= CURRENT_TIMESTAMP - INTERVAL '1 day'
         ORDER BY start_datetime ASC
         LIMIT 4`
      ),
      query(
        `SELECT COUNT(*) as unread FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
        [coordinatorId]
      ),
      query(
        `SELECT batch_name FROM batches WHERE LOWER(COALESCE(status, '')) = 'aktif' ORDER BY start_date DESC NULLS LAST, batch_id DESC LIMIT 1`
      ).catch(() => ({ rows: [] })),
      query(
        `WITH weeks AS (
           SELECT generate_series(0, 5) AS idx
         ),
         bounds AS (
           SELECT idx,
                  (DATE_TRUNC('week', $${dateParamIdx}::date) - ((5 - idx) * INTERVAL '7 days'))::date AS week_start,
                  (DATE_TRUNC('week', $${dateParamIdx}::date) - ((5 - idx) * INTERVAL '7 days') + INTERVAL '6 days')::date AS week_end
           FROM weeks
         )
         SELECT b.idx,
                TO_CHAR(b.week_start, 'DD Mon') AS label,
                COUNT(pes.peserta_id)::int AS cumulative_bpu
         FROM bounds b
         LEFT JOIN (
           SELECT p.peserta_id, COALESCE(p.tanggal_pendaftaran::date, p.created_at::date) AS acq_date
           FROM peserta p
           JOIN users u ON p.user_id = u.user_id
           WHERE ${scopeFilter}
             AND UPPER(COALESCE(p.status_pendaftaran, '')) IN ('PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP')
         ) pes ON pes.acq_date <= b.week_end
         GROUP BY b.idx, b.week_start
         ORDER BY b.idx ASC`,
        scopeWithDateParams
      ).catch(() => ({ rows: [] })),
      query(
        `WITH start_mon AS (
           SELECT (DATE_TRUNC('week', $${dateParamIdx}::date) - INTERVAL '21 days')::date AS mon_date
         ),
         grid AS (
           SELECT w AS week_idx, d AS day_idx, (s.mon_date + (w * 7 + d) * INTERVAL '1 day')::date AS dt
           FROM start_mon s, generate_series(0, 3) AS w, generate_series(0, 5) AS d
         )
         SELECT g.week_idx, g.day_idx, TO_CHAR(g.dt, 'YYYY-MM-DD') AS iso_date,
                COUNT(a.attendance_id)::int AS total_rec,
                COUNT(CASE WHEN a.status IN ('Hadir', 'Terlambat') THEN 1 END)::int AS present_rec
         FROM grid g
         LEFT JOIN (
           SELECT ar.attendance_id, ar.attendance_date, ar.status
           FROM attendance_records ar
           JOIN users u ON ar.user_id = u.user_id
           WHERE ${scopeFilter}
         ) a ON a.attendance_date = g.dt
         GROUP BY g.week_idx, g.day_idx, g.dt
         ORDER BY g.week_idx ASC, g.day_idx ASC`,
        scopeWithDateParams
      ).catch(() => ({ rows: [] }))
    ]);

    const targetBpu = Math.max(1, parseInt(gSetRes.rows[0]?.target_akuisisi_bpu, 10) || 20);
    const participants = participantsRes.rows;
    const totalParticipants = participants.length;
    const activeParticipants = participants.filter(p => p.status === 'Aktif').length;

    const avgScore = totalParticipants > 0
      ? Math.round(participants.reduce((acc, p) => acc + (parseFloat(p.nilai) || 0), 0) / totalParticipants)
      : 0;

    const avgProgress = totalParticipants > 0
      ? Math.round(participants.reduce((acc, p) => acc + Math.min(100, Math.round(((p.hasil_akuisisi_bpu || 0) / targetBpu) * 100)), 0) / totalParticipants)
      : 0;

    const totAtt = attRes.rows[0]?.total || 0;
    const hadAtt = (attRes.rows[0]?.hadir || 0) + (attRes.rows[0]?.terlambat || 0);
    const attendanceRate = totAtt > 0 ? Math.round((hadAtt / totAtt) * 100) : 0;
    const pendingLeaves = pendingLeaveRes.rows[0]?.pending_leaves || 0;
    const activeBatchName = activeBatchRes.rows[0]?.batch_name || 'Batch Aktif';

    // Build 4x6 real attendance heatmap from DB
    const heatmapWeeks = [0, 1, 2, 3].map((w) =>
      [0, 1, 2, 3, 4, 5].map((d) => {
        const cell = (heatmapRes.rows || []).find((r) => Number(r.week_idx) === w && Number(r.day_idx) === d);
        if (d === 5) {
          return { isHoliday: true, tooltip: `${cell?.iso_date || `Minggu ${w + 1}`} • Akhir Pekan / Libur` };
        }
        const totalRec = parseInt(cell?.total_rec, 10) || 0;
        const presentRec = parseInt(cell?.present_rec, 10) || 0;
        const denom = Math.max(totalRec, activeParticipants || 0);
        const pct = totalRec > 0 && denom > 0 ? Math.min(100, Math.round((presentRec / denom) * 100)) : 0;
        return {
          value: pct,
          tooltip: totalRec > 0
            ? `${cell.iso_date}: ${presentRec}/${denom} hadir (${pct}%)`
            : `${cell?.iso_date || `Minggu ${w + 1}`}: Belum ada catatan presensi`
        };
      })
    );

    const weeklyBpuTrend = (weeklyBpuRes.rows || []).map((w, i, arr) => ({
      label: i === arr.length - 1 ? 'Minggu Ini' : w.label,
      value: parseInt(w.cumulative_bpu, 10) || 0
    }));

    return res.json({
      success: true,
      data: {
        stats: {
          totalParticipants,
          activeParticipants,
          averageScore: avgScore,
          averageProgress: avgProgress,
          attendanceRate,
          pendingLeaves,
          alfaCount: attRes.rows[0]?.alfa || 0,
          targetBpu,
          activeBatchName
        },
        weeklyBpuTrend,
        attendanceHeatmap: heatmapWeeks,
        participants,
        recentActivities: activitiesRes.rows,
        upcomingEvents: eventsRes.rows,
        unreadNotifications: parseInt(notifRes.rows[0].unread, 10) || 0
      }
    });
  } catch (error) {
    console.error('Coordinator dashboard error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data dashboard koordinator: ' + error.message
    });
  }
});

/**
 * GET /api/dashboard/admin
 * Parallelized via Promise.all to eliminate 8x sequential DB roundtrip waterfalls.
 */
router.get('/admin', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    runAutoAbsenceCheck().catch(() => {});

    const todayDateStr = getJakartaNow().dateStr;

    const [
      countsRes,
      attRes,
      attTodayRes,
      gradeRes,
      placeRes,
      activitiesRes,
      eventsRes,
      notifRes
    ] = await Promise.all([
      query(`
        SELECT
          (SELECT COUNT(*) FROM users) as total_users,
          (SELECT COUNT(*) FROM users WHERE role_id = 1 AND status = 'Aktif') as active_participants,
          (SELECT COUNT(*) FROM users WHERE role_id = 2) as total_coordinators,
          (SELECT COUNT(*) FROM users WHERE role_id = 3) as total_admins,
          (SELECT COUNT(*) FROM batches) as total_batches,
          (SELECT COUNT(*) FROM modules) as total_modules
      `),
      query(`
        SELECT 
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'Hadir') as hadir,
          COUNT(*) FILTER (WHERE status = 'Terlambat') as terlambat,
          COUNT(*) FILTER (WHERE status IN ('Izin', 'Sakit')) as izin
        FROM attendance_records
      `).catch(() => ({ rows: [] })),
      query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'Hadir') as hadir,
          COUNT(*) FILTER (WHERE status = 'Terlambat') as terlambat,
          COUNT(*) FILTER (WHERE status IN ('Izin', 'Sakit')) as izin
        FROM attendance_records
        WHERE attendance_date = $1::date
      `, [todayDateStr]).catch(() => ({ rows: [] })),
      query(`
        WITH cutoffs AS (
          SELECT
            COALESCE((SELECT grade_a_cutoff FROM grading_settings ORDER BY id ASC LIMIT 1), 85)::numeric AS min_a,
            COALESCE((SELECT grade_b_cutoff FROM grading_settings ORDER BY id ASC LIMIT 1), 75)::numeric AS min_b
        )
        SELECT 
          COUNT(*) FILTER (WHERE p.grade = 'A' OR p.nilai >= c.min_a) as a_count,
          COUNT(*) FILTER (WHERE p.grade = 'B' OR (p.nilai >= c.min_b AND p.nilai < c.min_a)) as b_count,
          COUNT(*) FILTER (WHERE p.grade IN ('C', 'D', 'E') OR (p.nilai < c.min_b AND p.nilai IS NOT NULL)) as c_count,
          COALESCE(AVG(p.nilai), 0) as avg_score,
          COUNT(*) as total_graded
        FROM progress p CROSS JOIN cutoffs c
      `).catch(() => ({ rows: [] })),
      query(`
        SELECT 
          COUNT(*) FILTER (WHERE LOWER(COALESCE(penempatan, '')) = 'kantor') as kantor_count,
          COUNT(*) FILTER (WHERE LOWER(COALESCE(penempatan, '')) = 'lapangan') as lapangan_count
        FROM users WHERE role_id = 1
      `).catch(() => ({ rows: [] })),
      query(
        `SELECT a.log_id, a.activity_type, a.details, a.is_anomaly, a.anomaly_reason, a.created_at, u.full_name, u.unique_id
         FROM activity_logs a
         LEFT JOIN users u ON a.user_id = u.user_id
         ORDER BY a.created_at DESC
         LIMIT 8`
      ),
      query(
        `SELECT event_id, event_title, event_description, start_datetime, end_datetime
         FROM events
         ORDER BY start_datetime ASC
         LIMIT 5`
      ),
      query(
        `SELECT COUNT(*) as unread FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
        [req.user.user_id]
      )
    ]);

    const counts = countsRes.rows[0];
    const activePartsCount = parseInt(counts.active_participants, 10) || 0;

    let attStats = { rate: 0, hadir: 0, terlambat: 0, izin: 0, totalHours: 0 };
    if (attRes.rows.length > 0) {
      const tot = parseInt(attRes.rows[0].total, 10) || 0;
      const had = parseInt(attRes.rows[0].hadir, 10) || 0;
      const ter = parseInt(attRes.rows[0].terlambat, 10) || 0;
      attStats = {
        rate: tot > 0 ? Math.round(((had + ter) / tot) * 100) : 0,
        hadir: had,
        terlambat: ter,
        izin: parseInt(attRes.rows[0].izin, 10) || 0,
        totalHours: (had + ter) * 8
      };
    }

    const todayRow = attTodayRes.rows[0] || {};
    const todayHadir = parseInt(todayRow.hadir, 10) || 0;
    const todayTerlambat = parseInt(todayRow.terlambat, 10) || 0;
    const todayIzin = parseInt(todayRow.izin, 10) || 0;
    const todayTotal = parseInt(todayRow.total, 10) || 0;
    const todayDenom = Math.max(todayTotal, activePartsCount);
    const todayRate = todayDenom > 0 ? Math.min(100, Math.round(((todayHadir + todayTerlambat) / todayDenom) * 100)) : 0;

    let gradeDist = { gradeA: 0, gradeB: 0, gradeC: 0, passRate: 0, averageScore: 0 };
    if (gradeRes.rows.length > 0) {
      const aCount = parseInt(gradeRes.rows[0].a_count, 10) || 0;
      const bCount = parseInt(gradeRes.rows[0].b_count, 10) || 0;
      const cCount = parseInt(gradeRes.rows[0].c_count, 10) || 0;
      const totGraded = parseInt(gradeRes.rows[0].total_graded, 10) || 0;
      gradeDist = {
        gradeA: aCount,
        gradeB: bCount,
        gradeC: cCount,
        passRate: totGraded > 0 ? Math.round(((aCount + bCount) / totGraded) * 100) : 0,
        averageScore: parseFloat(parseFloat(gradeRes.rows[0].avg_score || 0).toFixed(1))
      };
    }

    let placementStats = { kantor: 0, lapangan: 0 };
    if (placeRes.rows.length > 0) {
      placementStats = {
        kantor: parseInt(placeRes.rows[0].kantor_count, 10) || 0,
        lapangan: parseInt(placeRes.rows[0].lapangan_count, 10) || 0
      };
    }

    return res.json({
      success: true,
      data: {
        stats: {
          totalUsers: parseInt(counts.total_users, 10) || 0,
          activeParticipants: activePartsCount,
          totalCoordinators: parseInt(counts.total_coordinators, 10) || 0,
          totalAdmins: parseInt(counts.total_admins, 10) || 0,
          totalBatches: parseInt(counts.total_batches, 10) || 0,
          totalModules: parseInt(counts.total_modules, 10) || 0,
          attendanceRate: todayTotal > 0 ? todayRate : attStats.rate,
          overallAttendanceRate: attStats.rate,
          todayAttendanceRate: todayRate,
          hadirCount: todayTotal > 0 ? todayHadir : attStats.hadir,
          terlambatCount: todayTotal > 0 ? todayTerlambat : attStats.terlambat,
          izinSakitCount: todayTotal > 0 ? todayIzin : attStats.izin,
          totalHours: attStats.totalHours,
          averageScore: gradeDist.averageScore,
          gradeA: gradeDist.gradeA,
          gradeB: gradeDist.gradeB,
          gradeC: gradeDist.gradeC,
          passRate: gradeDist.passRate,
          kantorCount: placementStats.kantor,
          lapanganCount: placementStats.lapangan,
          systemHealth: '100% Online'
        },
        recentActivities: activitiesRes.rows,
        recent_activities: activitiesRes.rows,
        upcomingEvents: eventsRes.rows,
        upcoming_events: eventsRes.rows,
        unreadNotifications: parseInt(notifRes.rows[0].unread, 10) || 0
      }
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data dashboard admin: ' + error.message
    });
  }
});

export default router;

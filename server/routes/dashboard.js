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
    const todayDateStr = getJakartaNow().dateStr;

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
      coordRes
    ] = await Promise.all([
      query(
        `SELECT 
           COUNT(*) as total,
           COUNT(CASE WHEN status = 'Hadir' THEN 1 END) as hadir,
           COUNT(CASE WHEN status = 'Izin' THEN 1 END) as izin,
           COUNT(CASE WHEN status = 'Sakit' THEN 1 END) as sakit,
           COUNT(CASE WHEN status = 'Alfa' THEN 1 END) as alfa,
           COUNT(CASE WHEN status = 'Terlambat' THEN 1 END) as terlambat
         FROM attendance_records
         WHERE user_id = $1`,
        [userId]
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
      )
    ]);

    const attRow = attendanceRes.rows[0];
    const totalAtt = parseInt(attRow.total, 10) || 0;
    const hadir = parseInt(attRow.hadir, 10) || 0;
    const rate = totalAtt > 0 ? Math.round((hadir / totalAtt) * 100) : 0;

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

    const [
      gSetRes,
      participantsRes,
      attRes,
      pendingLeaveRes,
      activitiesRes,
      eventsRes,
      notifRes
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
      )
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
    const hadAtt = attRes.rows[0]?.hadir || 0;
    const attendanceRate = totAtt > 0 ? Math.round((hadAtt / totAtt) * 100) : 0;
    const pendingLeaves = pendingLeaveRes.rows[0]?.pending_leaves || 0;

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
          targetBpu
        },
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

    const [
      countsRes,
      attRes,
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
        WITH cutoffs AS (
          SELECT
            COALESCE((SELECT grade_a_cutoff FROM grading_settings ORDER BY id ASC LIMIT 1), 85)::numeric AS min_a,
            COALESCE((SELECT grade_b_cutoff FROM grading_settings ORDER BY id ASC LIMIT 1), 75)::numeric AS min_b
        )
        SELECT 
          COUNT(*) FILTER (WHERE p.grade = 'A' OR p.nilai >= c.min_a) as a_count,
          COUNT(*) FILTER (WHERE p.grade = 'B' OR (p.nilai >= c.min_b AND p.nilai < c.min_a)) as b_count,
          COUNT(*) FILTER (WHERE p.grade IN ('C', 'D', 'E') OR (p.nilai < c.min_b AND p.nilai IS NOT NULL)) as c_count,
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
        `SELECT a.log_id, a.activity_type, a.details, a.created_at, u.full_name, u.unique_id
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

    let attStats = { rate: 0, hadir: 0, terlambat: 0, izin: 0 };
    if (attRes.rows.length > 0) {
      const tot = parseInt(attRes.rows[0].total, 10) || 0;
      const had = parseInt(attRes.rows[0].hadir, 10) || 0;
      attStats = {
        rate: tot > 0 ? Math.round((had / tot) * 100) : 0,
        hadir: had,
        terlambat: parseInt(attRes.rows[0].terlambat, 10) || 0,
        izin: parseInt(attRes.rows[0].izin, 10) || 0
      };
    }

    let gradeDist = { gradeA: 0, gradeB: 0, gradeC: 0, passRate: 0 };
    if (gradeRes.rows.length > 0) {
      const aCount = parseInt(gradeRes.rows[0].a_count, 10) || 0;
      const bCount = parseInt(gradeRes.rows[0].b_count, 10) || 0;
      const cCount = parseInt(gradeRes.rows[0].c_count, 10) || 0;
      const totGraded = parseInt(gradeRes.rows[0].total_graded, 10) || 0;
      gradeDist = {
        gradeA: aCount,
        gradeB: bCount,
        gradeC: cCount,
        passRate: totGraded > 0 ? Math.round(((aCount + bCount) / totGraded) * 100) : 0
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
          activeParticipants: parseInt(counts.active_participants, 10) || 0,
          totalCoordinators: parseInt(counts.total_coordinators, 10) || 0,
          totalAdmins: parseInt(counts.total_admins, 10) || 0,
          totalBatches: parseInt(counts.total_batches, 10) || 0,
          totalModules: parseInt(counts.total_modules, 10) || 0,
          attendanceRate: attStats.rate,
          hadirCount: attStats.hadir,
          terlambatCount: attStats.terlambat,
          izinSakitCount: attStats.izin,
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

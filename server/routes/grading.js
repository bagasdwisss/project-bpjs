import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, runWithSystemRls } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { logActivity } from '../utils/logger.js';
import { buildFieldChanges, logEntityChange } from '../utils/auditFormatter.js';
import {
  getGradingSettings,
  calculateGrade,
  getLiveBpuCountsForUser,
  syncUserProgressFromDb,
  getBpuLocksMap,
  getUserBpuLock,
  setBulkBpuLocks,
  setUserBpuLock
} from '../utils/progressSync.js';

const router = Router();

/**
 * Verifies the coordinator/admin account password before allowing sensitive BPU lock/unlock actions.
 */
async function verifyActorPassword(userId, password) {
  if (!password || !String(password).trim()) {
    return {
      ok: false,
      status: 400,
      message: 'Kata sandi otorisasi akun Koordinator wajib dimasukkan.'
    };
  }
  const authRes = await query(`SELECT password_hash FROM users WHERE user_id = $1 LIMIT 1`, [userId]);
  const storedHash = authRes.rows[0]?.password_hash;
  if (!storedHash) {
    return {
      ok: false,
      status: 401,
      message: 'Akun otorisasi tidak valid.'
    };
  }
  let isMatch = false;
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$')) {
    isMatch = await bcrypt.compare(String(password), storedHash);
  } else {
    isMatch = String(password).trim() === storedHash.trim();
  }
  if (!isMatch) {
    return {
      ok: false,
      status: 401,
      message: 'Kata sandi Koordinator salah. Perubahan kunci Akuisisi BPU ditolak demi keamanan.'
    };
  }
  return { ok: true };
}

/**
 * GET /api/grading/configuration
 */
router.get('/configuration', authenticateToken, async (req, res) => {
  try {
    const s = await getGradingSettings();
    return res.json({
      success: true,
      data: {
        targets: {
          max_kunjungan_bpu: parseInt(s.target_kunjungan_bpu, 10) || 30,
          max_akuisisi_bpu: parseInt(s.target_akuisisi_bpu, 10) || 20,
          max_kunjungan_pu: parseInt(s.target_kunjungan_pu, 10) || 7,
          target_video: parseInt(s.target_video, 10) || 1,
          target_seminar: parseInt(s.target_seminar, 10) || 2,
          target_sosialisasi: parseInt(s.target_sosialisasi, 10) || 1
        },
        weights: {
          akuisisi_bpu: parseFloat(s.weight_akuisisi_bpu) || 0.30,
          kunjungan_bpu: parseFloat(s.weight_kunjungan_bpu) || 0.20,
          kunjungan_pu: parseFloat(s.weight_kunjungan_pu) || 0.15,
          video: parseFloat(s.weight_video) || 0.15,
          seminar: parseFloat(s.weight_seminar) || 0.10,
          sosialisasi: parseFloat(s.weight_sosialisasi) || 0.10
        },
        cutoffs: {
          grade_a: parseInt(s.grade_a_cutoff, 10) || 85,
          grade_b: parseInt(s.grade_b_cutoff, 10) || 75,
          grade_c: parseInt(s.grade_c_cutoff, 10) || 65,
          grade_d: parseInt(s.grade_d_cutoff, 10) || 50
        },
        raw: s
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/grading/configuration
 * Update grading targets and percentage weights dynamically
 */
router.put('/configuration', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const {
      target_kunjungan_bpu,
      target_akuisisi_bpu,
      target_kunjungan_pu,
      target_video,
      target_seminar,
      target_sosialisasi,
      weight_akuisisi_bpu,
      weight_kunjungan_bpu,
      weight_kunjungan_pu,
      weight_video,
      weight_seminar,
      weight_sosialisasi,
      grade_a_cutoff,
      grade_b_cutoff,
      grade_c_cutoff,
      grade_d_cutoff
    } = req.body;

    const normWeight = (v) => {
      if (v === undefined || v === null || v === '') return null;
      const n = Number(v);
      if (!Number.isFinite(n)) return null;
      return n > 1 ? Number((n / 100).toFixed(4)) : n;
    };
    const normInt = (v) => {
      if (v === undefined || v === null || v === '') return null;
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? n : null;
    };

    const result = await query(
      `INSERT INTO grading_settings (
         id, target_kunjungan_bpu, target_akuisisi_bpu, target_kunjungan_pu,
         target_video, target_seminar, target_sosialisasi,
         weight_akuisisi_bpu, weight_kunjungan_bpu, weight_kunjungan_pu,
         weight_video, weight_seminar, weight_sosialisasi,
         grade_a_cutoff, grade_b_cutoff, grade_c_cutoff, grade_d_cutoff, updated_at
       )
       VALUES (
         1,
         COALESCE($1::int, 30), COALESCE($2::int, 20), COALESCE($3::int, 7),
         COALESCE($4::int, 1), COALESCE($5::int, 2), COALESCE($6::int, 1),
         COALESCE($7::numeric, 0.30), COALESCE($8::numeric, 0.20), COALESCE($9::numeric, 0.15),
         COALESCE($10::numeric, 0.15), COALESCE($11::numeric, 0.10), COALESCE($12::numeric, 0.10),
         COALESCE($13::int, 85), COALESCE($14::int, 75), COALESCE($15::int, 65), COALESCE($16::int, 50),
         CURRENT_TIMESTAMP
       )
       ON CONFLICT (id) DO UPDATE SET
         target_kunjungan_bpu = COALESCE($1::int, grading_settings.target_kunjungan_bpu),
         target_akuisisi_bpu = COALESCE($2::int, grading_settings.target_akuisisi_bpu),
         target_kunjungan_pu = COALESCE($3::int, grading_settings.target_kunjungan_pu),
         target_video = COALESCE($4::int, grading_settings.target_video),
         target_seminar = COALESCE($5::int, grading_settings.target_seminar),
         target_sosialisasi = COALESCE($6::int, grading_settings.target_sosialisasi),
         weight_akuisisi_bpu = COALESCE($7::numeric, grading_settings.weight_akuisisi_bpu),
         weight_kunjungan_bpu = COALESCE($8::numeric, grading_settings.weight_kunjungan_bpu),
         weight_kunjungan_pu = COALESCE($9::numeric, grading_settings.weight_kunjungan_pu),
         weight_video = COALESCE($10::numeric, grading_settings.weight_video),
         weight_seminar = COALESCE($11::numeric, grading_settings.weight_seminar),
         weight_sosialisasi = COALESCE($12::numeric, grading_settings.weight_sosialisasi),
         grade_a_cutoff = COALESCE($13::int, grading_settings.grade_a_cutoff),
         grade_b_cutoff = COALESCE($14::int, grading_settings.grade_b_cutoff),
         grade_c_cutoff = COALESCE($15::int, grading_settings.grade_c_cutoff),
         grade_d_cutoff = COALESCE($16::int, grading_settings.grade_d_cutoff),
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [
        normInt(target_kunjungan_bpu),
        normInt(target_akuisisi_bpu),
        normInt(target_kunjungan_pu),
        normInt(target_video),
        normInt(target_seminar),
        normInt(target_sosialisasi),
        normWeight(weight_akuisisi_bpu),
        normWeight(weight_kunjungan_bpu),
        normWeight(weight_kunjungan_pu),
        normWeight(weight_video),
        normWeight(weight_seminar),
        normWeight(weight_sosialisasi),
        normInt(grade_a_cutoff),
        normInt(grade_b_cutoff),
        normInt(grade_c_cutoff),
        normInt(grade_d_cutoff)
      ]
    );

    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'UPDATE_GRADING_SETTINGS',
      description: `Memperbarui bobot & target penilaian: target BPU ${target_akuisisi_bpu || 'tetap'}`
    });

    // Propagate updated grading_settings immediately across all active participant progress rows
    try {
      const activeUsersRes = await query(`SELECT user_id FROM users WHERE role_id = 1`);
      for (const u of activeUsersRes.rows) {
        await syncUserProgressFromDb(u.user_id).catch(() => {});
      }
    } catch (syncErr) {
      console.warn('[Grading] Bulk progress re-sync warning:', syncErr.message);
    }

    return res.json({
      success: true,
      message: 'Konfigurasi target dan bobot penilaian berhasil diperbarui & seluruh nilai peserta disinkronkan!',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/grading/coordinators
 */
router.get('/coordinators', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT user_id, unique_id, full_name 
       FROM users 
       WHERE role_id = 2 AND status = 'Aktif'
       ORDER BY full_name ASC`
    );

    return res.json({
      success: true,
      data: { coordinators: result.rows },
      coordinators: result.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/grading/participants/without-progress
 */
router.get('/participants/without-progress', authenticateToken, async (req, res) => {
  try {
    let sql = `
      SELECT u.user_id, u.unique_id, u.full_name, u.coordinator_id, c.full_name AS coordinator_name
      FROM users u
      LEFT JOIN progress p ON u.user_id = p.user_id
      LEFT JOIN users c ON u.coordinator_id = c.user_id
      WHERE u.role_id = 1 AND p.id IS NULL
    `;
    const params = [];
    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      params.push(req.user.user_id);
      sql += ` AND u.coordinator_id = $${params.length}`;
    }
    sql += ` ORDER BY u.full_name ASC`;

    const result = await query(sql, params);
    const userIds = result.rows.map((r) => parseInt(r.user_id, 10)).filter((id) => Number.isInteger(id) && id > 0);

    const [settings, locksMap, bpuAggMap] = await Promise.all([
      getGradingSettings(),
      getBpuLocksMap(),
      (async () => {
        const map = {};
        if (userIds.length === 0) return map;
        const countsRes = await runWithSystemRls(async () => query(
          `SELECT
             user_id,
             COUNT(*)::int AS total_kunjungan_bpu,
             COUNT(*) FILTER (
               WHERE UPPER(status_pendaftaran) IN ('PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP')
             )::int AS verified_akuisisi_bpu
           FROM peserta
           WHERE user_id = ANY($1::int[])
           GROUP BY user_id`,
          [userIds]
        ));
        countsRes.rows.forEach((c) => {
          map[String(c.user_id)] = {
            kunjungan_bpu: parseInt(c.total_kunjungan_bpu, 10) || 0,
            hasil_akuisisi_bpu: parseInt(c.verified_akuisisi_bpu, 10) || 0
          };
        });
        return map;
      })()
    ]);

    const enrichedRows = result.rows.map((row) => {
      const liveBpu = bpuAggMap[String(row.user_id)] || { kunjungan_bpu: 0, hasil_akuisisi_bpu: 0 };
      const mergedForGrade = {
        ...row,
        kunjungan_bpu: liveBpu.kunjungan_bpu,
        hasil_akuisisi_bpu: liveBpu.hasil_akuisisi_bpu
      };
      const { finalScore, grade } = calculateGrade(mergedForGrade, settings);
      const lockEntry = locksMap[String(row.user_id)];
      return {
        ...mergedForGrade,
        total_poin: finalScore,
        nilai: finalScore,
        grade,
        bpu_locked: Boolean(lockEntry?.locked),
        bpu_lock_info: lockEntry?.locked ? lockEntry : null
      };
    });

    return res.json({
      success: true,
      data: { participants: enrichedRows },
      participants: enrichedRows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/grading/participants/create-progress
 */
router.post('/participants/create-progress', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const { user_id, kunjungan_pu, video_viralisasi, kehadiran_seminar, kehadiran_sosialisasi } = req.body;
    const targetUserId = parseInt(user_id, 10);

    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ success: false, message: 'user_id is required and must be numeric' });
    }

    // Coordinator isolation: verify student belongs to this coordinator
    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      const check = await query(`SELECT coordinator_id FROM users WHERE user_id = $1`, [targetUserId]);
      if (check.rows.length === 0 || check.rows[0].coordinator_id !== req.user.user_id) {
        return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat menilai anak didik Anda sendiri.' });
      }
    }

    const existingRes = await query(`SELECT * FROM progress WHERE user_id = $1 LIMIT 1`, [targetUserId]);
    const existing = existingRes.rows[0] || {};

    // Option 1: BPU metrics are strictly derived from verified DB `peserta` table, Nilai & Grade auto-calculated
    const updatedRow = await syncUserProgressFromDb(targetUserId, {
      kunjungan_pu: kunjungan_pu ?? existing.kunjungan_pu ?? 0,
      video_viralisasi: video_viralisasi ?? existing.video_viralisasi ?? 0,
      kehadiran_seminar: kehadiran_seminar ?? existing.kehadiran_seminar ?? 0,
      kehadiran_sosialisasi: kehadiran_sosialisasi ?? existing.kehadiran_sosialisasi ?? 0
    });
    const result = { rows: [updatedRow] };

    const savedChanges = buildFieldChanges(existing, result.rows[0], [
      { key: 'nilai', label: 'Nilai Akhir', type: 'number' },
      { key: 'grade', label: 'Grade' },
      { key: 'kunjungan_bpu', label: 'Kunjungan BPU', type: 'number' },
      { key: 'hasil_akuisisi_bpu', label: 'Akuisisi BPU', type: 'number' },
      { key: 'kunjungan_pu', label: 'Kunjungan PU', type: 'number' },
      { key: 'video_viralisasi', label: 'Video Viralisasi', type: 'number' },
      { key: 'kehadiran_seminar', label: 'Seminar', type: 'number' },
      { key: 'kehadiran_sosialisasi', label: 'Sosialisasi', type: 'number' }
    ]);

    await logEntityChange({
      req,
      targetUserId,
      action: 'GRADING_SAVED',
      verb: existingRes.rows.length > 0 ? 'mengubah' : 'menyimpan',
      entityLabel: 'Penilaian & Progres Magang',
      changes: savedChanges
    });

    return res.json({
      success: true,
      message: 'Progress record created successfully',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/grading/participants
 */
router.get('/participants', authenticateToken, async (req, res) => {
  try {
    const { coordinator_id, search } = req.query;

    let sql = `
      SELECT 
        p.id AS progress_id,
        u.user_id,
        u.unique_id,
        u.full_name,
        u.coordinator_id,
        c.full_name AS coordinator_name,
        u.status,
        u.penempatan,
        COALESCE(p.kunjungan_bpu, 0) AS kunjungan_bpu,
        COALESCE(p.hasil_akuisisi_bpu, 0) AS hasil_akuisisi_bpu,
        COALESCE(p.kunjungan_pu, 0) AS kunjungan_pu,
        COALESCE(p.video_viralisasi, 0) AS video_viralisasi,
        COALESCE(p.kehadiran_seminar, 0) AS kehadiran_seminar,
        COALESCE(p.kehadiran_sosialisasi, 0) AS kehadiran_sosialisasi,
        COALESCE(p.total_poin, 0) AS total_poin,
        COALESCE(p.nilai, 0) AS nilai,
        COALESCE(p.grade, 'E') AS grade,
        p.updated_at
      FROM users u
      LEFT JOIN progress p ON u.user_id = p.user_id
      LEFT JOIN users c ON u.coordinator_id = c.user_id
      WHERE u.role_id = 1
    `;

    const params = [];
    if (req.user.role === 'Peserta' || req.user.role_id === 1) {
      params.push(req.user.user_id);
      sql += ` AND u.user_id = $${params.length}`;
    } else if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      params.push(req.user.user_id);
      sql += ` AND u.coordinator_id = $${params.length}`;
    } else if (coordinator_id) {
      params.push(coordinator_id);
      sql += ` AND u.coordinator_id = $${params.length}`;
    }

    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      sql += ` AND (LOWER(u.full_name) LIKE $${params.length} OR LOWER(u.unique_id) LIKE $${params.length})`;
    }

    sql += ` ORDER BY u.full_name ASC`;

    const result = await query(sql, params);
    const userIds = result.rows.map((r) => parseInt(r.user_id, 10)).filter((id) => Number.isInteger(id) && id > 0);

    const [settings, locksMap, bpuAggMap] = await Promise.all([
      getGradingSettings(),
      getBpuLocksMap(),
      (async () => {
        const map = {};
        if (userIds.length === 0) return map;
        const countsRes = await runWithSystemRls(async () => query(
          `SELECT
             user_id,
             COUNT(*)::int AS total_kunjungan_bpu,
             COUNT(*) FILTER (
               WHERE UPPER(status_pendaftaran) IN ('PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP')
             )::int AS verified_akuisisi_bpu
           FROM peserta
           WHERE user_id = ANY($1::int[])
           GROUP BY user_id`,
          [userIds]
        ));
        countsRes.rows.forEach((c) => {
          map[String(c.user_id)] = {
            kunjungan_bpu: parseInt(c.total_kunjungan_bpu, 10) || 0,
            hasil_akuisisi_bpu: parseInt(c.verified_akuisisi_bpu, 10) || 0
          };
        });
        return map;
      })()
    ]);

    const enrichedRows = result.rows.map((row) => {
      const liveBpu = bpuAggMap[String(row.user_id)] || { kunjungan_bpu: 0, hasil_akuisisi_bpu: 0 };
      const mergedForGrade = {
        ...row,
        kunjungan_bpu: liveBpu.kunjungan_bpu,
        hasil_akuisisi_bpu: liveBpu.hasil_akuisisi_bpu
      };
      const { finalScore, grade } = calculateGrade(mergedForGrade, settings);
      const lockEntry = locksMap[String(row.user_id)];
      return {
        ...mergedForGrade,
        total_poin: finalScore,
        nilai: finalScore,
        grade,
        bpu_locked: Boolean(lockEntry?.locked),
        bpu_lock_info: lockEntry?.locked ? lockEntry : null
      };
    });

    return res.json({
      success: true,
      data: { participants: enrichedRows },
      participants: enrichedRows
    });
  } catch (error) {
    console.error('Grading participants error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/grading/participants/:progressId
 */
router.get('/participants/:progressId', authenticateToken, async (req, res) => {
  try {
    const rawId = parseInt(req.params.progressId, 10);
    if (!Number.isInteger(rawId) || rawId <= 0) {
      return res.status(400).json({ success: false, message: 'ID progress tidak valid.' });
    }

    const selectCols = `
      SELECT 
        p.id AS progress_id,
        u.user_id,
        u.unique_id,
        u.full_name,
        u.coordinator_id,
        c.full_name AS coordinator_name,
        u.status,
        u.penempatan,
        COALESCE(p.kunjungan_bpu, 0) AS kunjungan_bpu,
        COALESCE(p.hasil_akuisisi_bpu, 0) AS hasil_akuisisi_bpu,
        COALESCE(p.kunjungan_pu, 0) AS kunjungan_pu,
        COALESCE(p.video_viralisasi, 0) AS video_viralisasi,
        COALESCE(p.kehadiran_seminar, 0) AS kehadiran_seminar,
        COALESCE(p.kehadiran_sosialisasi, 0) AS kehadiran_sosialisasi,
        COALESCE(p.total_poin, 0) AS total_poin,
        COALESCE(p.nilai, 0) AS nilai,
        COALESCE(p.grade, 'E') AS grade,
        p.updated_at
      FROM users u
      LEFT JOIN progress p ON p.user_id = u.user_id
      LEFT JOIN users c ON u.coordinator_id = c.user_id
    `;

    // Resolve unambiguously by user_id FIRST (prevents progress.id colliding with another user's user_id)
    let result = await query(`${selectCols} WHERE u.user_id = $1 AND u.role_id = 1 LIMIT 1`, [rawId]);
    if (result.rows.length === 0) {
      result = await query(`${selectCols} WHERE p.id = $1 LIMIT 1`, [rawId]);
    }

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Participant progress not found' });
    }

    const row = result.rows[0];
    if ((req.user.role === 'Peserta' || req.user.role_id === 1) && row.user_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat melihat nilai Anda sendiri.' });
    }
    if ((req.user.role === 'Koordinator' || req.user.role_id === 2) && row.coordinator_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Peserta ini tidak berada di bawah bimbingan Anda.' });
    }

    const [liveBpu, lockInfo, settings] = await Promise.all([
      getLiveBpuCountsForUser(row.user_id),
      getUserBpuLock(row.user_id),
      getGradingSettings()
    ]);
    const syncedRow = {
      ...row,
      kunjungan_bpu: liveBpu.kunjungan_bpu,
      hasil_akuisisi_bpu: liveBpu.hasil_akuisisi_bpu
    };
    const { finalScore, grade } = calculateGrade(syncedRow, settings);

    return res.json({
      success: true,
      data: {
        ...syncedRow,
        total_poin: finalScore,
        nilai: finalScore,
        grade,
        bpu_locked: Boolean(lockInfo?.locked),
        bpu_lock_info: lockInfo?.locked ? lockInfo : null
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/grading/participants/:progressId/progress
 */
router.put('/participants/:progressId/progress', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const rawId = parseInt(req.params.progressId, 10);
    if (!Number.isInteger(rawId) || rawId <= 0) {
      return res.status(400).json({ success: false, message: 'ID progress tidak valid.' });
    }

    // Resolve unambiguously by user_id FIRST (prevents progress.id colliding with another participant's user_id)
    let target = await query(
      `SELECT p.id AS progress_id, u.user_id, u.coordinator_id
       FROM users u
       LEFT JOIN progress p ON p.user_id = u.user_id
       WHERE u.user_id = $1 AND u.role_id = 1 LIMIT 1`,
      [rawId]
    );
    if (target.rows.length === 0) {
      target = await query(
        `SELECT p.id AS progress_id, u.user_id, u.coordinator_id
         FROM progress p
         JOIN users u ON p.user_id = u.user_id
         WHERE p.id = $1 LIMIT 1`,
        [rawId]
      );
    }
    if (target.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Peserta tidak ditemukan.' });
    }

    const { user_id: targetUserId, coordinator_id: targetCoordId } = target.rows[0];

    // Coordinator isolation: verify student belongs to this coordinator
    if ((req.user.role === 'Koordinator' || req.user.role_id === 2) && targetCoordId !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat menilai anak didik Anda sendiri.' });
    }

    const {
      kunjungan_pu,
      video_viralisasi,
      kehadiran_seminar,
      kehadiran_sosialisasi
    } = req.body;

    const existingRes = await query(`SELECT * FROM progress WHERE user_id = $1 LIMIT 1`, [targetUserId]);
    const existing = existingRes.rows[0] || {};

    // Option 1: Kunjungan BPU & Akuisisi BPU strictly come from DB `peserta`, Nilai & Grade auto-calculated
    const updatedRow = await syncUserProgressFromDb(targetUserId, {
      kunjungan_pu: kunjungan_pu ?? existing.kunjungan_pu ?? 0,
      video_viralisasi: video_viralisasi ?? existing.video_viralisasi ?? 0,
      kehadiran_seminar: kehadiran_seminar ?? existing.kehadiran_seminar ?? 0,
      kehadiran_sosialisasi: kehadiran_sosialisasi ?? existing.kehadiran_sosialisasi ?? 0
    });
    const result = { rows: [updatedRow] };

    const progressChanges = buildFieldChanges(existing, result.rows[0], [
      { key: 'nilai', label: 'Nilai Akhir', type: 'number' },
      { key: 'grade', label: 'Grade' },
      { key: 'kunjungan_bpu', label: 'Kunjungan BPU', type: 'number' },
      { key: 'hasil_akuisisi_bpu', label: 'Akuisisi BPU', type: 'number' },
      { key: 'kunjungan_pu', label: 'Kunjungan PU', type: 'number' },
      { key: 'video_viralisasi', label: 'Video Viralisasi', type: 'number' },
      { key: 'kehadiran_seminar', label: 'Seminar', type: 'number' },
      { key: 'kehadiran_sosialisasi', label: 'Sosialisasi', type: 'number' }
    ]);

    await logEntityChange({
      req,
      targetUserId,
      action: 'GRADING_PROGRESS_UPDATED',
      verb: 'memperbarui',
      entityLabel: 'Progres & Penilaian Magang',
      changes: progressChanges
    });

    // Notify participant when their internship evaluation/progress is updated
    await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
       VALUES ($1, $2, $3, 'system', 'medium', FALSE, CURRENT_TIMESTAMP)`,
      [
        targetUserId,
        'Penilaian Progres Magang Diperbarui',
        `${req.user.full_name || 'Koordinator'} memperbarui progres penilaian Anda. Nilai akhir terkini: ${result.rows[0]?.nilai ?? 0} (Grade ${result.rows[0]?.grade || '-'}).`
      ]
    ).catch(() => {});

    return res.json({
      success: true,
      message: 'Progress updated successfully',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/grading/participants/:progressId/scores
 * Anti-fraud lock: Nilai & Grade are computed automatically from KPI formula and cannot be manually overridden.
 */
router.put('/participants/:progressId/scores', authenticateToken, requireRole('Koordinator', 'Administrator'), async (_req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Anti-Fraud Terkunci: Nilai dan Grade dihitung otomatis oleh sistem dari komponen KPI dan tidak dapat diubah manual.'
  });
});

/**
 * POST /api/grading/participants/bulk-bpu-lock
 * Coordinator freezes or unfreezes BPU acquisition input for all their mentees at once (Admin applies to all participants).
 */
router.post('/participants/bulk-bpu-lock', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const pwdCheck = await verifyActorPassword(req.user.user_id, req.body?.password);
    if (!pwdCheck.ok) {
      return res.status(pwdCheck.status).json({ success: false, message: pwdCheck.message });
    }

    const locked = req.body?.locked !== false;
    let sql = `SELECT user_id, full_name, unique_id FROM users WHERE role_id = 1`;
    const params = [];
    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      params.push(req.user.user_id);
      sql += ` AND coordinator_id = $1`;
    }
    const menteesRes = await query(sql, params);
    const userIds = menteesRes.rows.map((u) => u.user_id);

    if (userIds.length === 0) {
      return res.json({ success: true, message: 'Tidak ada peserta binaan yang perlu diubah.', data: { locked, count: 0 } });
    }

    await setBulkBpuLocks(userIds, locked, {
      user_id: req.user.user_id,
      full_name: req.user.full_name || 'Koordinator'
    });

    await logActivity({
      req,
      userId: req.user.user_id,
      action: locked ? 'BPU_INPUT_BULK_LOCKED' : 'BPU_INPUT_BULK_UNLOCKED',
      description: `${req.user.full_name || 'Koordinator'} ${locked ? 'mengunci (freeze)' : 'membuka kunci'} input Akuisisi BPU untuk ${userIds.length} peserta binaan.`
    });

    await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
       SELECT uid, $2, $3, 'system', 'high', FALSE, CURRENT_TIMESTAMP
       FROM UNNEST($1::int[]) AS uid`,
      [
        userIds,
        locked ? 'Input Akuisisi BPU Dikunci (Freeze)' : 'Input Akuisisi BPU Dibuka Kembali',
        locked
          ? `${req.user.full_name || 'Koordinator'} telah mengunci (freeze) input data Akuisisi BPU untuk finalisasi penilaian.`
          : `${req.user.full_name || 'Koordinator'} telah membuka kembali akses input data Akuisisi BPU Anda.`
      ]
    ).catch(() => {});

    return res.json({
      success: true,
      message: locked
        ? `Input Akuisisi BPU untuk ${userIds.length} peserta berhasil dikunci (freeze).`
        : `Input Akuisisi BPU untuk ${userIds.length} peserta berhasil dibuka kembali.`,
      data: { locked, count: userIds.length, userIds }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/grading/participants/:userId/bpu-lock
 * Coordinator freezes or unfreezes BPU acquisition input for a specific mentee.
 */
router.post('/participants/:userId/bpu-lock', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const pwdCheck = await verifyActorPassword(req.user.user_id, req.body?.password);
    if (!pwdCheck.ok) {
      return res.status(pwdCheck.status).json({ success: false, message: pwdCheck.message });
    }

    const targetUserId = parseInt(req.params.userId, 10);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ success: false, message: 'userId peserta tidak valid.' });
    }

    const userCheck = await query(
      `SELECT user_id, full_name, coordinator_id FROM users WHERE user_id = $1 AND role_id = 1 LIMIT 1`,
      [targetUserId]
    );
    if (userCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Peserta tidak ditemukan.' });
    }
    const student = userCheck.rows[0];
    if ((req.user.role === 'Koordinator' || req.user.role_id === 2) && student.coordinator_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Peserta ini tidak berada di bawah bimbingan Anda.' });
    }

    const locked = req.body?.locked !== false;
    const lockInfo = await setUserBpuLock(targetUserId, locked, {
      user_id: req.user.user_id,
      full_name: req.user.full_name || 'Koordinator'
    });

    await logActivity({
      req,
      userId: req.user.user_id,
      action: locked ? 'BPU_INPUT_LOCKED' : 'BPU_INPUT_UNLOCKED',
      description: `${req.user.full_name || 'Koordinator'} ${locked ? 'mengunci (freeze)' : 'membuka kunci'} input Akuisisi BPU untuk ${student.full_name}.`
    });

    await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
       VALUES ($1, $2, $3, 'system', 'high', FALSE, CURRENT_TIMESTAMP)`,
      [
        targetUserId,
        locked ? 'Input Akuisisi BPU Dikunci (Freeze)' : 'Input Akuisisi BPU Dibuka Kembali',
        locked
          ? `${req.user.full_name || 'Koordinator'} telah mengunci (freeze) input Akuisisi BPU Anda untuk finalisasi penilaian.`
          : `${req.user.full_name || 'Koordinator'} telah membuka kembali akses input Akuisisi BPU Anda.`
      ]
    ).catch(() => {});

    return res.json({
      success: true,
      message: locked
        ? `Input Akuisisi BPU ${student.full_name} berhasil dikunci.`
        : `Input Akuisisi BPU ${student.full_name} berhasil dibuka kembali.`,
      data: { user_id: targetUserId, bpu_locked: Boolean(lockInfo?.locked), bpu_lock_info: lockInfo }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

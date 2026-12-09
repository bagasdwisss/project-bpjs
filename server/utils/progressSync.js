// server/utils/progressSync.js
// Single source of truth for Option 1 KPI synchronization, automatic grading calculation,
// and Coordinator BPU Acquisition Freeze/Lock management (100% app_runtime DML-safe).

import { query, runWithSystemRls } from '../db.js';

const BPU_LOCK_SETTINGS_KEY = 'bpu_acquisition_locks';

/**
 * Normalizes a database status_pendaftaran value into its verified vs prospect states.
 */
export function isVerifiedBpuStatus(status) {
  const s = String(status || '').trim().toUpperCase();
  return s === 'PEMBAYARAN BERHASIL' || s === 'SUDAH DAFTAR' || s === 'LENGKAP';
}

export function isWaitingVerificationBpuStatus(status) {
  const s = String(status || '').trim().toUpperCase();
  return s === 'MENUNGGU VERIFIKASI' || s === 'MENUNGGU_VERIFIKASI_KOORDINATOR';
}

/**
 * Maps semantic status input from UI/API to PostgreSQL CHECK-constraint-safe status_pendaftaran tokens.
 */
export function normalizeIncomingBpuStatus(rawStatus, hasPaymentProof = false, isPeserta = true) {
  const s = String(rawStatus || '').trim().toUpperCase();
  if (isPeserta) {
    return hasPaymentProof ? 'MENUNGGU VERIFIKASI' : 'BARU DAFTAR';
  }
  if (s === 'SUDAH DAFTAR' || s === 'PEMBAYARAN BERHASIL' || s === 'LENGKAP') {
    return 'PEMBAYARAN BERHASIL';
  }
  if (s === 'MENUNGGU VERIFIKASI' || s === 'MENUNGGU_VERIFIKASI_KOORDINATOR') {
    return 'MENUNGGU VERIFIKASI';
  }
  return 'BARU DAFTAR';
}

/**
 * Adds semantic display metadata to any peserta row for frontend clarity.
 */
export function enrichBpuRow(row) {
  if (!row) return row;
  const hasProof = Boolean(row.bukti_pembayaran_link);
  let statusDisplay = 'PERCOBAAN DAFTAR';
  if (isVerifiedBpuStatus(row.status_pendaftaran)) {
    statusDisplay = 'SUDAH DAFTAR';
  } else if (isWaitingVerificationBpuStatus(row.status_pendaftaran) || hasProof) {
    statusDisplay = 'MENUNGGU VERIFIKASI';
  }
  return {
    ...row,
    status_display: statusDisplay,
    needs_payment_proof: !hasProof && !isVerifiedBpuStatus(row.status_pendaftaran)
  };
}

/**
 * Retrieves active grading settings dynamically from database.
 */
export async function getGradingSettings() {
  try {
    const res = await query(`SELECT * FROM grading_settings ORDER BY id ASC LIMIT 1`);
    if (res.rows.length > 0) return res.rows[0];
  } catch (e) {
    console.warn('Could not fetch grading_settings, using defaults:', e.message);
  }
  return {
    target_kunjungan_bpu: 30,
    target_akuisisi_bpu: 20,
    target_kunjungan_pu: 7,
    target_video: 1,
    target_seminar: 2,
    target_sosialisasi: 1,
    weight_akuisisi_bpu: 0.30,
    weight_kunjungan_bpu: 0.20,
    weight_kunjungan_pu: 0.15,
    weight_video: 0.15,
    weight_seminar: 0.10,
    weight_sosialisasi: 0.10,
    grade_a_cutoff: 85,
    grade_b_cutoff: 75,
    grade_c_cutoff: 65,
    grade_d_cutoff: 50
  };
}

/**
 * Authoritative automatic grading & grade cutoff calculation (anti-cheating: never accepts manual override).
 */
export function calculateGrade(p = {}, s = {}) {
  const t_kbpu = parseInt(s.target_kunjungan_bpu, 10) || 30;
  const t_abpu = parseInt(s.target_akuisisi_bpu, 10) || 20;
  const t_kpu = parseInt(s.target_kunjungan_pu, 10) || 7;
  const t_vid = parseInt(s.target_video, 10) || 1;
  const t_sem = parseInt(s.target_seminar, 10) || 2;
  const t_sos = parseInt(s.target_sosialisasi, 10) || 1;

  const k_bpu = Math.min(100, ((Number(p.kunjungan_bpu) || 0) / t_kbpu) * 100);
  const a_bpu = Math.min(100, ((Number(p.hasil_akuisisi_bpu) || 0) / t_abpu) * 100);
  const k_pu = Math.min(100, ((Number(p.kunjungan_pu) || 0) / t_kpu) * 100);
  const video = Math.min(100, ((Number(p.video_viralisasi) || 0) / t_vid) * 100);
  const seminar = Math.min(100, ((Number(p.kehadiran_seminar) || 0) / t_sem) * 100);
  const sosialisasi = Math.min(100, ((Number(p.kehadiran_sosialisasi) || 0) / t_sos) * 100);

  const w_abpu = parseFloat(s.weight_akuisisi_bpu) || 0.30;
  const w_kbpu = parseFloat(s.weight_kunjungan_bpu) || 0.20;
  const w_kpu = parseFloat(s.weight_kunjungan_pu) || 0.15;
  const w_vid = parseFloat(s.weight_video) || 0.15;
  const w_sem = parseFloat(s.weight_seminar) || 0.10;
  const w_sos = parseFloat(s.weight_sosialisasi) || 0.10;

  const finalScore = Math.round(
    a_bpu * w_abpu +
    k_bpu * w_kbpu +
    k_pu * w_kpu +
    video * w_vid +
    seminar * w_sem +
    sosialisasi * w_sos
  );

  const c_a = parseInt(s.grade_a_cutoff, 10) || 85;
  const c_b = parseInt(s.grade_b_cutoff, 10) || 75;
  const c_c = parseInt(s.grade_c_cutoff, 10) || 65;
  const c_d = parseInt(s.grade_d_cutoff, 10) || 50;

  let grade = 'E';
  if (finalScore >= c_a) grade = 'A';
  else if (finalScore >= c_b) grade = 'B';
  else if (finalScore >= c_c) grade = 'C';
  else if (finalScore >= c_d) grade = 'D';

  return { finalScore, grade };
}

/**
 * Reads live BPU counts directly from `peserta` table for a given intern user_id:
 * - kunjungan_bpu: total BPU prospects logged (Percobaan Daftar + Menunggu Verifikasi + Pembayaran Berhasil)
 * - hasil_akuisisi_bpu: strictly records verified as PEMBAYARAN BERHASIL / SUDAH DAFTAR
 */
export async function getLiveBpuCountsForUser(userId) {
  return runWithSystemRls(async () => {
    const res = await query(
      `SELECT
         COUNT(*)::int AS total_kunjungan_bpu,
         COUNT(*) FILTER (
           WHERE UPPER(status_pendaftaran) IN ('PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP')
         )::int AS verified_akuisisi_bpu
       FROM peserta
       WHERE user_id = $1`,
      [userId]
    );
    const row = res.rows[0] || {};
    return {
      kunjungan_bpu: parseInt(row.total_kunjungan_bpu, 10) || 0,
      hasil_akuisisi_bpu: parseInt(row.verified_akuisisi_bpu, 10) || 0
    };
  });
}

/**
 * Option 1 Authoritative Sync:
 * Synchronizes `kunjungan_bpu` and `hasil_akuisisi_bpu` from live `peserta` records,
 * merges with coordinator-verified PU/Video/Seminar/Socialization components (or optional overrides),
 * and recalculates `total_poin`, `nilai`, and `grade` automatically.
 */
export async function syncUserProgressFromDb(userId, coordinatorComponents = null) {
  const uid = parseInt(userId, 10);
  if (!Number.isInteger(uid) || uid <= 0) return null;

  const [bpuCounts, existingRes, settings] = await Promise.all([
    getLiveBpuCountsForUser(uid),
    query(`SELECT * FROM progress WHERE user_id = $1 LIMIT 1`, [uid]),
    getGradingSettings()
  ]);

  const existing = existingRes.rows[0] || {};
  const merged = {
    kunjungan_bpu: bpuCounts.kunjungan_bpu,
    hasil_akuisisi_bpu: bpuCounts.hasil_akuisisi_bpu,
    kunjungan_pu: coordinatorComponents?.kunjungan_pu !== undefined
      ? Math.max(0, parseInt(coordinatorComponents.kunjungan_pu, 10) || 0)
      : (parseInt(existing.kunjungan_pu, 10) || 0),
    video_viralisasi: coordinatorComponents?.video_viralisasi !== undefined
      ? Math.max(0, parseInt(coordinatorComponents.video_viralisasi, 10) || 0)
      : (parseInt(existing.video_viralisasi, 10) || 0),
    kehadiran_seminar: coordinatorComponents?.kehadiran_seminar !== undefined
      ? Math.max(0, parseInt(coordinatorComponents.kehadiran_seminar, 10) || 0)
      : (parseInt(existing.kehadiran_seminar, 10) || 0),
    kehadiran_sosialisasi: coordinatorComponents?.kehadiran_sosialisasi !== undefined
      ? Math.max(0, parseInt(coordinatorComponents.kehadiran_sosialisasi, 10) || 0)
      : (parseInt(existing.kehadiran_sosialisasi, 10) || 0)
  };

  const { finalScore, grade } = calculateGrade(merged, settings);

  const upsertRes = await query(
    `INSERT INTO progress (
       user_id, kunjungan_bpu, hasil_akuisisi_bpu, kunjungan_pu,
       video_viralisasi, kehadiran_seminar, kehadiran_sosialisasi,
       total_poin, nilai, grade, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (user_id) DO UPDATE SET
       kunjungan_bpu = EXCLUDED.kunjungan_bpu,
       hasil_akuisisi_bpu = EXCLUDED.hasil_akuisisi_bpu,
       kunjungan_pu = EXCLUDED.kunjungan_pu,
       video_viralisasi = EXCLUDED.video_viralisasi,
       kehadiran_seminar = EXCLUDED.kehadiran_seminar,
       kehadiran_sosialisasi = EXCLUDED.kehadiran_sosialisasi,
       total_poin = EXCLUDED.total_poin,
       nilai = EXCLUDED.nilai,
       grade = EXCLUDED.grade,
       updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [
      uid,
      merged.kunjungan_bpu,
      merged.hasil_akuisisi_bpu,
      merged.kunjungan_pu,
      merged.video_viralisasi,
      merged.kehadiran_seminar,
      merged.kehadiran_sosialisasi,
      finalScore,
      finalScore,
      grade
    ]
  );

  return upsertRes.rows[0];
}

// =========================================================================
// COORDINATOR BPU ACQUISITION FREEZE / LOCK MANAGEMENT (system_settings)
// =========================================================================

export async function getBpuLocksMap() {
  try {
    const res = await query(
      `SELECT setting_value FROM system_settings WHERE setting_key = $1 LIMIT 1`,
      [BPU_LOCK_SETTINGS_KEY]
    );
    const raw = res.rows[0]?.setting_value;
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function getUserBpuLock(userId) {
  const locks = await getBpuLocksMap();
  const entry = locks[String(userId)];
  if (!entry || !entry.locked) {
    return { locked: false, locked_at: null, locked_by: null, locked_by_name: null };
  }
  return entry;
}

export async function setBulkBpuLocks(userIds, locked, actor = {}) {
  const locks = await getBpuLocksMap();
  const nowIso = new Date().toISOString();

  userIds.forEach((uid) => {
    const key = String(uid);
    if (locked) {
      locks[key] = {
        locked: true,
        locked_at: nowIso,
        locked_by: actor.user_id || null,
        locked_by_name: actor.full_name || 'Koordinator'
      };
    } else {
      delete locks[key];
    }
  });

  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description, updated_at, updated_by)
     VALUES ($1, $2, 'Status kunci (freeze) input Akuisisi BPU per peserta oleh Koordinator', CURRENT_TIMESTAMP, $3)
     ON CONFLICT (setting_key) DO UPDATE SET
       setting_value = EXCLUDED.setting_value,
       updated_at = CURRENT_TIMESTAMP,
       updated_by = EXCLUDED.updated_by`,
    [BPU_LOCK_SETTINGS_KEY, JSON.stringify(locks), actor.user_id || null]
  );

  return locks;
}

export async function setUserBpuLock(userId, locked, actor = {}) {
  const locks = await setBulkBpuLocks([userId], locked, actor);
  return locks[String(userId)] || { locked: false, locked_at: null, locked_by: null, locked_by_name: null };
}

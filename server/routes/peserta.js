// api/routes/peserta.js
import { Router } from 'express';
import { query } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { checkSubmissionVelocityDb, checkDuplicateNikRecent } from '../utils/velocityDetector.js';
import { applyPdpMasking } from '../utils/pdpMasking.js';
import { logActivity } from '../utils/logger.js';
import { computeBlindIndex } from '../utils/blindIndex.js';
import { buildFieldChanges, logEntityChange } from '../utils/auditFormatter.js';
import {
  isVerifiedBpuStatus,
  isWaitingVerificationBpuStatus,
  normalizeIncomingBpuStatus,
  enrichBpuRow,
  syncUserProgressFromDb,
  getUserBpuLock
} from '../utils/progressSync.js';

const router = Router();

const ALLOWED_PROOF_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);
const MAX_PROOF_BYTES = 4.5 * 1024 * 1024; // 4.5 MB decoded binary max

/**
 * Validates and persists a BPU proof Data URI permanently inside `documents`
 * (`bukti_pembayaran_bpu` or `bukti_sosialisasi_bpu`) and returns its authenticated API path.
 * External https:// or existing /api/ links pass through unchanged.
 */
async function persistBpuProofValue(rawValue, { ownerId, fileName, fieldType, pesertaLabel }) {
  if (!rawValue || typeof rawValue !== 'string') return { url: null };
  const trimmed = rawValue.trim();
  if (!trimmed) return { url: null };

  if (trimmed.startsWith('/api/') || /^https?:\/\//i.test(trimmed)) {
    return { url: trimmed };
  }

  if (!trimmed.startsWith('data:')) {
    return {
      error: 'Format data bukti tidak valid. Unggah file JPG, PNG, WEBP, atau PDF yang valid.',
      status: 400
    };
  }

  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) {
    return { error: 'Struktur berkas Base64 tidak valid.', status: 400 };
  }

  const headerMeta = trimmed.slice(5, commaIdx);
  const mime = (headerMeta.split(';')[0] || '').toLowerCase().trim();
  if (!ALLOWED_PROOF_MIMES.has(mime)) {
    return {
      error: `Format file "${mime || 'tidak dikenal'}" tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.`,
      status: 400
    };
  }

  const base64Body = trimmed.slice(commaIdx + 1);
  const byteSize = Buffer.byteLength(base64Body, 'base64');
  if (byteSize <= 0) {
    return { error: 'File yang diunggah kosong atau rusak.', status: 400 };
  }
  if (byteSize > MAX_PROOF_BYTES) {
    return {
      error: `Ukuran berkas melebihi batas maksimal 4 MB (${(byteSize / (1024 * 1024)).toFixed(2)} MB).`,
      status: 413
    };
  }

  const ext = mime === 'application/pdf' ? 'pdf' : mime.split('/')[1].replace('pjpeg', 'jpg').replace('jpeg', 'jpg');
  const safeName = String(fileName || `bukti-${fieldType}-${Date.now()}.${ext}`)
    .replace(/[^\w.\-\s()]/g, '_')
    .slice(0, 220);
  const category = fieldType === 'payment' ? 'bukti_pembayaran_bpu' : 'bukti_sosialisasi_bpu';
  const sizeKb = Math.max(1, Math.round(byteSize / 1024));
  const desc = `${fieldType === 'payment' ? 'Bukti Pembayaran' : 'Bukti Sosialisasi'} BPU — ${pesertaLabel || 'Calon Peserta'}`;

  const ins = await query(
    `INSERT INTO documents (
       user_id, file_name, file_path, file_type, file_size_kb,
       category, description, status, download_count, file_data, uploaded_at
     ) VALUES ($1, $2, '/api/participant/proof-file', $3, $4, $5, $6, 'Terverifikasi', 0, $7, CURRENT_TIMESTAMP)
     RETURNING document_id, file_name, file_type, file_size_kb`,
    [ownerId, safeName, ext.toUpperCase(), sizeKb, category, desc, trimmed]
  );

  const doc = ins.rows[0];
  const fileUrl = `/api/participant/proof-file/${doc.document_id}`;
  await query(`UPDATE documents SET file_path = $1 WHERE document_id = $2`, [fileUrl, doc.document_id]).catch(() => {});

  return {
    url: fileUrl,
    document: doc
  };
}

/**
 * Helper to enforce Coordinator BPU Acquisition Freeze (423 Locked) for Participants.
 */
async function ensureBpuUnlockedForParticipant(req, res, targetUserId) {
  const isPeserta = req.user.role === 'Peserta' || req.user.role_id === 1;
  if (!isPeserta) return true;
  const lockInfo = await getUserBpuLock(targetUserId);
  if (lockInfo.locked) {
    res.status(423).json({
      success: false,
      locked: true,
      message: `Akses Akuisisi BPU telah dikunci (Freeze) oleh ${lockInfo.locked_by_name || 'Koordinator Pembimbing'} karena proses penilaian sedang/sudah berjalan.`
    });
    return false;
  }
  return true;
}

/**
 * GET /api/participant/progress
 */
router.get('/progress', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.user_id;

    // Ensure progress reflects live Option 1 database counts (Kunjungan BPU + verified Akuisisi BPU)
    await syncUserProgressFromDb(userId).catch(() => {});

    const result = await query(
      `SELECT p.*, u.full_name, u.unique_id, COALESCE(u.email, u.unique_id || '@bpjsketenagakerjaan.go.id') as email,
              c.full_name as coordinator_name
       FROM progress p
       JOIN users u ON p.user_id = u.user_id
       LEFT JOIN users c ON u.coordinator_id = c.user_id
       WHERE p.user_id = $1
       LIMIT 1`,
      [userId]
    );

    // Retrieve active grading settings dynamically
    const gSetRes = await query(`SELECT * FROM grading_settings ORDER BY id ASC LIMIT 1`);
    const gSettings = gSetRes.rows[0] || { target_akuisisi_bpu: 20, target_kunjungan_bpu: 30 };

    const gradingMeta = {
      target_akuisisi_bpu: parseInt(gSettings.target_akuisisi_bpu, 10) || 20,
      target_kunjungan_bpu: parseInt(gSettings.target_kunjungan_bpu, 10) || 30,
      target_kunjungan_pu: parseInt(gSettings.target_kunjungan_pu, 10) || 7,
      target_video: parseInt(gSettings.target_video, 10) || 1,
      target_seminar: parseInt(gSettings.target_seminar, 10) || 2,
      target_sosialisasi: parseInt(gSettings.target_sosialisasi, 10) || 1,
      grade_a_cutoff: parseInt(gSettings.grade_a_cutoff, 10) || 85,
      grade_b_cutoff: parseInt(gSettings.grade_b_cutoff, 10) || 75,
      grade_c_cutoff: parseInt(gSettings.grade_c_cutoff, 10) || 65,
      grade_d_cutoff: parseInt(gSettings.grade_d_cutoff, 10) || 50
    };

    if (result.rows.length === 0) {
      // Auto-initialize progress row if not yet created
      let progRow;
      const existing = await query(`SELECT * FROM progress WHERE user_id = $1`, [userId]);
      if (existing.rows.length > 0) {
        progRow = existing.rows[0];
      } else {
        const insertRes = await query(
          `INSERT INTO progress (user_id, created_at, updated_at)
           VALUES ($1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           ON CONFLICT (user_id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
           RETURNING *`,
          [userId]
        );
        progRow = insertRes.rows[0];
      }

      const userRes = await query(
        `SELECT u.full_name, u.unique_id, COALESCE(u.email, u.unique_id || '@bpjsketenagakerjaan.go.id') as email,
                c.full_name as coordinator_name
         FROM users u
         LEFT JOIN users c ON u.coordinator_id = c.user_id
         WHERE u.user_id = $1`,
        [userId]
      );

      return res.json({
        success: true,
        data: {
          ...(progRow || {}),
          ...(userRes.rows[0] || {}),
          ...gradingMeta
        }
      });
    }

    return res.json({ 
      success: true, 
      data: {
        ...result.rows[0],
        ...gradingMeta
      } 
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/participant/acquisition-result
 */
router.get('/acquisition-result', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.user_id;

    const [result, bpuLock] = await Promise.all([
      query(
        `SELECT * FROM peserta WHERE user_id = $1 ORDER BY tanggal_pendaftaran DESC, peserta_id DESC`,
        [userId]
      ),
      getUserBpuLock(userId)
    ]);

    const enriched = result.rows.map(enrichBpuRow);
    const totalRecords = enriched.length;
    const paidRecords = enriched.filter(r => isVerifiedBpuStatus(r.status_pendaftaran)).length;
    const waitingRecords = enriched.filter(r => isWaitingVerificationBpuStatus(r.status_pendaftaran) || (!isVerifiedBpuStatus(r.status_pendaftaran) && r.bukti_pembayaran_link)).length;
    const prospectRecords = enriched.filter(r => !isVerifiedBpuStatus(r.status_pendaftaran) && !isWaitingVerificationBpuStatus(r.status_pendaftaran) && !r.bukti_pembayaran_link).length;
    const totalRevenue = enriched
      .filter(r => isVerifiedBpuStatus(r.status_pendaftaran))
      .reduce((acc, r) => acc + (parseFloat(r.biaya) || 0), 0);

    // Apply PDP Masking
    const maskedData = applyPdpMasking(enriched, req.user.role);

    return res.json({
      success: true,
      data: maskedData,
      bpuLock,
      statistics: {
        total: totalRecords,
        paid: paidRecords,
        waitingVerification: waitingRecords,
        prospect: prospectRecords,
        pending: waitingRecords + prospectRecords,
        revenue: totalRevenue
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/coordinator/acquisitions or /acquisitions
 * Fetches BPU acquisition records of intern participants assigned to this coordinator.
 */
const getCoordinatorAcquisitionsHandler = async (req, res) => {
  try {
    const isCoordinator = req.user.role_id === 2 || req.user.role === 'Koordinator';
    const isAdmin = req.user.role_id === 3 || req.user.role === 'Administrator';

    let result;
    if (isCoordinator) {
      result = await query(
        `SELECT p.*, u.full_name as intern_name, u.unique_id as intern_nim, u.penempatan
         FROM peserta p
         JOIN users u ON p.user_id = u.user_id
         WHERE u.coordinator_id = $1
         ORDER BY p.tanggal_pendaftaran DESC, p.peserta_id DESC`,
        [req.user.user_id]
      );
    } else if (isAdmin) {
      result = await query(
        `SELECT p.*, u.full_name as intern_name, u.unique_id as intern_nim, u.penempatan,
                c.full_name as coordinator_name
         FROM peserta p
         JOIN users u ON p.user_id = u.user_id
         LEFT JOIN users c ON u.coordinator_id = c.user_id
         ORDER BY p.tanggal_pendaftaran DESC, p.peserta_id DESC`
      );
    } else {
      // Participant fallback
      result = await query(
        `SELECT p.*, u.full_name as intern_name, u.unique_id as intern_nim, u.penempatan
         FROM peserta p
         JOIN users u ON p.user_id = u.user_id
         WHERE p.user_id = $1
         ORDER BY p.tanggal_pendaftaran DESC, p.peserta_id DESC`,
        [req.user.user_id]
      );
    }

    const rows = result.rows.map(enrichBpuRow);
    const totalRecords = rows.length;
    const paidRecords = rows.filter(r => isVerifiedBpuStatus(r.status_pendaftaran)).length;
    const waitingRecords = rows.filter(r => isWaitingVerificationBpuStatus(r.status_pendaftaran) || (!isVerifiedBpuStatus(r.status_pendaftaran) && r.bukti_pembayaran_link)).length;
    const prospectRecords = rows.filter(r => !isVerifiedBpuStatus(r.status_pendaftaran) && !isWaitingVerificationBpuStatus(r.status_pendaftaran) && !r.bukti_pembayaran_link).length;
    const pendingRecords = waitingRecords + prospectRecords;
    const totalRevenue = rows
      .filter(r => isVerifiedBpuStatus(r.status_pendaftaran))
      .reduce((acc, r) => acc + (parseFloat(r.biaya) || 0), 0);
    const maskedRows = applyPdpMasking(rows, req.user.role);

    return res.json({
      success: true,
      data: maskedRows,
      statistics: {
        total: totalRecords,
        paid: paidRecords,
        waitingVerification: waitingRecords,
        prospect: prospectRecords,
        pending: pendingRecords,
        revenue: totalRevenue
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

router.get('/coordinator/acquisitions', authenticateToken, getCoordinatorAcquisitionsHandler);
router.get('/acquisitions', authenticateToken, getCoordinatorAcquisitionsHandler);

/**
 * PUT /api/coordinator/acquisitions/:id/verify or /acquisitions/:id/verify
 */
const verifyAcquisitionHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const { status_pendaftaran, action, reason } = req.body;
    const isReject = action === 'reject' || String(status_pendaftaran || '').toUpperCase() === 'DITOLAK' || String(status_pendaftaran || '').toUpperCase() === 'BARU DAFTAR' || String(status_pendaftaran || '').toUpperCase() === 'PERCOBAAN DAFTAR';
    const newStatus = isReject ? 'BARU DAFTAR' : 'PEMBAYARAN BERHASIL';

    const existingRes = await query(
      `SELECT p.*, u.coordinator_id, u.full_name, u.unique_id
       FROM peserta p
       JOIN users u ON p.user_id = u.user_id
       WHERE p.peserta_id = $1`,
      [id]
    );
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data akuisisi BPU tidak ditemukan.' });
    }
    const existingRow = existingRes.rows[0];

    // Coordinator isolation: verify acquisition belongs to an assigned student
    if ((req.user.role === 'Koordinator' || req.user.role_id === 2) && existingRow.coordinator_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat memverifikasi akuisisi anak didik Anda sendiri.' });
    }

    const result = await query(
      `UPDATE peserta
       SET status_pendaftaran = $1,
           bukti_pembayaran_link = CASE WHEN $2 THEN NULL ELSE bukti_pembayaran_link END,
           updated_at = CURRENT_TIMESTAMP
       WHERE peserta_id = $3
       RETURNING *`,
      [newStatus, isReject, id]
    );

    // Sync Option 1 progress (verified Akuisisi BPU + Kunjungan BPU + auto Nilai/Grade)
    await syncUserProgressFromDb(existingRow.user_id).catch(() => {});

    // Notify participant when approved or requested to re-upload proof
    await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
       VALUES ($1, $2, $3, $4, 'high', FALSE, CURRENT_TIMESTAMP)`,
      [
        existingRow.user_id,
        isReject ? `Bukti BPU Perlu Diunggah Ulang: ${existingRow.nama_peserta}` : `Akuisisi BPU Disetujui: ${existingRow.nama_peserta}`,
        isReject
          ? `Bukti pembayaran calon peserta BPU "${existingRow.nama_peserta}" belum dapat disetujui (${reason || 'mohon unggah bukti yang jelas'}). Status dikembalikan ke Percobaan Daftar (Kunjungan BPU).`
          : `Selamat! Akuisisi calon peserta BPU "${existingRow.nama_peserta}" telah diverifikasi Koordinator (Sudah Daftar / Pembayaran Berhasil) dan masuk ke capaian Akuisisi BPU.`,
        isReject ? 'warning' : 'success'
      ]
    ).catch(() => {});

    const changes = buildFieldChanges(existingRow, result.rows[0], [
      { key: 'status_pendaftaran', label: 'Status Pendaftaran' }
    ]);

    await logEntityChange({
      req,
      targetUser: {
        user_id: existingRow.user_id,
        full_name: existingRow.full_name,
        unique_id: existingRow.unique_id
      },
      action: isReject ? 'ACQUISITION_REJECTED' : 'ACQUISITION_VERIFIED',
      verb: isReject ? 'mengembalikan ke Percobaan Daftar' : 'memverifikasi lunas (Sudah Daftar)',
      entityLabel: 'Status Akuisisi BPU',
      recordContext: `Calon Peserta BPU: ${existingRow.nama_peserta} (ID #${id})`,
      changes
    });

    return res.json({
      success: true,
      message: isReject
        ? `Status dikembalikan ke Percobaan Daftar (Kunjungan BPU) untuk upload ulang bukti.`
        : `Akuisisi BPU "${existingRow.nama_peserta}" berhasil diverifikasi (Sudah Daftar / Pembayaran Berhasil).`,
      data: enrichBpuRow(result.rows[0])
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

router.put('/coordinator/acquisitions/:id/verify', authenticateToken, requireRole('Koordinator', 'Administrator'), verifyAcquisitionHandler);
router.put('/acquisitions/:id/verify', authenticateToken, requireRole('Koordinator', 'Administrator'), verifyAcquisitionHandler);

/**
 * POST /api/participant/peserta
 */
router.post('/peserta', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.user_id;
    if (!(await ensureBpuUnlockedForParticipant(req, res, userId))) return;

    const {
      nama_peserta,
      nik,
      tanggal_pendaftaran,
      no_telepon,
      pekerjaan,
      email,
      status_pendaftaran,
      periode_pelatihan,
      biaya,
      program_terdaftar,
      bukti_pembayaran_link,
      bukti_sosialisasi_link
    } = req.body;

    const clientIp = (req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || '127.0.0.1').trim();

    // UU PDP Compliance: Compute HMAC Blind Index for confidential exact matching
    const nikBlindIndex = nik ? computeBlindIndex(nik) : null;

    // 1. Anti-Fraud & Spike Input Velocity Detector (persistent DB-backed)
    const velocity = await checkSubmissionVelocityDb(userId, 5, 15);
    let fraudFlag = 'NORMAL';
    if (velocity.isSpike) {
      fraudFlag = 'FLAGGED_VELOCITY_SPIKE';
      console.warn(`🚨 [Velocity Spike Detected] User #${userId} submitted > 5 records in 15 minutes!`);
      await logActivity({
        userId,
        action: 'ANOMALY_VELOCITY_SPIKE',
        details: velocity.reason,
        req,
        isAnomaly: true,
        anomalyReason: 'Lonjakan input data BPU tidak wajar dalam rentang waktu singkat'
      });
    }

    const isPeserta = req.user.role === 'Peserta' || req.user.role_id === 1;
    const rawPayProof = bukti_pembayaran_link || req.body?.bukti_pembayaran_data || null;
    const rawSocProof = bukti_sosialisasi_link || req.body?.bukti_sosialisasi_data || null;

    const payPersist = await persistBpuProofValue(rawPayProof, {
      ownerId: userId,
      fileName: req.body?.bukti_pembayaran_name,
      fieldType: 'payment',
      pesertaLabel: nama_peserta
    });
    if (payPersist.error) {
      return res.status(payPersist.status || 400).json({ success: false, message: payPersist.error });
    }

    const socPersist = await persistBpuProofValue(rawSocProof, {
      ownerId: userId,
      fileName: req.body?.bukti_sosialisasi_name,
      fieldType: 'socialization',
      pesertaLabel: nama_peserta
    });
    if (socPersist.error) {
      return res.status(socPersist.status || 400).json({ success: false, message: socPersist.error });
    }

    const hasPaymentProof = Boolean(payPersist.url);
    const initialStatus = normalizeIncomingBpuStatus(status_pendaftaran, hasPaymentProof, isPeserta);

    const result = await query(
      `INSERT INTO peserta (
         user_id, nama_peserta, nik, nik_blind_index, tanggal_pendaftaran, no_telepon, pekerjaan, email,
         status_pendaftaran, periode_pelatihan, biaya, program_terdaftar, bukti_pembayaran_link,
         bukti_sosialisasi_link, fraud_flag, submission_velocity_ip, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, COALESCE($5, CURRENT_DATE), $6, $7, $8, $9, $10, COALESCE($11, 0), $12, $13, $14, $15, $16, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       RETURNING *`,
      [
        userId,
        nama_peserta || null,
        nik || null,
        nikBlindIndex,
        tanggal_pendaftaran || null,
        no_telepon || null,
        pekerjaan || null,
        email || null,
        initialStatus,
        periode_pelatihan || '1bulan',
        biaya ? parseFloat(biaya) : 0,
        program_terdaftar || null,
        payPersist.url || null,
        socPersist.url || null,
        fraudFlag,
        clientIp
      ]
    );

    // Option 1: sync live counts from `peserta` (without proof = Kunjungan BPU only; verified = Akuisisi BPU + Kunjungan BPU)
    await syncUserProgressFromDb(userId);

    return res.status(201).json({
      success: true,
      message: velocity.isSpike
        ? 'Data prospek tersimpan & dihitung sebagai Kunjungan BPU. Catatan: Lonjakan input terdeteksi.'
        : hasPaymentProof
          ? 'Data berhasil dikirim ke pemeriksaan Koordinator (Menunggu Verifikasi).'
          : 'Data Percobaan Daftar tersimpan sebagai Kunjungan BPU. Unggah bukti pembayaran untuk mengajukan Akuisisi BPU.',
      data: enrichBpuRow(result.rows[0]),
      velocity_alert: velocity.isSpike ? velocity.reason : null
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/participant/peserta/:id
 */
router.get('/peserta/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query(`SELECT * FROM peserta WHERE peserta_id = $1`, [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data peserta tidak ditemukan.' });
    }

    const row = result.rows[0];

    // IDOR Protection: Peserta can only view their own acquisition record
    if ((req.user.role === 'Peserta' || req.user.role_id === 1) && row.user_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat melihat data akuisisi Anda sendiri.' });
    }

    // Coordinator isolation
    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      const uCheck = await query(`SELECT coordinator_id FROM users WHERE user_id = $1`, [row.user_id]);
      if (uCheck.rows.length === 0 || uCheck.rows[0].coordinator_id !== req.user.user_id) {
        return res.status(403).json({ success: false, message: 'Akses dilarang. Peserta ini tidak berada di bawah bimbingan Anda.' });
      }
    }

    return res.json({ success: true, data: applyPdpMasking(row, req.user.role) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/participant/peserta/:id
 */
router.put('/peserta/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Verify existing record ownership & snapshot before update
    const check = await query(`SELECT * FROM peserta WHERE peserta_id = $1`, [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data peserta tidak ditemukan.' });
    }

    const prevPeserta = check.rows[0];
    const ownerId = prevPeserta.user_id;
    if ((req.user.role === 'Peserta' || req.user.role_id === 1) && ownerId !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat mengubah data akuisisi Anda sendiri.' });
    }
    if (!(await ensureBpuUnlockedForParticipant(req, res, ownerId))) return;

    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      const uCheck = await query(`SELECT coordinator_id FROM users WHERE user_id = $1`, [ownerId]);
      if (uCheck.rows.length === 0 || uCheck.rows[0].coordinator_id !== req.user.user_id) {
        return res.status(403).json({ success: false, message: 'Akses dilarang. Peserta ini tidak berada di bawah bimbingan Anda.' });
      }
    }

    const {
      nama_peserta,
      nik,
      tanggal_pendaftaran,
      no_telepon,
      pekerjaan,
      email,
      status_pendaftaran,
      periode_pelatihan,
      biaya,
      program_terdaftar,
      bukti_pembayaran_link,
      bukti_sosialisasi_link
    } = req.body;

    const cleanNik = nik && !String(nik).includes('*') ? nik : null;
    const cleanPhone = no_telepon && !String(no_telepon).includes('*') ? no_telepon : null;
    const cleanEmail = email && !String(email).includes('*') ? email : null;
    const nikBlindIndex = cleanNik ? computeBlindIndex(cleanNik) : undefined;
    const isPeserta = req.user.role === 'Peserta' || req.user.role_id === 1;

    const rawPayUpdate = bukti_pembayaran_link || req.body?.bukti_pembayaran_data || null;
    const rawSocUpdate = bukti_sosialisasi_link || req.body?.bukti_sosialisasi_data || null;

    const payPersist = await persistBpuProofValue(rawPayUpdate, {
      ownerId,
      fileName: req.body?.bukti_pembayaran_name,
      fieldType: 'payment',
      pesertaLabel: nama_peserta || prevPeserta.nama_peserta
    });
    if (payPersist.error) {
      return res.status(payPersist.status || 400).json({ success: false, message: payPersist.error });
    }

    const socPersist = await persistBpuProofValue(rawSocUpdate, {
      ownerId,
      fileName: req.body?.bukti_sosialisasi_name,
      fieldType: 'socialization',
      pesertaLabel: nama_peserta || prevPeserta.nama_peserta
    });
    if (socPersist.error) {
      return res.status(socPersist.status || 400).json({ success: false, message: socPersist.error });
    }

    const nextPayUrl = payPersist.url || null;
    const nextSocUrl = socPersist.url || null;
    const effectiveProof = nextPayUrl ?? prevPeserta.bukti_pembayaran_link;
    let safeStatus = status_pendaftaran;
    if (isPeserta) {
      if (isVerifiedBpuStatus(prevPeserta.status_pendaftaran)) {
        safeStatus = prevPeserta.status_pendaftaran; // Cannot downgrade or mutate approved payment status
      } else if (nextPayUrl) {
        safeStatus = 'MENUNGGU VERIFIKASI';
      } else if (safeStatus) {
        safeStatus = normalizeIncomingBpuStatus(safeStatus, Boolean(effectiveProof), true);
      }
    } else if (safeStatus) {
      safeStatus = normalizeIncomingBpuStatus(safeStatus, Boolean(effectiveProof), false);
    }

    const result = await query(
      `UPDATE peserta
       SET nama_peserta = COALESCE($1, nama_peserta),
           nik = COALESCE($2, nik),
           nik_blind_index = COALESCE($3, nik_blind_index),
           tanggal_pendaftaran = COALESCE($4, tanggal_pendaftaran),
           no_telepon = COALESCE($5, no_telepon),
           pekerjaan = COALESCE($6, pekerjaan),
           email = COALESCE($7, email),
           status_pendaftaran = COALESCE($8, status_pendaftaran),
           periode_pelatihan = COALESCE($9, periode_pelatihan),
           biaya = COALESCE($10, biaya),
           program_terdaftar = COALESCE($11, program_terdaftar),
           bukti_pembayaran_link = COALESCE($12, bukti_pembayaran_link),
           bukti_sosialisasi_link = COALESCE($13, bukti_sosialisasi_link),
           updated_at = CURRENT_TIMESTAMP
       WHERE peserta_id = $14
       RETURNING *`,
      [
        nama_peserta, cleanNik, nikBlindIndex, tanggal_pendaftaran, cleanPhone, pekerjaan, cleanEmail,
        safeStatus, periode_pelatihan, biaya, program_terdaftar,
        nextPayUrl, nextSocUrl, id
      ]
    );

    await syncUserProgressFromDb(ownerId).catch(() => {});

    const changes = buildFieldChanges(prevPeserta, result.rows[0], [
      { key: 'nama_peserta', label: 'Nama Calon BPU' },
      { key: 'status_pendaftaran', label: 'Status Pendaftaran' },
      { key: 'biaya', label: 'Biaya Iuran', type: 'number' },
      { key: 'program_terdaftar', label: 'Program' },
      { key: 'periode_pelatihan', label: 'Periode' },
      { key: 'pekerjaan', label: 'Pekerjaan' }
    ]);

    if (changes.length > 0 || !isPeserta) {
      await logEntityChange({
        req,
        targetUserId: ownerId,
        action: 'ACQUISITION_UPDATED',
        verb: 'mengubah',
        entityLabel: 'Data Akuisisi BPU',
        recordContext: `Calon Peserta BPU: ${result.rows[0].nama_peserta} (ID #${id})`,
        changes
      });
    }

    return res.json({
      success: true,
      message: 'Data peserta berhasil diperbarui.',
      data: applyPdpMasking(enrichBpuRow(result.rows[0]), req.user.role)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/participant/peserta/:id
 */
router.delete('/peserta/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Verify existing record ownership & snapshot before deletion
    const check = await query(`SELECT peserta_id, user_id, nama_peserta, status_pendaftaran, program_terdaftar FROM peserta WHERE peserta_id = $1`, [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data peserta tidak ditemukan.' });
    }

    const deletedRow = check.rows[0];
    const ownerId = deletedRow.user_id;
    if ((req.user.role === 'Peserta' || req.user.role_id === 1) && ownerId !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat menghapus data akuisisi Anda sendiri.' });
    }
    if (!(await ensureBpuUnlockedForParticipant(req, res, ownerId))) return;

    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      const uCheck = await query(`SELECT coordinator_id FROM users WHERE user_id = $1`, [ownerId]);
      if (uCheck.rows.length === 0 || uCheck.rows[0].coordinator_id !== req.user.user_id) {
        return res.status(403).json({ success: false, message: 'Akses dilarang. Peserta ini tidak berada di bawah bimbingan Anda.' });
      }
    }

    await query(`DELETE FROM peserta WHERE peserta_id = $1`, [id]);
    await syncUserProgressFromDb(ownerId).catch(() => {});

    await logEntityChange({
      req,
      targetUserId: ownerId,
      action: 'ACQUISITION_DELETED',
      verb: 'menghapus',
      entityLabel: 'Data Akuisisi BPU',
      recordContext: `Calon Peserta BPU: ${deletedRow.nama_peserta} (ID #${id})`,
      changes: [{ label: 'Status Pendaftaran', from: deletedRow.status_pendaftaran || '-', to: 'DIHAPUS' }]
    });

    return res.json({ success: true, message: 'Data peserta berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/participant/acquisition-result/:id/upload-payment-proof
 * & upload-socialization-proof
 */
const handleProofUpload = (fieldType) => async (req, res) => {
  try {
    const pesertaId = parseInt(req.params.id, 10);
    if (!Number.isInteger(pesertaId) || pesertaId <= 0) {
      return res.status(400).json({ success: false, message: 'ID peserta tidak valid.' });
    }

    const check = await query(`SELECT user_id, nama_peserta FROM peserta WHERE peserta_id = $1`, [pesertaId]);
    if (check.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data peserta tidak ditemukan.' });
    }
    const ownerId = check.rows[0].user_id;
    const pesertaName = check.rows[0].nama_peserta;
    if ((req.user.role === 'Peserta' || req.user.role_id === 1) && ownerId !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang.' });
    }
    if (!(await ensureBpuUnlockedForParticipant(req, res, ownerId))) return;
    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      const uCheck = await query(`SELECT coordinator_id FROM users WHERE user_id = $1`, [ownerId]);
      if (uCheck.rows.length === 0 || uCheck.rows[0].coordinator_id !== req.user.user_id) {
        return res.status(403).json({ success: false, message: 'Akses dilarang.' });
      }
    }

    const {
      file_data,
      fileDataUri,
      file_name,
      bukti_pembayaran_link,
      bukti_sosialisasi_link,
      link,
      file_url
    } = req.body || {};

    const rawProof =
      file_data ||
      fileDataUri ||
      (fieldType === 'payment' ? bukti_pembayaran_link : bukti_sosialisasi_link) ||
      link ||
      file_url;

    if (!rawProof) {
      return res.status(400).json({
        success: false,
        message: `Berkas ${fieldType === 'payment' ? 'bukti pembayaran' : 'bukti sosialisasi'} wajib disertakan.`
      });
    }

    const persisted = await persistBpuProofValue(rawProof, {
      ownerId,
      fileName: file_name,
      fieldType,
      pesertaLabel: pesertaName
    });
    if (persisted.error) {
      return res.status(persisted.status || 400).json({ success: false, message: persisted.error });
    }

    const col = fieldType === 'payment' ? 'bukti_pembayaran_link' : 'bukti_sosialisasi_link';
    const result = await query(
      `UPDATE peserta
       SET ${col} = $1,
           status_pendaftaran = CASE
             WHEN $2 = 'payment' AND status_pendaftaran != 'PEMBAYARAN BERHASIL' THEN 'MENUNGGU VERIFIKASI'
             ELSE status_pendaftaran
           END,
           updated_at = CURRENT_TIMESTAMP
       WHERE peserta_id = $3
       RETURNING *`,
      [persisted.url, fieldType, pesertaId]
    );

    await syncUserProgressFromDb(ownerId).catch(() => {});

    await logActivity({
      userId: req.user.user_id,
      action: fieldType === 'payment' ? 'BPU_PAYMENT_PROOF_UPLOADED' : 'BPU_SOCIALIZATION_PROOF_UPLOADED',
      details: `Mengunggah ${fieldType === 'payment' ? 'bukti pembayaran' : 'bukti sosialisasi'} untuk ${pesertaName || `Peserta #${pesertaId}`} (${persisted.document?.file_name || 'tautan'})`,
      req
    });

    return res.json({
      success: true,
      message: fieldType === 'payment'
        ? 'Bukti pembayaran berhasil diunggah & diajukan ke Koordinator (Menunggu Verifikasi).'
        : 'Bukti sosialisasi berhasil diunggah dan tersimpan permanen.',
      data: applyPdpMasking(enrichBpuRow(result.rows[0]), req.user.role)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

router.post('/acquisition-result/:id/upload-payment-proof', authenticateToken, handleProofUpload('payment'));
router.post('/acquisition-result/:id/upload-socialization-proof', authenticateToken, handleProofUpload('socialization'));

/**
 * GET /api/participant/proof-file/:docId (and /api/coordinator/proof-file/:docId)
 * Streams permanently stored BPU payment or socialization proof with strict role/ownership authorization.
 */
router.get('/proof-file/:docId', authenticateToken, async (req, res) => {
  try {
    const docId = parseInt(req.params.docId, 10);
    if (!Number.isInteger(docId) || docId <= 0) {
      return res.status(400).json({ success: false, message: 'ID berkas bukti tidak valid.' });
    }

    const docRes = await query(
      `SELECT d.document_id, d.user_id, d.file_name, d.file_type, d.file_data, d.category, u.coordinator_id
       FROM documents d
       LEFT JOIN users u ON d.user_id = u.user_id
       WHERE d.document_id = $1 AND d.category IN ('bukti_pembayaran_bpu', 'bukti_sosialisasi_bpu')
       LIMIT 1`,
      [docId]
    );
    if (docRes.rows.length === 0 || !docRes.rows[0].file_data) {
      return res.status(404).json({ success: false, message: 'Berkas bukti tidak ditemukan.' });
    }

    const doc = docRes.rows[0];
    const isAdmin = req.user.role === 'Administrator' || req.user.role_id === 3;
    const isCoord = req.user.role === 'Koordinator' || req.user.role_id === 2;

    if (!isAdmin) {
      if (isCoord) {
        if (Number(doc.coordinator_id) !== Number(req.user.user_id) && Number(doc.user_id) !== Number(req.user.user_id)) {
          return res.status(403).json({ success: false, message: 'Akses dilarang. Berkas ini bukan milik anak didik Anda.' });
        }
      } else if (Number(doc.user_id) !== Number(req.user.user_id)) {
        return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat membuka bukti milik Anda sendiri.' });
      }
    }

    const raw = doc.file_data;
    let mime = 'application/octet-stream';
    let base64Str = raw;
    if (raw.startsWith('data:')) {
      const commaIdx = raw.indexOf(',');
      mime = raw.slice(5, commaIdx).split(';')[0] || mime;
      base64Str = raw.slice(commaIdx + 1);
    }

    const buffer = Buffer.from(base64Str, 'base64');
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.file_name || 'bukti-bpu')}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(buffer);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/participant/acquisition-result/:id/confirm-payment
 * Restricted to Coordinator/Admin approval (or Participant submits verification request)
 */
router.put('/acquisition-result/:id/confirm-payment', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Verify record
    const check = await query(`SELECT user_id, nama_peserta, status_pendaftaran, bukti_pembayaran_link FROM peserta WHERE peserta_id = $1`, [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data peserta tidak ditemukan.' });
    }

    const ownerId = check.rows[0].user_id;
    const isPeserta = req.user.role === 'Peserta' || req.user.role_id === 1;
    if (isPeserta) {
      if (ownerId !== req.user.user_id) {
        return res.status(403).json({ success: false, message: 'Akses dilarang.' });
      }
      if (!(await ensureBpuUnlockedForParticipant(req, res, ownerId))) return;
      if (!check.rows[0].bukti_pembayaran_link && !req.body?.bukti_pembayaran_link) {
        return res.status(403).json({
          success: false,
          message: 'Unggah bukti pembayaran terlebih dahulu; persetujuan akhir dilakukan oleh Koordinator Pembimbing.'
        });
      }
      const pendingRes = await query(
        `UPDATE peserta
         SET bukti_pembayaran_link = COALESCE($1, bukti_pembayaran_link),
             status_pendaftaran = 'MENUNGGU VERIFIKASI',
             updated_at = CURRENT_TIMESTAMP
         WHERE peserta_id = $2
         RETURNING *`,
        [req.body?.bukti_pembayaran_link || null, id]
      );
      return res.json({
        success: true,
        message: 'Pengajuan verifikasi pembayaran dikirim ke Koordinator.',
        data: applyPdpMasking(pendingRes.rows[0], req.user.role)
      });
    }

    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      const uCheck = await query(`SELECT coordinator_id FROM users WHERE user_id = $1`, [ownerId]);
      if (uCheck.rows.length === 0 || uCheck.rows[0].coordinator_id !== req.user.user_id) {
        return res.status(403).json({ success: false, message: 'Akses dilarang. Peserta ini tidak berada di bawah bimbingan Anda.' });
      }
    }

    const prevPeserta = check.rows[0];
    const result = await query(
      `UPDATE peserta SET status_pendaftaran = 'PEMBAYARAN BERHASIL', updated_at = CURRENT_TIMESTAMP WHERE peserta_id = $1 RETURNING *`,
      [id]
    );

    await syncUserProgressFromDb(ownerId).catch(() => {});

    const changes = buildFieldChanges(prevPeserta, result.rows[0], [
      { key: 'status_pendaftaran', label: 'Status Pendaftaran' }
    ]);

    await logEntityChange({
      req,
      targetUserId: ownerId,
      action: 'ACQUISITION_PAYMENT_CONFIRMED',
      verb: 'mengonfirmasi pembayaran',
      entityLabel: 'Status Akuisisi BPU',
      recordContext: `Calon Peserta BPU: ${prevPeserta.nama_peserta || `ID #${id}`} (ID #${id})`,
      changes
    });

    return res.json({ success: true, message: 'Status pembayaran berhasil dikonfirmasi.', data: enrichBpuRow(result.rows[0]) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/participant/peserta/search-blind-index
 * Blind index exact search compliant with UU PDP No. 27/2022
 */
router.get('/search-blind-index', authenticateToken, async (req, res) => {
  try {
    const { nik } = req.query;
    if (!nik) {
      return res.status(400).json({ success: false, message: 'Parameter query NIK wajib diisi.' });
    }

    const blindHash = computeBlindIndex(nik);
    let sql = `
      SELECT p.*, u.full_name as intern_name 
      FROM peserta p 
      JOIN users u ON p.user_id = u.user_id 
      WHERE p.nik_blind_index = $1
    `;
    const params = [blindHash];

    if (req.user.role === 'Peserta' || req.user.role_id === 1) {
      params.push(req.user.user_id);
      sql += ` AND p.user_id = $${params.length}`;
    } else if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      params.push(req.user.user_id);
      sql += ` AND u.coordinator_id = $${params.length}`;
    }

    const result = await query(sql, params);

    const masked = applyPdpMasking(result.rows, req.user.role);
    return res.json({
      success: true,
      blindIndexUsed: true,
      matchCount: result.rows.length,
      data: masked
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

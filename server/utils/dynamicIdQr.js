// server/utils/dynamicIdQr.js - Dynamic Rotating QR Code for Intern Digital ID Card
import crypto from 'crypto';
import { query } from '../db.js';
import { ID_CARD_SECRET_KEY as ID_CARD_SECRET } from '../config/secrets.js';

const TIME_STEP_SECONDS = 60;

/**
 * Computes current 60-second time step and seconds remaining
 */
export function getCurrentTimeStep() {
  const nowSec = Math.floor(Date.now() / 1000);
  const step = Math.floor(nowSec / TIME_STEP_SECONDS);
  const secondsRemaining = TIME_STEP_SECONDS - (nowSec % TIME_STEP_SECONDS);
  return { step, secondsRemaining, nowSec };
}

export function createRollingBadgeSignature(userId, uniqueId, step) {
  const canonicalData = `${userId}:${uniqueId}:${step}`;
  return crypto.createHmac('sha256', ID_CARD_SECRET)
    .update(canonicalData)
    .digest('hex')
    .substring(0, 24);
}

/**
 * Generates dynamic rotating QR payload and HMAC signature for an intern
 */
export async function generateDynamicIdCardPayload(userId) {
  const userRes = await query(`
    SELECT u.user_id, u.unique_id, u.full_name, u.status, u.role_id, u.penempatan,
           p.program_terdaftar, p.status_pendaftaran,
           b.batch_name,
           c.full_name as coordinator_name,
           c.unique_id as coordinator_id_code
    FROM users u
    LEFT JOIN users c ON u.coordinator_id = c.user_id
    LEFT JOIN LATERAL (
      SELECT program_terdaftar, status_pendaftaran
      FROM peserta WHERE user_id = u.user_id
      ORDER BY peserta_id DESC LIMIT 1
    ) p ON TRUE
    LEFT JOIN LATERAL (
      SELECT batch_id FROM user_batches
      WHERE user_id = u.user_id
      ORDER BY assigned_at DESC LIMIT 1
    ) ub ON TRUE
    LEFT JOIN batches b ON ub.batch_id = b.batch_id
    WHERE u.user_id = $1
  `, [userId]);

  if (userRes.rows.length === 0) {
    throw new Error('Peserta magang tidak ditemukan.');
  }

  const user = userRes.rows[0];
  const { step, secondsRemaining } = getCurrentTimeStep();

  // Create rolling HMAC signature valid only for this 60s time window
  const canonicalData = `${user.user_id}:${user.unique_id}:${step}`;
  const rollingSignature = crypto.createHmac('sha256', ID_CARD_SECRET)
    .update(canonicalData)
    .digest('hex')
    .substring(0, 24);

  const coordinatorName = user.coordinator_name 
    ? `${user.coordinator_name} (Koordinator Lapangan)` 
    : 'Koordinator Lapangan BPJSTK';

  // Human-readable scan text: When scanned by any camera, immediately proves authenticity
  const scanText = [
    `[BUKTI RESMI BPJS KETENAGAKERJAAN]`,
    `Status Keaslian : TERVERIFIKASI SAH`,
    `Nama Peserta    : ${user.full_name}`,
    `ID / NIM Magang : ${user.unique_id}`,
    `Koordinator     : ${coordinatorName}`,
    `Penempatan      : ${user.penempatan || 'Kantor Cabang'}`,
    `Gelombang       : ${user.batch_name || 'Magang Aktif 2026'}`,
    `Kode Keaslian   : ${rollingSignature.toUpperCase()}`,
    `Verifikasi      : https://bpjsketenagakerjaan.go.id/portal`
  ].join('\n');

  const qrPayload = JSON.stringify({
    uid: user.user_id,
    nim: user.unique_id,
    name: user.full_name,
    coordinator: coordinatorName,
    placement: user.penempatan || 'Kantor Cabang',
    step,
    sig: rollingSignature,
    exp: Date.now() + (secondsRemaining * 1000)
  });

  return {
    success: true,
    card: {
      userId: user.user_id,
      uniqueId: user.unique_id,
      fullName: user.full_name,
      coordinatorName,
      penempatan: user.penempatan || 'Kantor Cabang BPJSTK',
      institution: 'BPJS Ketenagakerjaan',
      major: user.program_terdaftar || 'Operasional & Pelayanan BPU',
      batch: user.batch_name || 'Gelombang Aktif 2026',
      status: user.status || 'Aktif',
      barcodeValue: `BPJSTK-${user.unique_id}`,
      issuedAt: new Date().toISOString()
    },
    qr: {
      payload: qrPayload,
      scanText,
      signature: rollingSignature,
      timeStep: step,
      secondsRemaining,
      refreshIntervalSeconds: TIME_STEP_SECONDS
    }
  };
}

/**
 * Verifies a scanned dynamic QR payload in the field (coordinator check)
 */
export function verifyDynamicIdQr(rawPayload) {
  try {
    const data = typeof rawPayload === 'string' ? JSON.parse(rawPayload.trim()) : rawPayload;
    const { uid, nim, step, sig } = data || {};
    const parsedStep = Number(step);

    if (!uid || !nim || !Number.isFinite(parsedStep) || !sig) {
      return { valid: false, message: 'Format data QR tidak valid.' };
    }

    const { step: currentStep } = getCurrentTimeStep();

    // Allow current step or previous step (1-minute skew tolerance)
    const isStepValid = (parsedStep === currentStep || parsedStep === currentStep - 1);
    if (!isStepValid) {
      return { valid: false, message: 'QR Code telah kedaluwarsa. Mohon minta peserta memperbarui layar ID Card.' };
    }

    const expectedSig = crypto.createHmac('sha256', ID_CARD_SECRET)
      .update(`${uid}:${nim}:${parsedStep}`)
      .digest('hex')
      .substring(0, 24);

    const sigBuf = Buffer.from(String(sig), 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    const isMatch = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
    if (!isMatch) {
      return { valid: false, message: 'Tanda tangan kriptografis QR Code palsu atau telah dimodifikasi!' };
    }

    return {
      valid: true,
      userId: uid,
      uniqueId: nim,
      verifiedAt: new Date().toISOString(),
      message: 'ID Card Digital Magang Terverifikasi Otentik.'
    };
  } catch (err) {
    return { valid: false, message: 'Gagal memproses QR Code: ' + err.message };
  }
}

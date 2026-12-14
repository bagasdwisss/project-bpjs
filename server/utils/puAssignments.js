// server/utils/puAssignments.js
// Manages "Penugasan PU" (Company / Pemberi Upah Visit Assignments) created by Coordinators
// for their assigned mentees, stored safely under `system_settings` + `documents` (app_runtime compatible).

import crypto from 'crypto';
import { query } from '../db.js';
import { syncUserProgressFromDb } from './progressSync.js';

const PU_ASSIGNMENTS_KEY = 'pu_assignments_registry';

async function readRegistry() {
  try {
    const res = await query(
      `SELECT setting_value FROM system_settings WHERE setting_key = $1 LIMIT 1`,
      [PU_ASSIGNMENTS_KEY]
    );
    const raw = res.rows[0]?.setting_value;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeRegistry(items, actorId = null) {
  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description, updated_at, updated_by)
     VALUES ($1, $2, 'Registri Penugasan Kunjungan PU dari Koordinator ke Peserta', CURRENT_TIMESTAMP, $3)
     ON CONFLICT (setting_key) DO UPDATE SET
       setting_value = EXCLUDED.setting_value,
       updated_at = CURRENT_TIMESTAMP,
       updated_by = EXCLUDED.updated_by`,
    [PU_ASSIGNMENTS_KEY, JSON.stringify(items), actorId]
  );
}

/**
 * Stores an uploaded attachment (Base64 Data URI) inside `documents` table under private category
 * so payloads in system_settings stay tiny and downloads leverage standard streaming.
 */
export async function savePuAttachmentDocument({ userId, fileName, fileDataUri, category = 'penugasan_pu', description = '' }) {
  if (!fileDataUri || !fileName) return null;

  let inferredType = 'PDF';
  if (fileDataUri.startsWith('data:')) {
    const semi = fileDataUri.indexOf(';');
    if (semi > 5) {
      inferredType = (fileDataUri.slice(5, semi).split('/')[1] || 'PDF').toUpperCase().slice(0, 50);
    }
  } else if (fileName.includes('.')) {
    inferredType = fileName.split('.').pop().toUpperCase().slice(0, 50);
  }

  const b64Part = fileDataUri.includes(',') ? fileDataUri.split(',')[1] : fileDataUri;
  const sizeKb = Math.max(1, Math.round(Buffer.byteLength(b64Part, 'base64') / 1024));

  const ins = await query(
    `INSERT INTO documents (
       user_id, file_name, file_path, file_type, file_size_kb,
       category, description, status, download_count, file_data, uploaded_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'Disetujui', 0, $8, CURRENT_TIMESTAMP)
     RETURNING document_id, file_name, file_type, file_size_kb, uploaded_at`,
    [userId, fileName.slice(0, 250), '/api/pu-assignments/attachment', inferredType, sizeKb, category, description, fileDataUri]
  );

  const row = ins.rows[0];
  await query(
    `UPDATE documents SET file_path = $1 WHERE document_id = $2`,
    [`/api/pu-assignments/attachment/${row.document_id}`, row.document_id]
  ).catch(() => {});

  return {
    document_id: row.document_id,
    file_name: row.file_name,
    file_type: row.file_type,
    file_size_kb: row.file_size_kb
  };
}

/**
 * Hydrates assignee user names/unique_ids from `users` table for display.
 */
async function hydrateAssignments(items) {
  if (!items || items.length === 0) return [];
  const allUserIds = new Set();
  items.forEach((a) => {
    if (a.coordinator_id) allUserIds.add(Number(a.coordinator_id));
    (a.target_participant_ids || []).forEach((id) => allUserIds.add(Number(id)));
  });

  const userMap = new Map();
  if (allUserIds.size > 0) {
    const uRes = await query(
      `SELECT user_id, unique_id, full_name, penempatan, status FROM users WHERE user_id = ANY($1::int[])`,
      [[...allUserIds]]
    );
    uRes.rows.forEach((u) => userMap.set(Number(u.user_id), u));
  }

  return items.map((a) => {
    const coord = userMap.get(Number(a.coordinator_id));
    const targets = (a.target_participant_ids || []).map((pid) => {
      const u = userMap.get(Number(pid));
      const sub = (a.submissions || {})[String(pid)] || null;
      return {
        user_id: Number(pid),
        unique_id: u?.unique_id || `PES-${pid}`,
        full_name: u?.full_name || `Peserta #${pid}`,
        penempatan: u?.penempatan || '-',
        submission: sub
      };
    });
    return {
      ...a,
      coordinator_name: coord?.full_name || a.coordinator_name || 'Koordinator Pembimbing',
      targets
    };
  });
}

export async function listPuAssignmentsForUser(user) {
  const all = await readRegistry();
  const isAdmin = user.role === 'Administrator' || user.role_id === 3;
  const isCoord = user.role === 'Koordinator' || user.role_id === 2;

  let filtered = all;
  if (isCoord && !isAdmin) {
    filtered = all.filter((a) => Number(a.coordinator_id) === Number(user.user_id));
  } else if (!isAdmin) {
    filtered = all.filter((a) =>
      Array.isArray(a.target_participant_ids) &&
      a.target_participant_ids.map(Number).includes(Number(user.user_id))
    );
  }

  filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return hydrateAssignments(filtered);
}

export async function getPuAssignmentById(id) {
  const all = await readRegistry();
  return all.find((a) => a.id === id) || null;
}

export async function createPuAssignment({
  coordinator,
  company_name,
  company_address,
  subject,
  details,
  content,
  visit_date,
  target_participant_ids,
  attachment
}) {
  const all = await readRegistry();
  const assignmentId = `PU-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  let docInfo = null;
  if (attachment?.file_data && attachment?.file_name) {
    docInfo = await savePuAttachmentDocument({
      userId: coordinator.user_id,
      fileName: attachment.file_name,
      fileDataUri: attachment.file_data,
      category: 'penugasan_pu',
      description: `Lampiran Penugasan PU: ${company_name} — ${subject}`
    });
  }

  const targetIds = [...new Set((target_participant_ids || []).map((n) => parseInt(n, 10)).filter((n) => Number.isInteger(n) && n > 0))];
  const nowIso = new Date().toISOString();

  const newEntry = {
    id: assignmentId,
    coordinator_id: Number(coordinator.user_id),
    coordinator_name: coordinator.full_name || 'Koordinator',
    company_name: String(company_name).trim(),
    company_address: String(company_address).trim(),
    subject: String(subject).trim(),
    details: String(details || '').trim(),
    content: String(content || '').trim(),
    visit_date: visit_date ? String(visit_date).slice(0, 10) : '',
    target_participant_ids: targetIds,
    document_id: docInfo?.document_id || null,
    file_name: docInfo?.file_name || null,
    file_type: docInfo?.file_type || null,
    submissions: {},
    created_at: nowIso,
    updated_at: nowIso
  };

  all.unshift(newEntry);
  await writeRegistry(all, coordinator.user_id);

  // Notify every targeted mentee automatically so Koordinator doesn't need to reach out 1-by-1
  if (targetIds.length > 0) {
    const visitText = newEntry.visit_date ? ` (Jadwal: ${newEntry.visit_date})` : '';
    const msg = `Anda ditugaskan mengunjungi ${newEntry.company_name} (${newEntry.company_address}) — Perihal: ${newEntry.subject}${visitText}. Buka menu Penugasan PU untuk detail & lampiran.`;
    await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, due_date, is_read, created_at)
       SELECT uid, $2, $3, 'assignment', 'high', NULLIF($4, '')::date, FALSE, CURRENT_TIMESTAMP
       FROM UNNEST($1::int[]) AS uid`,
      [targetIds, `Penugasan PU Baru: ${newEntry.company_name}`, msg, newEntry.visit_date || '']
    ).catch((err) => console.warn('PU assignment notification notice:', err.message));
  }

  const [hydrated] = await hydrateAssignments([newEntry]);
  return hydrated;
}

export async function updatePuAssignment(id, updates, actor) {
  const all = await readRegistry();
  const idx = all.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  const existing = all[idx];
  let docInfo = existing.document_id
    ? { document_id: existing.document_id, file_name: existing.file_name, file_type: existing.file_type }
    : null;

  if (updates.attachment?.file_data && updates.attachment?.file_name) {
    docInfo = await savePuAttachmentDocument({
      userId: actor.user_id,
      fileName: updates.attachment.file_name,
      fileDataUri: updates.attachment.file_data,
      category: 'penugasan_pu',
      description: `Lampiran Penugasan PU: ${updates.company_name || existing.company_name}`
    });
  }

  const targetIds = Array.isArray(updates.target_participant_ids)
    ? [...new Set(updates.target_participant_ids.map((n) => parseInt(n, 10)).filter((n) => Number.isInteger(n) && n > 0))]
    : existing.target_participant_ids;

  const updated = {
    ...existing,
    company_name: updates.company_name !== undefined ? String(updates.company_name).trim() : existing.company_name,
    company_address: updates.company_address !== undefined ? String(updates.company_address).trim() : existing.company_address,
    subject: updates.subject !== undefined ? String(updates.subject).trim() : existing.subject,
    details: updates.details !== undefined ? String(updates.details).trim() : existing.details,
    content: updates.content !== undefined ? String(updates.content).trim() : existing.content,
    visit_date: updates.visit_date !== undefined ? String(updates.visit_date).slice(0, 10) : existing.visit_date,
    target_participant_ids: targetIds,
    document_id: docInfo?.document_id || null,
    file_name: docInfo?.file_name || null,
    file_type: docInfo?.file_type || null,
    updated_at: new Date().toISOString()
  };

  all[idx] = updated;
  await writeRegistry(all, actor.user_id);
  const [hydrated] = await hydrateAssignments([updated]);
  return hydrated;
}

export async function deletePuAssignment(id, actorId) {
  const all = await readRegistry();
  const target = all.find((a) => a.id === id);
  if (!target) return false;
  const next = all.filter((a) => a.id !== id);
  await writeRegistry(next, actorId);

  // Decrement progress.kunjungan_pu for any participant whose submission on this assignment was already verified
  const verifiedUserIds = Object.entries(target.submissions || {})
    .filter(([, sub]) => sub && sub.status === 'Terverifikasi')
    .map(([uid]) => parseInt(uid, 10))
    .filter((n) => Number.isInteger(n) && n > 0);

  for (const uid of verifiedUserIds) {
    try {
      const pRes = await query(`SELECT kunjungan_pu FROM progress WHERE user_id = $1 LIMIT 1`, [uid]);
      const currentPu = parseInt(pRes.rows[0]?.kunjungan_pu, 10) || 0;
      await syncUserProgressFromDb(uid, { kunjungan_pu: Math.max(0, currentPu - 1) });
    } catch {
      // non-fatal
    }
  }
  return true;
}

export async function submitParticipantPuReport({ assignmentId, participant, notes, attachment }) {
  const all = await readRegistry();
  const idx = all.findIndex((a) => a.id === assignmentId);
  if (idx === -1) return null;

  const assignment = all[idx];
  let proofDoc = assignment.submissions?.[String(participant.user_id)]?.proof_document_id
    ? {
        document_id: assignment.submissions[String(participant.user_id)].proof_document_id,
        file_name: assignment.submissions[String(participant.user_id)].proof_file_name
      }
    : null;

  if (attachment?.file_data && attachment?.file_name) {
    proofDoc = await savePuAttachmentDocument({
      userId: participant.user_id,
      fileName: attachment.file_name,
      fileDataUri: attachment.file_data,
      category: 'penugasan_pu_bukti',
      description: `Bukti Kunjungan PU ${assignment.company_name} oleh ${participant.full_name}`
    });
  }

  const prevSub = (assignment.submissions || {})[String(participant.user_id)] || {};
  assignment.submissions = assignment.submissions || {};
  assignment.submissions[String(participant.user_id)] = {
    ...prevSub,
    status: 'Menunggu Verifikasi',
    notes: String(notes || '').trim(),
    proof_document_id: proofDoc?.document_id || null,
    proof_file_name: proofDoc?.file_name || null,
    submitted_at: new Date().toISOString()
  };
  assignment.updated_at = new Date().toISOString();

  all[idx] = assignment;
  await writeRegistry(all, participant.user_id);

  // Notify Coordinator
  if (assignment.coordinator_id) {
    await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
       VALUES ($1, $2, $3, 'assignment', 'medium', FALSE, CURRENT_TIMESTAMP)`,
      [
        assignment.coordinator_id,
        `Laporan Kunjungan PU: ${participant.full_name}`,
        `${participant.full_name} melaporkan telah melaksanakan penugasan kunjungan ke ${assignment.company_name}.`
      ]
    ).catch(() => {});
  }

  const [hydrated] = await hydrateAssignments([assignment]);
  return hydrated;
}

export async function verifyParticipantPuSubmission({ assignmentId, participantId, approved, coordinatorNotes, reviewer }) {
  const all = await readRegistry();
  const idx = all.findIndex((a) => a.id === assignmentId);
  if (idx === -1) return null;

  const assignment = all[idx];
  const key = String(participantId);
  const existingSub = (assignment.submissions || {})[key] || {};
  const wasPreviouslyVerified = existingSub.status === 'Terverifikasi';

  assignment.submissions = assignment.submissions || {};
  assignment.submissions[key] = {
    ...existingSub,
    status: approved ? 'Terverifikasi' : 'Perlu Revisi',
    coordinator_notes: String(coordinatorNotes || '').trim(),
    verified_at: new Date().toISOString(),
    verified_by: reviewer.user_id,
    verified_by_name: reviewer.full_name || 'Koordinator'
  };
  assignment.updated_at = new Date().toISOString();

  all[idx] = assignment;
  await writeRegistry(all, reviewer.user_id);

  // Auto-increment/decrement kunjungan_pu only on state transition to/from Terverifikasi
  if (approved && !wasPreviouslyVerified) {
    const pRes = await query(`SELECT kunjungan_pu FROM progress WHERE user_id = $1 LIMIT 1`, [participantId]);
    const currentPu = parseInt(pRes.rows[0]?.kunjungan_pu, 10) || 0;
    await syncUserProgressFromDb(participantId, { kunjungan_pu: currentPu + 1 });
  } else if (!approved && wasPreviouslyVerified) {
    const pRes = await query(`SELECT kunjungan_pu FROM progress WHERE user_id = $1 LIMIT 1`, [participantId]);
    const currentPu = parseInt(pRes.rows[0]?.kunjungan_pu, 10) || 0;
    await syncUserProgressFromDb(participantId, { kunjungan_pu: Math.max(0, currentPu - 1) });
  }

  await query(
    `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
     VALUES ($1, $2, $3, 'assignment', 'high', FALSE, CURRENT_TIMESTAMP)`,
    [
      participantId,
      approved ? `Kunjungan PU Disetujui: ${assignment.company_name}` : `Kunjungan PU Perlu Revisi: ${assignment.company_name}`,
      approved
        ? `Koordinator memverifikasi kunjungan PU Anda ke ${assignment.company_name} dan menambahkan 1 Kunjungan PU ke progres penilaian.`
        : `Koordinator meminta revisi laporan kunjungan PU ke ${assignment.company_name}: ${coordinatorNotes || 'Mohon lengkapi catatan/bukti.'}`
    ]
  ).catch(() => {});

  const [hydrated] = await hydrateAssignments([assignment]);
  return hydrated;
}

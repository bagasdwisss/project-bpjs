// server/utils/identityResolver.js - Automated Duplicate Identity Resolution Workflow
import { query } from '../db.js';

/**
 * Retrieves all pending duplicate identity conflict cases
 */
export async function getDuplicateIdentityCases() {
  const res = await query(`
    SELECT c.*,
           e.full_name as existing_name, e.unique_id as existing_nim,
           cf.full_name as conflicting_name, cf.unique_id as conflicting_nim
    FROM identity_duplicate_cases c
    LEFT JOIN users e ON c.existing_user_id = e.user_id
    LEFT JOIN users cf ON c.conflicting_user_id = cf.user_id
    ORDER BY c.created_at DESC
  `);

  return res.rows;
}

/**
 * Scans users table for potential duplicate identities (normalized full_name or email)
 * and inserts new PENDING cases without duplicating existing pairs.
 */
export async function scanDuplicateIdentities() {
  const dupRes = await query(`
    SELECT u1.user_id AS existing_user_id,
           u1.unique_id AS existing_unique_id,
           u2.user_id AS conflicting_user_id,
           u2.unique_id AS conflicting_unique_id,
           CASE
             WHEN u1.email IS NOT NULL AND LOWER(TRIM(u1.email)) = LOWER(TRIM(u2.email)) THEN 'EMAIL_MATCH'
             ELSE 'NAME_MATCH'
           END AS match_type
    FROM users u1
    JOIN users u2 ON u1.user_id < u2.user_id
    WHERE (
      LOWER(TRIM(u1.full_name)) = LOWER(TRIM(u2.full_name))
      OR (u1.email IS NOT NULL AND u2.email IS NOT NULL AND TRIM(u1.email) <> '' AND LOWER(TRIM(u1.email)) = LOWER(TRIM(u2.email)))
    )
    LIMIT 50
  `);

  let createdCount = 0;
  for (const row of dupRes.rows) {
    const exists = await query(
      `SELECT case_id FROM identity_duplicate_cases
       WHERE (existing_user_id = $1 AND conflicting_user_id = $2)
          OR (existing_user_id = $2 AND conflicting_user_id = $1)
       LIMIT 1`,
      [row.existing_user_id, row.conflicting_user_id]
    );
    if (exists.rows.length === 0) {
      await query(
        `INSERT INTO identity_duplicate_cases (
           nik, existing_user_id, conflicting_user_id, match_score, conflict_details, resolution_status, resolution_notes
         ) VALUES ($1, $2, $3, $4, $5, 'PENDING', $6)`,
        [
          String(row.existing_unique_id || `DUP-${row.existing_user_id}`),
          row.existing_user_id,
          row.conflicting_user_id,
          row.match_type === 'EMAIL_MATCH' ? 100.0 : 92.0,
          JSON.stringify({
            matchType: row.match_type,
            existingUniqueId: row.existing_unique_id,
            conflictingUniqueId: row.conflicting_unique_id
          }),
          row.match_type === 'EMAIL_MATCH' ? 'Deteksi otomatis: alamat email identik.' : 'Deteksi otomatis: nama lengkap identik.'
        ]
      );
      createdCount++;
    }
  }

  return { scannedPairs: dupRes.rows.length, newlyRecorded: createdCount };
}

/**
 * Resolves an identity conflict case (MERGED, SPLIT_CONFIRMED, REJECTED)
 */
export async function resolveDuplicateCase({ caseId, action, notes, resolvedBy }) {
  const validActions = ['MERGED', 'SPLIT_CONFIRMED', 'REJECTED'];
  if (!validActions.includes(action)) {
    throw new Error(`Aksi tidak valid. Pilihan: ${validActions.join(', ')}`);
  }

  const findCase = await query(`SELECT * FROM identity_duplicate_cases WHERE case_id = $1`, [caseId]);
  if (findCase.rows.length === 0) {
    throw new Error('Kasus duplikasi identitas tidak ditemukan.');
  }

  const res = await query(`
    UPDATE identity_duplicate_cases
    SET resolution_status = $1,
        resolution_notes = $2,
        resolved_by = $3,
        resolved_at = CURRENT_TIMESTAMP
    WHERE case_id = $4
    RETURNING *
  `, [action, notes || 'Diselesaikan via Admin Identity Workflow', resolvedBy || null, caseId]);

  return {
    success: true,
    resolvedCase: res.rows[0],
    actionTaken: action,
    message: `Kasus duplikasi #${caseId} berhasil diproses dengan status: ${action}.`
  };
}

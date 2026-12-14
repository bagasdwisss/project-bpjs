import { Router } from 'express';
import { query } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { logActivity } from '../utils/logger.js';

const router = Router();

/**
 * GET /api/notifications/unread-count
 */
router.get('/unread-count', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [req.user.user_id]
    );
    return res.json({
      success: true,
      data: { count: parseInt(result.rows[0].count, 10) || 0 }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/notifications
 */
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT * FROM notifications 
       WHERE user_id = $1 
       ORDER BY created_at DESC`,
      [req.user.user_id]
    );
    return res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/notifications/:id/read
 */
router.put('/:id/read', authenticateToken, async (req, res) => {
  try {
    await query(
      `UPDATE notifications SET is_read = TRUE WHERE notification_id = $1 AND user_id = $2`,
      [req.params.id, req.user.user_id]
    );
    return res.json({ success: true, message: 'Notifikasi ditandai dibaca.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/notifications/mark-all-read
 */
router.put('/mark-all-read', authenticateToken, async (req, res) => {
  try {
    await query(
      `UPDATE notifications SET is_read = TRUE WHERE user_id = $1`,
      [req.user.user_id]
    );
    return res.json({ success: true, message: 'Semua notifikasi ditandai telah dibaca.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/notifications/clear/read
 */
router.delete('/clear/read', authenticateToken, async (req, res) => {
  try {
    await query(
      `DELETE FROM notifications WHERE user_id = $1 AND is_read = TRUE`,
      [req.user.user_id]
    );
    return res.json({ success: true, message: 'Semua notifikasi terbaca telah dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/notifications/clear/all
 */
router.delete('/clear/all', authenticateToken, async (req, res) => {
  try {
    await query(
      `DELETE FROM notifications WHERE user_id = $1`,
      [req.user.user_id]
    );
    return res.json({ success: true, message: 'Semua notifikasi berhasil dibersihkan.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/notifications/coordinator/:id
 */
router.delete('/coordinator/:id', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const notifId = parseInt(req.params.id, 10);
    if (!Number.isInteger(notifId) || notifId <= 0) {
      return res.status(400).json({ success: false, message: 'ID notifikasi tidak valid.' });
    }

    if (req.user.role === 'Koordinator' || req.user.role_id === 2) {
      const check = await query(
        `SELECT n.notification_id, n.type
         FROM notifications n
         JOIN users u ON n.user_id = u.user_id
         WHERE n.notification_id = $1
           AND (u.coordinator_id = $2 OR n.user_id = $2)
           AND LOWER(COALESCE(n.type, '')) IN ('reminder', 'announcement', 'alert')`,
        [notifId, req.user.user_id]
      );
      if (check.rows.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'Akses dilarang. Koordinator hanya dapat menghapus pengingat buatan koordinator (bukan notifikasi Admin/sistem).'
        });
      }
    }

    await query(`DELETE FROM notifications WHERE notification_id = $1`, [notifId]);
    return res.json({ success: true, message: 'Notifikasi koordinator berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/notifications/:id
 */
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    await query(
      `DELETE FROM notifications WHERE notification_id = $1 AND user_id = $2`,
      [req.params.id, req.user.user_id]
    );
    return res.json({ success: true, message: 'Notifikasi berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ========================================================
// COORDINATOR NOTIFICATIONS
// ========================================================

/**
 * GET /api/notifications/coordinator
 */
router.get('/coordinator', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const isAdmin = req.user.role === 'Administrator' || req.user.role_id === 3;
    const sql = isAdmin
      ? `SELECT n.*, u.full_name as recipient_name, u.unique_id as recipient_id, r.role_name as recipient_role
         FROM notifications n
         JOIN users u ON n.user_id = u.user_id
         LEFT JOIN roles r ON u.role_id = r.role_id
         ORDER BY n.created_at DESC
         LIMIT 200`
      : `SELECT n.*, u.full_name as recipient_name, u.unique_id as recipient_id, r.role_name as recipient_role
         FROM notifications n
         JOIN users u ON n.user_id = u.user_id
         LEFT JOIN roles r ON u.role_id = r.role_id
         WHERE (u.coordinator_id = $1 OR n.user_id = $1)
           AND LOWER(COALESCE(n.type, '')) IN ('reminder', 'announcement', 'alert')
         ORDER BY n.created_at DESC
         LIMIT 200`;
    const result = await query(sql, isAdmin ? [] : [req.user.user_id]);
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/notifications/coordinator
 * Supports single user_id, multi-select recipient_user_ids, or group recipients ('participants', 'coordinators', 'all')
 */
router.post('/coordinator', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const { user_id, recipient_user_ids, recipients, title, message, type, priority, due_date } = req.body;
    const cleanTitle = String(title || '').trim();
    const cleanMessage = String(message || '').trim();

    if (!cleanTitle || !cleanMessage) {
      return res.status(400).json({ success: false, message: 'Judul dan isi pesan notifikasi wajib diisi.' });
    }

    const isAdmin = req.user.role === 'Administrator' || req.user.role_id === 3;
    const cleanDue = due_date && String(due_date).trim() ? String(due_date).trim().slice(0, 10) : null;
    let targetIds = [];

    if (Array.isArray(recipient_user_ids) && recipient_user_ids.length > 0) {
      const requested = [...new Set(recipient_user_ids.map((n) => parseInt(n, 10)).filter((n) => Number.isInteger(n) && n > 0))];
      if (isAdmin) {
        const chk = await query(`SELECT user_id FROM users WHERE user_id = ANY($1::int[])`, [requested]);
        targetIds = chk.rows.map((r) => r.user_id);
      } else {
        const chk = await query(
          `SELECT user_id FROM users WHERE user_id = ANY($1::int[]) AND (coordinator_id = $2 OR user_id = $2)`,
          [requested, req.user.user_id]
        );
        targetIds = chk.rows.map((r) => r.user_id);
      }
    } else if (user_id !== undefined && user_id !== null && String(user_id).trim() !== '') {
      const targetUserId = parseInt(user_id, 10);
      if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
        return res.status(400).json({ success: false, message: 'user_id penerima tidak valid.' });
      }
      if (!isAdmin && targetUserId !== req.user.user_id) {
        const check = await query(`SELECT coordinator_id FROM users WHERE user_id = $1`, [targetUserId]);
        if (check.rows.length === 0 || check.rows[0].coordinator_id !== req.user.user_id) {
          return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat mengirim pengingat ke anak didik Anda sendiri.' });
        }
      }
      targetIds = [targetUserId];
    } else {
      const mode = Array.isArray(recipients) ? String(recipients[0] || 'participants') : String(recipients || 'participants');
      if (mode === 'coordinators') {
        const r = await query(`SELECT user_id FROM users WHERE role_id = 2 AND status = 'Aktif'`);
        targetIds = r.rows.map((u) => u.user_id);
      } else if (mode === 'all') {
        const r = isAdmin
          ? await query(`SELECT user_id FROM users WHERE status = 'Aktif'`)
          : await query(
              `SELECT user_id FROM users WHERE status = 'Aktif' AND (coordinator_id = $1 OR role_id = 2)`,
              [req.user.user_id]
            );
        targetIds = r.rows.map((u) => u.user_id);
      } else {
        const r = isAdmin
          ? await query(`SELECT user_id FROM users WHERE role_id = 1 AND status = 'Aktif'`)
          : await query(`SELECT user_id FROM users WHERE coordinator_id = $1 AND role_id = 1 AND status = 'Aktif'`, [req.user.user_id]);
        targetIds = r.rows.map((u) => u.user_id);
      }
    }

    targetIds = [...new Set(targetIds)];
    if (targetIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Tidak ada penerima aktif yang cocok untuk pengingat ini.' });
    }

    const result = await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, due_date, is_read, created_at)
       SELECT uid, $2, $3, COALESCE($4, 'reminder'), COALESCE($5, 'medium'), $6::date, FALSE, CURRENT_TIMESTAMP
       FROM UNNEST($1::int[]) AS uid
       RETURNING *`,
      [targetIds, cleanTitle, cleanMessage, type || 'reminder', priority || 'medium', cleanDue]
    );

    await logActivity({
      req,
      action: 'COORDINATOR_REMINDER_SENT',
      description: `Mengirim pengingat "${cleanTitle}" ke ${targetIds.length} penerima`
    });

    return res.status(201).json({
      success: true,
      message: `Notifikasi pengingat berhasil dikirim ke ${targetIds.length} penerima.`,
      data: result.rows.length === 1 ? result.rows[0] : result.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/notifications/coordinator/broadcast
 */
router.post('/coordinator/broadcast', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const { title, message, priority, type, due_date } = req.body;
    const cleanTitle = String(title || '').trim();
    const cleanMessage = String(message || '').trim();
    if (!cleanTitle || !cleanMessage) {
      return res.status(400).json({ success: false, message: 'Judul dan pesan wajib diisi.' });
    }

    const isAdmin = req.user.role === 'Administrator' || req.user.role_id === 3;
    const cleanDue = due_date && String(due_date).trim() ? String(due_date).trim().slice(0, 10) : null;

    const participants = isAdmin
      ? await query(`SELECT user_id FROM users WHERE role_id = 1 AND status = 'Aktif'`)
      : await query(`SELECT user_id FROM users WHERE coordinator_id = $1 AND role_id = 1 AND status = 'Aktif'`, [req.user.user_id]);

    const targetIds = participants.rows.map((p) => p.user_id);
    if (targetIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Tidak ada peserta binaan aktif ditemukan.' });
    }

    await query(
      `INSERT INTO notifications (user_id, title, message, type, priority, due_date, is_read, created_at)
       SELECT uid, $2, $3, COALESCE($4, 'reminder'), COALESCE($5, 'medium'), $6::date, FALSE, CURRENT_TIMESTAMP
       FROM UNNEST($1::int[]) AS uid`,
      [targetIds, cleanTitle, cleanMessage, type || 'reminder', priority || 'medium', cleanDue]
    );

    await logActivity({
      req,
      action: 'COORDINATOR_BROADCAST',
      description: `Koordinator mengirim pengumuman "${cleanTitle}" ke ${targetIds.length} peserta`
    });

    return res.json({
      success: true,
      message: `Pesan berhasil dikirim ke ${targetIds.length} peserta.`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/notifications/coordinator/participants
 */
router.get('/coordinator/participants', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const isAdmin = req.user.role === 'Administrator' || req.user.role_id === 3;
    const result = isAdmin
      ? await query(
          `SELECT user_id, unique_id, full_name, status, penempatan
           FROM users
           WHERE role_id = 1
           ORDER BY full_name ASC`
        )
      : await query(
          `SELECT user_id, unique_id, full_name, status, penempatan
           FROM users
           WHERE coordinator_id = $1 AND role_id = 1
           ORDER BY full_name ASC`,
          [req.user.user_id]
        );
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/notifications/coordinator/reminders/settings
 */
router.get('/coordinator/reminders/settings', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const settingKey = `reminder_settings_${req.user.user_id}`;
    const result = await query(
      `SELECT setting_value FROM system_settings WHERE setting_key = $1 LIMIT 1`,
      [settingKey]
    );
    const defaults = {
      attendance_reminder_time: '08:00',
      progress_reminder_day: 'Friday',
      auto_send: true
    };
    let parsed = defaults;
    if (result.rows.length > 0 && result.rows[0].setting_value) {
      try {
        parsed = { ...defaults, ...JSON.parse(result.rows[0].setting_value) };
      } catch {
        parsed = defaults;
      }
    }
    return res.json({ success: true, data: parsed });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/notifications/coordinator/reminders/settings
 */
router.post('/coordinator/reminders/settings', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const { attendance_reminder_time, progress_reminder_day, auto_send } = req.body;
    const settingKey = `reminder_settings_${req.user.user_id}`;
    const payload = {
      attendance_reminder_time: attendance_reminder_time || '08:00',
      progress_reminder_day: progress_reminder_day || 'Friday',
      auto_send: auto_send !== undefined ? Boolean(auto_send) : true
    };
    await query(
      `INSERT INTO system_settings (setting_key, setting_value, updated_at, updated_by)
       VALUES ($1, $2, CURRENT_TIMESTAMP, $3)
       ON CONFLICT (setting_key) DO UPDATE SET
         setting_value = EXCLUDED.setting_value,
         updated_at = CURRENT_TIMESTAMP,
         updated_by = EXCLUDED.updated_by`,
      [settingKey, JSON.stringify(payload), req.user.user_id]
    );
    return res.json({
      success: true,
      message: 'Pengaturan pengingat berhasil disimpan.',
      data: payload
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/notifications/coordinator/reminders/run
 * Evaluates & dispatches automatic attendance reminders to active mentees who haven't checked in today WIB
 */
router.post('/coordinator/reminders/run', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const isAdmin = req.user.role === 'Administrator' || req.user.role_id === 3;
    const todayWib = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const settingKey = `reminder_settings_${req.user.user_id}`;
    const setRes = await query(`SELECT setting_value FROM system_settings WHERE setting_key = $1 LIMIT 1`, [settingKey]).catch(() => ({ rows: [] }));
    let cfg = { attendance_reminder_time: '08:00', progress_reminder_day: 'Friday', auto_send: true };
    if (setRes.rows[0]?.setting_value) {
      try { cfg = { ...cfg, ...JSON.parse(setRes.rows[0].setting_value) }; } catch {}
    }

    const menteesRes = isAdmin
      ? await query(
          `SELECT u.user_id, u.full_name
           FROM users u
           WHERE u.role_id = 1 AND LOWER(u.status) = 'aktif'
             AND NOT EXISTS (
               SELECT 1 FROM attendance_records a WHERE a.user_id = u.user_id AND a.attendance_date = $1::date
             )`,
          [todayWib]
        )
      : await query(
          `SELECT u.user_id, u.full_name
           FROM users u
           WHERE u.role_id = 1 AND u.coordinator_id = $1 AND LOWER(u.status) = 'aktif'
             AND NOT EXISTS (
               SELECT 1 FROM attendance_records a WHERE a.user_id = u.user_id AND a.attendance_date = $2::date
             )`,
          [req.user.user_id, todayWib]
        );

    const targets = menteesRes.rows || [];
    let sentCount = 0;
    const title = `Pengingat Presensi Harian (${todayWib})`;
    for (const m of targets) {
      const dup = await query(
        `SELECT 1 FROM notifications WHERE user_id = $1 AND title = $2 AND type = 'reminder' LIMIT 1`,
        [m.user_id, title]
      );
      if (dup.rows.length > 0) continue;
      await query(
        `INSERT INTO notifications (user_id, title, message, type, priority, due_date, is_read, created_at)
         VALUES ($1, $2, $3, 'reminder', 'high', $4, FALSE, CURRENT_TIMESTAMP)`,
        [
          m.user_id,
          title,
          `Halo ${m.full_name}, Anda tercatat belum mengisi presensi hari ini (${todayWib}). Mohon segera lakukan check-in (batas tepat waktu ${cfg.attendance_reminder_time || '08:00'} WIB).`,
          todayWib
        ]
      );
      sentCount++;
    }

    return res.json({
      success: true,
      sentCount,
      pendingAttendanceCount: targets.length,
      message: sentCount > 0
        ? `Pengingat presensi otomatis berhasil dikirim ke ${sentCount} peserta yang belum check-in hari ini.`
        : targets.length === 0
        ? 'Seluruh anak didik aktif sudah mengisi presensi hari ini.'
        : `Pengingat presensi hari ini sudah pernah dikirim sebelumnya ke ${targets.length} peserta.`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ========================================================
// ADMIN BROADCAST
// ========================================================

/**
 * POST /api/notifications/admin/broadcast/send
 */
router.post('/admin/broadcast/send', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { title, message, content, priority, target, start_at, end_at, show_on_login, display_mode } = req.body;
    const msgTitle = title || 'Pengumuman Penting';
    const msgContent = message || content || '';
    const targetGroup = target || 'all';

    let userSql = `SELECT user_id FROM users WHERE status = 'Aktif'`;
    if (targetGroup === 'participants') {
      userSql += ` AND role_id = 1`;
    } else if (targetGroup === 'coordinators') {
      userSql += ` AND role_id = 2`;
    }

    const recipients = await query(userSql);
    const parsedStartMs = start_at ? new Date(start_at).getTime() : NaN;
    const isFutureScheduled = Number.isFinite(parsedStartMs) && parsedStartMs > Date.now() + 60 * 1000;

    // Only dispatch inbox notifications immediately if broadcast is active now (not future-scheduled)
    if (!isFutureScheduled) {
      for (const u of recipients.rows) {
        await query(
          `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
           VALUES ($1, $2, $3, 'broadcast', COALESCE($4, 'Biasa'), FALSE, CURRENT_TIMESTAMP)`,
          [u.user_id, msgTitle, msgContent, priority]
        );
      }
    }

    // Record in broadcast_messages table with duration, display_mode, and persistent login settings
    const broadcastResult = await query(
      `INSERT INTO broadcast_messages (
        sender_id, title, content, priority, target_role,
        start_at, end_at, show_on_login, is_active, display_mode, sent_at
      )
      VALUES ($1, $2, $3, COALESCE($4, 'Biasa'), $5, COALESCE($6, CURRENT_TIMESTAMP), $7, COALESCE($8, TRUE), TRUE, COALESCE($9, 'toast'), CURRENT_TIMESTAMP)
      RETURNING *`,
      [
        req.user.user_id, 
        msgTitle, 
        msgContent, 
        priority || 'Biasa', 
        targetGroup,
        start_at || null,
        end_at || null,
        show_on_login !== undefined ? Boolean(show_on_login) : true,
        display_mode || (priority === 'Biasa' ? 'toast' : 'modal')
      ]
    );

    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'BROADCAST_SENT',
      description: `Admin ${isFutureScheduled ? 'menjadwalkan' : 'mengirim'} broadcast: "${msgTitle}" (Prioritas: ${priority || 'Biasa'}, Target: ${targetGroup})`
    });

    return res.json({
      success: true,
      message: isFutureScheduled
        ? `Broadcast berhasil dijadwalkan untuk ${recipients.rows.length} penerima mulai ${new Date(parsedStartMs).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB.`
        : `Broadcast berhasil dikirim ke ${recipients.rows.length} penerima.`,
      data: broadcastResult.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/notifications/admin/broadcast/:id
 */
router.delete('/admin/broadcast/:id', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const { id } = req.params;
    const existingRes = await query(`SELECT title, content FROM broadcast_messages WHERE broadcast_id = $1`, [id]);
    const existing = existingRes.rows[0];
    await query(`DELETE FROM broadcast_dismissals WHERE broadcast_id = $1`, [id]).catch(() => {});
    await query(`DELETE FROM broadcast_messages WHERE broadcast_id = $1`, [id]);
    if (existing) {
      await query(
        `DELETE FROM notifications WHERE type = 'broadcast' AND title = $1 AND message = $2`,
        [existing.title, existing.content]
      ).catch(() => {});
    }
    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'BROADCAST_DELETED',
      description: `Admin menghapus broadcast pesan ID: ${id}${existing?.title ? ` ("${existing.title}")` : ''}`
    });
    return res.json({
      success: true,
      message: 'Pesan siaran dan notifikasi terkait berhasil dihapus.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/notifications/admin/broadcast/history
 */
router.get('/admin/broadcast/history', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const result = await query(
      `SELECT b.*, u.full_name as sender_name
       FROM broadcast_messages b
       LEFT JOIN users u ON b.sender_id = u.user_id
       ORDER BY b.sent_at DESC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/notifications/broadcasts/active
 * Used by participants, coordinators to display popup toast / center modal.
 * Admin should NEVER receive this popup broadcast.
 */
router.get('/broadcasts/active', authenticateToken, async (req, res) => {
  try {
    const roleId = req.user.role_id;
    const roleName = (req.user.role_name || req.user.role || '').toLowerCase();
    const userId = req.user.user_id;

    // Administrator manages broadcasts rather than receiving participant/coordinator popups
    if (roleId === 3 || roleName.includes('admin')) {
      return res.json({ success: true, data: [] });
    }

    let targetFilter = `(b.target_role = 'all'`;
    if (roleId === 1 || roleName.includes('peserta')) {
      targetFilter += ` OR b.target_role = 'participants')`;
    } else if (roleId === 2 || roleName.includes('koordinator')) {
      targetFilter += ` OR b.target_role = 'coordinators')`;
    } else {
      targetFilter += `)`;
    }

    const sql = `
      SELECT b.*
      FROM broadcast_messages b
      WHERE b.is_active = TRUE
        AND ${targetFilter}
        AND (b.start_at IS NULL OR b.start_at <= CURRENT_TIMESTAMP)
        AND (b.end_at IS NULL OR b.end_at >= CURRENT_TIMESTAMP)
        AND (
          b.show_on_login = TRUE
          OR NOT EXISTS (
            SELECT 1 FROM broadcast_dismissals bd 
            WHERE bd.broadcast_id = b.broadcast_id AND bd.user_id = $1
          )
        )
      ORDER BY 
        CASE 
          WHEN b.priority = 'Sangat Penting' THEN 1
          ELSE 2
        END,
        b.sent_at DESC
      LIMIT 5
    `;

    const result = await query(sql, [userId]);
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/notifications/broadcasts/:id/dismiss
 */
router.post('/broadcasts/:id/dismiss', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.user_id;
    await query(
      `INSERT INTO broadcast_dismissals (broadcast_id, user_id, dismissed_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (broadcast_id, user_id) DO UPDATE SET dismissed_at = CURRENT_TIMESTAMP`,
      [id, userId]
    );
    return res.json({ success: true, message: 'Broadcast ditutup.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

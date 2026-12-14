import { Router } from 'express';
import { query } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { logActivity } from '../utils/logger.js';

const router = Router();

const listScopedEvents = async (req, res) => {
  try {
    const isPeserta = req.user.role === 'Peserta' || req.user.role_id === 1;
    const sql = isPeserta
      ? `SELECT e.*, u.full_name as creator_name, b.batch_name
         FROM events e
         LEFT JOIN users u ON e.created_by = u.user_id
         LEFT JOIN batches b ON e.batch_id = b.batch_id
         WHERE e.batch_id IS NULL
            OR e.batch_id IN (SELECT batch_id FROM user_batches WHERE user_id = $1)
         ORDER BY e.start_datetime ASC`
      : `SELECT e.*, u.full_name as creator_name, b.batch_name
         FROM events e
         LEFT JOIN users u ON e.created_by = u.user_id
         LEFT JOIN batches b ON e.batch_id = b.batch_id
         ORDER BY e.start_datetime ASC`;
    const result = await query(sql, isPeserta ? [req.user.user_id] : []);

    return res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/events/participant
 */
router.get('/participant', authenticateToken, listScopedEvents);

/**
 * GET /api/events
 */
router.get('/', authenticateToken, listScopedEvents);

/**
 * POST /api/events
 */
router.post('/', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const { batch_id, event_title, event_description, start_datetime, end_datetime } = req.body;

    if (!event_title || !start_datetime || !end_datetime) {
      return res.status(400).json({
        success: false,
        message: 'Judul event, waktu mulai, dan waktu selesai wajib diisi.'
      });
    }

    if (new Date(end_datetime) < new Date(start_datetime)) {
      return res.status(400).json({
        success: false,
        message: 'Waktu selesai tidak boleh lebih awal dari waktu mulai.'
      });
    }

    let resolvedBatchId = batch_id ? parseInt(batch_id, 10) : null;
    if (!Number.isInteger(resolvedBatchId) || resolvedBatchId <= 0) {
      const bRes = await query(
        `SELECT batch_id FROM batches
         ORDER BY CASE WHEN LOWER(COALESCE(status, '')) = 'aktif' THEN 0 ELSE 1 END,
                  start_date DESC NULLS LAST, batch_id DESC
         LIMIT 1`
      );
      resolvedBatchId = bRes.rows[0]?.batch_id || null;
    }

    const result = await query(
      `INSERT INTO events (batch_id, event_title, event_description, start_datetime, end_datetime, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
       RETURNING *`,
      [resolvedBatchId, String(event_title).trim(), event_description ? String(event_description).trim() : null, start_datetime, end_datetime, req.user.user_id]
    );

    const eventData = result.rows[0];

    // Format display date (WIB)
    const dStr = new Date(start_datetime).toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta'
    });

    // Notify coordinators + active participants in the target batch (or all active participants if global)
    const targetUsers = resolvedBatchId
      ? await query(
          `SELECT DISTINCT u.user_id
           FROM users u
           LEFT JOIN user_batches ub ON u.user_id = ub.user_id
           WHERE u.status = 'Aktif' AND u.user_id != $1
             AND (u.role_id = 2 OR (u.role_id = 1 AND ub.batch_id = $2))`,
          [req.user.user_id, resolvedBatchId]
        )
      : await query(
          `SELECT user_id FROM users WHERE role_id IN (1, 2) AND status = 'Aktif' AND user_id != $1`,
          [req.user.user_id]
        );
    const targetIds = targetUsers.rows.map((u) => u.user_id);
    if (targetIds.length > 0) {
      await query(
        `INSERT INTO notifications (user_id, title, message, type, priority, due_date, is_read, created_at)
         SELECT uid, $2, $3, 'event', 'medium', $4::date, FALSE, CURRENT_TIMESTAMP
         FROM UNNEST($1::int[]) AS uid`,
        [
          targetIds,
          `Agenda Baru: ${String(event_title).trim()}`,
          `Jadwal kegiatan baru dijadwalkan pada ${dStr}.${event_description ? ` Deskripsi: ${event_description}` : ''}`,
          new Date(start_datetime).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
        ]
      ).catch((err) => console.warn('Event broadcast notice:', err.message));
    }

    await logActivity({
      req,
      action: 'EVENT_CREATED',
      description: `Menambahkan agenda baru: ${event_title} (${dStr})`
    });

    return res.status(201).json({
      success: true,
      message: 'Event berhasil dibuat dan notifikasi telah disiarkan ke koordinator & peserta.',
      data: eventData
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/events/:id
 */
router.put('/:id', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const eventId = parseInt(req.params.id, 10);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({ success: false, message: 'ID event tidak valid.' });
    }
    const { batch_id, event_title, event_description, start_datetime, end_datetime } = req.body;

    const existing = await query(`SELECT event_id, created_by FROM events WHERE event_id = $1`, [eventId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan.' });
    }
    if ((req.user.role === 'Koordinator' || req.user.role_id === 2) && existing.rows[0].created_by !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat mengubah event buatan Anda sendiri.' });
    }

    if (start_datetime && end_datetime && new Date(end_datetime) < new Date(start_datetime)) {
      return res.status(400).json({ success: false, message: 'Waktu selesai tidak boleh lebih awal dari waktu mulai.' });
    }

    const result = await query(
      `UPDATE events
       SET batch_id = COALESCE($1, batch_id),
           event_title = COALESCE($2, event_title),
           event_description = $3,
           start_datetime = COALESCE($4, start_datetime),
           end_datetime = COALESCE($5, end_datetime)
       WHERE event_id = $6
       RETURNING *`,
      [batch_id ? parseInt(batch_id, 10) : null, event_title ? String(event_title).trim() : null, event_description !== undefined ? (String(event_description).trim() || null) : null, start_datetime || null, end_datetime || null, eventId]
    );

    await logActivity({
      req,
      action: 'EVENT_UPDATED',
      description: `Memperbarui agenda: ${event_title || eventId}`
    });

    return res.json({
      success: true,
      message: 'Event berhasil diperbarui.',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/events/:id
 */
router.delete('/:id', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const eventId = parseInt(req.params.id, 10);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({ success: false, message: 'ID event tidak valid.' });
    }
    const existing = await query(`SELECT event_id, created_by FROM events WHERE event_id = $1`, [eventId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan.' });
    }
    if ((req.user.role === 'Koordinator' || req.user.role_id === 2) && existing.rows[0].created_by !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Akses dilarang. Anda hanya dapat menghapus event buatan Anda sendiri.' });
    }
    await query(`DELETE FROM events WHERE event_id = $1`, [eventId]);
    await logActivity({
      req,
      action: 'EVENT_DELETED',
      description: `Menghapus agenda ID ${eventId}`
    });
    return res.json({ success: true, message: 'Event berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

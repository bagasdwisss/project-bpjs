// server/routes/forum.js
import { Router } from 'express';
import { query } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { logActivity } from '../utils/logger.js';

const router = Router();

/**
 * GET /api/forum/topics
 */
router.get('/topics', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT t.topic_id, t.topic_name, t.description, t.created_by, t.is_sticky, t.created_at,
              u.full_name as author, r.role_name as author_role,
              (SELECT COUNT(*)::int FROM forum_messages m WHERE m.topic_id = t.topic_id) as replies,
              COALESCE((SELECT MAX(m.created_at) FROM forum_messages m WHERE m.topic_id = t.topic_id), t.created_at) as last_activity
       FROM forum_topics t
       LEFT JOIN users u ON t.created_by = u.user_id
       LEFT JOIN roles r ON u.role_id = r.role_id
       ORDER BY t.is_sticky DESC, last_activity DESC`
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
 * POST /api/forum/topics
 */
router.post('/topics', authenticateToken, async (req, res) => {
  try {
    const { topic_name, title, description, content, is_sticky } = req.body;
    const tName = String(topic_name || title || '').trim();
    const tDesc = String(description || content || '').trim();

    if (!tName) {
      return res.status(400).json({ success: false, message: 'Judul topik forum wajib diisi.' });
    }

    const canPin = req.user.role === 'Koordinator' || req.user.role === 'Administrator' || req.user.role_id === 2 || req.user.role_id === 3;
    const stickyFlag = canPin ? Boolean(is_sticky) : false;

    const result = await query(
      `INSERT INTO forum_topics (topic_name, description, created_by, is_sticky, created_at)
       VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
       RETURNING *`,
      [tName, tDesc, req.user.user_id, stickyFlag]
    );

    const createdTopic = result.rows[0];

    // If initial content was provided, create first message
    if (tDesc) {
      await query(
        `INSERT INTO forum_messages (topic_id, user_id, message_content, created_at)
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)`,
        [createdTopic.topic_id, req.user.user_id, tDesc]
      );
    }

    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'FORUM_TOPIC_CREATED',
      description: `Membuat topik forum baru: ${tName}`
    });

    return res.status(201).json({
      success: true,
      message: 'Topik forum berhasil dibuat.',
      data: {
        ...createdTopic,
        author: req.user.full_name || 'Pengguna',
        author_role: req.user.role || 'Peserta',
        replies: tDesc ? 1 : 0,
        last_activity: createdTopic.created_at
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/forum/topics/:id/pin
 * Toggle pin / sticky topic (Koordinator & Administrator)
 */
router.put('/topics/:id/pin', authenticateToken, requireRole('Koordinator', 'Administrator'), async (req, res) => {
  try {
    const topicId = parseInt(req.params.id, 10);
    if (!Number.isInteger(topicId) || topicId <= 0) {
      return res.status(400).json({ success: false, message: 'ID topik tidak valid.' });
    }

    const existing = await query(`SELECT topic_id, topic_name, is_sticky FROM forum_topics WHERE topic_id = $1`, [topicId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Topik forum tidak ditemukan.' });
    }

    const nextSticky = req.body?.is_sticky !== undefined ? Boolean(req.body.is_sticky) : !existing.rows[0].is_sticky;
    const upd = await query(
      `UPDATE forum_topics SET is_sticky = $1 WHERE topic_id = $2 RETURNING *`,
      [nextSticky, topicId]
    );

    await logActivity({
      user_id: req.user.user_id,
      action: nextSticky ? 'FORUM_TOPIC_PINNED' : 'FORUM_TOPIC_UNPINNED',
      description: `${nextSticky ? 'Menyematkan' : 'Melepas sematan'} topik forum: ${existing.rows[0].topic_name}`
    });

    return res.json({
      success: true,
      message: nextSticky ? 'Topik berhasil disematkan di urutan teratas.' : 'Sematan topik dilepas.',
      data: upd.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/forum/topics/:id
 * Author, Koordinator, or Administrator deletes a topic
 */
router.delete('/topics/:id', authenticateToken, async (req, res) => {
  try {
    const topicId = parseInt(req.params.id, 10);
    if (!Number.isInteger(topicId) || topicId <= 0) {
      return res.status(400).json({ success: false, message: 'ID topik tidak valid.' });
    }

    const existing = await query(`SELECT topic_id, topic_name, created_by FROM forum_topics WHERE topic_id = $1`, [topicId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Topik forum tidak ditemukan.' });
    }

    const isPrivileged =
      req.user.role === 'Koordinator' ||
      req.user.role === 'Administrator' ||
      req.user.role_id === 2 ||
      req.user.role_id === 3;
    if (!isPrivileged && Number(existing.rows[0].created_by) !== Number(req.user.user_id)) {
      return res.status(403).json({ success: false, message: 'Anda hanya dapat menghapus topik yang Anda buat sendiri.' });
    }

    await query(`DELETE FROM forum_messages WHERE topic_id = $1`, [topicId]);
    await query(`DELETE FROM forum_topics WHERE topic_id = $1`, [topicId]);

    await logActivity({
      user_id: req.user.user_id,
      action: 'FORUM_TOPIC_DELETED',
      description: `Menghapus topik forum: ${existing.rows[0].topic_name}`
    });

    return res.json({ success: true, message: 'Topik forum berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/forum/topics/:id/messages
 */
router.get('/topics/:id/messages', authenticateToken, async (req, res) => {
  try {
    const topicId = parseInt(req.params.id, 10);
    if (!Number.isInteger(topicId) || topicId <= 0) {
      return res.status(400).json({ success: false, message: 'ID topik tidak valid.' });
    }

    const topicCheck = await query(`SELECT topic_id FROM forum_topics WHERE topic_id = $1`, [topicId]);
    if (topicCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Topik forum tidak ditemukan.' });
    }

    const messages = await query(
      `SELECT m.message_id, m.topic_id, m.user_id, m.message_content, m.created_at,
              u.full_name as author_name, r.role_name as author_role
       FROM forum_messages m
       JOIN users u ON m.user_id = u.user_id
       JOIN roles r ON u.role_id = r.role_id
       WHERE m.topic_id = $1
       ORDER BY m.created_at ASC`,
      [topicId]
    );

    return res.json({
      success: true,
      data: messages.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/forum/topics/:id/messages
 */
router.post('/topics/:id/messages', authenticateToken, async (req, res) => {
  try {
    const topicId = parseInt(req.params.id, 10);
    if (!Number.isInteger(topicId) || topicId <= 0) {
      return res.status(400).json({ success: false, message: 'ID topik tidak valid.' });
    }

    const topicCheck = await query(`SELECT topic_id, topic_name, created_by FROM forum_topics WHERE topic_id = $1`, [topicId]);
    if (topicCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Topik forum tidak ditemukan.' });
    }

    const { message_content, content, message } = req.body;
    const bodyText = String(message_content || content || message || '').trim();

    if (!bodyText) {
      return res.status(400).json({ success: false, message: 'Pesan tidak boleh kosong.' });
    }

    const result = await query(
      `INSERT INTO forum_messages (topic_id, user_id, message_content, created_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       RETURNING *`,
      [topicId, req.user.user_id, bodyText]
    );

    const messageWithUser = await query(
      `SELECT m.*, u.full_name as author_name, r.role_name as author_role
       FROM forum_messages m
       JOIN users u ON m.user_id = u.user_id
       JOIN roles r ON u.role_id = r.role_id
       WHERE m.message_id = $1`,
      [result.rows[0].message_id]
    );

    // Notify topic author when someone else replies
    const topicRow = topicCheck.rows[0];
    if (topicRow.created_by && Number(topicRow.created_by) !== Number(req.user.user_id)) {
      const senderLabel = `${req.user.full_name || 'Pengguna'} (${req.user.role || 'Pengguna'})`;
      await query(
        `INSERT INTO notifications (user_id, title, message, type, priority, is_read, created_at)
         VALUES ($1, $2, $3, 'announcement', 'low', FALSE, CURRENT_TIMESTAMP)`,
        [
          topicRow.created_by,
          `Balasan Forum: ${topicRow.topic_name}`,
          `${senderLabel} membalas topik diskusi Anda: "${bodyText.slice(0, 120)}${bodyText.length > 120 ? '...' : ''}"`
        ]
      ).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: 'Pesan berhasil dikirim.',
      data: messageWithUser.rows[0]
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/forum/messages/:messageId
 * Message author, Koordinator, or Administrator deletes a message
 */
router.delete('/messages/:messageId', authenticateToken, async (req, res) => {
  try {
    const messageId = parseInt(req.params.messageId, 10);
    if (!Number.isInteger(messageId) || messageId <= 0) {
      return res.status(400).json({ success: false, message: 'ID pesan tidak valid.' });
    }

    const existing = await query(`SELECT message_id, user_id FROM forum_messages WHERE message_id = $1`, [messageId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pesan tidak ditemukan.' });
    }

    const isPrivileged =
      req.user.role === 'Koordinator' ||
      req.user.role === 'Administrator' ||
      req.user.role_id === 2 ||
      req.user.role_id === 3;
    if (!isPrivileged && Number(existing.rows[0].user_id) !== Number(req.user.user_id)) {
      return res.status(403).json({ success: false, message: 'Anda hanya dapat menghapus pesan Anda sendiri.' });
    }

    await query(`DELETE FROM forum_messages WHERE message_id = $1`, [messageId]);
    return res.json({ success: true, message: 'Pesan berhasil dihapus.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

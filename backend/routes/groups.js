const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');
const router = express.Router();
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT g.id, g.name, g.description, g.created_by, g.created_at
       FROM \`groups\` g
       JOIN group_members gm ON g.id = gm.group_id
       WHERE gm.user_id = ?
       ORDER BY g.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Failed to fetch groups' });
  }
});
router.post('/', auth, async (req, res) => {
  const { name, description = '' } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Group name is required' });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      'INSERT INTO `groups` (name, description, created_by) VALUES (?, ?, ?)',
      [name.trim(), description.trim(), req.user.id]
    );
    await conn.query(
      'INSERT INTO group_members (group_id, user_id) VALUES (?, ?)',
      [result.insertId, req.user.id]
    );
    await conn.commit();
    res.status(201).json({
      id: result.insertId,
      name: name.trim(),
      description: description.trim(),
      created_by: req.user.id,
    });
  } catch {
    await conn.rollback();
    res.status(500).json({ error: 'Failed to create group' });
  } finally {
    conn.release();
  }
});

module.exports = router;

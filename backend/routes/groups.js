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

router.get('/:id/members', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email
       FROM group_members gm
       JOIN users u ON u.id = gm.user_id
       WHERE gm.group_id = ?`,
      [req.params.id]
    );
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Failed to fetch members' });
  }
});

router.post('/:id/members', auth, async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });
  try {
    const [users] = await pool.query(
      'SELECT id, name, email FROM users WHERE email = ?',
      [email.trim().toLowerCase()]
    );
    if (!users.length) return res.status(404).json({ error: 'User not found' });

    await pool.query(
      'INSERT IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)',
      [req.params.id, users[0].id]
    );
    res.status(201).json(users[0]);
  } catch {
    res.status(500).json({ error: 'Failed to add member' });
  }
});

module.exports = router;

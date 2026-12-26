const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');
const { computeSplits } = require('../utils/splits');
const router = express.Router();
router.get('/groups/:groupId/expenses', auth, async (req, res) => {
  try {
    const [expenses] = await pool.query(
      `SELECT e.id, e.group_id, e.paid_by, u.name AS paid_by_name,
              e.title, e.amount_paise, e.split_type, e.is_settlement, e.created_at
       FROM expenses e
       JOIN users u ON u.id = e.paid_by
       WHERE e.group_id = ?
       ORDER BY e.created_at DESC, e.id DESC`,
      [req.params.groupId]
    );
    if (!expenses.length) return res.json([]);
    const ids = expenses.map((e) => e.id);
    const [splits] = await pool.query(
      `SELECT s.expense_id, s.user_id, u.name, s.share_paise
       FROM splits s
       JOIN users u ON u.id = s.user_id
       WHERE s.expense_id IN (?)`,
      [ids]
    );
    const map = new Map();
    for (const s of splits) {
      const list = map.get(s.expense_id) || [];
      list.push(s);
      map.set(s.expense_id, list);
    }

    res.json(expenses.map((e) => ({ ...e, splits: map.get(e.id) || [] })));
  } catch {
    res.status(500).json({ error: 'Could not load expenses' });
  }
});
router.post('/groups/:groupId/expenses', auth, async (req, res) => {
  const { title, amountPaise, paidBy, splitType, memberIds, shares } = req.body;
  const payerId = paidBy || req.user.id;

  let computed;
  try {
    computed = computeSplits({ splitType, amountPaise, memberIds, shares });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [expRes] = await conn.query(
      `INSERT INTO expenses (group_id, paid_by, title, amount_paise, split_type)
       VALUES (?, ?, ?, ?, ?)`,
      [req.params.groupId, payerId, title.trim(), amountPaise, splitType]
    );

    const rows = computed.map((c) => [expRes.insertId, c.userId, c.sharePaise]);
    await conn.query('INSERT INTO splits (expense_id, user_id, share_paise) VALUES ?', [rows]);
    await conn.commit();

    res.status(201).json({ id: expRes.insertId, title: title.trim(), amount_paise: amountPaise, splits: computed });
  } catch {
    await conn.rollback();
    res.status(500).json({ error: 'Could not save expense' });
  } finally {
    conn.release();
  }
});
router.put('/expenses/:id', auth, async (req, res) => {
  const { title, amountPaise, paidBy, splitType, memberIds, shares } = req.body;

  let computed;
  try {
    computed = computeSplits({ splitType, amountPaise, memberIds, shares });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [found] = await conn.query('SELECT id FROM expenses WHERE id = ?', [req.params.id]);
    if (!found.length) {
      await conn.rollback();
      return res.status(404).json({ error: 'Expense not found' });
    }
    await conn.query(
      `UPDATE expenses SET title = ?, amount_paise = ?, paid_by = ?, split_type = ? WHERE id = ?`,
      [title.trim(), amountPaise, paidBy, splitType, req.params.id]
    );
    await conn.query('DELETE FROM splits WHERE expense_id = ?', [req.params.id]);

    const rows = computed.map((c) => [req.params.id, c.userId, c.sharePaise]);
    await conn.query('INSERT INTO splits (expense_id, user_id, share_paise) VALUES ?', [rows]);
    await conn.commit();

    res.json({ id: Number(req.params.id), updated: true });
  } catch {
    await conn.rollback();
    res.status(500).json({ error: 'Could not update expense' });
  } finally {
    conn.release();
  }
});
router.delete('/expenses/:id', auth, async (req, res) => {
  try {
    const [resDb] = await pool.query('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    if (!resDb.affectedRows) return res.status(404).json({ error: 'Expense not found' });
    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Could not delete expense' });
  }
});
module.exports = router;

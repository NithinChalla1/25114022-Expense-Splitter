import { useEffect, useState } from 'react';
import { apiRequest } from '../api';

const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
const toRupees = (paise) => (Number(paise || 0) / 100).toFixed(2);

export default function GroupExpenses({ group, currentUser, onBack }) {
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  const [editId, setEditId] = useState(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(currentUser.id);
  const [splitType, setSplitType] = useState('EQUAL');
  const [picked, setPicked] = useState([]);
  const [shares, setShares] = useState({});

  async function refresh() {
    setError('');
    try {
      const [m, e] = await Promise.all([
        apiRequest(`/groups/${group.id}/members`),
        apiRequest(`/groups/${group.id}/expenses`),
      ]);
      setMembers(m);
      setExpenses(e);
      setPicked((prev) => (prev.length ? prev : m.map((u) => u.id)));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    refresh();
  }, [group.id]);

  function resetForm() {
    setEditId(null);
    setTitle('');
    setAmount('');
    setPaidBy(currentUser.id);
    setSplitType('EQUAL');
    setPicked(members.map((u) => u.id));
    setShares({});
  }

  async function addMember(e) {
    e.preventDefault();
    setError('');
    try {
      const user = await apiRequest(`/groups/${group.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMembers((prev) => (prev.some((u) => u.id === user.id) ? prev : [...prev, user]));
      setPicked((prev) => (prev.includes(user.id) ? prev : [...prev, user.id]));
      setEmail('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveExpense(e) {
    e.preventDefault();
    setError('');

    const sharePayload = {};
    for (const id of picked) {
      if (splitType === 'EXACT') sharePayload[id] = toPaise(shares[id] || 0);
      if (splitType === 'PERCENTAGE') sharePayload[id] = Number(shares[id] || 0);
    }

    const payload = {
      title,
      amountPaise: toPaise(amount),
      paidBy: Number(paidBy),
      splitType,
      memberIds: picked,
      shares: sharePayload,
    };

    try {
      const path = editId ? `/expenses/${editId}` : `/groups/${group.id}/expenses`;
      const method = editId ? 'PUT' : 'POST';
      await apiRequest(path, { method, body: JSON.stringify(payload) });
      resetForm();
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function startEdit(exp) {
    setEditId(exp.id);
    setTitle(exp.title);
    setAmount(toRupees(exp.amount_paise));
    setPaidBy(exp.paid_by);
    setSplitType(exp.split_type);
    setPicked(exp.splits.map((s) => s.user_id));

    const next = {};
    for (const s of exp.splits) {
      if (exp.split_type === 'EXACT') next[s.user_id] = toRupees(s.share_paise);
    }
    setShares(next);
  }

  async function removeExpense(id) {
    setError('');
    try {
      await apiRequest(`/expenses/${id}`, { method: 'DELETE' });
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: '2rem auto', fontFamily: 'sans-serif' }}>
      <button onClick={onBack}>Back to groups</button>
      <h2>{group.name}</h2>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      <form onSubmit={addMember} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input
          type="email"
          placeholder="Friend's email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button type="submit">Add to group</button>
      </form>

      <form onSubmit={saveExpense} style={{ border: '1px solid #ddd', padding: 16, borderRadius: 8, marginBottom: 24 }}>
        <h3>{editId ? 'Edit expense' : 'Add expense'}</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <input placeholder="What was it for?" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <input type="number" step="0.01" min="0.01" placeholder="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>Paid by {m.name}</option>
            ))}
          </select>
          <select value={splitType} onChange={(e) => setSplitType(e.target.value)}>
            <option value="EQUAL">Equal</option>
            <option value="EXACT">Exact (₹)</option>
            <option value="PERCENTAGE">Percentage (%)</option>
          </select>
        </div>

        <div style={{ marginBottom: 12 }}>
          {members.map((m) => {
            const active = picked.includes(m.id);
            return (
              <div key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                <label>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) =>
                      setPicked((prev) =>
                        e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                      )
                    }
                  />{' '}
                  {m.name}
                </label>
                {active && splitType !== 'EQUAL' && (
                  <input
                    type="number"
                    step="0.01"
                    placeholder={splitType === 'EXACT' ? '₹ share' : '% share'}
                    value={shares[m.id] ?? ''}
                    onChange={(e) => setShares((prev) => ({ ...prev, [m.id]: e.target.value }))}
                    style={{ width: 100 }}
                  />
                )}
              </div>
            );
          })}
        </div>

        <button type="submit">{editId ? 'Update' : 'Save expense'}</button>
        {editId && (
          <button type="button" onClick={resetForm} style={{ marginLeft: 8 }}>
            Cancel
          </button>
        )}
      </form>

      <h3>History</h3>
      {!expenses.length ? (
        <p>Nothing logged here yet.</p>
      ) : (
        expenses.map((exp) => (
          <div key={exp.id} style={{ border: '1px solid #e5e5e5', borderRadius: 6, padding: 12, marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>{exp.title}</strong>
              <span>₹{toRupees(exp.amount_paise)} ({exp.split_type})</span>
            </div>
            <div style={{ fontSize: 13, color: '#555', marginTop: 4 }}>
              Paid by {exp.paid_by_name} · {exp.splits.map((s) => `${s.name} ₹${toRupees(s.share_paise)}`).join(', ')}
            </div>
            <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
              <button onClick={() => startEdit(exp)}>Edit</button>
              <button onClick={() => removeExpense(exp.id)}>Delete</button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

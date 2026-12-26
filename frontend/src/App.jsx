import { useEffect, useState } from 'react';
import { apiRequest } from './api';
import GroupExpenses from './components/GroupExpenses';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');

  const [groups, setGroups] = useState([]);
  const [groupForm, setGroupForm] = useState({ name: '', description: '' });
  const [activeGroup, setActiveGroup] = useState(null);

  useEffect(() => {
    if (!user) return;
    apiRequest('/groups')
      .then(setGroups)
      .catch((err) => setError(err.message));
  }, [user]);

  async function handleAuth(e) {
    e.preventDefault();
    setError('');
    try {
      const path = isLogin ? '/auth/login' : '/auth/signup';
      const payload = isLogin
        ? { email: form.email, password: form.password }
        : form;
      const data = await apiRequest(path, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setUser(data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateGroup(e) {
    e.preventDefault();
    setError('');
    try {
      const created = await apiRequest('/groups', {
        method: 'POST',
        body: JSON.stringify(groupForm),
      });
      setGroups((prev) => [created, ...prev]);
      setGroupForm({ name: '', description: '' });
    } catch (err) {
      setError(err.message);
    }
  }

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setGroups([]);
    setActiveGroup(null);
  }

  if (!user) {
    return (
      <div style={{ maxWidth: 400, margin: '4rem auto', fontFamily: 'sans-serif' }}>
        <h2>{isLogin ? 'Log in' : 'Sign up'}</h2>
        {error && <p style={{ color: 'crimson' }}>{error}</p>}

        <form onSubmit={handleAuth} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!isLogin && (
            <input
              placeholder="Your name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          )}
          <input
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
          <button type="submit">{isLogin ? 'Log in' : 'Create account'}</button>
        </form>

        <p style={{ marginTop: 12 }}>
          {isLogin ? 'Need an account? ' : 'Already have one? '}
          <button
            type="button"
            onClick={() => {
              setIsLogin((prev) => !prev);
              setError('');
            }}
          >
            {isLogin ? 'Sign up' : 'Log in'}
          </button>
        </p>
      </div>
    );
  }

  if (activeGroup) {
    return (
      <GroupExpenses
        group={activeGroup}
        currentUser={user}
        onBack={() => setActiveGroup(null)}
      />
    );
  }

  return (
    <div style={{ maxWidth: 640, margin: '2rem auto', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Hi, {user.name}</h2>
        <button onClick={logout}>Log out</button>
      </div>

      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      <form onSubmit={handleCreateGroup} style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        <input
          placeholder="Group name (e.g. Room 204)"
          value={groupForm.name}
          onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
          required
          style={{ flex: 1 }}
        />
        <input
          placeholder="Notes (optional)"
          value={groupForm.description}
          onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
          style={{ flex: 1 }}
        />
        <button type="submit">Create</button>
      </form>

      <h3>Your groups</h3>
      {!groups.length ? (
        <p>No groups yet—create one above.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {groups.map((g) => (
            <li
              key={g.id}
              onClick={() => setActiveGroup(g)}
              style={{
                border: '1px solid #ddd',
                borderRadius: 6,
                padding: 12,
                marginBottom: 8,
                cursor: 'pointer',
              }}
            >
              <strong>{g.name}</strong>
              {g.description && <p style={{ margin: '4px 0 0', color: '#555' }}>{g.description}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

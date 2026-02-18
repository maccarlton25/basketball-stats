import { useState, useEffect } from 'react';
import { getRoster, saveRoster, newId } from '../storage';

export default function RosterScreen() {
  const [roster, setRoster] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');

  useEffect(() => {
    setRoster(getRoster());
  }, []);

  function addPlayer() {
    if (!name.trim()) return;
    const updated = [...roster, { id: newId(), name: name.trim(), number: number.trim() }];
    setRoster(updated);
    saveRoster(updated);
    setName('');
    setNumber('');
    setShowAdd(false);
  }

  function removePlayer(id) {
    const updated = roster.filter((p) => p.id !== id);
    setRoster(updated);
    saveRoster(updated);
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Roster</h1>
        <button className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}>
          + Add
        </button>
      </div>

      {roster.length === 0 && (
        <div className="empty-state">
          <div className="empty-icon">👟</div>
          <h3>No players yet</h3>
          <p>Add players to your roster to start tracking.</p>
        </div>
      )}

      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {roster.map((p) => (
          <div key={p.id} className="player-card" style={{ cursor: 'default' }}>
            <div className="player-num">{p.number || '—'}</div>
            <div className="player-name">{p.name}</div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => removePlayer(p.id)}
              style={{ color: 'var(--red)', borderColor: 'var(--red)' }}
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="modal-overlay" onClick={() => setShowAdd(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div className="modal-title">Add Player</div>
            <div className="form-group">
              <label className="form-label">Name</label>
              <input
                className="form-input"
                placeholder="Player name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
                autoFocus
              />
            </div>
            <div className="form-group">
              <label className="form-label">Jersey # (optional)</label>
              <input
                className="form-input"
                placeholder="e.g. 23"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn btn-ghost btn-full" onClick={() => setShowAdd(false)}>Cancel</button>
              <button className="btn btn-primary btn-full" onClick={addPlayer}>Add Player</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

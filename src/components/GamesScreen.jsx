import { useState, useEffect } from 'react';
import { getGames, saveGame, deleteGame, getRoster, newId, emptyStats } from '../storage';

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function gameScore(game) {
  if (!game.stats) return 0;
  return Object.values(game.stats).reduce((sum, s) => sum + (s.pts || 0), 0);
}

export default function GamesScreen({ onOpenGame, onViewStats, activeGameId }) {
  const [games, setGames] = useState([]);
  const [showNew, setShowNew] = useState(false);
  const [opponent, setOpponent] = useState('');
  const [location, setLocation] = useState('');
  const [roster, setRoster] = useState([]);

  useEffect(() => {
    setGames(getGames().slice().reverse());
    setRoster(getRoster());
  }, []);

  function createGame() {
    const game = {
      id: newId(),
      date: new Date().toISOString(),
      opponent: opponent.trim() || 'Opponent',
      location: location.trim(),
      status: 'active',
      opponentScore: 0,
      players: roster.map((p) => ({ playerId: p.id, isOnCourt: false })),
      stats: Object.fromEntries(roster.map((p) => [p.id, emptyStats()])),
      log: [],
      subs: [],
    };
    saveGame(game);
    setGames(getGames().slice().reverse());
    setShowNew(false);
    setOpponent('');
    setLocation('');
    onOpenGame(game.id);
  }

  function handleDelete(id, e) {
    e.stopPropagation();
    if (!window.confirm('Delete this game?')) return;
    deleteGame(id);
    setGames(getGames().slice().reverse());
  }

  function statusChip(game) {
    if (game.id === activeGameId) return <span className="chip chip-green">Live</span>;
    if (game.status === 'final') return <span className="chip chip-dim">Final</span>;
    if (game.status === 'halftime') return <span className="chip chip-orange">Halftime</span>;
    return <span className="chip chip-dim">Active</span>;
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Games</h1>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          + New Game
        </button>
      </div>

      {games.length === 0 && (
        <div className="empty-state">
          <div className="empty-icon">🏀</div>
          <h3>No games yet</h3>
          <p>Create a new game to start tracking.</p>
        </div>
      )}

      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {games.map((g) => {
          const ourScore = gameScore(g);
          return (
            <div
              key={g.id}
              style={{
                background: 'var(--surface)',
                border: `1.5px solid ${g.id === activeGameId ? 'var(--green)' : 'var(--border)'}`,
                borderRadius: '10px',
                padding: '14px',
                cursor: 'pointer',
              }}
              onClick={() => g.id === activeGameId ? onOpenGame(g.id) : onViewStats(g.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{formatDate(g.date)}</span>
                {statusChip(g)}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '4px' }}>
                <span style={{ fontFamily: 'Barlow Condensed', fontWeight: 800, fontSize: '32px' }}>
                  {ourScore}
                </span>
                <span style={{ color: 'var(--text-muted)', fontFamily: 'Barlow Condensed', fontSize: '20px' }}>—</span>
                <span style={{ fontFamily: 'Barlow Condensed', fontWeight: 800, fontSize: '32px', color: 'var(--text-dim)' }}>
                  {g.opponentScore || 0}
                </span>
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
                vs. <strong style={{ color: 'var(--text)' }}>{g.opponent}</strong>
                {g.location && ` · ${g.location}`}
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                {g.id === activeGameId ? (
                  <button className="btn btn-primary btn-sm" onClick={(e) => { e.stopPropagation(); onOpenGame(g.id); }}>
                    Continue
                  </button>
                ) : (
                  <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); onViewStats(g.id); }}>
                    View Stats
                  </button>
                )}
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ color: 'var(--red)', borderColor: 'var(--red)' }}
                  onClick={(e) => handleDelete(g.id, e)}
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {showNew && (
        <div className="modal-overlay" onClick={() => setShowNew(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div className="modal-title">New Game</div>
            {roster.length === 0 && (
              <div style={{ background: 'rgba(249,115,22,0.1)', border: '1px solid var(--accent)', borderRadius: '8px', padding: '10px 12px', marginBottom: '14px', fontSize: '13px', color: 'var(--accent)' }}>
                No players in roster. Add players first on the Roster tab.
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Opponent</label>
              <input
                className="form-input"
                placeholder="e.g. Red Team"
                value={opponent}
                onChange={(e) => setOpponent(e.target.value)}
                autoFocus
              />
            </div>
            <div className="form-group">
              <label className="form-label">Location (optional)</label>
              <input
                className="form-input"
                placeholder="e.g. Court 3"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn btn-ghost btn-full" onClick={() => setShowNew(false)}>Cancel</button>
              <button className="btn btn-primary btn-full" onClick={createGame} disabled={roster.length === 0}>
                Start Game
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

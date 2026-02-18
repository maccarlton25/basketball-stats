import { useState, useEffect, useCallback } from 'react';
import { getGame, saveGame, getRoster, emptyStats } from '../storage';

const ACTION_LABELS = {
  pts1: '+1 FT', pts2: '+2 FG', pts3: '+3', miss2: 'Miss FG', miss3: 'Miss 3PT', missft: 'Miss FT',
  reb: 'REB', ast: 'AST', to: 'TO', stl: 'STL', blk: 'BLK', fouls: 'FOUL',
};

function applyAction(stats, action) {
  const s = { ...stats };
  switch (action) {
    case 'pts1': s.pts += 1; s.ftMade += 1; s.ftAtt += 1; break;
    case 'pts2': s.pts += 2; s.fgMade += 1; s.fgAtt += 1; break;
    case 'pts3': s.pts += 3; s.fg3Made += 1; s.fg3Att += 1; s.fgMade += 1; s.fgAtt += 1; break;
    case 'miss2': s.fgAtt += 1; break;
    case 'miss3': s.fg3Att += 1; s.fgAtt += 1; break;
    case 'missft': s.ftAtt += 1; break;
    case 'reb': s.reb += 1; break;
    case 'ast': s.ast += 1; break;
    case 'to': s.to += 1; break;
    case 'stl': s.stl += 1; break;
    case 'blk': s.blk += 1; break;
    case 'fouls': s.fouls += 1; break;
  }
  return s;
}

function undoAction(stats, action) {
  const s = { ...stats };
  switch (action) {
    case 'pts1': s.pts = Math.max(0, s.pts - 1); s.ftMade = Math.max(0, s.ftMade - 1); s.ftAtt = Math.max(0, s.ftAtt - 1); break;
    case 'pts2': s.pts = Math.max(0, s.pts - 2); s.fgMade = Math.max(0, s.fgMade - 1); s.fgAtt = Math.max(0, s.fgAtt - 1); break;
    case 'pts3': s.pts = Math.max(0, s.pts - 3); s.fg3Made = Math.max(0, s.fg3Made - 1); s.fg3Att = Math.max(0, s.fg3Att - 1); s.fgMade = Math.max(0, s.fgMade - 1); s.fgAtt = Math.max(0, s.fgAtt - 1); break;
    case 'miss2': s.fgAtt = Math.max(0, s.fgAtt - 1); break;
    case 'miss3': s.fg3Att = Math.max(0, s.fg3Att - 1); s.fgAtt = Math.max(0, s.fgAtt - 1); break;
    case 'missft': s.ftAtt = Math.max(0, s.ftAtt - 1); break;
    case 'reb': s.reb = Math.max(0, s.reb - 1); break;
    case 'ast': s.ast = Math.max(0, s.ast - 1); break;
    case 'to': s.to = Math.max(0, s.to - 1); break;
    case 'stl': s.stl = Math.max(0, s.stl - 1); break;
    case 'blk': s.blk = Math.max(0, s.blk - 1); break;
    case 'fouls': s.fouls = Math.max(0, s.fouls - 1); break;
  }
  return s;
}

export default function LiveScreen({ gameId, onViewStats, onEndGame }) {
  const [game, setGame] = useState(null);
  const [roster, setRoster] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [flashId, setFlashId] = useState(null);
  const [showSub, setShowSub] = useState(false);
  // pendingSubs: { [playerId]: true = on court, false = bench }
  const [pendingSubs, setPendingSubs] = useState({});
  const [showLog, setShowLog] = useState(false);

  useEffect(() => {
    if (!gameId) return;
    const g = getGame(gameId);
    setGame(g);
    setRoster(getRoster());
    // Auto-select first on-court player
    if (g) {
      const first = g.players.find((p) => p.isOnCourt);
      if (first) setSelectedId(first.playerId);
    }
  }, [gameId]);

  const persist = useCallback((updated) => {
    setGame(updated);
    saveGame(updated);
  }, []);

  if (!gameId || !game) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🏀</div>
        <h3>No active game</h3>
        <p>Start a game from the Games tab.</p>
      </div>
    );
  }

  const playerById = Object.fromEntries(roster.map((p) => [p.id, p]));
  const onCourtIds = game.players.filter((p) => p.isOnCourt).map((p) => p.playerId);
  const benchIds = game.players.filter((p) => !p.isOnCourt).map((p) => p.playerId);
  const ourScore = Object.values(game.stats).reduce((sum, s) => sum + (s.pts || 0), 0);

  function logStat(action) {
    if (!selectedId) return;
    const entry = { timestamp: Date.now(), playerId: selectedId, action };
    const updated = {
      ...game,
      stats: {
        ...game.stats,
        [selectedId]: applyAction(game.stats[selectedId] || emptyStats(), action),
      },
      log: [...game.log, entry],
    };
    persist(updated);
    // Flash feedback
    setFlashId(selectedId);
    setTimeout(() => setFlashId(null), 350);
    // Haptic if available
    if (navigator.vibrate) navigator.vibrate(30);
  }

  function logOppScore(pts) {
    const entry = { timestamp: Date.now(), playerId: null, action: 'opp_pts', value: pts };
    persist({
      ...game,
      opponentScore: Math.max(0, (game.opponentScore || 0) + pts),
      log: [...game.log, entry],
    });
  }

  function undoLast() {
    if (!game.log.length) return;
    const last = game.log[game.log.length - 1];
    const updated = {
      ...game,
      stats: {
        ...game.stats,
        [last.playerId]: undoAction(game.stats[last.playerId] || emptyStats(), last.action),
      },
      log: game.log.slice(0, -1),
    };
    persist(updated);
  }

  function openSub() {
    // Initialise pending state from current game
    const init = {};
    for (const p of game.players) init[p.playerId] = p.isOnCourt;
    setPendingSubs(init);
    setShowSub(true);
  }

  function togglePending(id) {
    setPendingSubs((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function confirmSub() {
    const ts = Date.now();
    const stats = { ...game.stats };
    const newSubs = [];
    const players = game.players.map((p) => {
      const wasOn = p.isOnCourt;
      const willBeOn = !!pendingSubs[p.playerId];
      if (wasOn && !willBeOn) newSubs.push({ timestamp: ts, outId: p.playerId, inId: null });
      if (!wasOn && willBeOn) {
        newSubs.push({ timestamp: ts, outId: null, inId: p.playerId });
        if (!stats[p.playerId]) stats[p.playerId] = emptyStats();
      }
      return { ...p, isOnCourt: willBeOn };
    });
    persist({ ...game, players, stats, subs: [...game.subs, ...newSubs] });
    // If selected player was benched, deselect
    if (selectedId && pendingSubs[selectedId] === false) setSelectedId(null);
    setShowSub(false);
  }

  function setStatus(status) {
    persist({ ...game, status });
    if (status === 'final') {
      onViewStats(gameId);
    }
  }

  const lastEntry = game.log[game.log.length - 1];
  const lastLabel = lastEntry
    ? `${playerById[lastEntry.playerId]?.name || '?'} — ${ACTION_LABELS[lastEntry.action] || lastEntry.action}`
    : null;

  const pStats = (id) => game.stats[id] || emptyStats();

  return (
    <>
      {/* Score Bar */}
      <div className="score-bar">
        <div className="score-team">
          <div className="score-pts" style={{ color: 'var(--accent)' }}>{ourScore}</div>
          <div className="score-lbl">Us</div>
        </div>
        <div className="score-divider">—</div>
        <div className="score-opp-side">
          <div className="score-team">
            <div className="score-pts">{game.opponentScore || 0}</div>
            <div className="score-lbl">{game.opponent}</div>
          </div>
          <div className="score-opp-btns">
            <button className="score-opp-btn" style={{ color: 'var(--red)' }} onClick={() => logOppScore(-1)}>−1</button>
            {[1,2,3].map((n) => (
              <button key={n} className="score-opp-btn" onClick={() => logOppScore(n)}>+{n}</button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-end' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowLog(true)}>Log</button>
          <span className={`chip ${game.status === 'final' ? 'chip-dim' : game.status === 'halftime' ? 'chip-orange' : 'chip-green'}`}>
            {game.status === 'final' ? 'Final' : game.status === 'halftime' ? 'Half' : 'Live'}
          </span>
        </div>
      </div>

      {/* Undo bar */}
      <div className="undo-bar">
        <span>{lastLabel ? `Last: ${lastLabel}` : 'No actions yet'}</span>
        {lastLabel && (
          <button className="btn btn-ghost btn-sm" onClick={undoLast}>Undo</button>
        )}
      </div>

      {/* On-Court Players */}
      <div className="section-title">On Court ({onCourtIds.length})</div>
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {onCourtIds.length === 0 && (
          <div style={{ color: 'var(--text-dim)', fontSize: '13px', padding: '8px 0' }}>
            No players on court. Use the Sub button to put players in.
          </div>
        )}
        {onCourtIds.map((id) => {
          const p = playerById[id];
          if (!p) return null;
          const s = pStats(id);
          const isSelected = selectedId === id;
          return (
            <div
              key={id}
              className={`player-card ${isSelected ? 'selected' : ''} ${flashId === id ? 'flash' : ''}`}
              onClick={() => setSelectedId(isSelected ? null : id)}
            >
              <div className="player-num">{p.number || '—'}</div>
              <div className="player-name">{p.name}</div>
              <div className="player-stats-mini">
                <span><strong>{s.pts}</strong>p</span>
                <span><strong>{s.reb}</strong>r</span>
                <span><strong>{s.ast}</strong>a</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Stat Buttons */}
      <div style={{ padding: '12px 16px 0' }}>
        {!selectedId && (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', padding: '8px 0 12px' }}>
            Select a player to log stats
          </div>
        )}
        <div className="stat-grid">
          {[
            { key: 'pts1', label: 'FT', val: '+1' },
            { key: 'pts2', label: 'Field Goal', val: '+2', cls: 'pts2' },
            { key: 'pts3', label: '3-Pointer', val: '+3', cls: 'pts3' },
            { key: 'miss2',  label: 'Miss FG',  val: 'M2',  cls: 'miss' },
            { key: 'miss3',  label: 'Miss 3PT', val: 'M3',  cls: 'miss' },
            { key: 'missft', label: 'Miss FT',  val: 'MFT', cls: 'miss' },
            { key: 'reb', label: 'Rebound', val: 'REB' },
            { key: 'ast', label: 'Assist', val: 'AST' },
            { key: 'to', label: 'Turnover', val: 'TO' },
            { key: 'stl', label: 'Steal', val: 'STL' },
            { key: 'blk', label: 'Block', val: 'BLK' },
            { key: 'fouls', label: 'Foul', val: 'FOUL' },
          ].map(({ key, label, val, cls }) => (
            <button
              key={key}
              className={`stat-btn ${cls || ''}`}
              disabled={!selectedId}
              onClick={() => logStat(key)}
              style={{ opacity: selectedId ? 1 : 0.4 }}
            >
              <span className="stat-val">{val}</span>
              <span className="stat-lbl">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Bench */}
      {benchIds.length > 0 && (
        <>
          <div className="section-title">Bench ({benchIds.length})</div>
          <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {benchIds.map((id) => {
              const p = playerById[id];
              if (!p) return null;
              const s = pStats(id);
              return (
                <div key={id} className="player-card bench" style={{ cursor: 'default' }}>
                  <div className="player-num">{p.number || '—'}</div>
                  <div className="player-name">{p.name}</div>
                  <div className="player-stats-mini">
                    <span><strong>{s.pts}</strong>p</span>
                    <span><strong>{s.reb}</strong>r</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Action buttons */}
      <div style={{ padding: '14px 16px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button className="btn btn-secondary btn-sm" onClick={openSub}>
          Sub
        </button>
        {game.status === 'active' && (
          <button className="btn btn-secondary btn-sm" onClick={() => setStatus('halftime')}>
            Halftime
          </button>
        )}
        {game.status === 'halftime' && (
          <button className="btn btn-primary btn-sm" onClick={() => setStatus('active')}>
            2nd Half
          </button>
        )}
        <button className="btn btn-secondary btn-sm" onClick={() => onViewStats(gameId)}>
          Dashboard
        </button>
        {game.status !== 'final' && (
          <button className="btn btn-danger btn-sm" onClick={() => { if (window.confirm('End game?')) setStatus('final'); }}>
            End Game
          </button>
        )}
        {game.status === 'final' && (
          <button className="btn btn-ghost btn-sm" onClick={onEndGame}>
            Back to Games
          </button>
        )}
      </div>

      {/* Sub Modal — tap to toggle on/off court, multiple at once */}
      {showSub && (() => {
        const pendingOnCount = Object.values(pendingSubs).filter(Boolean).length;
        const changeCount = roster.filter((p) => {
          const orig = game.players.find((gp) => gp.playerId === p.id)?.isOnCourt ?? false;
          return !!pendingSubs[p.id] !== orig;
        }).length;
        return (
          <div className="modal-overlay" onClick={() => setShowSub(false)}>
            <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="modal-handle" />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <span className="modal-title" style={{ marginBottom: 0 }}>Lineup</span>
                <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                  {pendingOnCount} on court
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                {roster.map((p) => {
                  const isOn = !!pendingSubs[p.id];
                  return (
                    <div
                      key={p.id}
                      onClick={() => togglePending(p.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '12px 14px',
                        borderRadius: '10px',
                        border: `1.5px solid ${isOn ? 'var(--green)' : 'var(--border)'}`,
                        background: isOn ? 'rgba(34,197,94,0.1)' : 'var(--surface2)',
                        cursor: 'pointer',
                        transition: 'border-color 0.12s, background 0.12s',
                      }}
                    >
                      <span style={{ fontFamily: 'Barlow Condensed', fontSize: '24px', fontWeight: 800, color: isOn ? 'var(--green)' : 'var(--text-muted)', minWidth: '32px', textAlign: 'center' }}>
                        {p.number || '—'}
                      </span>
                      <span style={{ flex: 1, fontWeight: 600 }}>{p.name}</span>
                      <span style={{
                        fontFamily: 'Barlow Condensed',
                        fontSize: '13px', fontWeight: 700,
                        letterSpacing: '0.07em', textTransform: 'uppercase',
                        color: isOn ? 'var(--green)' : 'var(--text-muted)',
                      }}>
                        {isOn ? '▶ Court' : 'Bench'}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button className="btn btn-ghost btn-full" onClick={() => setShowSub(false)}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={confirmSub}>
                  {changeCount > 0 ? `Apply (${changeCount} change${changeCount !== 1 ? 's' : ''})` : 'Done'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Play Log Modal */}
      {showLog && (
        <div className="modal-overlay" onClick={() => setShowLog(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div className="modal-title">Play Log</div>
            {game.log.length === 0 && (
              <div style={{ color: 'var(--text-dim)', fontSize: '13px', textAlign: 'center', padding: '20px 0' }}>
                No actions logged yet.
              </div>
            )}
            {[...game.log].reverse().map((entry, i) => {
              const p = playerById[entry.playerId];
              const t = new Date(entry.timestamp);
              const timeStr = t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
              return (
                <div key={i} className="log-entry">
                  <span className="log-time">{timeStr}</span>
                  <span className="log-action">{p?.name || '?'}</span>
                  <span className="log-badge">{ACTION_LABELS[entry.action] || entry.action}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

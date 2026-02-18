import { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, Legend, LabelList,
  LineChart, Line,
} from 'recharts';
import { getGame, getGames, getRoster, emptyStats } from '../storage';

// ---- Helpers ----
function pct(made, att) {
  if (!att) return '—';
  return (made / att * 100).toFixed(0) + '%';
}
function pctNum(made, att) {
  return att ? Math.round(made / att * 100) : 0;
}
function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
function impactScore(s) {
  return +(s.pts + 1.2 * s.reb + 1.5 * s.ast + 2 * s.stl + 2 * s.blk - 1.5 * s.to).toFixed(1);
}
function firstName(name) { return name.split(' ')[0]; }

// ---- Chart colours (light-mode friendly) ----
const C = {
  orange:  '#e8600a',
  blue:    '#2563eb',
  green:   '#16a34a',
  teal:    '#0891b2',
  purple:  '#7c3aed',
  amber:   '#b45309',
  slate:   '#94a3b8',
  grid:    '#e0dfd8',
  tooltip: { bg: '#fff', border: '#e0dfd8' },
  text:    '#6b6878',
};

const TT = {
  contentStyle: { background: C.tooltip.bg, border: `1px solid ${C.tooltip.border}`, borderRadius: 7, fontSize: 12 },
  labelStyle: { color: '#1a1820', fontWeight: 600 },
  cursor: { fill: 'rgba(0,0,0,0.04)' },
};

// ---- +/- and lineup analytics ----

// Returns sorted event list combining log + subs
function sortedEvents(game) {
  return [
    ...(game.log  || []).map(e => ({ ...e, _type: 'stat' })),
    ...(game.subs || []).map(s => ({ timestamp: s.timestamp, _type: 'sub', outId: s.outId, inId: s.inId })),
  ].sort((a, b) => a.timestamp - b.timestamp);
}

// Per-player +/- by replaying events
function computePlusMinus(game) {
  const pm = {};
  const lineup = new Set();
  for (const ev of sortedEvents(game)) {
    if (ev._type === 'sub') {
      if (ev.outId) lineup.delete(ev.outId);
      if (ev.inId)  lineup.add(ev.inId);
    } else {
      let diff = 0;
      if (ev.action === 'pts1') diff = 1;
      else if (ev.action === 'pts2') diff = 2;
      else if (ev.action === 'pts3') diff = 3;
      else if (ev.action === 'opp_pts') diff = -(ev.value || 0);
      if (diff !== 0) {
        for (const pid of lineup) pm[pid] = (pm[pid] || 0) + diff;
      }
    }
  }
  return pm;
}

// Lineup stints — close a stint on every sub, accumulate net score per unique group
function computeLineups(game) {
  const lineup = new Set();
  const data   = {}; // lineupKey → { players, net, for, against, stints }
  let cur = { us: 0, opp: 0 };

  function closeStint() {
    if (lineup.size < 2) return;
    const key = [...lineup].sort().join('|');
    if (!data[key]) data[key] = { players: [...lineup], net: 0, for: 0, against: 0, stints: 0 };
    data[key].net     += cur.us - cur.opp;
    data[key].for     += cur.us;
    data[key].against += cur.opp;
    data[key].stints  += 1;
    cur = { us: 0, opp: 0 };
  }

  for (const ev of sortedEvents(game)) {
    if (ev._type === 'sub') {
      closeStint();
      if (ev.outId) lineup.delete(ev.outId);
      if (ev.inId)  lineup.add(ev.inId);
    } else if (ev._type === 'stat') {
      if      (ev.action === 'pts1')    cur.us  += 1;
      else if (ev.action === 'pts2')    cur.us  += 2;
      else if (ev.action === 'pts3')    cur.us  += 3;
      else if (ev.action === 'opp_pts') cur.opp += Math.max(0, ev.value || 0);
    }
  }
  closeStint();

  return Object.values(data).sort((a, b) => b.net - a.net);
}

// Team shooting totals
function computeTeamTotals(game) {
  return Object.values(game.stats || {}).reduce((acc, s) => {
    for (const k of Object.keys(acc)) acc[k] += (s[k] || 0);
    return acc;
  }, { pts: 0, reb: 0, ast: 0, to: 0, stl: 0, blk: 0, fouls: 0,
       fgMade: 0, fgAtt: 0, fg3Made: 0, fg3Att: 0, ftMade: 0, ftAtt: 0 });
}

// ---- Column defs ----
const COLS = [
  { key: 'pm',     label: '+/−', derived: true },
  { key: 'pts',    label: 'PTS' },
  { key: 'reb',    label: 'REB' },
  { key: 'ast',    label: 'AST' },
  { key: 'to',     label: 'TO' },
  { key: 'stl',    label: 'STL' },
  { key: 'blk',    label: 'BLK' },
  { key: 'fouls',  label: 'PF' },
  { key: 'fgPct',  label: 'FG%', derived: true },
  { key: 'fg3Pct', label: '3P%', derived: true },
  { key: 'ftPct',  label: 'FT%', derived: true },
];

function deriveRow(s) {
  return { ...s, fgPct: s.fgAtt ? s.fgMade/s.fgAtt : null, fg3Pct: s.fg3Att ? s.fg3Made/s.fg3Att : null, ftPct: s.ftAtt ? s.ftMade/s.ftAtt : null };
}
function fmtVal(key, s) {
  if (key === 'fgPct')  return pct(s.fgMade, s.fgAtt);
  if (key === 'fg3Pct') return pct(s.fg3Made, s.fg3Att);
  if (key === 'ftPct')  return pct(s.ftMade, s.ftAtt);
  if (key === 'pm') { const v = s.pm ?? 0; return v > 0 ? `+${v}` : `${v}`; }
  return s[key] ?? 0;
}
function numVal(key, s) {
  if (key === 'fgPct')  return s.fgAtt  ? s.fgMade/s.fgAtt   : 0;
  if (key === 'fg3Pct') return s.fg3Att ? s.fg3Made/s.fg3Att  : 0;
  if (key === 'ftPct')  return s.ftAtt  ? s.ftMade/s.ftAtt    : 0;
  if (key === 'pm')     return s.pm ?? 0;
  return s[key] || 0;
}

// ---- Chart Components ----
function ChartCard({ title, height = 170, children }) {
  return (
    <div className="chart-card">
      <div className="chart-card-title">{title}</div>
      <div style={{ height }}>{children}</div>
    </div>
  );
}

function ImpactList({ rows }) {
  if (!rows.length) return null;
  const max = Math.max(...rows.map(r => r.impact), 1);
  return (
    <div className="chart-card">
      <div className="chart-card-title">Impact Score <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(PTS + 1.2 REB + 1.5 AST + 2 STL + 2 BLK − 1.5 TO)</span></div>
      <div style={{ padding: '0 8px 8px' }}>
        {rows.map((r, i) => (
          <div key={r.pid} className="impact-row">
            <span className="impact-rank">{i + 1}</span>
            <span className="impact-name">{firstName(r.name)}</span>
            <div className="impact-bar-wrap">
              <div
                className="impact-bar"
                style={{
                  width: `${Math.max((r.impact / max) * 100, 2)}%`,
                  background: i === 0 ? C.orange : i === 1 ? C.blue : i === 2 ? C.green : C.slate,
                }}
              />
            </div>
            <span className="impact-score-val" style={{ color: i === 0 ? C.orange : 'var(--text)' }}>{r.impact}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---- Main Component ----
export default function StatsScreen({ gameId, onBack }) {
  const [game, setGame] = useState(null);
  const [roster, setRoster] = useState([]);
  const [sortCol, setSortCol] = useState('pts');
  const [sortDir, setSortDir] = useState(-1); // -1 = desc
  const [view, setView] = useState('game');
  const [allGames, setAllGames] = useState([]);
  const [seasonStats, setSeasonStats] = useState({});
  const [scoringTrend, setScoringTrend] = useState([]);

  useEffect(() => {
    const r = getRoster();
    setRoster(r);
    const games = getGames();
    setAllGames(games);

    // Season totals
    const totals = {};
    const counts = {};
    for (const g of games) {
      if (!g.stats) continue;
      for (const [pid, s] of Object.entries(g.stats)) {
        if (!totals[pid]) { totals[pid] = { ...emptyStats() }; counts[pid] = 0; }
        for (const k of Object.keys(emptyStats())) totals[pid][k] += s[k] || 0;
        counts[pid]++;
      }
    }
    setSeasonStats({ totals, counts });

    // Scoring trend: per-game PPG for each player (last 8 games)
    const recent = games.slice(-8);
    const trend = recent.map((g, i) => {
      const entry = { game: i + 1, date: formatDate(g.date) };
      for (const pid of Object.keys(g.stats || {})) {
        entry[pid] = g.stats[pid]?.pts || 0;
      }
      return entry;
    });
    setScoringTrend(trend);

    if (gameId) setGame(getGame(gameId));
  }, [gameId]);

  const playerById = Object.fromEntries(roster.map((p) => [p.id, p]));

  // ---- Game view data ----
  const pmMap      = game ? computePlusMinus(game) : {};
  const lineups    = game ? computeLineups(game)   : [];
  const teamTotals = game ? computeTeamTotals(game) : null;

  const gameRows = game
    ? Object.entries(game.stats || {})
        .map(([pid, s]) => ({ pid, name: playerById[pid]?.name || pid, ...deriveRow(s), pm: pmMap[pid] ?? 0 }))
        .sort((a, b) => sortDir * (numVal(sortCol, b) - numVal(sortCol, a)))
    : [];

  const gameBest = {};
  for (const col of COLS) {
    const vals = gameRows.map((r) => numVal(col.key, r));
    gameBest[col.key] = Math.max(...vals, 0);
  }

  // Scoring breakdown: 2PT pts, 3PT pts, FT pts
  const scoringBreakdown = [...gameRows]
    .sort((a, b) => b.pts - a.pts)
    .map((r) => ({
      name: firstName(r.name),
      '2PT': (r.fgMade - r.fg3Made) * 2,
      '3PT': r.fg3Made * 3,
      'FT':  r.ftMade,
    }));

  // REB + AST
  const rebAstData = [...gameRows]
    .sort((a, b) => (b.reb + b.ast) - (a.reb + a.ast))
    .map((r) => ({ name: firstName(r.name), REB: r.reb, AST: r.ast }));

  // Shooting efficiency (horizontal, sorted by FG%)
  const shootingData = [...gameRows]
    .filter((r) => r.fgAtt > 0)
    .sort((a, b) => (b.fgMade / b.fgAtt) - (a.fgMade / a.fgAtt))
    .map((r) => ({
      name: firstName(r.name),
      'FG%':  pctNum(r.fgMade, r.fgAtt),
      '3P%':  pctNum(r.fg3Made, r.fg3Att),
      'FT%':  pctNum(r.ftMade, r.ftAtt),
      fga: r.fgAtt, fgm: r.fgMade,
    }));

  // Impact
  const impactData = [...gameRows]
    .map((r) => ({ ...r, impact: impactScore(r) }))
    .sort((a, b) => b.impact - a.impact);

  // ---- Season view data ----
  const seasonRows = roster
    .filter((p) => seasonStats.totals?.[p.id])
    .map((p) => {
      const s = seasonStats.totals[p.id];
      const gp = seasonStats.counts[p.id] || 1;
      return {
        pid: p.id, name: p.name, gp,
        ptsAvg:  +(s.pts  / gp).toFixed(1),
        rebAvg:  +(s.reb  / gp).toFixed(1),
        astAvg:  +(s.ast  / gp).toFixed(1),
        toAvg:   +(s.to   / gp).toFixed(1),
        stlAvg:  +(s.stl  / gp).toFixed(1),
        blkAvg:  +(s.blk  / gp).toFixed(1),
        fgPct:   pct(s.fgMade, s.fgAtt),
        fg3Pct:  pct(s.fg3Made, s.fg3Att),
        ftPct:   pct(s.ftMade, s.ftAtt),
        fgPctNum:  pctNum(s.fgMade, s.fgAtt),
        fg3PctNum: pctNum(s.fg3Made, s.fg3Att),
        raw: s,
      };
    })
    .sort((a, b) => b.ptsAvg - a.ptsAvg);

  // Season scoring horizontal bar
  const seasonPPGData = seasonRows.map((r) => ({ name: firstName(r.name), PPG: r.ptsAvg }));
  // Season shooting grouped bar
  const seasonShootingData = seasonRows
    .filter((r) => r.fgPctNum > 0 || r.fg3PctNum > 0)
    .map((r) => ({ name: firstName(r.name), 'FG%': r.fgPctNum, '3P%': r.fg3PctNum }));

  // ---- Helpers ----
  function handleSortCol(key) {
    if (sortCol === key) setSortDir((d) => -d);
    else { setSortCol(key); setSortDir(-1); }
  }

  const ourScore = game ? Object.values(game.stats || {}).reduce((s, v) => s + (v.pts || 0), 0) : 0;

  function buildSummary() {
    if (!game) return '';
    const ptsLeader = impactData[0];
    const rebLeader = [...gameRows].sort((a, b) => b.reb - a.reb)[0];
    const astLeader = [...gameRows].sort((a, b) => b.ast - a.ast)[0];
    return [
      `🏀 Game vs ${game.opponent} — ${formatDate(game.date)}`,
      `Score: Us ${ourScore} — ${game.opponentScore || 0} ${game.opponent}`,
      ``,
      `Top Performers`,
      ptsLeader ? `Points: ${ptsLeader.name} — ${ptsLeader.pts} PTS` : '',
      rebLeader ? `Rebounds: ${rebLeader.name} — ${rebLeader.reb} REB` : '',
      astLeader ? `Assists: ${astLeader.name} — ${astLeader.ast} AST` : '',
    ].filter(Boolean).join('\n');
  }
  function shareSummary() {
    const text = buildSummary();
    if (navigator.share) navigator.share({ text });
    else navigator.clipboard.writeText(text).then(() => alert('Copied!'));
  }

  const trendPlayerIds = Object.keys(
    allGames.slice(-8).reduce((acc, g) => ({ ...acc, ...g.stats }), {})
  ).slice(0, 5);
  const trendColors = [C.orange, C.blue, C.green, C.purple, C.teal];

  return (
    <>
      <div className="page-header">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>← Back</button>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className={`btn btn-sm ${view === 'game' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setView('game')}>Game</button>
          <button className={`btn btn-sm ${view === 'season' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setView('season')}>Season</button>
        </div>
      </div>

      {/* ==================== GAME VIEW ==================== */}
      {view === 'game' && (
        <>
          {!game && (
            <div className="empty-state">
              <div className="empty-icon">📊</div>
              <h3>No game selected</h3>
              <p>Open a game from the Games tab.</p>
            </div>
          )}

          {game && (
            <>
              {/* Summary card */}
              <div style={{ margin: '0 16px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontFamily: 'Barlow Condensed', fontSize: '36px', fontWeight: 800, lineHeight: 1 }}>
                      <span style={{ color: 'var(--accent)' }}>{ourScore}</span>
                      <span style={{ color: 'var(--text-muted)', margin: '0 8px' }}>—</span>
                      <span>{game.opponentScore || 0}</span>
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '4px' }}>
                      vs. <strong style={{ color: 'var(--text)' }}>{game.opponent}</strong>
                      {game.location ? ` · ${game.location}` : ''}
                      {' · '}{formatDate(game.date)}
                    </div>
                    <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {impactData[0] && <span className="chip chip-orange">🏆 {impactData[0].name.split(' ')[0]} {impactData[0].pts}pts</span>}
                      {[...gameRows].sort((a,b)=>b.reb-a.reb)[0] && <span className="chip chip-blue">📦 {[...gameRows].sort((a,b)=>b.reb-a.reb)[0].name.split(' ')[0]} {[...gameRows].sort((a,b)=>b.reb-a.reb)[0].reb}reb</span>}
                      {[...gameRows].sort((a,b)=>b.ast-a.ast)[0] && <span className="chip chip-green">🎯 {[...gameRows].sort((a,b)=>b.ast-a.ast)[0].name.split(' ')[0]} {[...gameRows].sort((a,b)=>b.ast-a.ast)[0].ast}ast</span>}
                    </div>
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={shareSummary}>Share</button>
                </div>
              </div>

              {/* Team Stats vs Opponent */}
              {teamTotals && (
                <div style={{ margin: '0 16px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', background: 'var(--surface2)', padding: '8px 14px', borderBottom: '1px solid var(--border)', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.orange }}>Us</span>
                    <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>Team Stats</span>
                    <span style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-dim)', textAlign: 'right' }}>{game.opponent}</span>
                  </div>
                  {[
                    { label: 'Points',    us: ourScore,                                  opp: game.opponentScore || 0,  fmt: v => v },
                    { label: 'Diff',      us: ourScore - (game.opponentScore || 0),       opp: null,                     fmt: v => v > 0 ? `+${v}` : `${v}`, color: ourScore > (game.opponentScore||0) ? C.green : C.red },
                    { label: 'FG',        us: `${teamTotals.fgMade}/${teamTotals.fgAtt}`, opp: '—',                     fmt: v => v },
                    { label: 'FG%',       us: pct(teamTotals.fgMade, teamTotals.fgAtt),  opp: '—',                      fmt: v => v, highlight: true },
                    { label: '3PT',       us: `${teamTotals.fg3Made}/${teamTotals.fg3Att}`,opp: '—',                    fmt: v => v },
                    { label: '3P%',       us: pct(teamTotals.fg3Made, teamTotals.fg3Att),opp: '—',                      fmt: v => v, highlight: true },
                    { label: 'FT',        us: `${teamTotals.ftMade}/${teamTotals.ftAtt}`, opp: '—',                     fmt: v => v },
                    { label: 'FT%',       us: pct(teamTotals.ftMade, teamTotals.ftAtt),  opp: '—',                      fmt: v => v, highlight: true },
                    { label: 'Rebounds',  us: teamTotals.reb,  opp: '—', fmt: v => v },
                    { label: 'Assists',   us: teamTotals.ast,  opp: '—', fmt: v => v },
                    { label: 'Turnovers', us: teamTotals.to,   opp: '—', fmt: v => v },
                    { label: 'Steals',    us: teamTotals.stl,  opp: '—', fmt: v => v },
                  ].map(({ label, us, opp, fmt, color, highlight }) => (
                    <div key={label} style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', padding: '7px 14px', borderBottom: '1px solid var(--border)', alignItems: 'center' }}>
                      <span style={{ fontFamily: 'Barlow Condensed', fontSize: '17px', fontWeight: 800, color: color || (highlight ? C.orange : 'var(--text)') }}>{fmt(us)}</span>
                      <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center', minWidth: '72px' }}>{label}</span>
                      <span style={{ fontFamily: 'Barlow Condensed', fontSize: '17px', fontWeight: 800, color: 'var(--text-dim)', textAlign: 'right' }}>{opp === null ? '' : fmt(opp)}</span>
                    </div>
                  ))}
                  <div style={{ padding: '8px 14px', fontSize: '11px', color: 'var(--text-muted)' }}>
                    Opponent shooting % not tracked — only their score is logged.
                  </div>
                </div>
              )}

              {/* Lineups */}
              {lineups.length > 0 && (
                <div className="chart-card" style={{ marginBottom: 12 }}>
                  <div className="chart-card-title">Lineup Performance <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(scored while group was on court)</span></div>
                  <div style={{ padding: '0 8px 8px' }}>
                    {lineups.slice(0, 6).map((lu, i) => {
                      const names = lu.players.map(pid => firstName(playerById[pid]?.name || '?')).join(', ');
                      const net = lu.net;
                      const netColor = net > 0 ? C.green : net < 0 ? C.red : 'var(--text-dim)';
                      return (
                        <div key={i} style={{ padding: '10px 0', borderBottom: i < Math.min(lineups.length, 6) - 1 ? '1px solid var(--border)' : 'none' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                            <span style={{ fontSize: '13px', fontWeight: 600, flex: 1, paddingRight: 8 }}>{names}</span>
                            <span style={{ fontFamily: 'Barlow Condensed', fontSize: '22px', fontWeight: 800, color: netColor }}>
                              {net > 0 ? `+${net}` : net}
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: 'var(--text-dim)' }}>
                            <span>{lu.stints} stint{lu.stints !== 1 ? 's' : ''}</span>
                            <span style={{ color: C.green }}>+{lu.for} scored</span>
                            <span style={{ color: C.red }}>−{lu.against} allowed</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {gameRows.length > 0 && (
                <>
                  {/* Scoring Breakdown */}
                  <ChartCard title="Scoring Breakdown" height={180}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scoringBreakdown} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: C.text, fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: C.text, fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip {...TT} />
                        <Legend iconSize={10} wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />
                        <Bar dataKey="2PT" stackId="a" fill={C.orange} radius={[0,0,0,0]} />
                        <Bar dataKey="3PT" stackId="a" fill={C.blue} />
                        <Bar dataKey="FT"  stackId="a" fill={C.green} radius={[4,4,0,0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>

                  {/* Rebounds & Assists */}
                  <ChartCard title="Rebounds & Assists" height={170}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rebAstData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: C.text, fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: C.text, fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip {...TT} />
                        <Legend iconSize={10} wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />
                        <Bar dataKey="REB" fill={C.teal}   radius={[4,4,0,0]} />
                        <Bar dataKey="AST" fill={C.purple} radius={[4,4,0,0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>

                  {/* Shooting Efficiency — horizontal */}
                  {shootingData.length > 0 && (
                    <ChartCard title="Shooting Efficiency (%)" height={Math.max(130, shootingData.length * 42 + 30)}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          layout="vertical"
                          data={shootingData}
                          margin={{ top: 4, right: 40, left: 4, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
                          <XAxis type="number" domain={[0, 100]} tick={{ fill: C.text, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                          <YAxis type="category" dataKey="name" tick={{ fill: C.text, fontSize: 12, fontWeight: 600 }} axisLine={false} tickLine={false} width={52} />
                          <Tooltip {...TT} formatter={(val, name) => [`${val}%`, name]} />
                          <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="FG%" fill={C.orange} radius={[0,4,4,0]}>
                            <LabelList dataKey="FG%" position="right" style={{ fill: C.orange, fontSize: 11, fontWeight: 700, fontFamily: 'Barlow Condensed' }} formatter={(v) => `${v}%`} />
                          </Bar>
                          <Bar dataKey="3P%" fill={C.blue} radius={[0,4,4,0]} />
                          <Bar dataKey="FT%" fill={C.green} radius={[0,4,4,0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartCard>
                  )}

                  {/* Impact Score */}
                  <ImpactList rows={impactData} />
                </>
              )}

              {/* Box Score */}
              <div className="section-title">Box Score</div>
              <div style={{ overflowX: 'auto', padding: '0 16px 20px' }}>
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleSortCol('name')} style={{ textAlign: 'left' }}>
                        Player
                      </th>
                      {COLS.map((c) => (
                        <th
                          key={c.key}
                          className={sortCol === c.key ? 'sorted' : ''}
                          onClick={() => handleSortCol(c.key)}
                        >
                          {c.label} {sortCol === c.key ? (sortDir === -1 ? '↓' : '↑') : ''}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {gameRows.map((r) => (
                      <tr key={r.pid}>
                        <td>{r.name}</td>
                        {COLS.map((c) => {
                          const v = fmtVal(c.key, r);
                          const n = numVal(c.key, r);
                          const isBest = !c.derived && c.key !== 'pm' && n > 0 && n === gameBest[c.key];
                          const pmColor = c.key === 'pm' ? (n > 0 ? C.green : n < 0 ? C.red : 'var(--text-dim)') : undefined;
                          return (
                            <td key={c.key} className={isBest ? 'best' : ''} style={pmColor ? { color: pmColor, fontWeight: 800 } : undefined}>
                              {v}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {/* ==================== SEASON VIEW ==================== */}
      {view === 'season' && (
        <>
          <div style={{ padding: '8px 16px 4px', fontSize: '13px', color: 'var(--text-dim)' }}>
            {allGames.length} game{allGames.length !== 1 ? 's' : ''} tracked
          </div>

          {seasonRows.length === 0 && (
            <div className="empty-state">
              <div className="empty-icon">📊</div>
              <h3>No season data yet</h3>
              <p>Play some games to see season stats.</p>
            </div>
          )}

          {seasonRows.length > 0 && (
            <>
              {/* Season leaders */}
              <div className="section-title">Season Leaders</div>
              <div style={{ padding: '0 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
                {[
                  { label: 'Points',   key: 'ptsAvg',  suffix: 'PPG', color: C.orange },
                  { label: 'Rebounds', key: 'rebAvg',  suffix: 'RPG', color: C.teal },
                  { label: 'Assists',  key: 'astAvg',  suffix: 'APG', color: C.green },
                  { label: 'Steals',   key: 'stlAvg',  suffix: 'SPG', color: C.purple },
                  { label: 'Blocks',   key: 'blkAvg',  suffix: 'BPG', color: C.blue },
                  { label: 'FG%',      key: 'fgPctNum',suffix: 'FG%', color: C.amber, isNum: true, raw: true },
                ].map(({ label, key, suffix, color, raw }) => {
                  const sorted = [...seasonRows].sort((a, b) => {
                    const av = raw ? a[key] : parseFloat(a[key]);
                    const bv = raw ? b[key] : parseFloat(b[key]);
                    return bv - av;
                  });
                  const leader = sorted[0];
                  if (!leader) return null;
                  const val = key === 'fgPctNum' ? leader.fgPct : leader[key];
                  return (
                    <div key={key} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px 12px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                      <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '2px' }}>{label}</div>
                      <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{leader.name}</div>
                      <div style={{ fontFamily: 'Barlow Condensed', fontSize: '26px', fontWeight: 800, color, lineHeight: 1 }}>
                        {val} <span style={{ fontSize: '12px', color: 'var(--text-dim)', fontWeight: 600 }}>{suffix}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* PPG bar chart */}
              <ChartCard title="Scoring Average (PPG)" height={170}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={seasonPPGData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: C.text, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: C.text, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip {...TT} />
                    <Bar dataKey="PPG" radius={[4,4,0,0]}>
                      {seasonPPGData.map((_, i) => <Cell key={i} fill={i === 0 ? C.orange : C.slate} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* Shooting percentages */}
              {seasonShootingData.length > 0 && (
                <ChartCard title="Shooting % — FG vs 3PT" height={Math.max(130, seasonShootingData.length * 44 + 30)}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={seasonShootingData}
                      margin={{ top: 4, right: 40, left: 4, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: C.text, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                      <YAxis type="category" dataKey="name" tick={{ fill: C.text, fontSize: 12, fontWeight: 600 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip {...TT} formatter={(val) => `${val}%`} />
                      <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="FG%" fill={C.orange} radius={[0,4,4,0]}>
                        <LabelList dataKey="FG%" position="right" style={{ fill: C.orange, fontSize: 11, fontWeight: 700, fontFamily: 'Barlow Condensed' }} formatter={(v) => `${v}%`} />
                      </Bar>
                      <Bar dataKey="3P%" fill={C.blue} radius={[0,4,4,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              )}

              {/* Scoring trend */}
              {scoringTrend.length > 1 && trendPlayerIds.length > 0 && (
                <ChartCard title="Scoring Trend (Last Games)" height={190}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={scoringTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
                      <XAxis dataKey="date" tick={{ fill: C.text, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: C.text, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip {...TT} formatter={(val, pid) => [val + ' pts', playerById[pid]?.name || pid]} />
                      {trendPlayerIds.map((pid, i) => (
                        <Line
                          key={pid}
                          type="monotone"
                          dataKey={pid}
                          stroke={trendColors[i % trendColors.length]}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          name={playerById[pid]?.name || pid}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </ChartCard>
              )}

              {/* Season averages table */}
              <div className="section-title">Season Averages</div>
              <div style={{ overflowX: 'auto', padding: '0 16px 20px' }}>
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>GP</th>
                      <th>PPG</th>
                      <th>RPG</th>
                      <th>APG</th>
                      <th>TPG</th>
                      <th>SPG</th>
                      <th>BPG</th>
                      <th>FG%</th>
                      <th>3P%</th>
                      <th>FT%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasonRows.map((r) => (
                      <tr key={r.pid}>
                        <td>{r.name}</td>
                        <td>{r.gp}</td>
                        <td>{r.ptsAvg}</td>
                        <td>{r.rebAvg}</td>
                        <td>{r.astAvg}</td>
                        <td>{r.toAvg}</td>
                        <td>{r.stlAvg}</td>
                        <td>{r.blkAvg}</td>
                        <td>{r.fgPct}</td>
                        <td>{r.fg3Pct}</td>
                        <td>{r.ftPct}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}

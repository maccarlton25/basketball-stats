export default function BottomNav({ tab, setTab, hasActiveGame }) {
  return (
    <nav className="bottom-nav">
      <button
        className={`nav-btn ${tab === 'games' ? 'active' : ''}`}
        onClick={() => setTab('games')}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>
        </svg>
        Games
      </button>

      <button
        className={`nav-btn ${tab === 'live' ? 'active' : ''}`}
        onClick={() => setTab('live')}
      >
        {hasActiveGame && <span className="nav-dot" />}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>
        </svg>
        Live
      </button>

      <button
        className={`nav-btn ${tab === 'stats' ? 'active' : ''}`}
        onClick={() => setTab('stats')}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
        </svg>
        Stats
      </button>

      <button
        className={`nav-btn ${tab === 'roster' ? 'active' : ''}`}
        onClick={() => setTab('roster')}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
        Roster
      </button>
    </nav>
  );
}

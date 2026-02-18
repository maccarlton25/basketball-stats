import { useState } from 'react';
import BottomNav from './components/BottomNav';
import GamesScreen from './components/GamesScreen';
import LiveScreen from './components/LiveScreen';
import StatsScreen from './components/StatsScreen';
import RosterScreen from './components/RosterScreen';
import { getGames } from './storage';

export default function App() {
  const [tab, setTab] = useState('games');
  const [activeGameId, setActiveGameId] = useState(null);
  const [viewingGameId, setViewingGameId] = useState(null);

  const hasActiveGame = !!activeGameId;

  function openGame(id) {
    setActiveGameId(id);
    setTab('live');
  }

  function viewStats(id) {
    setViewingGameId(id);
    setTab('stats');
  }

  function endGame() {
    setActiveGameId(null);
    setTab('games');
  }

  return (
    <>
      <div className="screen">
        {tab === 'games' && (
          <GamesScreen
            onOpenGame={openGame}
            onViewStats={viewStats}
            activeGameId={activeGameId}
          />
        )}
        {tab === 'live' && (
          <LiveScreen
            gameId={activeGameId}
            onViewStats={(id) => { setViewingGameId(id); setTab('stats'); }}
            onEndGame={endGame}
          />
        )}
        {tab === 'stats' && (
          <StatsScreen
            gameId={viewingGameId}
            onBack={() => setTab(activeGameId ? 'live' : 'games')}
          />
        )}
        {tab === 'roster' && <RosterScreen />}
      </div>
      <BottomNav tab={tab} setTab={setTab} hasActiveGame={hasActiveGame} />
    </>
  );
}

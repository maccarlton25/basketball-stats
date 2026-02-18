// Storage abstraction — swappable between localStorage and other backends

const KEYS = {
  ROSTER: 'hoops_roster',
  GAMES: 'hoops_games',
};

function get(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function set(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Storage write failed', e);
  }
}

// Roster
export function getRoster() {
  return get(KEYS.ROSTER, []);
}
export function saveRoster(roster) {
  set(KEYS.ROSTER, roster);
}

// Games
export function getGames() {
  return get(KEYS.GAMES, []);
}
export function saveGames(games) {
  set(KEYS.GAMES, games);
}

export function getGame(id) {
  return getGames().find((g) => g.id === id) || null;
}

export function saveGame(game) {
  const games = getGames();
  const idx = games.findIndex((g) => g.id === game.id);
  if (idx >= 0) games[idx] = game;
  else games.push(game);
  saveGames(games);
}

export function deleteGame(id) {
  saveGames(getGames().filter((g) => g.id !== id));
}

// Helpers
export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function emptyStats() {
  return { pts: 0, reb: 0, ast: 0, to: 0, stl: 0, blk: 0, fouls: 0,
           fgMade: 0, fgAtt: 0, fg3Made: 0, fg3Att: 0, ftMade: 0, ftAtt: 0 };
}

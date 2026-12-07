/*
 * Tactics mode: puzzles by theme with a simple adaptive level.
 * Uses the shared board, feedback and log from app.js; progress is kept in localStorage.
 */
const TACTIC_THEMES = ['all', 'hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'backRankMate', 'mateIn1', 'mateIn2'];
const TACTICS_STORAGE_KEY = 'chess-openings-trainer.tactics';
const LEVEL_MIN = 400;
const LEVEL_MAX = 1500;
const LEVEL_START = 600;

const tactics = {
  theme: 'all',
  puzzle: null, // { id, fen, moves: [uci], rating, theme, side }
  step: 0, // index of the next move in puzzle.moves
  done: false,
  clean: true, // solved without a wrong move or a hint
  hintLevel: 0, // 0 none, 1 piece, 2 piece + target
  tries: 0,
  summary: null,
  progress: loadTacticsProgress(), // { level, solved: { [id]: true } }
};

function loadTacticsProgress() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(TACTICS_STORAGE_KEY) || 'null');
    if (saved && typeof saved.level === 'number' && saved.solved) return saved;
  } catch (e) {
    /* storage unavailable or corrupted: start fresh */
  }
  return { level: LEVEL_START, solved: {} };
}

function saveTacticsProgress() {
  try {
    window.localStorage.setItem(TACTICS_STORAGE_KEY, JSON.stringify(tactics.progress));
  } catch (e) {
    /* progress simply lasts for this page view */
  }
}

const puzzlePool = (theme) => PUZZLES.filter((p) => theme === 'all' || p[4] === theme);

/* An unsolved puzzle close to the learner's level; repeats only when the theme is exhausted. */
function pickPuzzle(theme) {
  const pool = puzzlePool(theme);
  const currentId = tactics.puzzle && tactics.puzzle.id;
  const unsolved = pool.filter((p) => !tactics.progress.solved[p[0]] && p[0] !== currentId);
  const candidates = unsolved.length ? unsolved : pool.filter((p) => p[0] !== currentId);
  const level = tactics.progress.level;
  const nearest = candidates.slice().sort((a, b) => Math.abs(a[3] - level) - Math.abs(b[3] - level)).slice(0, 6);
  const [id, fen, moves, rating, puzzleTheme] = nearest[Math.floor(Math.random() * nearest.length)];
  return { id, fen, moves: moves.split(' '), rating, theme: puzzleTheme, side: fen.split(' ')[1] === 'w' ? 'b' : 'w' };
}

const uciToMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/* The theme is named only when the learner picked it; in the mixed set they have to spot it. */
const shownTheme = () => (tactics.theme === 'all' ? 'all' : tactics.puzzle.theme);

function startTactics(theme) {
  tactics.theme = theme || tactics.theme;
  startPuzzle(pickPuzzle(tactics.theme));
}

function startPuzzle(puzzle) {
  session++;
  mode = 'tactics';
  tactics.puzzle = puzzle;
  tactics.step = 0;
  tactics.done = false;
  tactics.clean = true;
  tactics.hintLevel = 0;
  tactics.tries = 0;
  tactics.summary = null;
  game.load(puzzle.fen);
  redoStack = [];
  freePlay = false;
  resetTransientState();
  botLine = null;
  logEntries = [];
  busy = true;
  setFeedback('', () => t('tactics.opponentFirst'));
  renderStaticText();
  renderBotLine();
  renderLog();
  renderHint();
  render();
  later(() => {
    playPuzzleReply();
    busy = false;
    const side = puzzle.side;
    setFeedback('', () => t('tactics.task', { side, theme: shownTheme() }));
    render();
  }, 700);
}

function playPuzzleReply() {
  const no = moveNumber();
  const m = game.move(uciToMove(tactics.puzzle.moves[tactics.step]));
  tactics.step++;
  addLog('ne', () => `${no} ${san(m.san)}`, () => t('tactics.opponentMove'));
}

function playPuzzleMove(from, to) {
  const puzzle = tactics.puzzle;
  const expected = puzzle.moves[tactics.step];
  const promotion = (expected.slice(0, 4) === from + to && expected[4]) || 'q';
  const no = moveNumber();
  const m = game.move({ from, to, promotion });
  selected = null;
  targets = [];
  // Any checkmate is accepted, as on Lichess: a different mating move is still a solution.
  const correct = from + to + (m.promotion || '') === expected || game.in_checkmate();

  if (!correct) {
    tactics.clean = false;
    tactics.tries++;
    wrongSquare = m.to;
    const reason = isHanging(m.to, m.piece) ? ['wrong.hanging'] : ['tactics.notBest'];
    const suggestHint = tactics.tries >= 2;
    setFeedback('no', () => t('feedback.wrong', { san: san(m.san) }) + ' ' + tm(reason) + (suggestHint ? ' ' + t('tactics.takeHint') : ''));
    addLog('no', () => `${no} ${san(m.san)}`, () => tm(reason));
    busy = true;
    render();
    later(() => {
      game.undo();
      wrongSquare = null;
      busy = false;
      render();
    }, 1200);
    return;
  }

  tactics.step++;
  tactics.hintLevel = 0;
  tactics.tries = 0;
  renderHint();
  addLog('ok', () => `${no} ${san(m.san)}`, () => t('tactics.correctMove'));
  if (game.in_checkmate() || tactics.step >= puzzle.moves.length) {
    finishPuzzle();
    return;
  }
  setFeedback('ok', () => t('tactics.keepGoing', { san: san(m.san) }));
  busy = true;
  render();
  later(() => {
    playPuzzleReply();
    busy = false;
    if (tactics.step >= puzzle.moves.length) finishPuzzle();
    else render();
  }, 600);
}

function finishPuzzle() {
  const puzzle = tactics.puzzle;
  const clean = tactics.clean;
  tactics.done = true;
  const progress = tactics.progress;
  if (!progress.solved[puzzle.id]) {
    progress.solved[puzzle.id] = true;
    progress.level = Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, progress.level + (clean ? 30 : -20)));
    saveTacticsProgress();
  }
  const summary = puzzleSummary(puzzle.fen, puzzle.moves, puzzle.side);
  tactics.summary = summary;
  setFeedback('ok', () =>
    t('tactics.solved', { clean }) +
      '<ul>' +
      `<li><b>${t(`themes.${puzzle.theme}.name`)}.</b> ${t(`themes.${puzzle.theme}.idea`)}</li>` +
      `<li><b>${t('tactics.inThisPuzzle')}.</b> ${t('tactics.summary', summary)}</li>` +
      '</ul>',
  );
  render();
}

function tacticsHintMove() {
  const puzzle = tactics.puzzle;
  if (!puzzle || tactics.done || busy || !isMyTurn()) return null;
  return uciToMove(puzzle.moves[tactics.step]);
}

function renderTacticsHint() {
  const box = $('hintBox');
  const move = tactics.hintLevel ? tacticsHintMove() : null;
  if (!move) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  if (tactics.hintLevel === 1) {
    box.innerHTML = t('tactics.hint1', { square: move.from, tip: t(`themes.${tactics.puzzle.theme}.tip`) });
    return;
  }
  const full = game.moves({ verbose: true }).find((x) => x.from === move.from && x.to === move.to);
  box.innerHTML = t('hint.head', { san: san(full.san) });
}

function requestTacticsHint() {
  if (!tacticsHintMove()) return;
  tactics.clean = false;
  tactics.hintLevel = Math.min(2, tactics.hintLevel + 1);
  renderTacticsHint();
  render();
}

function renderThemeButtons() {
  const box = $('openings');
  box.innerHTML = '';
  for (const theme of TACTIC_THEMES) {
    const b = document.createElement('button');
    b.textContent = t(`themes.${theme}.name`);
    b.classList.toggle('on', theme === tactics.theme);
    b.onclick = () => startTactics(theme);
    box.appendChild(b);
  }
}

function tacticsProgressText() {
  const pool = puzzlePool(tactics.theme);
  const solved = pool.filter((p) => tactics.progress.solved[p[0]]).length;
  return t('tactics.progress', { solved, total: pool.length, level: tactics.progress.level, rating: tactics.puzzle ? tactics.puzzle.rating : null });
}

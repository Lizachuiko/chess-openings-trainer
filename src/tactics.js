/*
 * Puzzle mode: three sections (tactics, middlegame, endgame), each with its own themes and adaptive level.
 * Uses the shared board, feedback and log from app.js; progress is kept in localStorage.
 *
 * In app.js `mode === 'tactics'` means "a puzzle is on the board", whatever the section.
 */
/* The first theme of every section is its mixed set: all puzzles of the section, theme not revealed. */
const PUZZLE_SECTIONS = {
  tactics: ['all', 'hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'backRankMate', 'mateIn1', 'mateIn2'],
  middlegame: ['allMiddlegame', 'trappedPiece', 'capturingDefender', 'deflection', 'attraction', 'intermezzo', 'defensiveMove', 'kingsideAttack'],
  endgame: ['allEndgame', 'endgameMate', 'promotion', 'pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame', 'zugzwang'],
};
const TACTICS_STORAGE_KEY = 'chess-openings-trainer.tactics';
const LEVEL_MIN = 400;
const LEVEL_MAX = 1500;
const LEVEL_START = 600;

const tactics = {
  section: 'tactics',
  theme: 'all',
  chosen: { tactics: 'all', middlegame: 'allMiddlegame', endgame: 'allEndgame' }, // last theme picked in each section
  puzzle: null, // { id, fen, moves: [uci], rating, theme, side }
  step: 0, // index of the next move in puzzle.moves
  done: false,
  clean: true, // solved without a wrong move or a hint
  hintLevel: 0, // 0 none, 1 piece, 2 piece + target
  tries: 0,
  summary: null,
  progress: loadTacticsProgress(), // { levels: { [section]: rating }, solved: { [id]: true } }
};

function loadTacticsProgress() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(TACTICS_STORAGE_KEY) || 'null');
    if (saved && saved.solved) {
      // Before the sections existed there was a single `level`: it becomes the tactics level.
      const levels = saved.levels || { tactics: saved.level };
      for (const section of Object.keys(PUZZLE_SECTIONS)) {
        if (typeof levels[section] !== 'number') levels[section] = LEVEL_START;
      }
      return { levels, solved: saved.solved };
    }
  } catch (e) {
    /* storage unavailable or corrupted: start fresh */
  }
  return { levels: { tactics: LEVEL_START, middlegame: LEVEL_START, endgame: LEVEL_START }, solved: {} };
}

function saveTacticsProgress() {
  try {
    window.localStorage.setItem(TACTICS_STORAGE_KEY, JSON.stringify(tactics.progress));
  } catch (e) {
    /* progress simply lasts for this page view */
  }
}

const isMixed = (theme) => Object.values(PUZZLE_SECTIONS).some((themes) => themes[0] === theme);
const sectionOf = (theme) => Object.keys(PUZZLE_SECTIONS).find((s) => PUZZLE_SECTIONS[s].includes(theme));
const puzzlePool = (theme) =>
  PUZZLES.filter((p) => (isMixed(theme) ? PUZZLE_SECTIONS[sectionOf(theme)].includes(p[4]) : p[4] === theme));
const puzzleLevel = () => tactics.progress.levels[tactics.section];

/* An unsolved puzzle close to the learner's level; repeats only when the theme is exhausted. */
function pickPuzzle(theme) {
  const pool = puzzlePool(theme);
  const currentId = tactics.puzzle && tactics.puzzle.id;
  const unsolved = pool.filter((p) => !tactics.progress.solved[p[0]] && p[0] !== currentId);
  const candidates = unsolved.length ? unsolved : pool.filter((p) => p[0] !== currentId);
  const level = puzzleLevel();
  const nearest = candidates.slice().sort((a, b) => Math.abs(a[3] - level) - Math.abs(b[3] - level)).slice(0, 6);
  return toPuzzle(nearest[Math.floor(Math.random() * nearest.length)]);
}

/* A record of puzzles.js as the object the rest of the code works with. */
function toPuzzle([id, fen, moves, rating, theme, alt, after]) {
  return { id, fen, moves: moves.split(' '), rating, theme, alt: alt || '', after: after || '', side: fen.split(' ')[1] === 'w' ? 'b' : 'w' };
}

const uciToMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/* The theme is named only when the learner picked it; in the mixed set they have to spot it. */
const shownTheme = () => (isMixed(tactics.theme) ? tactics.theme : tactics.puzzle.theme);

/* Next puzzle. `theme` switches the theme (and with it the section); `section` reopens a section on its last theme. */
function startTactics(theme, section) {
  if (theme) tactics.section = sectionOf(theme);
  else if (section) tactics.section = section;
  if (theme) tactics.chosen[tactics.section] = theme;
  tactics.theme = tactics.chosen[tactics.section];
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
    const section = sectionOf(puzzle.theme);
    progress.levels[section] = Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, progress.levels[section] + (clean ? 30 : -20)));
    saveTacticsProgress();
  }
  const summary = puzzleSummary(puzzle.fen, puzzle.moves, puzzle.side, puzzle.alt, puzzle.after);
  tactics.summary = summary;
  setFeedback('ok', () =>
    t('tactics.solved', { clean }) +
      '<ul>' +
      // In a mixed set the theme was hidden until now; otherwise its idea is already on the page.
      (isMixed(tactics.theme) ? `<li><b>${t(`themes.${puzzle.theme}.name`)}.</b> ${t(`themes.${puzzle.theme}.idea`)}</li>` : '') +
      `<li><b>${t('tactics.inThisPuzzle')}.</b> ${t('tactics.summary', summary)}</li>` +
      (summary.after ? `<li><b>${t('tactics.whatNext')}.</b> ${t('tactics.after', summary.after)}</li>` : '') +
      (summary.alt ? `<li><b>${t('tactics.whyThisMove')}.</b> ${t('tactics.alt', summary.alt)}</li>` : '') +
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
  for (const theme of PUZZLE_SECTIONS[tactics.section]) {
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
  return t('tactics.progress', { solved, total: pool.length, level: puzzleLevel(), rating: tactics.puzzle ? tactics.puzzle.rating : null });
}

/*
 * Chess trainer: shared board UI and the openings training flow.
 * Depends on chess.js 0.10.x, i18n.js, openings.js, engine.js, coach.js and tactics.js.
 *
 * Texts are stored as functions (thunks) that call t() when rendered,
 * so switching the language re-renders everything already on screen.
 */
const $ = (id) => document.getElementById(id);
const san = (s) => t('san', s);

/* ---------- state ---------- */

const SIDE_STORAGE_KEY = 'chess-openings-trainer.side';

let mode = 'openings'; // 'openings' | 'tactics' (a puzzle of any section: tactics, middlegame, endgame)
let session = 0; // bumped on every restart so stale timers do nothing
let opening = OPENINGS[0];
let playAs = loadSide(); // 'w' | 'b': the colour the learner plays in every opening
let ply = 0; // index of the next expected move in the opening line
let selected = null; // square of the selected piece
let targets = []; // legal moves of the selected piece
let wrongSquare = null; // square flashed red after a wrong move
let hintLevel = 0; // 0 none, 1 piece, 2 piece + target (opening phase)
let mistakes = 0;
let tries = 0; // wrong attempts at the current opening move
let busy = false; // an animation, bot move or rollback is in progress
let freePlay = false; // the opening is over, playing against the bot
let autoHint = true; // free play: show the engine hint automatically
let freeHint = null; // free play: null | 'pending' | { move, items, ranked, lines, fen }; `lines` is Stockfish's analysis, if it ran
let redoStack = [];

let feedback = { kind: '', html: () => '' };
let botLine = null; // () => html
let logEntries = []; // { kind, label: () => text, text: () => html }

/* ---------- side switch ---------- */

function loadSide() {
  try {
    return window.localStorage.getItem(SIDE_STORAGE_KEY) === 'b' ? 'b' : 'w';
  } catch (e) {
    return 'w'; // storage can be unavailable (private mode, sandboxed frames)
  }
}

/* Switches the learner's colour and restarts the current opening from that side. */
function setSide(side) {
  if (side === playAs && mode === 'openings') return;
  playAs = side;
  try {
    window.localStorage.setItem(SIDE_STORAGE_KEY, side);
  } catch (e) {
    /* ignore: the switch still works for this page view */
  }
  start(opening);
}

/* ---------- opening texts ---------- */

/* The name is shared; the idea, move comments and details are written separately for each colour. */
const openingText = (field) => t(field === 'name' ? `openings.${opening.id}.name` : `openings.${opening.id}.${playAs}.${field}`);
const plyComment = (i) => (openingText('moves') || [])[i] || '';
const plyDetail = (i) => (openingText('details') || {})[opening.moves[i]] || '';
/* The fullest explanation available: the detailed text already covers the short comment, so never show both. */
const plyExplanation = (i) => plyDetail(i) || plyComment(i);

/* ---------- small helpers ---------- */

function moveNumber() {
  const n = game.history().length;
  return Math.floor(n / 2) + 1 + (game.turn() === 'w' ? '.' : '…');
}

function findMove(sanMove) {
  return game.moves({ verbose: true }).find((x) => x.san === sanMove);
}

function setFeedback(kind, html) {
  feedback = { kind, html };
  renderFeedback();
}

function addLog(kind, label, text) {
  logEntries.unshift({ kind, label, text });
  renderLog();
}

const mySide = () => (mode === 'tactics' ? tactics.puzzle.side : playAs);
const isMyTurn = () => game.turn() === mySide();
const whoMoved = (m) => t(m.color === mySide() ? 'who.mine' : 'who.opponent');

/* setTimeout that is cancelled by a restart, a new puzzle or a mode switch. */
function later(fn, ms) {
  const startedIn = session;
  setTimeout(() => {
    if (startedIn === session) fn();
  }, ms);
}

/* ---------- rendering ---------- */

function renderStaticText() {
  document.documentElement.lang = currentLang;
  document.title = t('app.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === currentLang));
  const shownMode = mode === 'tactics' ? tactics.section : 'openings';
  document.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === shownMode));
  document.querySelectorAll('.sides button').forEach((b) => b.classList.toggle('on', b.dataset.side === playAs));
  const inTactics = mode === 'tactics';
  $('sides').hidden = inTactics;
  for (const id of ['undoB', 'redoB']) $(id).hidden = inTactics;
  $('nextB').hidden = !inTactics;
  if (inTactics) {
    $('playB').hidden = true;
    renderThemeButtons();
    $('title').textContent = t(`themes.${shownTheme()}.name`);
    $('idea').textContent = t(`themes.${shownTheme()}.idea`);
    $('hintB').textContent = t('button.hint');
    return;
  }
  renderOpeningButtons();
  $('title').textContent = openingText('name');
  $('idea').textContent = openingText('idea');
  $('hintB').textContent = freePlay ? t(autoHint ? 'button.hideHints' : 'button.showHints') : t('button.hint');
}

function renderOpeningButtons() {
  const box = $('openings');
  box.innerHTML = '';
  for (const o of OPENINGS) {
    const b = document.createElement('button');
    b.textContent = t(`openings.${o.id}.name`);
    b.classList.toggle('on', o === opening);
    b.onclick = () => start(o);
    box.appendChild(b);
  }
}

function renderFeedback() {
  const box = $('feedback');
  box.className = 'fb ' + (feedback.kind || '');
  box.innerHTML = feedback.html();
}

function renderBotLine() {
  $('botLine').hidden = !botLine;
  if (botLine) $('botLine').innerHTML = botLine();
}

function renderLog() {
  $('log').innerHTML = logEntries
    .map((e) => `<li><span class="d ${e.kind || 'ne'}"></span><span class="mv">${e.label()}</span><span>${e.text()}</span></li>`)
    .join('');
}

function renderCaptures() {
  const history = game.history({ verbose: true });
  const me = mySide();
  const taken = (color) =>
    history
      .filter((x) => x.captured && x.color === color)
      .map((x) => `<span class="${color === 'w' ? 'pb' : 'pw'}">${GLYPH[x.captured]}︎</span>`)
      .join('');
  const mine = taken(me);
  const theirs = taken(me === 'w' ? 'b' : 'w');
  $('captures').innerHTML =
    mine || theirs
      ? `<span><i class="by-me"></i><b>${t('captures.mine')}</b> <span class="g">${mine || '—'}</span></span>` +
        `<span><i class="by-opp"></i><b>${t('captures.opponent')}</b> <span class="g">${theirs || '—'}</span></span>`
      : '';
}

function renderProgress() {
  if (mode === 'tactics') {
    $('progress').textContent = tacticsProgressText();
    return;
  }
  if (freePlay) {
    $('progress').textContent = t('progress.free', { mistakes });
    return;
  }
  const mine = (k) => (playAs === 'w') === (k % 2 === 0);
  const total = opening.moves.filter((_, k) => mine(k)).length;
  const done = opening.moves.slice(0, ply).filter((_, k) => mine(k)).length;
  $('progress').textContent = t('progress.opening', { done, total, mistakes });
}

function render() {
  const board = $('board');
  board.innerHTML = '';
  const me = mySide();
  const expected = freePlay || mode === 'tactics' ? null : opening.moves[ply];
  const recent = game.history({ verbose: true }).slice(-2);
  const myLast = recent.filter((x) => x.color === me).pop();
  const theirLast = recent.filter((x) => x.color !== me).pop();
  const newest = recent[recent.length - 1];
  const older = newest === myLast ? theirLast : myLast;

  let hintFrom = null;
  let hintTo = null;
  if (freePlay && autoHint && freeHint && freeHint.move && isMyTurn()) {
    hintFrom = freeHint.move.from;
    hintTo = freeHint.move.to;
  }
  if (mode === 'tactics' && tactics.hintLevel) {
    const mv = tacticsHintMove();
    if (mv) {
      hintFrom = mv.from;
      if (tactics.hintLevel > 1) hintTo = mv.to;
    }
  }
  if (hintLevel && expected && isMyTurn()) {
    const mv = findMove(expected);
    if (mv) {
      hintFrom = mv.from;
      if (hintLevel > 1) hintTo = mv.to;
    }
  }

  const rows = game.board();
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const r = me === 'w' ? i : 7 - i;
      const c = me === 'w' ? j : 7 - j;
      const name = FILES[c] + (8 - r);
      const piece = rows[r][c];
      const cell = document.createElement('div');
      cell.className = 'sq ' + ((r + c) % 2 ? 'dk' : 'lt');
      // When both last moves touch a square (a recapture), the newer move owns its colour and badge.
      const owner = [newest, older].find((m) => m && (name === m.from || name === m.to));
      if (owner) cell.classList.add(owner === myLast ? 'mine' : 'opp');
      if (name === selected) cell.classList.add('sel');
      if (name === hintFrom || name === hintTo) cell.classList.add('hint');
      if (name === wrongSquare) cell.classList.add('bad');
      if (targets.find((m) => m.to === name)) cell.classList.add(piece ? 'cap' : 'dot');
      if (piece) {
        const s = document.createElement('span');
        s.className = piece.color === 'w' ? 'pw' : 'pb';
        s.textContent = GLYPH[piece.type] + '︎';
        cell.appendChild(s);
      }
      if (owner && owner.captured && name === owner.to) {
        const byMe = owner === myLast;
        const badge = document.createElement('span');
        badge.className = `capb ${byMe ? 'by-me' : 'by-opp'} ${owner.color === 'w' ? 'cb' : 'cw'}`;
        badge.textContent = GLYPH[owner.captured] + '\uFE0E';
        badge.title = t(byMe ? 'board.capturedByMe' : 'board.capturedByOpponent');
        cell.appendChild(badge);
      }
      cell.appendChild(squareLabel(name));
      cell.onclick = () => onSquareClick(name);
      board.appendChild(cell);
    }
  }
  renderCaptures();
  renderProgress();
  $('undoB').disabled = busy || !game.history().length;
  $('redoB').disabled = busy || !redoStack.length;
}

/* Every square carries its own name in the corner, so the learner does not have to count files and ranks. */
function squareLabel(name) {
  const l = document.createElement('span');
  l.className = 'co';
  l.textContent = name;
  return l;
}

/* ---------- hints ---------- */

const hintItem = (x) => `<li><b>${tm(x.label)}.</b> ${tm(x.text)}</li>`;

function hintList(items) {
  return '<ul>' + items.map(hintItem).join('') + '</ul>';
}

/* Opening phase: level 1 shows the piece and the idea, level 2 the move with a full explanation. */
function renderOpeningHint() {
  const box = $('hintBox');
  const expected = opening.moves[ply];
  const mv = !freePlay && hintLevel && expected && isMyTurn() ? findMove(expected) : null;
  if (!mv) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const reasons = otherPieceReasons(mv, opening.moves, ply);
  const others = reasons.length ? { label: ['label.whyNotOthers'], text: ['raw', '<ul>' + reasons.map((r) => `<li>${tm(r)}</li>`).join('') + '</ul>'] } : null;
  if (hintLevel === 1) {
    box.innerHTML = t('hint.step1', { square: mv.from, idea: plyComment(ply), others: others ? hintItem(others) : '' });
    return;
  }
  const items = [{ label: ['label.why'], text: ['raw', plyExplanation(ply)] }];
  for (const x of explainMove(mv, null)) {
    if (!['label.why', 'label.alternative'].includes(x.label[0])) items.push(x);
  }
  // "Why not another piece" goes right after "why this piece", or after "why" when that item is absent.
  if (others) items.splice(items.findIndex((x) => x.label[0] === 'label.whyPiece') + 1 || 1, 0, others);
  box.innerHTML = t('hint.head', { san: san(expected) }) + hintList(items);
}

/* Free play: engine hint. */
function renderFreeHint() {
  const box = $('hintBox');
  if (!freePlay || !autoHint || !freeHint) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.innerHTML =
    freeHint === 'pending'
      ? t('hint.pending')
      : t('hint.head', { san: san(freeHint.move.san), engine: !!freeHint.lines }) + hintList(freeHint.items);
}

function renderHint() {
  if (mode === 'tactics') renderTacticsHint();
  else if (freePlay) renderFreeHint();
  else renderOpeningHint();
}

function computeFreeHint() {
  if (!freePlay || !autoHint || !isMyTurn() || game.game_over()) {
    freeHint = null;
    renderFreeHint();
    return;
  }
  startCoach();
  const fen = game.fen();
  // A hint for this position is already on screen (Stockfish has just finished loading): keep it until the better one arrives.
  const shown = freeHint && freeHint !== 'pending' && freeHint.fen === fen ? freeHint : null;
  if (!shown) {
    freeHint = 'pending';
    renderFreeHint();
  }
  later(() => {
    const ranked = shown ? shown.ranked : rankMoves();
    if (coach.state !== 'ready') {
      if (!shown) setFreeHint(ranked, null);
      return;
    }
    const startedIn = session;
    coachAnalyse(fen, 3).then((lines) => {
      if (startedIn === session && freePlay && game.fen() === fen) setFreeHint(ranked, lines && lines.length ? lines : null);
    });
  }, 30);
}

/* The hint for the current position: Stockfish's best move when `lines` is given, the built-in search otherwise. */
function setFreeHint(ranked, lines) {
  let best = ranked[0].move;
  let alternative = ranked[1] && ranked[0].score - ranked[1].score <= 25 ? ranked[1].move : null;
  let engine = null;
  if (lines) {
    const legal = game.moves({ verbose: true });
    const find = (line) => line && legal.find((m) => m.from + m.to + (m.promotion || '') === line.uci);
    const top = find(lines[0]);
    if (top) {
      const second = find(lines[1]);
      best = top;
      alternative = second && lines[0].score - lines[1].score <= 30 ? second : null;
      engine = {
        score: lines[0],
        line: coachMoves(game.fen(), lines[0].pv.slice(0, 5)).slice(1).map((m) => ({ san: m.san, mine: m.color === mySide() })),
        second: second && !alternative ? { san: second.san, score: lines[1] } : null,
      };
    }
  }
  const items = explainMove(best, alternative);
  if (engine) items.push({ label: ['label.engine'], text: ['explain.engine', engine] });
  freeHint = { move: best, items, ranked, lines: engine ? lines : null, fen: game.fen() };
  renderFreeHint();
  render();
}

/* ---------- moves ---------- */

function onSquareClick(square) {
  if (busy || !isMyTurn() || game.game_over()) return;
  if (mode === 'tactics' ? tactics.done : !freePlay && ply >= opening.moves.length) return;
  const target = targets.find((m) => m.to === square);
  if (selected && target) {
    if (mode === 'tactics') playPuzzleMove(selected, square);
    else playLearnerMove(selected, square);
    return;
  }
  const p = game.get(square);
  if (p && p.color === mySide()) {
    selected = square;
    targets = game.moves({ square, verbose: true });
  } else {
    selected = null;
    targets = [];
  }
  render();
}

/*
 * Free play: is the built-in comment `c` on a move still worth showing next to Stockfish's verdict?
 * Facts stay; judgements stay only when they do not contradict the verdict.
 */
function keepComment(c, verdict) {
  const key = c.message[0];
  const fine = verdict === 'best' || verdict === 'good';
  if (['comment.mate', 'comment.castle', 'comment.capture', 'comment.check'].includes(key)) return true;
  if (key === 'comment.normal') return false;
  if (c.kind === 'no' || c.kind === 'wa') return !fine;
  return fine || verdict === 'inaccuracy';
}

function playLearnerMove(from, to) {
  redoStack = [];
  const no = moveNumber();
  // Free play: compare with the best move before the position changes.
  const analysed = freePlay && freeHint && freeHint.lines && freeHint.fen === game.fen() ? freeHint : null;
  const verdict = freePlay && !analysed ? compareWithBest((freeHint && freeHint.ranked) || rankMoves(), from, to) : null;
  // The reason for Stockfish's move has to be worked out before the position changes.
  const bestWhy = analysed && !(analysed.move.from === from && analysed.move.to === to) ? explainMove(analysed.move, null)[0].text : null;
  const fenBefore = game.fen();
  const m = game.move({ from, to, promotion: 'q' });
  selected = null;
  targets = [];

  if (freePlay) {
    freeHint = null;
    renderFreeHint();
    const c = commentOnMove(m);
    if (verdict && verdict.better && c.kind !== 'no') c.kind = 'wa';
    let review = null; // Stockfish's opinion, filled in when it arrives
    const text = () => {
      if (review) {
        const params = { ...review, best: san(review.best), reply: review.reply && san(review.reply), why: bestWhy ? tm(bestWhy) : '' };
        return (keepComment(c, review.kind) ? tm(c.message) + ' ' : '') + t(`review.${review.kind}`, params);
      }
      let s = tm(c.message);
      if (verdict && verdict.only) s += ' ' + t('comment.onlyGood');
      if (verdict && verdict.better) s += ' ' + t('comment.better', { san: san(verdict.better), why: tm(verdict.why) });
      return s;
    };
    const shown = () => t('feedback.yourMove', { san: san(m.san) }) + ' ' + text();
    setFeedback(c.kind, shown);
    addLog(c.kind, () => `${no} ${san(m.san)}`, text);
    if (analysed && !game.game_over()) {
      const entry = logEntries[0];
      const startedIn = session;
      coachReview(fenBefore, analysed.lines, m.from + m.to + (m.promotion || ''), game.fen()).then((r) => {
        if (!r || startedIn !== session) return;
        review = r;
        const kind = { best: 'ok', good: 'ok', inaccuracy: 'wa' }[r.kind] || 'no';
        entry.kind = kind;
        if (feedback.html === shown) feedback.kind = kind;
        renderFeedback();
        renderLog();
      });
    }
    botLine = () => t('bot.thinking');
    renderBotLine();
    busy = true;
    render();
    later(playBotMove, 900);
    return;
  }

  const i = ply;
  if (m.san === opening.moves[i]) {
    wrongSquare = null;
    hintLevel = 0;
    tries = 0;
    renderOpeningHint();
    setFeedback('ok', () => t('feedback.correct', { san: san(m.san) }) + ' ' + plyExplanation(i));
    addLog('ok', () => `${no} ${san(m.san)}`, () => plyComment(i));
    ply++;
    render();
    later(playOpponentBookMove, 650);
    return;
  }

  mistakes++;
  tries++;
  wrongSquare = m.to;
  const reason = wrongMoveReason(m);
  const showTheory = tries >= 2;
  setFeedback('no', () =>
    t('feedback.wrong', { san: san(m.san) }) +
      ' ' +
      tm(reason) +
      (showTheory ? t('feedback.theory', { san: san(opening.moves[i]), text: plyExplanation(i) }) : ' ' + t('feedback.tryAgain')),
  );
  addLog('no', () => `${no} ${san(m.san)}`, () => tm(reason));
  busy = true;
  render();
  later(() => {
    game.undo();
    wrongSquare = null;
    busy = false;
    if (showTheory) hintLevel = 2;
    renderOpeningHint();
    render();
  }, 1300);
}

function playOpponentBookMove() {
  if (ply >= opening.moves.length) {
    finishOpening();
    return;
  }
  if (isMyTurn()) return;
  const no = moveNumber();
  const i = ply;
  const m = game.move(opening.moves[i]);
  ply++;
  if (m.captured) {
    const previous = feedback.html;
    setFeedback(feedback.kind, () =>
      previous() + `<br><b>${t('opponent.took', { piece: m.captured, square: m.to })}</b> ${t('opponent.badge', { square: m.to })}`,
    );
  }
  addLog(
    'ne',
    () => `${no} ${san(m.san)}`,
    () => (m.captured ? t('opponent.took', { piece: m.captured, square: m.to }) + ' ' : '') + t('opponent.prefix') + plyComment(i),
  );
  render();
  if (ply >= opening.moves.length) finishOpening();
}

function finishOpening() {
  $('hintBox').hidden = true;
  const n = mistakes;
  setFeedback('ok', () => t('feedback.openingDone', { mistakes: n }));
  $('playB').hidden = false;
  render();
}

function playBotMove() {
  if (game.game_over()) {
    busy = false;
    gameOver();
    return;
  }
  later(() => {
    const no = moveNumber();
    const m = game.move(botMove());
    busy = false;
    const parts = explainBotMove(m);
    const text = () => parts.map(tm).join(' ');
    botLine = () => t('bot.move', { san: san(m.san) }) + ' ' + text();
    renderBotLine();
    addLog('ne', () => `${no} ${san(m.san)}`, text);
    render();
    if (game.game_over()) {
      gameOver();
      return;
    }
    computeFreeHint();
  }, 60);
}

function gameOver() {
  freeHint = null;
  renderFreeHint();
  if (game.in_checkmate()) {
    const learnerLost = isMyTurn();
    setFeedback(learnerLost ? '' : 'ok', () => t(learnerLost ? 'over.lost' : 'over.won'));
  } else {
    setFeedback('', () => t('over.draw'));
  }
  render();
}

/* ---------- take back / redo (one ply at a time) ---------- */

function resetTransientState() {
  selected = null;
  targets = [];
  wrongSquare = null;
  hintLevel = 0;
  tries = 0;
  freeHint = null;
}

function refreshHintAfterStep() {
  if (freePlay && isMyTurn() && !game.game_over()) computeFreeHint();
  else {
    freeHint = null;
    renderHint();
  }
}

function takeBack() {
  if (busy) return false;
  const undone = game.undo();
  if (!undone) return false;
  redoStack.push(undone);
  resetTransientState();
  botLine = null;
  renderBotLine();
  $('hintBox').hidden = true;
  const length = game.history().length;
  if (freePlay && length < opening.moves.length) {
    freePlay = false;
    renderStaticText();
  }
  if (!freePlay) {
    ply = length;
    $('playB').hidden = true;
  }
  refreshHintAfterStep();
  const myTurn = isMyTurn();
  setFeedback('', () =>
    t('undo.feedback', { who: whoMoved(undone), san: san(undone.san), captured: !!undone.captured, myTurn }),
  );
  addLog('ne', () => '↶', () => t('undo.log', { who: whoMoved(undone), san: san(undone.san) }));
  render();
  return true;
}

function redoMove() {
  if (busy || !redoStack.length) return false;
  const m = game.move(redoStack.pop().san);
  if (!m) {
    redoStack = [];
    render();
    return false;
  }
  resetTransientState();
  $('hintBox').hidden = true;
  addLog('ne', () => '↷', () => t('redo.log', { who: whoMoved(m), san: san(m.san) }));

  if (!freePlay) {
    ply = game.history().length;
    if (ply >= opening.moves.length) {
      if (redoStack.length) {
        freePlay = true;
        autoHint = true;
        renderStaticText();
      } else {
        render();
        finishOpening();
        return true;
      }
    }
  }

  const myTurn = isMyTurn();
  if (!myTurn && !redoStack.length) {
    setFeedback('', () => t('redo.opponentReplies', { san: san(m.san) }));
    if (freePlay) {
      busy = true;
      render();
      playBotMove();
    } else {
      render();
      later(playOpponentBookMove, 400);
    }
    return true;
  }
  refreshHintAfterStep();
  setFeedback('', () => t('redo.feedback', { who: whoMoved(m), san: san(m.san), myTurn }));
  render();
  return true;
}

/* ---------- setup ---------- */

function start(o) {
  session++;
  mode = 'openings';
  opening = o;
  game.reset();
  redoStack = [];
  ply = 0;
  mistakes = 0;
  busy = false;
  freePlay = false;
  autoHint = true;
  resetTransientState();
  botLine = null;
  renderBotLine();
  logEntries = [];
  renderLog();
  $('hintBox').hidden = true;
  $('playB').hidden = true;
  const side = playAs;
  setFeedback('', () => t(side === 'w' ? 'start.white' : 'start.black'));
  renderStaticText();
  render();
  if (side === 'b') later(playOpponentBookMove, 500);
}

function setLanguage(lang) {
  saveLang(lang);
  renderStaticText();
  renderFeedback();
  renderBotLine();
  renderLog();
  renderHint();
  render();
}

document.querySelectorAll('.lang button').forEach((b) => {
  b.onclick = () => setLanguage(b.dataset.lang);
});

$('hintB').onclick = () => {
  if (mode === 'tactics') {
    requestTacticsHint();
    return;
  }
  if (freePlay) {
    autoHint = !autoHint;
    renderStaticText();
    if (autoHint) computeFreeHint();
    else {
      freeHint = null;
      renderFreeHint();
    }
    render();
    return;
  }
  if (!isMyTurn() || ply >= opening.moves.length) return;
  hintLevel = Math.min(2, hintLevel + 1);
  renderOpeningHint();
  render();
};
$('resetB').onclick = () => (mode === 'tactics' ? startPuzzle(tactics.puzzle) : start(opening));
$('nextB').onclick = () => startTactics();
document.querySelectorAll('.modes button').forEach((b) => {
  b.onclick = () => {
    const target = b.dataset.mode;
    if (target === 'openings') {
      if (mode !== 'openings') start(opening);
    } else if (mode !== 'tactics' || tactics.section !== target) startTactics(null, target);
  };
});
document.querySelectorAll('.sides button').forEach((b) => {
  b.onclick = () => setSide(b.dataset.side);
});
$('undoB').onclick = () => takeBack();
$('redoB').onclick = () => redoMove();
$('playB').onclick = () => {
  freePlay = true;
  autoHint = true;
  $('playB').hidden = true;
  renderStaticText();
  setFeedback('', () => t('feedback.freePlayIntro'));
  render();
  if (!isMyTurn()) {
    busy = true;
    playBotMove();
  } else computeFreeHint();
};

start(OPENINGS[0]);

coach.onReady = () => {
  if (freePlay && autoHint && !busy && isMyTurn() && !game.game_over()) computeFreeHint();
};

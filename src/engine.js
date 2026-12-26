/*
 * Position analysis and a small minimax bot.
 * Everything works on the shared `game` instance (chess.js 0.10.x).
 * Functions that explain moves return message descriptors ([key, params]);
 * the text itself comes from the locale files.
 */
const game = new Chess();

const FILES = 'abcdefgh';
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const EVAL_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const CENTER_BONUS = [0, 1, 2, 3, 3, 2, 1, 0];
const CENTER_SQUARES = ['d4', 'e4', 'd5', 'e5'];
const KNIGHT_STEPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const NATURAL_KNIGHT_SQUARE = { b1: 'c3', g1: 'f3', b8: 'c6', g8: 'f6' };

const isCastle = (m) => m.flags.includes('k') || m.flags.includes('q');
const isMinor = (type) => type === 'n' || type === 'b';

/* ---------- bot ---------- */

function evaluate() {
  let score = 0;
  const rows = game.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = rows[r][c];
      if (!p) continue;
      let v = EVAL_VALUE[p.type];
      if (isMinor(p.type)) v += (CENTER_BONUS[r] + CENTER_BONUS[c]) * 5;
      if (p.type === 'p') v += (p.color === 'w' ? 6 - r : r - 1) * 6;
      score += p.color === 'w' ? v : -v;
    }
  }
  return score;
}

/* captures first, most valuable victim / least valuable attacker */
function orderMoves(moves) {
  const key = (m) => (m.captured ? EVAL_VALUE[m.captured] * 10 - EVAL_VALUE[m.piece] : 0);
  return moves.sort((a, b) => key(b) - key(a));
}

function minimax(depth, alpha, beta, maximizing) {
  if (depth === 0) return evaluate();
  const moves = game.moves({ verbose: true });
  if (!moves.length) return game.in_checkmate() ? (maximizing ? -1e5 - depth : 1e5 + depth) : 0;
  orderMoves(moves);
  let best = maximizing ? -Infinity : Infinity;
  for (const m of moves) {
    game.move(m);
    const v = minimax(depth - 1, alpha, beta, !maximizing);
    game.undo();
    if (maximizing) {
      best = Math.max(best, v);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, v);
      beta = Math.min(beta, best);
    }
    if (beta <= alpha) break;
  }
  return best;
}

/* Bot move with a little noise so games differ. */
function botMove(noise = 20) {
  const maximizing = game.turn() === 'w';
  let best = null;
  let bestValue = maximizing ? -Infinity : Infinity;
  for (const m of orderMoves(game.moves({ verbose: true }))) {
    game.move(m);
    const v = minimax(2, -Infinity, Infinity, !maximizing) + (Math.random() - 0.5) * noise;
    game.undo();
    if (maximizing ? v > bestValue : v < bestValue) {
      bestValue = v;
      best = m;
    }
  }
  return best;
}

/* All legal moves for the side to move, best first (score from that side's view). */
function rankMoves() {
  const maximizing = game.turn() === 'w';
  const ranked = [];
  for (const m of orderMoves(game.moves({ verbose: true }))) {
    game.move(m);
    const v = minimax(2, -Infinity, Infinity, !maximizing);
    game.undo();
    ranked.push({ move: m, score: maximizing ? v : -v });
  }
  return ranked.sort((a, b) => b.score - a.score);
}

/*
 * Free play: how the move from -> to compares with the best move of `ranked` (rankMoves() of the current position,
 * before the move is made). Says something only when the search is sure:
 *   { only: true }                 the move is the best one and every other move is clearly weaker;
 *   { better: san, why: [key, p] } another move is clearly stronger, with the reason from explainMove.
 * Returns null otherwise: in a quiet position a shallow search cannot tell good moves apart.
 */
function compareWithBest(ranked, from, to) {
  const CLEARLY = 150; // one and a half pawns
  const best = ranked[0];
  const mine = ranked.find((x) => x.move.from === from && x.move.to === to && (!x.move.promotion || x.move.promotion === 'q'));
  if (!mine) return null;
  if (mine === best) return ranked[1] && best.score - ranked[1].score >= CLEARLY ? { only: true } : null;
  if (best.score - mine.score < CLEARLY) return null;
  return { better: best.move.san, why: explainMove(best.move, null)[0].text };
}

/* ---------- tactics ---------- */

/* Called right after a move: can the side to move win the piece on `square` for free? */
function isHanging(square, piece) {
  const captures = game.moves({ verbose: true }).filter((x) => x.to === square && x.captured);
  if (!captures.length) return false;
  if (captures.some((x) => VALUE[x.piece] < VALUE[piece])) return true;
  game.move(captures[0]);
  const defended = game.moves({ verbose: true }).some((x) => x.to === square);
  game.undo();
  return !defended;
}

/* Captures the side to move can make that win material. */
function winningCaptures(chess) {
  const result = [];
  const seen = {};
  for (const x of chess.moves({ verbose: true })) {
    if (!x.captured || x.captured === 'k' || seen[x.to]) continue;
    let wins = VALUE[x.piece] < VALUE[x.captured];
    if (!wins) {
      chess.move(x);
      wins = !chess.moves({ verbose: true }).some((y) => y.to === x.to);
      chess.undo();
    }
    if (wins) {
      seen[x.to] = true;
      result.push(x);
    }
  }
  return result;
}

/* What the side NOT to move could win if it were their turn. */
function threats() {
  const fen = game.fen().split(' ');
  fen[1] = fen[1] === 'w' ? 'b' : 'w';
  fen[3] = '-';
  const probe = new Chess();
  return probe.load(fen.join(' ')) ? winningCaptures(probe) : [];
}

const asTargets = (captures) => captures.map((x) => ({ piece: x.captured, square: x.to }));

/* Squares a piece of `type` standing on `square` attacks in the current position. */
function attackedSquares(square, type, color) {
  const f = FILES.indexOf(square[0]);
  const r = +square[1];
  const out = [];
  const onBoard = (F, R) => F >= 0 && F < 8 && R >= 1 && R <= 8;
  const name = (F, R) => FILES[F] + R;
  if (type === 'n') {
    for (const [a, b] of KNIGHT_STEPS) if (onBoard(f + a, r + b)) out.push(name(f + a, r + b));
    return out;
  }
  if (type === 'p') {
    const dir = color === 'w' ? 1 : -1;
    for (const a of [-1, 1]) if (onBoard(f + a, r + dir)) out.push(name(f + a, r + dir));
    return out;
  }
  if (type === 'k') {
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) if ((a || b) && onBoard(f + a, r + b)) out.push(name(f + a, r + b));
    }
    return out;
  }
  const dirs = [];
  if (type !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (type !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  for (const [a, b] of dirs) {
    let F = f + a;
    let R = r + b;
    while (onBoard(F, R)) {
      out.push(name(F, R));
      if (game.get(name(F, R))) break;
      F += a;
      R += b;
    }
  }
  return out;
}

function homeSquares(color) {
  return color === 'w' ? { n: ['b1', 'g1'], b: ['c1', 'f1'] } : { n: ['b8', 'g8'], b: ['c8', 'f8'] };
}

/* Minor pieces still on their starting squares: [{ piece, square }]. */
function undevelopedPieces(color) {
  const home = homeSquares(color);
  const result = [];
  for (const type of ['n', 'b']) {
    for (const square of home[type]) {
      const p = game.get(square);
      if (p && p.type === type && p.color === color) result.push({ piece: type, square });
    }
  }
  return result;
}

/* ---------- opening principles ---------- */

/* Returns a locale key if move `m` (already played) breaks a basic opening rule. */
function principleKey(m) {
  const history = game.history({ verbose: true });
  if (m.piece === 'k' && !isCastle(m) && history.length < 30) return 'principle.king';
  if (m.piece === 'q' && history.length < 14) return 'principle.queen';
  if (m.piece !== 'p' && history.length < 20 && history.slice(0, -1).some((x) => x.color === m.color && x.to === m.from)) {
    return 'principle.movedTwice';
  }
  if (m.piece === 'n' && 'ah'.includes(m.to[0])) return 'principle.knightOnRim';
  if (m.piece === 'p' && m.from[0] === 'f' && history.length < 20) return 'principle.fPawn';
  if (m.piece === 'p' && 'abgh'.includes(m.from[0]) && history.length < 16) return 'principle.edgePawn';
  return null;
}

/* Why a move that is off the opening line is not right. `m` is already played. */
function wrongMoveReason(m) {
  if (isHanging(m.to, m.piece)) return ['wrong.hanging'];
  const p = principleKey(m);
  return p ? [p] : ['wrong.offPlan'];
}

/* Comment on the learner's move in free play. `m` is already played. */
function commentOnMove(m) {
  if (game.in_checkmate()) return { kind: 'ok', message: ['comment.mate'] };
  if (isHanging(m.to, m.piece)) return { kind: 'no', message: ['comment.blunder', { piece: m.piece, square: m.to }] };
  const loose = game.moves({ verbose: true }).filter((x) => x.captured && x.captured !== 'p' && isHanging(x.to, x.captured));
  if (loose.length) return { kind: 'no', message: ['comment.undefended', { piece: loose[0].captured, square: loose[0].to }] };
  if (isCastle(m)) return { kind: 'ok', message: ['comment.castle'] };
  if (m.captured) return { kind: 'ok', message: ['comment.capture', { piece: m.captured }] };
  const p = principleKey(m);
  if (p) return { kind: 'wa', message: [p] };
  if (game.in_check()) return { kind: 'ok', message: ['comment.check'] };
  const homeRank = m.color === 'w' ? '1' : '8';
  if (isMinor(m.piece) && m.from[1] === homeRank) return { kind: 'ok', message: ['comment.develop'] };
  if (m.piece === 'p' && 'de'.includes(m.from[0]) && game.history().length < 16) return { kind: 'ok', message: ['comment.centerPawn'] };
  return { kind: 'ne', message: ['comment.normal'] };
}

/* Explain the bot's move `m` (already played) to the learner. */
function explainBotMove(m) {
  const parts = [];
  if (m.captured) parts.push(['bot.took', { piece: m.captured, square: m.to }]);
  if (game.in_check()) parts.push(['bot.check']);
  const t = threats();
  if (t.length) parts.push(['bot.underAttack', { targets: asTargets(t) }]);
  if (!parts.length) {
    if (isCastle(m)) parts.push(['bot.castled']);
    else if (isMinor(m.piece) && m.from[1] === (m.color === 'w' ? '1' : '8')) parts.push(['bot.develops']);
    else parts.push(['bot.quiet']);
  }
  return parts;
}

/*
 * Explain why move `m` (not yet played) is good, as a list of
 * { label: [key, params], text: [key, params] } items.
 * `alternative` is an optional second move of similar strength.
 */
/*
 * Why the book move `m` is not played with another piece. Says only what is certain: opening principles,
 * the castling rule and what the book line itself does later. Returns [key, params] pairs for tm().
 * `line` is the opening's move list and `index` the position of `m` in it.
 */
function otherPieceReasons(m, line, index) {
  const color = m.color;
  const legal = game.moves({ verbose: true });
  const canMove = (square) => legal.some((x) => x.from === square && !isCastle(x));
  const attacked = threats().map((x) => x.to);
  const undeveloped = undevelopedPieces(color);
  const rights = game.fen().split(' ')[2];

  // Later book moves of this colour, keyed by the square the piece stands on now.
  const later = {};
  const changed = {};
  let played = 0;
  for (let i = index; i < line.length; i++) {
    const x = game.move(line[i]);
    if (!x) break;
    played++;
    if (i > index && x.color === color && !changed[x.from] && !later[x.from]) later[x.from] = x;
    changed[x.to] = true;
  }
  while (played--) game.undo();

  const others = [];
  for (const file of FILES) {
    for (let rank = 1; rank <= 8; rank++) {
      const square = file + rank;
      const p = game.get(square);
      if (p && p.color === color && square !== m.from) others.push({ piece: p.type, square });
    }
  }
  const atHome = (x) => undeveloped.some((u) => u.square === x.square);
  const reasons = [];

  const queen = others.find((x) => x.piece === 'q');
  if (queen && canMove(queen.square) && !later[queen.square] && undeveloped.length) reasons.push(['others.queen']);

  const comingLater = others
    .filter((x) => later[x.square] && (x.piece === 'q' || atHome(x)))
    .map((x) => ({ ...x, san: later[x.square].san }));
  if (comingLater.length) reasons.push(['others.later', { pieces: comingLater }]);

  const developed = others.filter((x) => isMinor(x.piece) && !atHome(x) && canMove(x.square) && !attacked.includes(x.square));
  if (developed.length) reasons.push(['others.developed', { pieces: developed }]);

  if (m.piece !== 'k') {
    const king = others.find((x) => x.piece === 'k');
    const castleLater = later[king.square] && isCastle(later[king.square]) ? later[king.square] : null;
    const long = castleLater && castleLater.flags.includes('q');
    const rookSquare = (long ? 'a' : 'h') + (color === 'w' ? '1' : '8');
    const right = color === 'w' ? (long ? 'Q' : 'K') : long ? 'q' : 'k';
    const anyRight = color === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
    const kingCould = anyRight && canMove(king.square);
    const rookCould = rights.includes(right) && rookSquare !== m.from && canMove(rookSquare);
    if (kingCould || rookCould) {
      reasons.push(['others.castling', { king: kingCould, rook: rookCould ? rookSquare : null, san: castleLater ? castleLater.san : null }]);
    }
  }
  return reasons;
}

function explainMove(m, alternative) {
  const color = m.color;
  const items = [];
  const add = (label, text) => items.push({ label, text });
  const pending = threats();
  const undevelopedBefore = undevelopedPieces(color);
  const castle = isCastle(m);
  const fromHome = isMinor(m.piece) && homeSquares(color)[m.piece].includes(m.from);
  const before = attackedSquares(m.from, m.piece, color);

  game.move(m);
  const mate = game.in_checkmate();
  const check = game.in_check();
  const stillWinnable = winningCaptures(game);
  const created = threats();
  const now = attackedSquares(m.to, m.piece, color);
  const defends = now
    .filter((s) => {
      const p = game.get(s);
      return p && p.color === color && p.type !== 'k';
    })
    .map((s) => ({ piece: game.get(s).type, square: s }));
  const center = now.filter((s) => CENTER_SQUARES.includes(s));
  const undevelopedAfter = undevelopedPieces(color);
  const rights = game.fen().split(' ')[2];
  const canCastle = color === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  const queenHome = color === 'w' ? 'd1' : 'd8';
  const queenStillHome = (game.get(queenHome) || {}).type === 'q';
  game.undo();

  const castled = game.history({ verbose: true }).some((x) => x.color === color && isCastle(x));

  let purpose;
  if (mate) purpose = ['explain.mate'];
  else if (m.captured) purpose = ['explain.capture', { piece: m.captured, square: m.to }];
  else if (pending.some((x) => x.to === m.from)) purpose = ['explain.escape', { piece: m.piece, square: m.from }];
  else if (pending.length && stillWinnable.length < pending.length) purpose = ['explain.defend', { targets: asTargets(pending) }];
  else if (castle) purpose = ['explain.castle'];
  else if (check) purpose = ['explain.check'];
  else if (created.length) purpose = ['explain.threat', { targets: asTargets(created) }];
  else if (fromHome) purpose = ['explain.develop'];
  else purpose = ['explain.improve'];
  add(['label.why'], purpose);

  if (fromHome && !mate) {
    add(
      ['label.whyPiece', { piece: m.piece }],
      undevelopedBefore.length === 1 ? ['explain.lastMinor'] : ['explain.stillHome', { pieces: undevelopedBefore }],
    );
  }

  const natural = NATURAL_KNIGHT_SQUARE[m.from];
  if (m.piece === 'n' && natural && natural !== m.to) {
    const blocker = game.get(natural);
    if (blocker && blocker.color === color) {
      add(['label.whySquare', { square: m.to }], ['explain.knightDetour', { natural, to: m.to, blocker: blocker.type }]);
    }
  }

  if (!castle && !mate) {
    add(['label.gives'], [
      'explain.gives',
      { piece: m.piece, from: m.from, to: m.to, now: now.length, before: before.length, center, defends },
    ]);
  }

  if (!mate) {
    let next;
    if (undevelopedAfter.length) next = ['explain.nextDevelop', { pieces: undevelopedAfter }];
    else if (!castled && !castle && canCastle) next = ['explain.nextCastle'];
    else if (queenStillHome) next = ['explain.nextQueen', { square: queenHome }];
    else next = ['explain.nextGeneral'];
    add(['label.next'], next);
  }

  if (alternative) add(['label.alternative'], ['explain.alternative', { san: alternative.san }]);
  return items;
}

/* ---------- tactics puzzles ---------- */

/*
 * Facts about a solved puzzle, for the explanation shown afterwards.
 * `uciMoves[0]` is the opponent's move, `uciMoves[1]` the learner's key move.
 */
function puzzleSummary(fen, uciMoves, side, alt = '', after = '') {
  const probe = new Chess();
  probe.load(fen);
  const play = (uci) => probe.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  play(uciMoves[0]);
  // What the opponent was about to win before the key move (pawns left out, as below).
  const opponent = side === 'w' ? 'b' : 'w';
  const asIfToMove = (color) => {
    const parts = probe.fen().split(' ');
    parts[1] = color;
    parts[3] = '-';
    const copy = new Chess();
    return copy.load(parts.join(' ')) ? copy : null;
  };
  const opponentToMove = probe.in_check() ? null : asIfToMove(opponent);
  const pending = opponentToMove ? asTargets(winningCaptures(opponentToMove)).filter((x) => x.piece !== 'p') : [];
  // The best move other than the key move, found by Stockfish offline (see scripts/annotate_puzzles.py).
  let other = null;
  const otherMove = alt && play(alt.slice(0, -1));
  if (otherMove) {
    other = { san: otherMove.san, kind: alt.slice(-1) };
    probe.undo();
  }
  const key = play(uciMoves[1]);
  const check = probe.in_check();
  const mateAtOnce = probe.in_checkmate();

  // What the learner would win next if the opponent did nothing about it.
  let threatsAfterKey = [];
  let parried = []; // threats of the opponent that the key move removed
  if (!mateAtOnce) {
    const again = asIfToMove(side);
    // Pawns are left out: they are rarely the point of a puzzle and only blur the explanation.
    if (again) threatsAfterKey = asTargets(winningCaptures(again)).filter((x) => x.piece !== 'p');
    const stillThere = winningCaptures(probe).map((x) => x.to);
    parried = pending.filter((x) => !stillThere.includes(x.square));
  }

  const won = key.captured ? [key.captured] : [];
  const lost = [];
  let promoted = key.promotion || null; // piece type the learner's pawn became
  let finalSan = key.san; // the learner's last move in the line
  for (const uci of uciMoves.slice(2)) {
    const m = play(uci);
    if (m.captured) (m.color === side ? won : lost).push(m.captured);
    if (m.color === side) {
      finalSan = m.san;
      if (m.promotion) promoted = m.promotion;
    }
  }
  // Equal pieces that changed hands are a trade, not a win and a loss.
  const given = lost.slice();
  const gained = [];
  const traded = [];
  for (const piece of won) {
    const at = given.indexOf(piece);
    if (at < 0) gained.push(piece);
    else {
      given.splice(at, 1);
      traded.push(piece);
    }
  }

  // What follows the line, also from Stockfish: "uci uci ...:outcome".
  let next = null;
  const [sequence, outcome] = after.split(':');
  if (outcome) {
    const copy = new Chess();
    copy.load(probe.fen());
    const moves = [];
    let last = null;
    for (const uci of sequence ? sequence.split(' ') : []) {
      last = copy.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (!last) break;
      moves.push({ san: last.san, mine: last.color === side });
    }
    if (last || !sequence) next = { moves, outcome, promoted: (last && last.promotion) || null };
  }

  return {
    san: key.san,
    piece: key.piece,
    square: key.to,
    captured: key.captured || null,
    traded,
    gained,
    given,
    alt: other,
    after: next,
    check,
    mateAtOnce,
    threats: threatsAfterKey,
    parried,
    won,
    lost,
    promoted,
    finalSan,
    mate: probe.in_checkmate(),
  };
}

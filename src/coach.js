/*
 * Optional strong engine for free play: Stockfish compiled to JavaScript, loaded at run time from cdnjs
 * into a Web Worker. Stockfish is GPL-3.0; it is not part of this repository or of the bundle.
 * When it cannot be loaded (offline, blocked by a content security policy, no Worker support),
 * the trainer keeps using the small built-in search from engine.js.
 */
const COACH_URL = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';
const COACH_DEPTH = 12;
const COACH_MATE = 100000; // a mate as a score in centipawns, so that scores can be compared

const coach = {
  state: 'off', // 'off' | 'loading' | 'ready' | 'failed'
  worker: null,
  queue: [], // jobs waiting: { fen, lines, depth, resolve }
  job: null, // the job being searched; `found[depth]` is filled in as the engine reports lines
  onReady: null, // called once, when the engine has answered
};

function startCoach() {
  if (coach.state !== 'off') return;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    coach.state = 'failed';
    return;
  }
  coach.state = 'loading';
  // The worker is a one-line script that pulls the engine in. Unlike fetching the code first, this also works
  // on pages whose content security policy allows scripts from the CDN but no cross-origin requests.
  try {
    const source = new Blob([`importScripts(${JSON.stringify(COACH_URL)});`], { type: 'application/javascript' });
    const worker = new Worker(URL.createObjectURL(source));
    worker.onmessage = (e) => coachLine(String(e.data));
    worker.onerror = stopCoach;
    coach.worker = worker;
    worker.postMessage('uci');
  } catch (error) {
    stopCoach();
  }
}

function stopCoach() {
  coach.state = 'failed';
  if (coach.worker) coach.worker.terminate();
  coach.worker = null;
  const waiting = coach.queue.concat(coach.job ? [coach.job] : []);
  coach.queue = [];
  coach.job = null;
  for (const job of waiting) job.resolve(null);
}

/* One line of engine output. */
function coachLine(line) {
  if (line === 'uciok') {
    coach.state = 'ready';
    if (coach.onReady) coach.onReady();
    pumpCoach();
    return;
  }
  const job = coach.job;
  if (!job) return;
  if (line.startsWith('bestmove')) {
    coach.job = null;
    // The search may be cut off in the middle of a depth, with only some of the lines updated:
    // take the deepest depth that reported all of them.
    const depths = job.found.filter(Boolean).map((lines) => lines.filter(Boolean));
    const most = Math.max(0, ...depths.map((lines) => lines.length));
    const complete = depths.filter((lines) => lines.length === most);
    job.resolve(complete.length ? complete[complete.length - 1] : []);
    pumpCoach();
    return;
  }
  if (!line.startsWith('info ') || /\b(upperbound|lowerbound)\b/.test(line)) return;
  const pv = line.split(' pv ')[1];
  const score = line.match(/ score (cp|mate) (-?\d+)/);
  if (!pv || !score) return;
  const index = Number((line.match(/ multipv (\d+)/) || [0, 1])[1]) - 1;
  const depth = Number((line.match(/ depth (\d+)/) || [0, 1])[1]);
  const value = Number(score[2]);
  const mate = score[1] === 'mate' ? value : null;
  job.found[depth] = job.found[depth] || [];
  job.found[depth][index] = {
    uci: pv.split(' ')[0],
    pv: pv.split(' '),
    mate,
    // from the point of view of the side to move
    score: mate === null ? value : mate > 0 ? COACH_MATE - mate : -COACH_MATE - mate,
  };
}

function pumpCoach() {
  if (coach.job || !coach.queue.length || coach.state !== 'ready') return;
  const job = (coach.job = coach.queue.shift());
  job.found = [];
  coach.worker.postMessage(`setoption name MultiPV value ${job.lines}`);
  coach.worker.postMessage(`position fen ${job.fen}`);
  coach.worker.postMessage(`go depth ${job.depth} movetime 3000`);
}

/*
 * The best `lines` moves in the position: a promise of [{ uci, pv: [uci], score, mate }], best first,
 * scores in centipawns from the side to move. Resolves with null when the engine is not available.
 */
function coachAnalyse(fen, lines = 1, depth = COACH_DEPTH) {
  return new Promise((resolve) => {
    if (coach.state !== 'ready') {
      resolve(null);
      return;
    }
    coach.queue.push({ fen, lines, depth, resolve });
    pumpCoach();
  });
}

/* UCI moves played from `fen`, as [{ san, color }]; stops at the first move that is not legal. */
function coachMoves(fen, ucis) {
  const probe = new Chess();
  probe.load(fen);
  const moves = [];
  for (const uci of ucis) {
    const m = probe.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (!m) break;
    moves.push({ san: m.san, color: m.color });
  }
  return moves;
}

/*
 * How good was the move `uci` played from `fenBefore`? `lines` is coachAnalyse(fenBefore, 3).
 * A promise of { kind, best, reply, before, after }: `kind` is 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder',
 * `best` the engine's move (SAN), `reply` the opponent's best answer to the played move (SAN),
 * `before` / `after` the scores { score, mate } for the player with the best move and with the played one.
 */
function coachReview(fenBefore, lines, uci, fenAfter) {
  const best = lines[0];
  const same = lines.find((l) => l.uci === uci);
  const played = same
    ? Promise.resolve({ score: same.score, mate: same.mate, reply: same.pv[1] })
    : coachAnalyse(fenAfter).then((r) => (r && r[0] ? { score: -r[0].score, mate: r[0].mate === null ? null : -r[0].mate, reply: r[0].uci } : null));
  return played.then((x) => {
    if (!x) return null;
    const loss = best.score - x.score;
    let kind = 'blunder';
    if (uci === best.uci || loss < 20) kind = 'best';
    else if (loss < 60) kind = 'good';
    else if (loss < 150) kind = 'inaccuracy';
    else if (loss < 350) kind = 'mistake';
    // Still completely winning, or already completely lost: the difference no longer decides the game.
    if ((x.score >= 600 || best.score <= -600) && (kind === 'mistake' || kind === 'blunder')) kind = 'inaccuracy';
    const reply = x.reply ? coachMoves(fenAfter, [x.reply])[0] : null;
    return {
      kind,
      best: coachMoves(fenBefore, [best.uci])[0].san,
      reply: reply ? reply.san : null,
      before: { score: best.score, mate: best.mate },
      after: { score: x.score, mate: x.mate },
    };
  });
}

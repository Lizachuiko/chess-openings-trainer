/*
 * Headless checks: loads the browser scripts into a VM context with a tiny DOM stub
 * and exercises openings, hints, take-back/redo and both locales.
 *   npm test
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { Chess } = require('chess.js');

const root = path.resolve(__dirname, '..');
const CYRILLIC = /[\u0400-\u04FF]/;
const SCRIPTS = ['src/locales/en.js', 'src/locales/ru.js', 'src/i18n.js', 'src/openings.js', 'src/engine.js', 'src/puzzles.js', 'src/tactics.js', 'src/app.js'];

function element() {
  return {
    hidden: false, innerHTML: '', textContent: '', className: '', disabled: false, title: '',
    style: {}, dataset: {}, onclick: null,
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild() {}, prepend() {},
  };
}

function makeContext(search = '') {
  const elements = {};
  const timers = [];
  const storage = {};
  const document = {
    title: '',
    documentElement: { lang: '' },
    getElementById: (id) => (elements[id] = elements[id] || element()),
    querySelectorAll: () => [],
    createElement: () => element(),
  };
  const context = {
    Chess, document, console, URLSearchParams,
    location: { search },
    localStorage: { getItem: (k) => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); } },
    setTimeout: (fn) => timers.push(fn),
  };
  context.window = context;
  vm.createContext(context);
  for (const file of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  context.flush = () => { while (timers.length) timers.shift()(); };
  context.el = (id) => elements[id];
  return context;
}

// Values from another VM realm: copy through JSON so deepStrictEqual compares plain data.
const run = (ctx, code) => {
  const value = vm.runInContext(code, ctx);
  return value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value;
};
let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('ok -', name);
}

test('source files outside locales contain no Cyrillic', () => {
  for (const file of ['index.html', 'src/i18n.js', 'src/openings.js', 'src/engine.js', 'src/puzzles.js', 'src/tactics.js', 'src/app.js', 'src/styles.css', 'src/locales/en.js', 'tests/run.js', 'scripts/bundle.js', 'README.md']) {
    assert(!CYRILLIC.test(fs.readFileSync(path.join(root, file), 'utf8')), file);
  }
});

test('default language is English, ?lang=ru switches to Russian', () => {
  assert.strictEqual(run(makeContext(), 'currentLang'), 'en');
  assert.strictEqual(run(makeContext('?lang=ru'), 'currentLang'), 'ru');
});

test('every key of the English locale exists in Russian', () => {
  const ctx = makeContext();
  const missing = run(ctx, `(() => {
    const out = [];
    const walk = (en, ru, p) => { for (const k of Object.keys(en)) {
      if (k === 'raw') continue;
      if (!(k in ru)) out.push(p + k);
      else if (en[k] && typeof en[k] === 'object' && !Array.isArray(en[k])) walk(en[k], ru[k], p + k + '.');
      else if (Array.isArray(en[k]) && en[k].length !== ru[k].length) out.push(p + k + ' (length)');
    } };
    walk(TRAINER_LOCALES.en, TRAINER_LOCALES.ru, '');
    return out;
  })()`);
  assert.deepStrictEqual(missing, []);
});

for (const lang of ['en', 'ru']) {
  test(`[${lang}] every opening is legal from both sides and every learner move has comments, details and both hint levels`, () => {
    const ctx = makeContext('?lang=' + lang);
    const problems = run(ctx, `(() => {
      const out = [];
      for (const side of ['w', 'b']) for (const o of OPENINGS) {
        const tag = o.id + ' as ' + side + ' ';
        playAs = side; opening = o; game.reset(); ply = 0; freePlay = false;
        if (!openingText('idea')) out.push(tag + 'no idea');
        if (openingText('moves').length !== o.moves.length) out.push(tag + 'comment count');
        const used = {};
        while (ply < o.moves.length) {
          if (isMyTurn()) {
            if (!plyDetail(ply)) out.push(tag + o.moves[ply] + ': no details');
            used[o.moves[ply]] = true;
            for (const level of [1, 2]) {
              hintLevel = level; renderOpeningHint();
              const html = document.getElementById('hintBox').innerHTML;
              if (/undefined|NaN|\\[object/.test(html) || !html) out.push(tag + o.moves[ply] + ': hint ' + level);
            }
          }
          if (!game.move(o.moves[ply])) { out.push(tag + 'illegal ' + o.moves[ply]); break; }
          ply++;
        }
        for (const san of Object.keys(openingText('details'))) if (!used[san]) out.push(tag + san + ': details for a move this side never plays');
      }
      return out;
    })()`);
    assert.deepStrictEqual(problems, []);
  });

  test(`[${lang}] free-play hint explains a move without template leftovers`, () => {
    const ctx = makeContext('?lang=' + lang);
    const html = run(ctx, `(() => {
      opening = OPENINGS[0]; game.reset();
      for (const m of opening.moves) game.move(m);
      game.move('Bg5'); game.move('h6');
      freePlay = true; autoHint = true; computeFreeHint();
      return null;
    })()`);
    ctx.flush();
    const text = ctx.el('hintBox').innerHTML;
    assert(text.length > 100, 'hint too short');
    assert(!/undefined|NaN|\[object|explain\.|label\./.test(text), text);
    if (lang === 'en') assert(!CYRILLIC.test(text), 'Cyrillic in English hint');
  });
}

test('the side switch restarts the opening from the other colour and is remembered', () => {
  const ctx = makeContext();
  assert.strictEqual(run(ctx, 'playAs'), 'w');
  run(ctx, `start(OPENINGS[0]); setSide('b');`); // Italian Game as Black
  assert.strictEqual(run(ctx, 'mySide()'), 'b');
  assert.strictEqual(run(ctx, `game.history().join(' ')`), '');
  ctx.flush();
  assert.strictEqual(run(ctx, `game.history().join(' ')`), 'e4', 'White moves first when the learner is Black');
  assert.strictEqual(run(ctx, 'isMyTurn()'), true);
  assert.strictEqual(run(ctx, `localStorage.getItem(SIDE_STORAGE_KEY)`), 'b');
  // Black's whole line can be played through the UI, and the line ends after the learner's last move.
  let learnerMoves = 0;
  while (run(ctx, 'ply < opening.moves.length')) {
    assert.strictEqual(run(ctx, 'game.turn()'), 'b', 'the opponent must have answered before the next learner move');
    run(ctx, `(() => { const m = findMove(opening.moves[ply]); playLearnerMove(m.from, m.to); })()`);
    learnerMoves++;
    ctx.flush();
  }
  assert.strictEqual(learnerMoves, 6);
  assert.strictEqual(run(ctx, 'mistakes'), 0);
  assert.strictEqual(run(ctx, `game.history().join(' ')`), run(ctx, `OPENINGS[0].moves.join(' ')`));
  run(ctx, `setSide('w')`);
  assert.strictEqual(run(ctx, 'isMyTurn()'), true);
  assert.strictEqual(run(ctx, `game.history().length`), 0);
});

test('take back steps one ply at a time and redo restores it', () => {
  const ctx = makeContext();
  run(ctx, `playAs = 'b'; opening = OPENINGS[4]; start(opening);`); // Sicilian, learner is Black
  ctx.flush();
  const history = () => run(ctx, `game.history().join(' ')`);
  assert.strictEqual(history(), 'e4');
  run(ctx, `for (const m of opening.moves.slice(1, 7)) { game.move(m); } ply = 7;`);
  assert.strictEqual(history(), 'e4 c5 Nf3 d6 d4 cxd4 Nxd4');

  assert(run(ctx, 'takeBack()'));
  assert.strictEqual(history(), 'e4 c5 Nf3 d6 d4 cxd4'); // opponent's move undone, opponent waits
  assert.strictEqual(run(ctx, 'ply'), 6);
  ctx.flush();
  assert.strictEqual(history(), 'e4 c5 Nf3 d6 d4 cxd4');

  assert(run(ctx, 'takeBack()'));
  assert.strictEqual(history(), 'e4 c5 Nf3 d6 d4'); // learner's move undone

  assert(run(ctx, 'redoMove()'));
  assert.strictEqual(history(), 'e4 c5 Nf3 d6 d4 cxd4');
  ctx.flush();
  assert.strictEqual(history(), 'e4 c5 Nf3 d6 d4 cxd4'); // still waiting: redo stack not empty
  assert(run(ctx, 'redoMove()'));
  assert.strictEqual(history(), 'e4 c5 Nf3 d6 d4 cxd4 Nxd4');
  assert(!run(ctx, 'redoMove()'));
});

test('taking back past the end of the line returns to opening mode, redo goes back to free play', () => {
  const ctx = makeContext();
  run(ctx, `opening = OPENINGS[0]; game.reset(); for (const m of opening.moves) game.move(m);
            ply = opening.moves.length; freePlay = true; game.move('Nbd2'); game.move('h6');`);
  run(ctx, 'takeBack(); takeBack();');
  assert.strictEqual(run(ctx, 'freePlay'), true);
  run(ctx, 'takeBack();');
  assert.strictEqual(run(ctx, 'freePlay'), false);
  assert.strictEqual(run(ctx, 'ply'), 11);
  run(ctx, 'redoMove();');
  assert.strictEqual(run(ctx, 'freePlay'), true);
});

test('the opening hint says why the move is not played with another piece', () => {
  const ctx = makeContext('?lang=en');
  // London System before 6.Nbd2: the queen, the f1 bishop, two developed pieces, the king and the h1 rook can all move.
  const result = JSON.parse(run(ctx, `(() => {
    opening = OPENINGS.find((o) => o.id === 'london'); start(opening);
    for (const m of opening.moves.slice(0, 10)) game.move(m);
    ply = 10;
    const before = game.fen();
    const reasons = otherPieceReasons(findMove('Nbd2'), opening.moves, ply);
    const html = {};
    for (const level of [1, 2]) { hintLevel = level; renderOpeningHint(); html[level] = document.getElementById('hintBox').innerHTML; }
    return JSON.stringify({ reasons, html, unchanged: game.fen() === before });
  })()`));
  assert(result.unchanged, 'looking ahead in the line must not change the position');
  assert.deepStrictEqual(result.reasons.map((r) => r[0]), ['others.queen', 'others.later', 'others.developed', 'others.castling']);
  assert.deepStrictEqual(result.reasons[1][1].pieces, [{ piece: 'b', square: 'f1', san: 'Bd3' }]);
  assert.deepStrictEqual(result.reasons[2][1].pieces.map((x) => x.square), ['f3', 'f4']);
  assert.deepStrictEqual(result.reasons[3][1], { king: true, rook: 'h1', san: null });
  for (const level of [1, 2]) {
    assert(result.html[level].includes('Why not another piece'), 'hint ' + level + ' has no comparison with other pieces');
    assert(/The queen usually comes out after/.test(result.html[level]), result.html[level]);
  }
});

test('opponent capture is reported in feedback and switching language re-renders it', () => {
  const ctx = makeContext();
  run(ctx, `playAs = 'b'; opening = OPENINGS[4]; start(opening);`);
  ctx.flush();
  run(ctx, `for (const m of opening.moves.slice(1, 6)) game.move(m); ply = 6; playOpponentBookMove();`);
  const en = ctx.el('feedback').innerHTML;
  assert(/took your pawn on d4/.test(en), en);
  run(ctx, `setLanguage('ru')`);
  const ru = ctx.el('feedback').innerHTML;
  const expected = run(ctx, `TRAINER_LOCALES.ru.opponent.took({ piece: 'p', square: 'd4' })`);
  assert(ru.includes(expected), ru);
});

for (const lang of ['en', 'ru']) {
  test(`[${lang}] every tactics puzzle can be solved through the UI flow and gets a clean explanation`, () => {
    const ctx = makeContext('?lang=' + lang);
    const total = run(ctx, 'PUZZLES.length');
    assert(total > 400, 'puzzle set is unexpectedly small');
    const problems = [];
    for (let i = 0; i < total; i++) {
      run(ctx, `(() => { const [id, fen, moves, rating, theme] = PUZZLES[${i}];
        startPuzzle({ id, fen, moves: moves.split(' '), rating, theme, side: fen.split(' ')[1] === 'w' ? 'b' : 'w' }); })()`);
      ctx.flush();
      for (let guard = 0; guard < 6 && !run(ctx, 'tactics.done'); guard++) {
        run(ctx, `(() => { requestTacticsHint(); requestTacticsHint();
          const u = tactics.puzzle.moves[tactics.step]; playPuzzleMove(u.slice(0, 2), u.slice(2, 4)); })()`);
        ctx.flush();
      }
      const html = ctx.el('feedback').innerHTML;
      const id = run(ctx, 'tactics.puzzle.id');
      if (!run(ctx, 'tactics.done')) problems.push(id + ': not solved');
      else if (/undefined|NaN|\[object|themes\.|tactics\./.test(html)) problems.push(id + ': ' + html);
      else if (lang === 'en' && CYRILLIC.test(html)) problems.push(id + ': Cyrillic in English text');
    }
    assert.deepStrictEqual(problems, []);
  });
}

test('a wrong puzzle move is rolled back, lowers the level and still lets the learner finish', () => {
  const ctx = makeContext();
  run(ctx, `(() => { const [id, fen, moves, rating, theme] = PUZZLES.find((p) => p[4] === 'mateIn1');
    startPuzzle({ id, fen, moves: moves.split(' '), rating, theme, side: fen.split(' ')[1] === 'w' ? 'b' : 'w' }); })()`);
  ctx.flush();
  const before = run(ctx, 'game.fen()');
  const level = run(ctx, 'tactics.progress.level');
  run(ctx, `(() => { const key = tactics.puzzle.moves[1];
    const wrong = game.moves({ verbose: true }).find((m) => m.from + m.to !== key.slice(0, 4) && !m.san.includes('#'));
    playPuzzleMove(wrong.from, wrong.to); })()`);
  assert.strictEqual(run(ctx, 'tactics.clean'), false);
  ctx.flush();
  assert.strictEqual(run(ctx, 'game.fen()'), before);
  run(ctx, `(() => { const u = tactics.puzzle.moves[1]; playPuzzleMove(u.slice(0, 2), u.slice(2, 4)); })()`);
  assert.strictEqual(run(ctx, 'tactics.done'), true);
  assert.strictEqual(run(ctx, 'tactics.progress.level'), Math.max(400, level - 20));
});

test('timers from the previous mode do nothing after switching', () => {
  const ctx = makeContext();
  run(ctx, `start(OPENINGS[0]); game.move('e4'); ply = 1; later(playOpponentBookMove, 650); startTactics('fork');`);
  ctx.flush();
  assert.strictEqual(run(ctx, 'mode'), 'tactics');
  assert.strictEqual(run(ctx, 'game.history().length'), 1); // only the puzzle's first move
  run(ctx, 'start(OPENINGS[0])');
  ctx.flush();
  assert.strictEqual(run(ctx, 'game.history().length'), 0);
});

console.log(`\n${passed} checks passed`);

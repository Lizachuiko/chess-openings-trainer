/* English locale (default). */
(() => {
  const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const squares = (n) => (n === 1 ? '1 square' : `${n} squares`);
  const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
  // An engine score from the learner's point of view: '+1.3', '−0.4', 'mate in 3'.
  const evalText = (x) => {
    if (x.mate !== null && x.mate !== undefined) return x.mate > 0 ? `mate in ${x.mate}` : `you are mated in ${-x.mate}`;
    const pawns = (Math.abs(x.score) / 100).toFixed(1);
    return pawns === '0.0' ? '0.0' : (x.score > 0 ? '+' : '−') + pawns;
  };
  const scores = (p) => `Evaluation for you: it was ${evalText(p.before)}, now it is ${evalText(p.after)}.`;
  const reply = (p) => (p.reply ? ` Now your opponent can answer ${p.reply}.` : '');
  // ['p', 'p', 'n'] -> 'two pawns and a knight'
  const counted = (xs) =>
    list(
      [...new Set(xs)].map((x) => {
        const n = xs.filter((y) => y === x).length;
        return n === 1 ? `a ${PIECE[x]}` : `${n === 2 ? 'two' : 'three'} ${PIECE[x]}s`;
      }),
    );
  const targets = (xs) => list(xs.map((x) => `the ${PIECE[x.piece]} on ${x.square}`));
  const pieces = (xs) => list(xs.map((x) => `the ${x.square} ${PIECE[x.piece]}`));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const THEMES = {
    all: {
      name: 'Mixed',
      idea: 'Puzzles on every theme, without telling you which one. In each position look at checks, captures and threats, in that order.',
      tip: 'Go through every check, every capture and every threat.',
      task: 'Find the best move.',
    },
    hangingPiece: {
      name: 'Hanging piece',
      idea: 'A piece is hanging when nobody defends it. Look at every enemy piece: is it attacked? Is it defended? If nobody defends it, take it.',
      tip: 'Find the enemy piece that nobody defends.',
      task: 'Find the piece you can take for free.',
    },
    fork: {
      name: 'Fork',
      idea: 'One piece attacks two targets at once, and your opponent can save only one. Knights and queens fork most often, and the strongest fork comes with check.',
      tip: 'Find a move after which one piece attacks two at once.',
      task: 'Find the fork.',
    },
    pin: {
      name: 'Pin',
      idea: 'A pinned piece cannot move because a more valuable piece stands behind it on the same line. Attack the pinned piece again, or take what it was supposed to defend.',
      tip: 'Find the piece that cannot move because something valuable stands behind it.',
      task: 'Use the pin.',
    },
    skewer: {
      name: 'Skewer',
      idea: 'A pin in reverse: you attack a valuable piece, it has to step aside, and you take what stood behind it.',
      tip: 'Attack a valuable piece that has another piece behind it on the same line.',
      task: 'Find the skewer.',
    },
    discoveredAttack: {
      name: 'Discovered attack',
      idea: 'You move one piece and open a line for another piece that stood behind it. One move creates two threats, and your opponent cannot answer both.',
      tip: 'Move the piece that is blocking your own bishop, rook or queen.',
      task: 'Find the discovered attack.',
    },
    backRankMate: {
      name: 'Back-rank mate',
      idea: 'A king shut in behind its own pawns gets mated by a rook or queen on the last rank. Before you go in, count who controls the entry square.',
      tip: 'The king is boxed in by its own pawns: look at the last rank.',
      task: 'Deliver mate on the back rank.',
    },
    mateIn1: {
      name: 'Mate in 1',
      idea: 'One move ends the game. Test every check: can the king move, can the checking piece be taken, can the check be blocked? Three times no means mate.',
      tip: 'Go through all your checks.',
      task: 'Checkmate in one move.',
    },
    mateIn2: {
      name: 'Mate in 2',
      idea: 'Your first move forces the reply, your second move mates. Start with checks and with moves that take squares away from the king.',
      tip: 'Find a check, or a move that leaves the king almost no squares.',
      task: 'Checkmate in two moves.',
    },
    allMiddlegame: {
      name: 'Mixed',
      idea: 'The middlegame: the opening is over and there is no ready-made scheme any more. Before every move check in this order: what your opponent threatens; which checks, captures and threats you have; if there is nothing, improve your worst piece.',
      tip: 'First look at what your opponent threatens, then at your own checks, captures and threats.',
      task: 'Find the best move.',
    },
    trappedPiece: {
      name: 'Trapped piece',
      idea: 'A piece has no safe squares: wherever it goes, it is taken. Find an enemy piece with nowhere to retreat and attack it. The usual victims are a queen that wandered into your camp and a bishop or knight on the edge of the board.',
      tip: 'Find an enemy piece with no safe retreat and attack it.',
      task: 'Trap the piece that has nowhere to go.',
    },
    capturingDefender: {
      name: 'Removing the defender',
      idea: 'A piece or an important square is defended by a single piece. Capture or trade off that defender, and whatever it guarded is left undefended.',
      tip: 'Find the piece that defends something alone, and take it.',
      task: 'Remove the defender and win material.',
    },
    deflection: {
      name: 'Deflection',
      idea: 'An enemy piece is busy with an important job: it defends another piece, a square or its king. Force it to leave its post with a check, an attack or a sacrifice, and take what it guarded.',
      tip: 'Which enemy piece holds the defense together? Force it away.',
      task: 'Deflect the defender.',
    },
    attraction: {
      name: 'Attraction',
      idea: 'With a sacrifice or a trade you lure an enemy piece, usually the king or the queen, onto a bad square. There it runs into a fork, a pin or checkmate.',
      tip: 'On which square would the enemy king or queen be in trouble? Lure the piece there.',
      task: 'Lure the piece onto a bad square.',
    },
    intermezzo: {
      name: 'In-between move',
      idea: 'Instead of the obvious reply, such as recapturing, you first play a move with a strong threat: a check or an attack on the queen. Your opponent has to answer it, and you play the obvious move next, now with a profit.',
      tip: 'Do not rush to recapture. Is there a check or a stronger threat first?',
      task: 'Find the in-between move.',
    },
    defensiveMove: {
      name: 'Defense',
      idea: 'Sometimes the best move is not an attack but a precise defense. First work out what exactly your opponent threatens. Then choose how to meet it: move the piece away, defend it, block the line or answer with a threat of your own.',
      tip: 'What does your opponent threaten? Find the move after which the threat no longer works.',
      task: 'Find the precise defense.',
    },
    kingsideAttack: {
      name: 'Attack on the king',
      idea: 'The enemy king has castled short and your pieces point at its shelter. An attack works when you have more attackers than there are defenders. Look for checks and blows against the f-, g- and h-pawns.',
      tip: 'Count how many of your pieces point at the king. Start with checks and sacrifices on the pawns in front of it.',
      task: 'Carry out the attack on the king.',
    },
    allEndgame: {
      name: 'Mixed',
      idea: 'The endgame: few pieces are left and the priorities change. The king becomes a strong piece and goes to the center, and a pawn that reaches the last rank decides the game. Count moves precisely: one move changes the result here.',
      tip: 'See whose pawn promotes first and where the king has to stand.',
      task: 'Find the best move.',
    },
    endgameMate: {
      name: 'Endgame checkmate',
      idea: 'Few pieces are left, but checkmate is still possible: the king is stuck on the edge of the board or shut in by its own pawns. Look for checks and count the squares the king still has.',
      tip: 'Go through the checks and see where the king can go after each one.',
      task: 'Deliver checkmate.',
    },
    promotion: {
      name: 'Pawn promotion',
      idea: 'A pawn that reaches the last rank becomes a queen, and that usually decides the game. Remove or deflect the piece that stands in the way of the pawn or guards the promotion square.',
      tip: 'Which of your pawns is closest to promotion? What stops it?',
      task: 'Promote the pawn.',
    },
    pawnEndgame: {
      name: 'Pawn endgame',
      idea: 'Only kings and pawns are left. The king walks in front of its pawn and takes squares away from the enemy king. Before every move count who gets there first: the pawn to promotion or the king to the pawn.',
      tip: 'Count the moves: does the enemy king reach your pawn in time?',
      task: 'Find the precise move in the pawn endgame.',
    },
    rookEndgame: {
      name: 'Rook endgame',
      idea: "The most common endgame. The rook has to be active: stand behind a passed pawn, yours or the enemy's, attack pawns and cut the enemy king off along a file or rank.",
      tip: 'Where is the rook more useful: behind the passed pawn or giving check?',
      task: 'Find the best move in the rook endgame.',
    },
    queenEndgame: {
      name: 'Queen endgame',
      idea: 'With queens on the board checks decide everything. One queen check can attack two targets at once, and a queen trade often leads to a won pawn endgame.',
      tip: 'Go through every queen check: which one attacks something else as well?',
      task: 'Find the best move in the queen endgame.',
    },
    bishopEndgame: {
      name: 'Bishop endgame',
      idea: 'A bishop moves on squares of one color only. It stops pawns from far away and attacks the ones standing on squares of its color. The king helps where the bishop cannot reach.',
      tip: 'On which color do the enemy pawns stand? Can the bishop reach them?',
      task: 'Find the best move in the bishop endgame.',
    },
    knightEndgame: {
      name: 'Knight endgame',
      idea: 'The knight is slow, but it forks. In the endgame a fork of king and pawn, or a check that gains time for your own pawn, often decides the game.',
      tip: 'Does the knight have a check that attacks something else as well?',
      task: 'Find the best move in the knight endgame.',
    },
    zugzwang: {
      name: 'Zugzwang',
      idea: 'Your opponent has no good move at all: every move makes the position worse, and passing is not allowed. Find the quiet move after which your opponent has to give something up.',
      tip: 'Do not look for a check or a capture. Which quiet move leaves your opponent without good moves?',
      task: 'Put your opponent in zugzwang.',
    },
  };

  window.TRAINER_LOCALES = window.TRAINER_LOCALES || {};
  window.TRAINER_LOCALES.en = {
    raw: (s) => s,
    san: (s) => s,

    app: { title: 'Chess Trainer' },
    legend: { mine: 'your move', opponent: "opponent's move", hint: 'hint', myCapture: 'you captured', opponentCapture: 'opponent captured' },
    board: { capturedByMe: 'Your capture', capturedByOpponent: "Opponent's capture" },
    captures: { mine: 'Your captures:', opponent: "Opponent's captures:" },
    button: {
      undo: '↶ Take back',
      redo: 'Redo ↷',
      hint: 'Hint',
      hideHints: 'Hide hints',
      showHints: 'Show hints',
      reset: 'Restart',
      play: 'Play on with hints',
      next: 'Next puzzle',
    },
    logTitle: 'Move comments',
    languageLabel: 'Language',

    progress: {
      opening: (p) => `Your moves: ${p.done} of ${p.total} · mistakes: ${p.mistakes}`,
      free: (p) => `Free play against the bot · opening mistakes: ${p.mistakes}`,
    },
    start: {
      white: 'You play White. Make your first move.',
      black: 'You play Black. Your opponent moves first.',
    },
    who: { mine: 'your move', opponent: "your opponent's move" },

    feedback: {
      correct: (p) => `<b>Correct, ${p.san}.</b>`,
      wrong: (p) => `<b>Not quite: ${p.san}.</b>`,
      tryAgain: 'Try again or take a hint.',
      theory: (p) => `<br>The book move here is <b>${p.san}</b>: ${p.text}`,
      yourMove: (p) => `<b>Your move: ${p.san}.</b>`,
      openingDone: (p) =>
        (p.mistakes ? `<b>Opening complete, mistakes: ${p.mistakes}.</b>` : '<b>Opening complete with no mistakes.</b>') +
        ' Press “Play on with hints” to play the game out: the bot replies, and every move of yours comes with an explained hint. Or press “Restart” to repeat the opening.',
      freePlayIntro:
        'No more theory from here: you play against the bot. The best move is highlighted in green, and the reasons for it are below the board. After your move you get a review: how good it was and what was stronger.',
    },

    wrong: {
      hanging: 'This piece can simply be taken. Before every move, check who attacks the square and who defends it.',
      offPlan: 'The move is legal, but this opening follows a different plan.',
    },
    principle: {
      king: 'Early in the game the king only moves by castling. Otherwise it gets stuck in the center without cover.',
      queen: 'It is too early for the queen: your opponent will chase it with minor pieces and develop with tempo.',
      movedTwice: 'This piece has already moved. In the opening, move each piece once while the others are still at home.',
      knightOnRim: 'A knight on the edge of the board controls few squares.',
      fPawn: 'Moving the f-pawn opens a diagonal to your king and weakens it.',
      edgePawn: 'Edge pawns do little in the opening: they neither develop pieces nor fight for the center.',
    },
    comment: {
      mate: 'Checkmate! You win.',
      blunder: (p) => `Blunder: your ${PIECE[p.piece]} on ${p.square} can be taken for nothing. Before moving, check who attacks the square.`,
      undefended: (p) => `Your ${PIECE[p.piece]} on ${p.square} is undefended. Your opponent can take it.`,
      castle: 'Castling: the king is safe and the rook joins the game.',
      capture: (p) => `Capture: you win a ${PIECE[p.piece]}.`,
      check: 'Check. Good if it gains something: material, or a king driven out of cover.',
      develop: 'Developing a minor piece is exactly what the opening needs.',
      centerPawn: 'The pawn fights for the center.',
      normal: 'A reasonable move.',
      onlyGood: 'By the calculation this is the best move: the others are clearly weaker.',
      better: (p) => `${p.san} was stronger. ${p.why}`,
    },

    review: {
      best: () => "By Stockfish's calculation this is the best move.",
      good: (p) => `A good move: almost as strong as the best one (${p.best}).`,
      inaccuracy: (p) => `Inaccuracy: ${p.best} was stronger. ${p.why} ${scores(p)}`,
      mistake: (p) => `Mistake: ${p.best} was stronger. ${p.why}${reply(p)} ${scores(p)}`,
      blunder: (p) => `Blunder: ${p.best} was stronger. ${p.why}${reply(p)} ${scores(p)}`,
    },

    bot: {
      thinking: 'The bot is thinking…',
      move: (p) => `<b>Bot move: ${p.san}.</b>`,
      took: (p) => `Took your ${PIECE[p.piece]} on ${p.square} (orange badge on the square).`,
      check: 'You are in check: defend your king first.',
      underAttack: (p) => `Under attack: ${targets(p.targets)}.`,
      castled: 'The bot castled.',
      develops: 'The bot develops a piece.',
      quiet: 'No direct threats.',
    },
    opponent: {
      prefix: 'Opponent: ',
      took: (p) => `Your opponent took your ${PIECE[p.piece]} on ${p.square}.`,
      badge: (p) => `The orange badge on ${p.square} shows which piece was taken.`,
    },
    over: {
      lost: 'Checkmate, the bot won. Look in the log for your first red move.',
      won: 'Checkmate! You win.',
      draw: 'Draw.',
    },

    hint: {
      pending: 'Calculating a hint…',
      head: (p) => `<b>Hint: ${p.san}</b> · highlighted in green${p.engine ? ' · calculated by Stockfish' : ''}`,
      step1: (p) =>
        `<b>Hint 1 of 2:</b> move the piece on ${p.square}, highlighted in green.` +
        `<ul><li><b>Idea.</b> ${p.idea}</li>${p.others}<li><b>Think.</b> Which square makes that happen? If you are stuck, press “Hint” again.</li></ul>`,
    },
    label: {
      why: 'Why',
      whyPiece: (p) => `Why the ${PIECE[p.piece]}`,
      whySquare: (p) => `Why ${p.square}`,
      whyNotOthers: 'Why not another piece',
      gives: 'What it gives',
      next: 'Next',
      alternative: 'Also good',
      engine: 'Stockfish calculation',
    },
    others: {
      queen: 'The queen usually comes out after the knights and bishops: an early queen gets attacked by minor pieces, and your opponent develops while you retreat.',
      later: (p) =>
        `${cap(targets(p.pieces))} ${p.pieces.length > 1 ? 'come' : 'comes'} out later: in this line that is ${list(p.pieces.map((x) => x.san))}.`,
      developed: (p) =>
        `${cap(targets(p.pieces))} ${p.pieces.length > 1 ? 'are' : 'is'} already in play. ` +
        'In the opening you move a piece twice only when it is attacked or can win something.',
      castling: (p) => {
        let s;
        if (p.king && p.rook) s = `The king and the ${p.rook} rook wait for castling: once either has moved, you cannot castle with it.`;
        else if (p.king) s = 'The king waits for castling: once it has moved, you cannot castle.';
        else s = `The ${p.rook} rook waits for castling: once it has moved, you cannot castle with it.`;
        return p.san ? `${s} Castling comes later in this line (${p.san}).` : s;
      },
    },
    explain: {
      mate: 'This move is checkmate.',
      capture: (p) => `You win the ${PIECE[p.piece]} on ${p.square}, and your opponent cannot win the material back.`,
      escape: (p) => `Your ${PIECE[p.piece]} on ${p.square} is under attack, so move it away.`,
      defend: (p) => `${targets(p.targets).replace(/^the/, 'The')} is under attack. This move defends it.`,
      castle: 'Castling: the king leaves the center for safety and the rook comes into play.',
      check: 'Check: your opponent spends a move defending the king, and you gain time.',
      threat: (p) => `Creates a threat: ${list(p.targets.map((x) => `to take the ${PIECE[x.piece]} on ${x.square}`))}.`,
      develop:
        'Development. Nobody has a direct threat right now, and in such moments the main job is to bring out the pieces still at home.',
      improve: 'Nobody has a direct threat, so improve your position: put a piece where it does more.',
      lastMinor:
        'It is the last minor piece still at home. While it sits there it takes no part in the game and stands between the rook and the other pieces.',
      stillHome: (p) => `Still at home: ${pieces(p.pieces)}. Start with this piece because it already has a good square.`,
      knightDetour: (p) =>
        `This knight usually goes to ${p.natural}, but your ${p.blocker === 'p' ? 'pawn' : 'piece'} is there. So ${p.to} it is.`,
      gives: (p) => {
        let s = `From ${p.to} the ${PIECE[p.piece]} attacks ${squares(p.now)}`;
        if (p.piece !== 'p' && p.before !== p.now) s += `, compared with ${squares(p.before)} from ${p.from}`;
        s += '.';
        const extra = [];
        if (p.center.length) extra.push(`controls the center (${p.center.join(', ')})`);
        if (p.defends.length) extra.push(`defends ${list(p.defends.map((d) => `the ${PIECE[d.piece]} on ${d.square}`))}`);
        if (extra.length) s += ` From here it ${extra.join(' and ')}.`;
        return s;
      },
      nextDevelop: (p) => `Bring out next: ${pieces(p.pieces)}.`,
      nextCastle: 'All minor pieces are out; castling is next.',
      nextQueen: (p) => `All minor pieces are out. Move the queen off ${p.square} so the rooks connect, then put them on open files.`,
      nextGeneral: 'Look for open files for your rooks and weak enemy pawns.',
      alternative: (p) => `${p.san}: almost as good by the calculation.`,
      engine: (p) => {
        let s = `This is the best move; the evaluation after it is ${evalText(p.score)} (in pawns; plus is in your favor).`;
        if (p.line.length) s += ` A possible continuation: ${p.line.map((m) => `${m.mine ? 'you' : 'opponent'} ${m.san}`).join(', ')}.`;
        if (p.second) s += ` The next best move is ${p.second.san}, evaluation ${evalText(p.second.score)}.`;
        return s;
      },
    },

    undo: {
      feedback: (p) =>
        `<b>Take back:</b> undid ${p.who} ${p.san}${p.captured ? ' (it was a capture, the piece is back on the board)' : ''}. ` +
        (p.myTurn
          ? 'Your move now: play a move, press “Take back” again, or “Redo” to restore what you undid.'
          : 'It is your opponent’s turn and they will wait. “Take back” undoes your move too, “Redo” restores their move.'),
      log: (p) => `Undid ${p.who}: ${p.san}.`,
    },
    redo: {
      feedback: (p) =>
        `<b>Redo:</b> restored ${p.who} ${p.san}. ` + (p.myTurn ? 'Your move.' : 'Your opponent is to move: “Redo” restores their move too.'),
      opponentReplies: (p) => `<b>Redo:</b> restored ${p.san}. Your opponent replies.`,
      log: (p) => `Restored ${p.who}: ${p.san}.`,
    },

    mode: { openings: 'Openings', tactics: 'Tactics', middlegame: 'Middlegame', endgame: 'Endgame' },
    side: { white: 'Play White', black: 'Play Black' },
    themes: THEMES,
    tactics: {
      opponentFirst: 'Your opponent moves first…',
      task: (p) => `${p.side === 'w' ? 'You play White' : 'You play Black'}. ${THEMES[p.theme].task}`,
      opponentMove: "Opponent's move.",
      correctMove: 'Correct.',
      keepGoing: (p) => `<b>Correct, ${p.san}.</b> Keep going: the line is not over yet.`,
      notBest: 'There is something stronger here. Check every check, every capture and every threat.',
      takeHint: 'If you are stuck, take a hint.',
      solved: (p) => (p.clean ? '<b>Solved on the first try.</b>' : '<b>Solved.</b>'),
      inThisPuzzle: 'In this puzzle',
      whatNext: 'What comes next',
      after: (p) => {
        const line = p.moves.map((m) => (m.mine ? `<b>${m.san}</b>` : m.san)).join(' ');
        const end =
          {
            M: 'that is checkmate',
            m: 'a forced mate follows',
            Q: `your pawn becomes a ${PIECE[p.promoted || 'q']}`,
            '+': 'you have a decisive advantage',
            '=': 'the position is about equal, the defense worked',
          }[p.outcome] || `you win the ${PIECE[p.outcome]}`;
        return p.moves.length ? `For example: ${line} — ${end}. Your moves are in bold.` : `By the calculation ${end}.`;
      },
      whyThisMove: 'Why exactly this move',
      alt: (p) =>
        ({
          '-': `Other moves are worse: even after the best of them, ${p.san}, your opponent is better.`,
          '=': `Other moves let the advantage slip: after the best of them, ${p.san}, the position is about equal.`,
          '<': `Other moves are weaker: the best of them, ${p.san}, leaves you a clearly smaller advantage.`,
          '~': `${p.san} wins as well, but more slowly. The move from the solution is the fastest way.`,
          w: `Other moves are clearly weaker. The best of them is ${p.san}.`,
        })[p.kind],
      summary: (p) => {
        if (p.mateAtOnce) {
          return `${p.san} is checkmate: the king has no safe square, the checking piece cannot be taken and the check cannot be blocked.`;
        }
        const bits = [];
        if (p.captured) bits.push(`takes the ${PIECE[p.captured]}`);
        if (p.check) bits.push('gives check');
        if (p.mate) {
          // In a mating line only the forcing moves matter.
          return `${bits.length ? `${p.san} ${list(bits)}` : `${p.san} is the key move`}: the reply is forced, and ${p.finalSan} is checkmate.`;
        }
        if (p.threats.length) bits.push(`threatens ${targets(p.threats)}`);
        let s;
        if (p.parried.length) {
          s = `Your opponent threatened to take ${targets(p.parried)}. `;
          s += `${p.san} ${list(['removes that threat', ...bits])}.`;
        } else s = bits.length ? `${p.san} ${list(bits)}.` : `${p.san} is the key move.`;
        if ((p.check && p.threats.length) || p.threats.length >= 2) s += ' Your opponent cannot answer everything at once.';
        const promotion = p.promoted ? `your pawn becomes a ${PIECE[p.promoted]}` : '';
        const result = [];
        if (p.traded.length) result.push(`trade ${list(p.traded.map((x) => `${PIECE[x]}s`))}`);
        if (p.gained.length) result.push(`win ${counted(p.gained)}`);
        // A single capture by the key move is already in the first sentence.
        const saidAlready = !p.traded.length && !p.given.length && p.gained.length === 1 && p.captured;
        if (result.length && !saidAlready) {
          s += ` In the end you ${list(result)}${p.given.length ? ` and give up ${counted(p.given)}` : ''}.`;
          if (promotion) s += ` Also, ${promotion}.`;
        } else if (p.given.length) {
          s += ` You give up ${counted(p.given)}${promotion ? `, but ${promotion}` : ''}.`;
        } else if (promotion) {
          s += ` In the end ${promotion}.`;
        }
        return s;
      },
      hint1: (p) => `<b>Hint 1 of 2:</b> move the piece on ${p.square}, highlighted in green. ${p.tip}`,
      progress: (p) => `Solved: ${p.solved} of ${p.total} · your level: ${p.level}${p.rating ? ` · this puzzle: ${p.rating}` : ''}`,
    },

    openings: {
      italian: {
        name: 'Italian Game',
        w: {
          idea: 'White. Pawn to the center, knight and bishop out fast, the c4 bishop aims at the weak f7 square, then castle.',
          moves: [
            'The pawn takes the center and opens lines for the queen and bishop.',
            'Black also puts a pawn in the center.',
            'The knight develops and attacks the e5 pawn right away.',
            'Black defends e5 with the knight.',
            "The bishop takes an active diagonal and aims at f7, Black's weakest square.",
            'A mirror reply: the bishop eyes f2.',
            'Preparing d4 to build a two-pawn center.',
            'Black develops the knight and attacks e4.',
            'Calmly defending e4 and opening the c1 bishop.',
            'Black reinforces the center.',
            'Castling: the king is safe and the rook joins the game. The opening is done.',
            'Both sides have developed; the middlegame begins.',
          ],
          details: {
            e4: 'The e4 pawn hits d5 and f5 and frees diagonals for the queen and the f1 bishop. Pieces need open paths, and a center pawn opens them, so that is where you start.',
            Nf3: 'From f3 the knight hits the center (e5 and d4) and attacks the e5 pawn at once, so Black has to respond. Knights come out before bishops: a knight has few good squares, a bishop has a choice.',
            Bc4: "Only the king defends f7, which makes it Black's weakest point, and the bishop aims straight at it. It also clears the space between the king and the h1 rook, so you can castle.",
            c3: 'c3 prepares d4: then you have two center pawns, and d4 also attacks the c5 bishop. If you play d4 right away, Black simply takes it with the bishop or the pawn, and White has to spend time winning the pawn back. With a pawn on c3, d4 is supported: after exd4 you recapture cxd4 and keep two center pawns. The b1 knight will then go to d2, not c3.',
            d3: 'The f6 knight attacks e4. d3 defends it solidly and opens the c1 bishop. This is the quiet line: White does not rush d4 and finishes development first.',
            'O-O': 'The king leaves the e-file, which may open soon, and the h1 rook moves toward the center. Castling usually completes the opening.',
          },
        },
        b: {
          idea: 'Black. Answer e4 with e5, defend the pawn with the knight, put the bishop on c5 aiming at f2, then Nf6, d6 and castle.',
          moves: [
            'White takes the center.',
            'Put a pawn in the center too: it controls d4 and f4.',
            'White develops the knight and attacks the e5 pawn.',
            'Defend e5 with the knight and develop a piece at the same time.',
            "White's bishop aims at f7, which only your king defends.",
            'Mirror reply: the bishop takes an active diagonal and looks at f2.',
            'White prepares d4 to take the center with two pawns.',
            'Develop the knight and attack e4.',
            'White defends e4 with a pawn.',
            'Support e5 and open the c8 bishop.',
            'White castles.',
            'Castle: the king is safe. The opening is complete.',
          ],
          details: {
            e5: 'The e5 pawn takes the center and controls d4 and f4. It also opens the way for the f8 bishop and the queen. It is the most direct reply to e4: Black has as much of the center as White.',
            Nc6: 'The f3 knight attacks e5. The c6 knight defends the pawn and develops at the same time, so one move does two jobs. Defending with the d6 pawn is possible, but then the f8 bishop is left with only the modest e7 square.',
            Bc5: 'The bishop takes its most active diagonal and looks at f2, which only the white king defends. It also controls d4. Only the g8 knight is left between your king and the h8 rook.',
            Nf6: 'The knight goes to its best square and attacks the e4 pawn, which nothing defends, so White has to protect it. Nothing stands between your king and the h8 rook now, so you can castle.',
            d6: 'The d6 pawn defends e5 a second time and opens the c8 bishop. The c6 knight is no longer tied to defending the pawn.',
            'O-O': 'The king leaves the center and the rook comes to f8. Every minor piece except the c8 bishop is developed, so the opening is over.',
          },
        },
      },
      ruyLopez: {
        name: 'Ruy Lopez',
        w: {
          idea: 'White. Like the Italian, but the bishop goes to b5 and pressures the knight that defends e5.',
          moves: [
            'The pawn takes the center.',
            'A symmetrical reply.',
            'Development with an attack on e5.',
            'Defending e5.',
            'The bishop attacks the defender of e5 and pressures the center.',
            'Black immediately asks the bishop: trade or retreat?',
            'Retreating and keeping the pressure on the c6 knight.',
            'Development with an attack on e4.',
            'King to safety first. If Black takes e4, the pawn can be won back.',
            'Black prepares to castle.',
            'The rook stands behind the e4 pawn and defends it.',
            'Black chases the bishop away.',
            'The bishop moves to the a2–g8 diagonal and eyes f7 again.',
            'Black reinforces e5.',
            'Preparing d4 and giving the bishop a retreat square on c2.',
            'The classic Ruy Lopez position.',
          ],
          details: {
            e4: 'The pawn takes the center and opens the way for the queen and the f1 bishop.',
            Nf3: "The knight develops to its best square and attacks e5, which limits Black's choice of replies.",
            Bb5: 'The c6 knight defends e5, so the bishop attacks that knight. You cannot win the pawn yet, but the pressure on the defender of the center lasts a long time. In the Italian the bishop hits f7; here it hits the defender.',
            Ba4: 'You could take the knight on c6, but then White gives up a strong bishop. After Ba4 the bishop stays in the game and keeps pressing the c6 knight.',
            'O-O': 'The f6 knight attacks e4, but you do not have to defend it right now: if Black takes, the rook comes to e1 and the pawn comes back. So hide the king first.',
            Re1: 'The rook takes the e-file behind the e4 pawn and defends it. Now White has a threat: Bxc6 followed by Nxe5, winning a pawn.',
            Bb3: 'The b5 pawn attacked the bishop. It retreats to b3 and eyes f7 again along the a2–g8 diagonal.',
            c3: 'Preparing d4 to get two center pawns. c3 also leaves the bishop the c2 square to retreat to if it is chased.',
          },
        },
        b: {
          idea: "Black. White's bishop presses on the c6 knight, the defender of e5. Chase the bishop with a6 and b5, develop the knight and bishop, and castle.",
          moves: [
            'White takes the center.',
            'Put a pawn in the center.',
            'White attacks e5.',
            'Defend e5 with the knight.',
            'The bishop attacks the knight that defends e5.',
            'Ask the bishop: trade or retreat? White does not win the e5 pawn yet.',
            'The bishop steps back but keeps pressing on the knight.',
            'Develop the knight with an attack on e4.',
            'White castles and leaves e4 alone: the pawn can be won back.',
            'Develop the bishop calmly and get ready to castle.',
            'The rook defends e4. Now White threatens to take the c6 knight and then the e5 pawn.',
            'Chase the bishop so that it no longer attacks the c6 knight.',
            'The bishop moves to the diagonal that leads to f7.',
            'Defend e5 firmly with a pawn and open the c8 bishop.',
            'White prepares d4.',
            'Castle. This is the classical Ruy Lopez position.',
          ],
          details: {
            e5: 'The pawn takes the center and opens the f8 bishop and the queen.',
            Nc6: 'The knight defends e5 and develops in one move.',
            a6: 'It looks as if White can win a pawn with Bxc6 and then Nxe5. But after Bxc6 dxc6 Nxe5 Black plays Qd4: the queen attacks the knight and the e4 pawn at once and wins the pawn back. So you can safely chase the bishop.',
            Nf6: 'The knight develops and attacks e4. White must either defend the pawn or be ready to win it back.',
            Be7: 'Taking on e4 with the knight is possible, but White wins the pawn back with Re1 or d4. It is calmer to develop the bishop: it shields the king on the e-file, and now you can castle.',
            b5: 'After Re1 the e4 pawn is defended, and White threatens Bxc6 followed by Nxe5, winning a pawn. The b5 pawn drives the bishop off that diagonal, and the threat is gone.',
            d6: 'The d6 pawn defends e5, so the knight is no longer its only defender. It also opens the way for the c8 bishop.',
            'O-O': 'The king leaves the center. Black has a solid position: the e5 pawn is defended and the pieces are developed.',
          },
        },
      },
      queensGambit: {
        name: "Queen's Gambit",
        w: {
          idea: "White. Pawn to d4, then c4: offer a wing pawn to lure away Black's center pawn.",
          moves: [
            'The pawn takes the center, and the queen defends it at once.',
            'Black puts a pawn opposite.',
            "The gambit: offering the c4 pawn for Black's d5 center pawn.",
            'Gambit declined: d5 is held by the e6 pawn.',
            'The knight develops and presses on d5.',
            'Black defends d5 once more.',
            'A pin: the f6 knight shields the queen, and the bishop pressures a defender of d5.',
            'Black breaks the pin.',
            'Opening the f1 bishop and supporting d4.',
            "Black's king is safe.",
            'The last minor piece joins. Next: bishop to d3 and castle.',
          ],
          details: {
            d4: 'The pawn takes the center. The d1 queen defends it at once, so it is harder to dislodge than a pawn on e4.',
            c4: 'c4 attacks d5. If Black takes, they give up the center, and White usually wins the pawn back. If not, White keeps pressing on d5.',
            Nc3: 'The knight attacks d5 once more. The c3 square is free because the pawn went to c4.',
            Bg5: 'A pin: the d8 queen stands behind the f6 knight. If the knight moves, White takes the queen, so the knight is tied down and defends d5 less well.',
            e3: 'The pawn opens the f1 bishop and supports d4. The c1 bishop is already outside, so e3 does not lock it in.',
            Nf3: 'The last minor piece goes to a square that controls e5 and d4.',
          },
        },
        b: {
          idea: 'Black. Answer d4 with d5 and hold that pawn: the e6 pawn and the f6 knight defend it, the e7 bishop breaks the pin, then castle.',
          moves: [
            'White takes the center.',
            'Put a pawn opposite and stop White from playing e4.',
            'The gambit: White attacks d5 and offers the c4 pawn.',
            'Decline the gambit: defend d5 with a pawn and open the f8 bishop.',
            'White attacks d5 a second time.',
            'Defend d5 once more and develop the knight.',
            'A pin: if the f6 knight moves, the bishop takes the queen.',
            'The bishop steps between the knight and the queen, and the pin is gone.',
            'White opens the f1 bishop.',
            'Castle: the king is safe.',
            'White develops the second knight. The opening is complete.',
          ],
          details: {
            d5: 'The d5 pawn takes the center and controls e4, so White cannot put a second pawn there. The d8 queen defends it.',
            e6: 'Taking on c4 is possible, but then the d5 pawn leaves the center, White gets a free hand there and usually wins the pawn back. The e6 pawn defends d5 and opens the f8 bishop. The price: the c8 bishop is shut in for now.',
            Nf6: 'The c4 pawn and the c3 knight attack d5; the e6 pawn and the queen defend it. The f6 knight adds a third defender and takes its best square.',
            Be7: 'The f6 knight is pinned: the queen stands behind it. The e7 bishop steps in between, so if the knight moves now, White can only trade bishops. The bishop has also cleared the way for castling.',
            'O-O': 'The king leaves the center and the rook comes to f8. Next Black usually develops the queenside: Nbd7, or b6 and the bishop to b7.',
          },
        },
      },
      london: {
        name: 'London System',
        w: {
          idea: 'White. One solid setup against almost anything: d4, bishop to f4, pawns on e3 and c3.',
          moves: [
            'The pawn takes the center.',
            'Black replies symmetrically.',
            'The key move of the system: the bishop gets out before e3 so it is not shut in.',
            'Development.',
            'Supporting d4 and opening the other bishop.',
            'Black opens the other bishop.',
            'The knight goes to its best square and controls e5.',
            'Black strikes at the center from the side.',
            'The d4–c3–e3 pyramid: the center will not break.',
            'Black adds pressure on d4.',
            'Knight to d2, not c3: a pawn is there. From d2 it supports e4.',
            'Black offers a bishop trade.',
            'Keeping the bishop. If Black takes on g3, the h-file opens for the rook.',
            'Black castles.',
            'All pieces developed; castling comes next.',
          ],
          details: {
            d4: 'The pawn takes the center; the d1 queen defends it.',
            Bf4: 'The bishop comes out before the e3 pawn. If you play e3 first, the pawn blocks the c1 bishop.',
            e3: 'The c1 bishop is already out, so e3 blocks nothing. It supports d4 and opens the f1 bishop.',
            Nf3: 'The knight controls e5 and defends d4. Later White can put a knight on e5.',
            c3: 'The c5 pawn hits d4. c3 defends d4, so if Black trades on d4, White recaptures with a pawn and keeps the center.',
            Nbd2: 'There is a pawn on c3, so the knight goes to d2. From there it supports e4 when White wants to expand in the center.',
            Bg3: 'Black offers to trade bishops. Retreating to g3 keeps the bishop. If Black takes anyway, White recaptures hxg3 and gets a half-open h-file for the rook.',
            Bd3: "The bishop takes a diagonal toward Black's kingside and clears the way for castling.",
          },
        },
        b: {
          idea: "Black. Against the London setup: d5 and Nf6, then c5 and Nc6 press on d4, and the d6 bishop offers to trade off White's main bishop.",
          moves: [
            'White takes the center.',
            'Put a pawn opposite.',
            'White develops the bishop before playing e3: this is the London System.',
            'Develop the knight: it controls e4 and defends d5.',
            'White supports d4.',
            'Open the f8 bishop and support d5.',
            'White develops the knight.',
            'Hit d4 from the side.',
            'White defends d4 with a pawn.',
            'The knight develops and adds pressure on d4.',
            'White develops the second knight.',
            "Offer a bishop trade: the f4 bishop is White's most active piece.",
            'White steps back, ready to recapture on g3 with the h-pawn.',
            'Castle.',
            'White develops the last bishop. The opening is complete.',
          ],
          details: {
            d5: 'The pawn takes the center and controls e4. The d8 queen defends it.',
            Nf6: 'The knight goes to its best square: it controls e4 and defends d5. Whatever setup White chooses, this move is useful.',
            e6: 'The e6 pawn opens the f8 bishop and defends d5 once more. The c8 bishop stays behind the pawn for now, but the center is very solid.',
            c5: 'The c5 pawn attacks d4 from the side. If White takes on c5, the f8 bishop takes the pawn back and develops. If White does not take, Black decides when to trade on d4.',
            Nc6: 'The knight goes to its usual square and adds pressure on d4: the c5 pawn and the c6 knight both look at it now.',
            Bd6: "The f4 bishop is White's most active piece: it controls e5 and the whole diagonal down to b8. The d6 bishop offers a trade. If White takes, the queen recaptures and comes into play.",
            'O-O': 'The king is safe. Every black minor piece except the c8 bishop is developed; b6 and the bishop to b7 usually come next.',
          },
        },
      },
      sicilian: {
        name: 'Sicilian Defense',
        w: {
          idea: 'White. Against the Sicilian open the center: Nf3 and d4, after the trade the knight lands on d4, and the second knight defends e4.',
          moves: [
            'The pawn takes the center.',
            'Black hits the d4 square from the side.',
            'Develop the knight and prepare d4.',
            'Black controls e5 and opens the c8 bishop.',
            'Open the center: the pieces need lines.',
            'Black trades the c-pawn for your center pawn.',
            'Recapture with the knight: it lands in the center.',
            'Black attacks e4.',
            'Defend e4 with the knight and develop.',
            'The Najdorf: Black takes the b5 square away. The opening is complete.',
          ],
          details: {
            e4: 'The e4 pawn takes the center and opens the way for the queen and the f1 bishop.',
            Nf3: 'The knight goes to its best square and supports d4. Playing d4 at once is possible, but after the trade on d4 you would have to recapture with the queen, and Black would attack it with Nc6.',
            d4: 'White opens the center: in an open position the white pieces come into play quickly. After the trade the knight will stand on d4 and the bishops get open diagonals. The price: the central d-pawn is traded for the c-pawn from the wing.',
            Nxd4: 'Recapture with the knight, not the queen: Black would attack the queen at once with Nc6, and you would have to retreat. On d4 the knight stands in the center and controls many squares.',
            Nc3: 'The f6 knight attacks e4. The c3 knight defends the pawn and develops in one move. Pushing the pawn to e5 is too early: White simply loses it.',
          },
        },
        b: {
          idea: 'Black. Against e4, hit the center from the side with c5 and trade it for a White center pawn.',
          moves: [
            'White takes the center.',
            'Hitting d4 from the side so White cannot build a d4 + e4 center.',
            'White prepares d4.',
            'Controlling e5 and opening the c8 bishop.',
            'White opens the center anyway.',
            'Trading a wing pawn for a center pawn is a good deal.',
            'The knight recaptures and lands in the center.',
            'Development with an attack on e4.',
            'White defends e4.',
            "The Najdorf: taking b5 away from White's knight and bishop and preparing …b5.",
          ],
          details: {
            c5: 'White wants two pawns in the center, e4 and d4. The c5 pawn hits d4 from the side and spoils that plan.',
            d6: "d6 controls e5 so that White's pawn and knight cannot use it, and it opens the c8 bishop.",
            cxd4: "You give up the c wing pawn for White's d center pawn. After the trade Black has more center pawns.",
            Nf6: 'The knight develops and attacks e4. White has to defend the pawn instead of attacking.',
            a6: 'a6 takes the b5 square away from the d4 knight and the f1 bishop and prepares …b5 for play on the queenside.',
          },
        },
      },
      caroKann: {
        name: 'Caro-Kann Defense',
        w: {
          idea: 'White. Against the Caro-Kann take the center with two pawns, defend e4 with the knight, and after the trade attack the f5 bishop with the knight.',
          moves: [
            'The pawn takes the center.',
            'Black prepares d5.',
            'A second pawn in the center while Black does not stop it.',
            'Black attacks e4.',
            'Defend e4 with the knight.',
            'Black trades pawns.',
            'Recapture: the knight lands in the center.',
            'Black develops the bishop with an attack on the knight.',
            'Move the knight away with an attack on the bishop: this gains time.',
            'The bishop steps back. The opening is complete.',
          ],
          details: {
            e4: 'The e4 pawn takes the center and opens the queen and the f1 bishop.',
            d4: 'Black did not stop it, so put a second pawn in the center. Side by side, the e4 and d4 pawns control all four squares in front of them: c5, d5, e5 and f5.',
            Nc3: 'The d5 pawn attacks e4. The c3 knight defends it and develops. If Black takes on e4, the knight recaptures and ends up in the center.',
            Nxe4: 'Win the pawn back. The knight on e4 stands in the center, and White keeps the d4 pawn against the c6 pawn, so White has more space in the center.',
            Ng3: 'The f5 bishop attacks the knight. The knight goes to g3 and attacks the bishop in turn, so Black has to spend a move on retreating it.',
          },
        },
        b: {
          idea: 'Black. Solid: prepare d5 with c6 and get the c8 bishop out before e6 locks it in.',
          moves: [
            'White takes the center.',
            'Preparing d5: the c6 pawn will support it.',
            'White builds a center.',
            'Striking at e4.',
            'White defends e4 with the knight.',
            'Trading pawns in the center.',
            'The knight recaptures.',
            'The main idea: the bishop gets out before e6 shuts it in.',
            'White attacks the bishop.',
            'The bishop retreats but stays on a good diagonal.',
          ],
          details: {
            c6: 'c6 prepares d5. If White trades on d5, Black recaptures with the c6 pawn and keeps a pawn in the center. Unlike e6, the c6 pawn does not block the c8 bishop.',
            d5: 'The pawn attacks e4. The c6 pawn supports it, so Black contests the center on equal terms.',
            dxe4: 'The c3 knight defended e4, so trade pawns. Black releases the tension in the center and gains time to develop the bishop.',
            Bf5: 'The bishop comes out before e6, otherwise e6 would lock it in. That is the main idea of the Caro-Kann.',
            Bg6: 'The g3 knight attacked the bishop. It retreats to g6 and stays on the same diagonal.',
          },
        },
      },
    },
  };
})();

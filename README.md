# Chess Trainer

A minimal browser trainer for chess beginners. Its point is the "why": every hint and every answer says
why this move is the best one and what is wrong with the others.

- **Openings.** Play the book moves of an opening and see why each move is right or wrong.
  When the line ends, play the game out against a small bot: Stockfish shows the best move, explains it
  and reviews every move you make.
- **Tactics.** Puzzles by motif: fork, pin, skewer, mate in 1 and so on.
- **Middlegame.** Puzzles on what to do after the opening: trap a piece, remove the defender, deflect, lure,
  find the in-between move, defend, attack the king.
- **Endgame.** Pawn, rook, queen, bishop and knight endgames, promotion, zugzwang and endgame checkmates.

In the three puzzle sections the difficulty follows your results, separately for each section,
and every solved puzzle is explained in plain words.

No build step, no framework: plain HTML, CSS and JavaScript on top of [chess.js](https://github.com/jhlywa/chess.js).

## Features

- Six openings: Italian Game, Ruy Lopez, Queen's Gambit, London System, Sicilian Defense and Caro-Kann Defense.
  A "Play White / Play Black" switch lets you train every line from either side, with its own idea,
  move comments and explanations for each colour. The choice is remembered in the browser.
- 1243 puzzles rated 400 to 1500 in 23 themes: eight tactical motifs, seven middlegame themes and eight endgame
  themes. The next puzzle is picked near your level, which goes up after a clean solve and down after a mistake
  or a hint. Progress is saved in the browser.
- After a puzzle: what happened in this position (what the key move attacks, parries, trades and wins),
  what comes next when the line stops before the point (the pawn promotes, a piece falls, mate follows),
  and why exactly this move: how the best of the other moves compares. The last two come from Stockfish,
  run offline over every puzzle.
- Feedback after every move: the idea of the book move, a detailed "why", and an explanation of a mistake
  (hanging piece, early queen, edge pawns, moving the same piece twice and so on).
- Two-step hints: first the piece and the idea, then the move with a breakdown
  (why, why this piece, why this square, what it gives, what comes next). Both steps also say why the move
  is not played with another piece: too early for the queen, which pieces come out later in the same line,
  which are already developed, and why the king and rook wait for castling.
- Free play against a small bot after the opening. The hint is Stockfish's best move with the reasons in plain
  words, the evaluation and a likely continuation. After each of your moves you get a review: best move,
  good move, inaccuracy, mistake or blunder, which move was stronger and why, how the opponent can answer
  and how the evaluation changed. Stockfish is loaded in the background when free play starts; without it
  (offline, or blocked by the host page) the trainer falls back to its own small search.
- Your last move and your opponent's last move stay highlighted, each in its own colour; a capture is marked
  on the board in the colour of the side that made it, and all captures are listed under the board.
- Every square shows its name (e4, d5) in the corner, so you learn the coordinates as you play.
- Take back and redo, one move at a time.
- English and Russian interface with a toggle.
- Fixed-size board that fits a phone screen.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Language

English is the default. The language is picked in this order:

1. `?lang=en` or `?lang=ru` in the URL;
2. the last choice made with the EN / RU toggle (saved in `localStorage`);
3. `defaultLang` from `config.local.js`;
4. English.

To make another language the default on your machine, copy `config.local.example.js`
to `config.local.js` (it is git-ignored) and set `defaultLang`.

All interface text lives in `src/locales/<lang>.js`. To add a language, copy `en.js`,
translate the values and add the code to `SUPPORTED_LANGS` in `src/i18n.js` and to the toggle in `index.html`.

## Single-file build

```bash
node scripts/bundle.js --lang ru --out dist/chess-openings-trainer.html
```

Inlines the stylesheet and scripts into one HTML file (chess.js and, in free play, Stockfish still load from the CDN).
`--fragment` drops the `<html>`/`<body>` wrapper for hosts that add their own.

## Puzzle data

The puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles), released under CC0.
`scripts/pick_puzzles.py` streams the database and keeps popular, well-tested puzzles per theme and rating band:

```bash
curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | python3 scripts/pick_puzzles.py puzzles.json
```

`--sections middlegame,endgame` limits the selection to some sections, and `--skip ids.txt` leaves out puzzles
that are already in the trainer. A puzzle goes to one theme only: the first one whose rule it satisfies.

`scripts/annotate_puzzles.py` then runs Stockfish over `src/puzzles.js` (it needs `python-chess` and a `stockfish`
binary) and adds two fields: the best move other than the solution with a verdict on it, and the moves
that follow the puzzle line with their outcome.

```bash
python3 scripts/annotate_puzzles.py --jobs 6 --time 1.5
```

`src/puzzles.js` is that selection, checked for legal moves,
as `[id, fen, moves, rating, theme, alt, after]` records. The sections and their themes are listed in `src/tactics.js`.

## Stockfish

[Stockfish](https://stockfishchess.org/) is licensed under GPL-3.0 and is not part of this repository.
In free play the page downloads [stockfish.js](https://github.com/niklasf/stockfish.js) 10.0.2 from cdnjs
and runs it in a Web Worker (`src/coach.js`). Nothing about you or your games is sent anywhere:
the engine runs in your browser.

## Tests

```bash
npm install
npm test
```

The tests load the scripts into a Node VM with a small DOM stub and check every opening line from both sides,
both hint levels in both languages, locale key parity, take back / redo, capture messages,
that every puzzle can be solved through the UI flow with a clean explanation and legal Stockfish annotations,
the three puzzle sections, and free play with a stand-in for the Stockfish worker and without it.

## Project layout

```
index.html            markup and script order
src/styles.css        styles (light and dark theme)
src/openings.js       opening lines (moves only)
src/engine.js         analysis, explanations and the bot
src/coach.js          optional Stockfish worker for free play: best lines and move reviews
src/puzzles.js        puzzles for the three puzzle sections (Lichess, CC0) with Stockfish annotations
src/tactics.js        puzzle mode: sections, themes, puzzle flow, adaptive level
src/i18n.js           language detection and t()
src/app.js            board, openings flow, hints, take back / redo
src/locales/en.js     English texts
src/locales/ru.js     Russian texts
scripts/bundle.js     single-file build
scripts/pick_puzzles.py  puzzle selection from the Lichess database
scripts/annotate_puzzles.py  Stockfish annotations for the puzzles
tests/run.js          headless checks
```

## License

MIT. chess.js is distributed under the BSD-2-Clause license. Puzzle data: Lichess, CC0.
Stockfish (GPL-3.0) is downloaded by the browser at run time and is not distributed with this code.

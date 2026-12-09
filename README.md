# Chess Trainer

A minimal browser trainer for chess beginners, with two sections so far.

- **Openings.** Play the book moves of an opening and see why each move is right or wrong.
  When the line ends, play the game out against a small bot with hints that stay on screen.
- **Tactics.** Solve puzzles by theme (fork, pin, skewer, mate in 1 and so on). The difficulty follows your results,
  and every solved puzzle is explained in plain words.

No build step, no framework: plain HTML, CSS and JavaScript on top of [chess.js](https://github.com/jhlywa/chess.js).

## Features

- Six openings: Italian Game, Ruy Lopez, Queen's Gambit, London System, Sicilian Defense and Caro-Kann Defense.
  A "Play White / Play Black" switch lets you train every line from either side, with its own idea,
  move comments and explanations for each colour. The choice is remembered in the browser.
- 477 tactics puzzles in eight themes: hanging piece, fork, pin, skewer, discovered attack, back-rank mate,
  mate in 1 and mate in 2, rated 400 to 1500. The next puzzle is picked near your level, which goes up after a clean
  solve and down after a mistake or a hint. Progress is saved in the browser.
- After a puzzle: what the theme is, and what happened in this position (what the key move attacks and what you win).
- Feedback after every move: the idea of the book move, a detailed "why", and an explanation of a mistake
  (hanging piece, early queen, edge pawns, moving the same piece twice and so on).
- Two-step hints: first the piece and the idea, then the move with a breakdown
  (why, why this piece, why this square, what it gives, what comes next). Both steps also say why the move
  is not played with another piece: too early for the queen, which pieces come out later in the same line,
  which are already developed, and why the king and rook wait for castling.
- Free play against a minimax bot after the opening, with an engine hint explained in plain words.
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

Inlines the stylesheet and scripts into one HTML file (chess.js still loads from the CDN).
`--fragment` drops the `<html>`/`<body>` wrapper for hosts that add their own.

## Puzzle data

The puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles), released under CC0.
`scripts/pick_puzzles.py` streams the database and keeps popular, well-tested puzzles per theme and rating band:

```bash
curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | python3 scripts/pick_puzzles.py puzzles.json
```

`src/puzzles.js` is that selection, checked for legal moves, as `[id, fen, moves, rating, theme]` records.

## Tests

```bash
npm install
npm test
```

The tests load the scripts into a Node VM with a small DOM stub and check every opening line from both sides,
both hint levels in both languages, locale key parity, take back / redo, capture messages,
and that every puzzle can be solved through the UI flow with a clean explanation.

## Project layout

```
index.html            markup and script order
src/styles.css        styles (light and dark theme)
src/openings.js       opening lines (moves only)
src/engine.js         analysis, explanations and the bot
src/puzzles.js        tactics puzzles (Lichess, CC0)
src/tactics.js        tactics mode: themes, puzzle flow, adaptive level
src/i18n.js           language detection and t()
src/app.js            board, openings flow, hints, take back / redo
src/locales/en.js     English texts
src/locales/ru.js     Russian texts
scripts/bundle.js     single-file build
scripts/pick_puzzles.py  puzzle selection from the Lichess database
tests/run.js          headless checks
```

## License

MIT. chess.js is distributed under the BSD-2-Clause license. Puzzle data: Lichess, CC0.

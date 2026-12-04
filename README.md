# Chess Openings Trainer

A minimal browser trainer for chess openings. Play the book moves of an opening,
get a short comment after every move, and see why a move is right or wrong.
When the line ends, play the game out against a small bot with hints that stay on screen.

No build step, no framework: plain HTML, CSS and JavaScript on top of [chess.js](https://github.com/jhlywa/chess.js).

## Features

- Six openings: Italian Game, Ruy Lopez, Queen's Gambit, London System (as White),
  Sicilian Defense and Caro-Kann Defense (as Black).
- Feedback after every move: the idea of the book move, a detailed "why", and an explanation of a mistake
  (hanging piece, early queen, edge pawns, moving the same piece twice and so on).
- Two-step hints: first the piece and the idea, then the move with a breakdown
  (why, why this piece, why this square, what it gives, what comes next).
- Free play against a minimax bot after the opening, with an engine hint explained in plain words.
- Your last move and your opponent's last move stay highlighted; captures are marked on the board
  and listed under it.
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

## Tests

```bash
npm install
npm test
```

The tests load the scripts into a Node VM with a small DOM stub and check every opening line,
both hint levels in both languages, locale key parity, take back / redo and capture messages.

## Project layout

```
index.html            markup and script order
src/styles.css        styles (light and dark theme)
src/openings.js       opening lines (moves only)
src/engine.js         analysis, explanations and the bot
src/i18n.js           language detection and t()
src/app.js            board, training flow, hints, take back / redo
src/locales/en.js     English texts
src/locales/ru.js     Russian texts
scripts/bundle.js     single-file build
tests/run.js          headless checks
```

## License

MIT. chess.js is distributed under the BSD-2-Clause license.

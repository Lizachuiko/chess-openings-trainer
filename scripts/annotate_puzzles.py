"""Annotate the puzzles in src/puzzles.js with Stockfish, so the trainer can say why the key move is the best one.

Usage: python scripts/annotate_puzzles.py [--jobs 6] [--time 1.5] [--only-new] [--alt-only]
`--time` is the search time per position in seconds; `--alt-only` recomputes `alt` and keeps `after`.
Needs python-chess and a `stockfish` binary on PATH.

Two fields are appended to every record, [id, fen, moves, rating, theme, alt, after]:

alt    the best move other than the key move, in UCI, followed by one character that says how it compares:
         '-'  it loses (the opponent is clearly better)        '='  it only keeps the position about equal
         '<'  it keeps a clearly smaller advantage             '~'  it also wins, but more slowly
         'w'  it is clearly weaker, and the score is too close to a boundary to say more
       Empty when the key move is the only legal move or the second-best move is not clearly worse.
after  what follows the puzzle line, as UCI moves, then ':' and the outcome:
         'M' the moves end in checkmate    'm' a forced mate follows (no moves)    'Q' the learner's pawn promotes
         'q' 'r' 'b' 'n' 'p' the learner wins that piece    '+' the learner is winning    '=' the position is about equal
       Empty when the line itself already shows the point (checkmate, promotion or a clear material gain).
"""
import json, re, shutil, sys
from multiprocessing import Pool
import chess, chess.engine

PATH = 'src/puzzles.js'
VALUE = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}
MATE = 100000
args = sys.argv[1:]
JOBS = int(args[args.index('--jobs') + 1]) if '--jobs' in args else 6
TIME = float(args[args.index('--time') + 1]) if '--time' in args else 1.5
ALT_ONLY = '--alt-only' in args
ONLY_NEW = '--only-new' in args
engine = None


def start_engine():
    global engine
    engine = chess.engine.SimpleEngine.popen_uci(shutil.which('stockfish'))
    engine.configure({'Threads': 1, 'Hash': 64})


def score_of(info, color):
    return info['score'].pov(color).score(mate_score=MATE)


def compare(board, key, me):
    """The best move other than `key` and how much worse it is."""
    others = [m for m in board.legal_moves if m != key]
    if not others:
        return ''
    limit = chess.engine.Limit(time=TIME)
    best = score_of(engine.analyse(board, limit, root_moves=[key]), me)
    info = engine.analyse(board, limit, root_moves=others)
    alt, move = score_of(info, me), info['pv'][0]
    if best - alt < 200:
        return ''
    if alt >= 600:
        kind = '~'
    elif 200 <= alt < 500:
        kind = '<'
    elif -100 <= alt <= 100:
        kind = '='
    elif alt <= -300:
        kind = '-'
    else:
        kind = 'w'
    return move.uci() + kind


def continuation(board, me, net):
    """What happens after the last move of the puzzle line. `net` is the material the learner won in the line."""
    if board.is_game_over():
        return ''
    info = engine.analyse(board, chess.engine.Limit(time=TIME * 1.5))
    score = score_of(info, me)
    probe = board.copy()
    moves = []
    pv = info.get('pv', [])[:10]
    for i, move in enumerate(pv):
        mine = probe.turn == me
        captured = probe.piece_at(move.to_square)
        if probe.is_en_passant(move):
            captured = chess.Piece(chess.PAWN, not me)
        probe.push(move)
        moves.append(move.uci())
        if probe.is_checkmate():
            return ' '.join(moves) + (':M' if mine else '')
        if mine and move.promotion:
            return ' '.join(moves) + ':Q'
        if captured:
            net += VALUE[captured.piece_type] * (1 if mine else -1)
        # A capture counts as a win when the piece is not taken back on the next move of the line.
        taken_back = i + 1 < len(pv) and pv[i + 1].to_square == move.to_square
        if mine and captured and not taken_back and net >= 1:
            return ' '.join(moves) + ':' + captured.symbol().lower()
    if score > MATE - 100:
        return ':m'  # the engine's line to a distant mate is full of waiting moves, so it is not shown
    if score >= 300:
        return ' '.join(moves[:6]) + ':+'
    if score > -150:
        return ' '.join(moves[:4]) + ':='
    return ''


def annotate(record):
    pid, fen, line = record[0], record[1], record[2].split()
    board = chess.Board(fen)
    board.push_uci(line[0])
    me = board.turn
    key = chess.Move.from_uci(line[1])
    alt = compare(board, key, me)
    if ALT_ONLY:
        return pid, alt, record[6]
    net = 0
    promoted = False
    for uci in line[1:]:
        move = chess.Move.from_uci(uci)
        captured = board.piece_at(move.to_square)
        if board.is_en_passant(move):
            captured = chess.Piece(chess.PAWN, not board.turn)
        if captured:
            net += VALUE[captured.piece_type] * (1 if board.turn == me else -1)
        if move.promotion and board.turn == me:
            promoted = True
        board.push(move)
    after = '' if board.is_checkmate() or promoted or net >= 3 else continuation(board, me, net)
    return pid, alt, after


if __name__ == '__main__':
    lines = open(PATH, encoding='utf-8').read().split('\n')
    rows = {}
    for i, text in enumerate(lines):
        if text.startswith('  ["'):
            rows[i] = json.loads(text.strip().rstrip(','))
    todo = [(r + ['', ''])[:7] for r in rows.values() if not (ONLY_NEW and len(r) > 5)]
    with Pool(JOBS, initializer=start_engine) as pool:
        done = {}
        for n, (pid, alt, after) in enumerate(pool.imap_unordered(annotate, todo, chunksize=4), 1):
            done[pid] = (alt, after)
            if n % 200 == 0:
                print(n, '/', len(todo), file=sys.stderr, flush=True)
    for i, r in rows.items():
        if r[0] in done:
            r = r[:5] + list(done[r[0]])
        lines[i] = '  ' + json.dumps(r, ensure_ascii=False)[1:-1].join('[]') + ','
    open(PATH, 'w', encoding='utf-8').write('\n'.join(lines))
    print('annotated', len(done), 'of', len(rows), file=sys.stderr)

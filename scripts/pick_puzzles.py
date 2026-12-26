"""Stream the Lichess puzzle CSV from stdin and keep the best-rated beginner puzzles per theme and rating band.

Usage: zstd -dc lichess_db_puzzle.csv.zst | python3 scripts/pick_puzzles.py out.json [--sections middlegame,endgame] [--skip ids.txt]

Every puzzle lands in at most one theme: the first one in SECTIONS order whose rule it satisfies.
`--skip` takes a file with puzzle ids (one per line) that are already in the trainer and must not be picked again.
"""
import csv, heapq, json, sys
from collections import Counter

# theme id -> rule. `tag` is the Lichess theme (defaults to the id), `need` lists tags that must also be present,
# `any` lists tags of which at least one must be present, `mate` says whether mating puzzles are allowed,
# `moves` is the longest line kept (the opponent's first move included).
SECTIONS = {
    'tactics': {
        'hangingPiece': {}, 'fork': {}, 'pin': {}, 'skewer': {}, 'discoveredAttack': {},
        'backRankMate': {'mate': True}, 'mateIn1': {'mate': True, 'moves': 2}, 'mateIn2': {'mate': True},
    },
    'middlegame': {
        'trappedPiece': {'need': ['middlegame']},
        'capturingDefender': {'need': ['middlegame']},
        'deflection': {'need': ['middlegame']},
        'attraction': {'need': ['middlegame']},
        'intermezzo': {'need': ['middlegame']},
        'defensiveMove': {'need': ['middlegame']},
        'kingsideAttack': {'need': ['middlegame'], 'mate': True},
    },
    'endgame': {
        'zugzwang': {'need': ['endgame'], 'moves': 6},
        'pawnEndgame': {'moves': 6},
        'knightEndgame': {'moves': 6},
        'bishopEndgame': {'moves': 6},
        'queenEndgame': {},
        'rookEndgame': {},
        'promotion': {'need': ['endgame']},
        'endgameMate': {'tag': 'endgame', 'any': ['mateIn1', 'mateIn2'], 'mate': True},
    },
}
BANDS = [(400, 700), (700, 900), (900, 1100), (1100, 1300), (1300, 1500)]
PER_BUCKET = 12

args = sys.argv[1:]
out_path = args[0]
wanted = args[args.index('--sections') + 1].split(',') if '--sections' in args else list(SECTIONS)
skip = set(open(args[args.index('--skip') + 1]).read().split()) if '--skip' in args else set()
rules = [(theme, rule) for section in wanted for theme, rule in SECTIONS[section].items()]

heaps = {}
rows = 0
reader = csv.reader(sys.stdin)
next(reader)  # header
for row in reader:
    rows += 1
    pid, fen, moves, rating, rd, pop, plays, themes = row[:8]
    rating = int(rating); pop = int(pop); plays = int(plays)
    if rating < 400 or rating >= 1500 or int(rd) > 85 or pop < 90 or plays < 800 or pid in skip:
        continue
    tags = set(themes.split())
    n = len(moves.split())
    is_mate = 'mate' in tags
    band = next(i for i, (lo, hi) in enumerate(BANDS) if lo <= rating < hi)
    for theme, rule in rules:
        if rule.get('tag', theme) not in tags:
            continue
        if any(t not in tags for t in rule.get('need', [])):
            continue
        if 'any' in rule and not tags & set(rule['any']):
            continue
        if is_mate and not rule.get('mate'):
            continue  # keep mating puzzles out of the motif buckets
        if n > rule.get('moves', 4):
            continue
        key = (theme, band)
        item = (pop, plays, pid, {'id': pid, 'fen': fen, 'moves': moves, 'rating': rating, 'theme': theme})
        h = heaps.setdefault(key, [])
        if len(h) < PER_BUCKET:
            heapq.heappush(h, item)
        elif item[:3] > h[0][:3]:
            heapq.heapreplace(h, item)
        break  # one bucket per puzzle

picked = []
for key in sorted(heaps):
    picked += [x[3] for x in sorted(heaps[key], key=lambda x: x[:3], reverse=True)]
json.dump(picked, open(out_path, 'w'))
print('rows', rows, 'picked', len(picked), dict(Counter(p['theme'] for p in picked)), file=sys.stderr)

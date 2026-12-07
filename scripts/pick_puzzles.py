"""Stream the Lichess puzzle CSV from stdin and keep the best-rated beginner puzzles per theme and rating band."""
import csv, heapq, json, sys
THEMES = ['hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'backRankMate', 'mateIn1', 'mateIn2']
BANDS = [(400, 700), (700, 900), (900, 1100), (1100, 1300), (1300, 1500)]
PER_BUCKET = 12
MAX_MOVES = {'mateIn1': 2, 'mateIn2': 4, 'backRankMate': 4}
heaps = {}
rows = 0
reader = csv.reader(sys.stdin)
header = next(reader)
for row in reader:
    rows += 1
    pid, fen, moves, rating, rd, pop, plays, themes = row[:8]
    rating = int(rating); pop = int(pop); plays = int(plays)
    if rating < 400 or rating >= 1500 or int(rd) > 85 or pop < 90 or plays < 800:
        continue
    tags = themes.split()
    n = len(moves.split())
    band = next(i for i, (lo, hi) in enumerate(BANDS) if lo <= rating < hi)
    for theme in THEMES:
        if theme not in tags:
            continue
        if n > MAX_MOVES.get(theme, 4):
            continue
        # keep mate puzzles out of the tactical-motif buckets and vice versa
        if theme in ('hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack') and 'mate' in tags:
            continue
        key = (theme, band)
        item = (pop, plays, pid, {'id': pid, 'fen': fen, 'moves': moves, 'rating': rating, 'theme': theme})
        h = heaps.setdefault(key, [])
        if len(h) < PER_BUCKET:
            heapq.heappush(h, item)
        elif item[:3] > h[0][:3]:
            heapq.heapreplace(h, item)
        break  # one bucket per puzzle
out = []
for key in sorted(heaps):
    out += [x[3] for x in sorted(heaps[key], reverse=True)]
json.dump(out, open(sys.argv[1], 'w'))
from collections import Counter
print('rows', rows, 'picked', len(out), dict(Counter(p['theme'] for p in out)), file=sys.stderr)

"""Send N requests and report the version split and error counts."""
import sys
from collections import Counter

from watcher import probe

url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080/health"
n = int(sys.argv[2]) if len(sys.argv) > 2 else 200
seen = Counter(probe(url) for _ in range(n))
for (version, ok), count in sorted(seen.items()):
    print(f"{version} {'ok ' if ok else 'ERR'} {count}")

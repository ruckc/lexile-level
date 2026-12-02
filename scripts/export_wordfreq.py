# Exports English word frequencies (Zipf scale) from the open `wordfreq` dataset.
import json, re, sys
from wordfreq import top_n_list, zipf_frequency
words = [w for w in top_n_list("en", 60000) if re.fullmatch(r"[a-z']+", w)]
out = {w: round(zipf_frequency(w, "en"), 2) for w in words}
json.dump(out, open(sys.argv[1], "w"), separators=(",", ":"))
print(len(out))

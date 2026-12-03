# Downloads the CommonLit CLEAR corpus (Crossley et al.) mirror and writes corpus/clear.jsonl
# with {id, lexileBand, text}. Used only to fit model coefficients; the texts are not redistributed.
import json, sys, urllib.request, io
import pandas as pd
URL = "https://huggingface.co/api/datasets/casey-martin/CommonLit-Ease-of-Readability/parquet/default/train/0.parquet"
d = pd.read_parquet(io.BytesIO(urllib.request.urlopen(URL).read()))
d = d[pd.to_numeric(d["Lexile Band"], errors="coerce").notna()]
with open(sys.argv[1], "w") as f:
    for _, r in d.iterrows():
        f.write(json.dumps({"id": str(r["ID"]), "lexileBand": int(float(r["Lexile Band"])), "text": r["Excerpt"]}) + "\n")
print(len(d))

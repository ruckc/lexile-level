# Open Reading Level

A free, open, in-browser estimator of a text's reading level on the Lexile® scale.
Upload a PDF, DOCX, or text file (or paste text) and get an estimate — nothing leaves your browser.

Schools often assign reading by Lexile measure, but measuring your own material normally requires
paid tools. This project independently re-creates a Lexile-style measure from open data.

> Not affiliated with or endorsed by MetaMetrics. Lexile® is a trademark of MetaMetrics, Inc.
> Results are an independent *estimate*, not an official Lexile measure.

## How it works

The Lexile framework is publicly described as combining two text features, measured over ~125-word slices:

- **Syntactic complexity** — log of mean sentence length.
- **Semantic difficulty** — mean word frequency (rarer words are harder).

This project:

1. Uses the open [`wordfreq`](https://github.com/rspeer/wordfreq) dataset for English word frequencies (Zipf scale) → `src/lib/lexile/wordfreq.json`.
2. Downloads public-domain books from Project Gutenberg (`corpus/books.json`) with publicly reported Lexile measures.
3. Fits a linear regression `L = a + b·ln(MSL) + c·Zipf` and reports leave-one-out error → `src/lib/lexile/model.json`.

Improving accuracy is mostly about **more labeled books** — PRs adding entries to `corpus/books.json`
(Gutenberg ID + publicly reported Lexile), especially early-reader and very advanced texts, are welcome.

## Development

Tooling is managed with [mise](https://mise.jdx.dev) (`mise install`).

```sh
npm install
npm run dev
npm run fetch-corpus   # download training texts (not committed)
npm run wordfreq       # regenerate word frequency table (needs uv)
npm run train          # refit model.json
npm run build          # static site in build/
```

Deployed to GitHub Pages via `.github/workflows/deploy.yml` on pushes to `main`
(set *Settings → Pages → Source* to **GitHub Actions**).

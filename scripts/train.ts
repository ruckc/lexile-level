// Fits the model on corpus/books.json + corpus/texts/*.txt and writes src/lib/lexile/model.json.
// Searches feature subsets and picks the one with the lowest leave-one-out (LOO) error.
// Run: npm run train
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { extractFeatures, predict, type Features, type Model } from '../src/lib/lexile/analyze.ts';

const freq = JSON.parse(readFileSync('src/lib/lexile/wordfreq.json', 'utf8'));
const books: { id: number; title: string; lexile: number }[] = JSON.parse(
	readFileSync('corpus/books.json', 'utf8')
);

export function stripGutenberg(t: string): string {
	const s = t.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
	const e = t.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
	let body = t.slice(s >= 0 ? t.indexOf('\n', s) : 0, e >= 0 ? e : undefined);
	body = body.replace(/\r/g, '').replace(/_/g, '');
	// Single newlines inside paragraphs are hard wraps, not breaks.
	body = body.replace(/([^\n])\n(?!\n)/g, '$1 ');
	// Drop headings, illustrations, tables of contents and other short non-prose lines.
	return body
		.split(/\n\n+/)
		.filter(
			(p) =>
				!/^\s*(CHAPTER|BOOK|PART|CONTENTS|ILLUSTRATION|\[|Transcriber)/i.test(p) &&
				p.trim().split(/\s+/).length > 3 &&
				p.replace(/[^a-z]/g, '').length > p.replace(/[^A-Z]/g, '').length // not ALL CAPS
		)
		.join('\n\n');
}

const CANDIDATES: (keyof Features)[] = [
	'logMeanSentenceLength',
	'meanZipf',
	'rareWordShare',
	'meanWordLength',
	'longWordShare',
	'sdLogSentenceLength',
	'meanZipfSq',
	'lmslXzipf'
];

type Row = { title: string; lexile: number; f: Features };
const rows: Row[] = books
	.filter((b) => b.lexile != null && existsSync(`corpus/texts/${b.id}.txt`))
	.map((b) => ({
		title: b.title,
		lexile: b.lexile,
		f: extractFeatures(stripGutenberg(readFileSync(`corpus/texts/${b.id}.txt`, 'utf8')), freq)
	}));

function solve(A: number[][], b: number[]): number[] {
	const n = b.length;
	A = A.map((r) => [...r]);
	b = [...b];
	for (let i = 0; i < n; i++) {
		let p = i;
		for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
		[A[i], A[p]] = [A[p], A[i]];
		[b[i], b[p]] = [b[p], b[i]];
		for (let k = i + 1; k < n; k++) {
			const r = A[k][i] / A[i][i];
			for (let j = i; j < n; j++) A[k][j] -= r * A[i][j];
			b[k] -= r * b[i];
		}
	}
	const w = new Array(n).fill(0);
	for (let i = n - 1; i >= 0; i--) {
		let s = b[i];
		for (let j = i + 1; j < n; j++) s -= A[i][j] * w[j];
		w[i] = s / A[i][i];
	}
	return w;
}

/** Ridge regression on standardized features; returns weights in raw units. */
function fit(data: Row[], feats: (keyof Features)[], lambda: number): Model {
	const mu = feats.map((k) => data.reduce((s, r) => s + r.f[k], 0) / data.length);
	const sd = feats.map((k, i) => Math.sqrt(data.reduce((s, r) => s + (r.f[k] - mu[i]) ** 2, 0) / data.length) || 1);
	const ym = data.reduce((s, r) => s + r.lexile, 0) / data.length;
	const X = data.map((r) => feats.map((k, i) => (r.f[k] - mu[i]) / sd[i]));
	const y = data.map((r) => r.lexile - ym);
	const p = feats.length;
	const A = [...Array(p)].map((_, i) => [...Array(p)].map((_, j) => X.reduce((s, x) => s + x[i] * x[j], 0) + (i === j ? lambda : 0)));
	const b = [...Array(p)].map((_, i) => X.reduce((s, x, k) => s + x[i] * y[k], 0));
	const w = solve(A, b);
	const weights: Record<string, number> = {};
	let intercept = ym;
	feats.forEach((k, i) => {
		weights[k] = w[i] / sd[i];
		intercept -= (w[i] * mu[i]) / sd[i];
	});
	return { intercept, weights, trainedOn: data.length, rmse: 0 };
}

function loo(feats: (keyof Features)[], lambda: number) {
	const preds = rows.map((r) => predict(r.f, fit(rows.filter((x) => x !== r), feats, lambda)));
	const rmse = Math.sqrt(preds.reduce((s, p, i) => s + (p - rows[i].lexile) ** 2, 0) / rows.length);
	return { rmse, preds };
}

let best = { rmse: Infinity, feats: [] as (keyof Features)[], lambda: 0, preds: [] as number[] };
for (let mask = 1; mask < 1 << CANDIDATES.length; mask++) {
	const feats = CANDIDATES.filter((_, i) => mask & (1 << i));
	if (feats.length > 4) continue; // keep the model small relative to the corpus
	for (const lambda of [0, 0.5, 1, 2, 5]) {
		const r = loo(feats, lambda);
		if (r.rmse < best.rmse) best = { ...r, feats, lambda };
	}
}

rows.forEach((r, i) => {
	const d = best.preds[i] - r.lexile;
	console.log(`${r.title.padEnd(48)} actual ${String(r.lexile).padStart(4)}  loo ${String(Math.round(best.preds[i])).padStart(4)}  err ${Math.round(d)}`);
});
const model: Model = { ...fit(rows, best.feats, best.lambda), rmse: Math.round(best.rmse) };
const within30 = best.preds.filter((p, i) => Math.abs(p - rows[i].lexile) <= 30).length;
console.log(`features ${best.feats.join(', ')}  lambda ${best.lambda}  LOO RMSE ${best.rmse.toFixed(1)}  within ±30: ${within30}/${rows.length}`);
const insample = rows.map((r) => predict(r.f, model) - r.lexile);
console.log(`in-sample RMSE ${Math.sqrt(insample.reduce((s, d) => s + d * d, 0) / rows.length).toFixed(1)}`);
writeFileSync('src/lib/lexile/model.json', JSON.stringify(model, null, '\t') + '\n');

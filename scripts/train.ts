// Fits the model on corpus/books.json + corpus/texts/*.txt and writes src/lib/lexile/model.json.
// Run: npm run train
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { extractFeatures, predict, type Model } from '../src/lib/lexile/analyze.ts';

const freq = JSON.parse(readFileSync('src/lib/lexile/wordfreq.json', 'utf8'));
const books: { id: number; title: string; lexile: number }[] = JSON.parse(
	readFileSync('corpus/books.json', 'utf8')
);

function stripGutenberg(t: string): string {
	const s = t.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
	const e = t.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
	let body = t.slice(s >= 0 ? t.indexOf('\n', s) : 0, e >= 0 ? e : undefined);
	// Single newlines inside paragraphs are hard wraps, not breaks.
	body = body.replace(/\r/g, '').replace(/([^\n])\n(?!\n)/g, '$1 ');
	// Drop short all-caps / chapter heading lines.
	return body
		.split(/\n\n+/)
		.filter((p) => !/^\s*(CHAPTER|BOOK|PART|CONTENTS|ILLUSTRATION|\[)/i.test(p) && p.trim().split(/\s+/).length > 3)
		.join('\n\n');
}

const rows = books
	.filter((b) => existsSync(`corpus/texts/${b.id}.txt`))
	.map((b) => ({ ...b, f: extractFeatures(stripGutenberg(readFileSync(`corpus/texts/${b.id}.txt`, 'utf8')), freq) }));

// Ordinary least squares on [1, LMSL, MZ] via normal equations.
function fit(data: typeof rows): Model {
	const X = data.map((r) => [1, r.f.logMeanSentenceLength, r.f.meanZipf]);
	const y = data.map((r) => r.lexile);
	const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => X.reduce((s, x) => s + x[i] * x[j], 0)));
	const b = [0, 1, 2].map((i) => X.reduce((s, x, k) => s + x[i] * y[k], 0));
	// Gaussian elimination
	for (let i = 0; i < 3; i++) {
		for (let k = i + 1; k < 3; k++) {
			const r = A[k][i] / A[i][i];
			for (let j = i; j < 3; j++) A[k][j] -= r * A[i][j];
			b[k] -= r * b[i];
		}
	}
	const w = [0, 0, 0];
	for (let i = 2; i >= 0; i--) w[i] = (b[i] - A[i].slice(i + 1).reduce((s, a, j) => s + a * w[i + 1 + j], 0)) / A[i][i];
	return { intercept: w[0], bLogSentenceLength: w[1], bMeanZipf: w[2], trainedOn: data.length, rmse: 0 };
}

// Leave-one-out cross-validated error is the honest accuracy figure.
let se = 0;
for (const r of rows) {
	const m = fit(rows.filter((x) => x !== r));
	const p = predict(r.f, m);
	se += (p - r.lexile) ** 2;
	console.log(`${r.title.padEnd(48)} actual ${r.lexile}  loo-pred ${Math.round(p)}  MSL ${r.f.meanSentenceLength.toFixed(1)} Z ${r.f.meanZipf.toFixed(3)}`);
}
const model = { ...fit(rows), rmse: Math.sqrt(se / rows.length) };
console.log(model);
writeFileSync('src/lib/lexile/model.json', JSON.stringify(model, null, '\t') + '\n');

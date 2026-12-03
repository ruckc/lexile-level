// Fits the model on corpus/books.json + corpus/texts/*.txt and writes src/lib/lexile/model.json.
//
// Slice difficulty d = b0 + Σ b_j x_j (per 125-word slice); a book's measure θ solves
// mean_i P(θ - d_i) = 0.75 (Rasch). Coefficients are fitted by Levenberg–Marquardt on
// squared error of θ vs. the consensus labels, using the exact gradient
//   ∂θ/∂b_j = Σ_i q_i x_ij / Σ_i q_i,   q_i = p_i (1 - p_i).
// Feature subsets and the Rasch scale are chosen by leave-one-out (LOO) error.
// Run: npm run train
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import {
	extractFeatures,
	predict,
	raschMeasure,
	SLICE_FEATURES,
	type Features,
	type Model,
	type SliceFeature
} from '../src/lib/lexile/analyze.ts';

const freq = JSON.parse(readFileSync('src/lib/lexile/wordfreq.json', 'utf8'));
type Book = {
	id: number;
	title: string;
	lexile: number | null;
	verified?: { lexile: number; source: string; note?: string } | null;
	/** Verified per-chapter measures (in order), e.g. from lexile.com lookups. */
	chapterLexiles?: number[];
	/** Regex (source) for chapter headings in the Gutenberg text; default matches "CHAPTER I". */
	chapterPattern?: string;
};
const books: Book[] = JSON.parse(
	readFileSync('corpus/books.json', 'utf8')
);

function stripGutenberg(t: string): string {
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

/** Splits a Gutenberg text into its last `n` chapter-heading sections (skipping the table of contents). */
function splitChapters(raw: string, n: number, pattern = '^CHAPTER [IVXLC\\d]+\\b'): string[] | null {
	const s = raw.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
	const e = raw.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
	const body = raw.slice(s >= 0 ? s : 0, e >= 0 ? e : undefined).replace(/\r/g, '');
	const starts = [...body.matchAll(new RegExp(pattern, 'gm'))].map((m) => m.index!);
	if (starts.length < n) return null;
	const last = starts.slice(-n);
	return last.map((st, i) => stripGutenberg(body.slice(body.indexOf('\n', st), last[i + 1] ?? body.length)));
}

/** w: training weight (verified lexile.com labels count more than web consensus). */
type Row = { group: number; title: string; lexile: number; f: Features; X: number[][]; w: number; verified: boolean };
const all = books
	.filter((b) => existsSync(`corpus/texts/${b.id}.txt`))
	.flatMap((b) => {
		const raw = readFileSync(`corpus/texts/${b.id}.txt`, 'utf8');
		// Verified chapter measures replace the (noisier) whole-book consensus label.
		if (b.chapterLexiles?.length) {
			const chapters = splitChapters(raw, b.chapterLexiles.length, b.chapterPattern);
			if (chapters) {
				return chapters.map((text, i) => ({
					group: b.id,
					title: `${b.title} ch.${i + 1}`,
					lexile: b.chapterLexiles![i],
					verified: true,
					f: extractFeatures(text, freq)
				}));
			}
			console.warn(`! could not split ${b.title} into ${b.chapterLexiles.length} chapters`);
		}
		if (b.lexile == null) return [];
		return [{ group: b.id, title: b.title, lexile: b.lexile, verified: !!b.verified, f: extractFeatures(stripGutenberg(raw), freq) }];
	});

// Standardize slice features over the whole corpus for numerical conditioning.
const allSlices = all.flatMap((r) => r.f.sliceVectors);
const MU = SLICE_FEATURES.map((k) => allSlices.reduce((s, v) => s + v[k], 0) / allSlices.length);
const SD = SLICE_FEATURES.map(
	(k, i) => Math.sqrt(allSlices.reduce((s, v) => s + (v[k] - MU[i]) ** 2, 0) / allSlices.length) || 1
);
const VERIFIED_WEIGHT = Number(process.env.VERIFIED_WEIGHT ?? 3);
// VERIFIED_ONLY=1 trains on lexile.com-verified labels only (web mentions may reflect older analyzer versions).
const VERIFIED_ONLY = process.env.VERIFIED_ONLY === '1';
const rows: Row[] = all.filter((r) => !VERIFIED_ONLY || r.verified).map((r) => ({
	...r,
	w: r.verified ? VERIFIED_WEIGHT : 1,
	X: r.f.sliceVectors.map((v) => SLICE_FEATURES.map((k, i) => (v[k] - MU[i]) / SD[i]))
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

/** θ and ∂θ/∂β for one book; β = [b0, b_j for selected (standardized) features]. */
function evalBook(r: Row, cols: number[], beta: number[], scale: number) {
	const d = r.X.map((x) => cols.reduce((s, c, j) => s + beta[j + 1] * x[c], beta[0]));
	const { theta, info } = raschMeasure(d, scale);
	const qs = info.reduce((a, b) => a + b, 0) || 1;
	const grad = [1, ...cols.map((c) => r.X.reduce((s, x, i) => s + info[i] * x[c], 0) / qs)];
	return { theta, grad };
}

function fit(data: Row[], cols: number[], scale: number, lambda: number): number[] {
	const p = cols.length + 1;
	let beta = [data.reduce((s, r) => s + r.lexile, 0) / data.length, ...cols.map(() => 0)];
	let mu = 1;
	const loss = (b: number[]) =>
		data.reduce((s, r) => s + r.w * (evalBook(r, cols, b, scale).theta - r.lexile) ** 2, 0) +
		lambda * b.slice(1).reduce((s, x) => s + x * x, 0);
	let cur = loss(beta);
	for (let it = 0; it < 60; it++) {
		const JtJ = [...Array(p)].map(() => new Array(p).fill(0));
		const Jtr = new Array(p).fill(0);
		for (const r of data) {
			const { theta, grad } = evalBook(r, cols, beta, scale);
			const res = r.lexile - theta;
			for (let i = 0; i < p; i++) {
				Jtr[i] += r.w * grad[i] * res;
				for (let j = 0; j < p; j++) JtJ[i][j] += r.w * grad[i] * grad[j];
			}
		}
		for (let i = 1; i < p; i++) {
			JtJ[i][i] += lambda;
			Jtr[i] -= lambda * beta[i];
		}
		let improved = false;
		for (let tries = 0; tries < 10; tries++) {
			const A = JtJ.map((row, i) => row.map((v, j) => v + (i === j ? mu * (row[i] || 1) : 0)));
			const step = solve(A, Jtr);
			const next = beta.map((b, i) => b + step[i]);
			const l = loss(next);
			if (l < cur) {
				const done = (cur - l) / cur < 1e-7;
				beta = next;
				cur = l;
				mu = Math.max(mu / 3, 1e-6);
				improved = !done;
				break;
			}
			mu *= 4;
		}
		if (!improved) break;
	}
	return beta;
}

/** Converts standardized coefficients to a Model over raw slice features. */
function toModel(cols: number[], beta: number[], scale: number, n: number, rmse: number): Model {
	const weights: Partial<Record<SliceFeature, number>> = {};
	let intercept = beta[0];
	cols.forEach((c, j) => {
		weights[SLICE_FEATURES[c]] = beta[j + 1] / SD[c];
		intercept -= (beta[j + 1] * MU[c]) / SD[c];
	});
	return { intercept, weights, scale, trainedOn: n, rmse };
}

/** Leave-one-BOOK-out: a book's chapters never help predict each other. */
function loo(cols: number[], scale: number, lambda: number) {
	const preds = new Array<number>(rows.length);
	for (const g of new Set(rows.map((r) => r.group))) {
		const beta = fit(rows.filter((x) => x.group !== g), cols, scale, lambda);
		rows.forEach((r, i) => {
			if (r.group === g) preds[i] = evalBook(r, cols, beta, scale).theta;
		});
	}
	// Model selection is judged on verified labels only (the ones we trust).
	const v = rows.map((r, i) => [r, preds[i]] as const).filter(([r]) => r.verified);
	const rmse = Math.sqrt(v.reduce((s, [r, p]) => s + (p - r.lexile) ** 2, 0) / v.length);
	return { rmse, preds };
}

let best = { rmse: Infinity, cols: [] as number[], scale: 0, lambda: 0, preds: [] as number[] };
for (let mask = 1; mask < 1 << SLICE_FEATURES.length; mask++) {
	const cols = SLICE_FEATURES.map((_, i) => i).filter((i) => mask & (1 << i));
	if (cols.length > 3) continue;
	for (const scale of [90, 180, 360]) {
		for (const lambda of [0, 2]) {
			const r = loo(cols, scale, lambda);
			if (r.rmse < best.rmse) best = { ...r, cols, scale, lambda };
		}
	}
	process.stderr.write('.');
}
process.stderr.write('\n');

rows.forEach((r, i) => {
	const d = best.preds[i] - r.lexile;
	console.log(`${r.title.padEnd(48)} actual ${String(r.lexile).padStart(4)}  loo ${String(Math.round(best.preds[i])).padStart(4)}  err ${Math.round(d)}`);
});
const beta = fit(rows, best.cols, best.scale, best.lambda);
const model = toModel(best.cols, beta, best.scale, new Set(rows.map((r) => r.group)).size, Math.round(best.rmse));
const within30 = best.preds.filter((p, i) => Math.abs(p - rows[i].lexile) <= 30).length;
console.log(
	`features ${best.cols.map((c) => SLICE_FEATURES[c]).join(', ')}  scale ${best.scale}  lambda ${best.lambda}  LOO RMSE ${best.rmse.toFixed(1)}  within ±30: ${within30}/${rows.length}`
);
for (const [label, sel] of [['verified', true], ['web consensus', false]] as const) {
	const idx = rows.map((r, i) => i).filter((i) => rows[i].verified === sel);
	const e = idx.map((i) => best.preds[i] - rows[i].lexile);
	console.log(`${label}: n=${idx.length}  LOO RMSE ${Math.sqrt(e.reduce((s, d) => s + d * d, 0) / e.length).toFixed(1)}  within ±30: ${e.filter((d) => Math.abs(d) <= 30).length}`);
}
const ins = rows.map((r) => predict(r.f, model) - r.lexile);
console.log(`in-sample RMSE ${Math.sqrt(ins.reduce((s, d) => s + d * d, 0) / rows.length).toFixed(1)}`);
if (!process.env.NO_WRITE) writeFileSync('src/lib/lexile/model.json', JSON.stringify(model, null, '\t') + '\n');

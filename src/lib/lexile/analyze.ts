/**
 * Independent text-complexity measure modelled on the published design of the
 * Lexile framework:
 *  1. the text is cut into ~125-word slices (ending on sentence boundaries);
 *  2. each slice gets a difficulty from syntactic (log mean sentence length) and
 *     semantic (word frequency) features;
 *  3. the text measure is the reader ability at which the expected comprehension
 *     across all slices is 75% (a Rasch model), solved numerically.
 * Coefficients are fitted against public-domain books with publicly cited Lexile measures.
 */

export type WordFreq = Record<string, number>;

/** Per-slice features; a slice's difficulty is linear in these. */
export const SLICE_FEATURES = [
	'logSentenceLength',
	'meanZipf',
	'rareWordShare',
	'meanWordLength',
	'longWordShare',
	// Early-reading dimensions (decoding demand and patterning):
	'syllablesPerWord',
	'polysyllableShare',
	'lettersPerSyllable',
	'typeTokenRatio',
	'repeatedBigramShare'
] as const;
export type SliceFeature = (typeof SLICE_FEATURES)[number];
export type SliceVector = Record<SliceFeature, number>;

export interface Model {
	intercept: number;
	/** slice feature name -> coefficient (Lexile units) */
	weights: Partial<Record<SliceFeature, number>>;
	/** Lexile units per logit in the Rasch comprehension model */
	scale: number;
	trainedOn: number;
	rmse: number;
}

export interface Features {
	words: number;
	sentences: number;
	slices: number;
	meanSentenceLength: number;
	meanZipf: number;
	rareWordShare: number;
	sliceVectors: SliceVector[];
}

const ABBREV = /\b(Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|Capt|Col|Gen|Lt|Mt|vs|etc|e\.g|i\.e|No)\.\s/g;
const MIN_ZIPF = 1.0; // floor for words missing from the frequency list
const SLICE_WORDS = 125;

export function cleanText(raw: string): string {
	return raw
		.replace(/\r\n?/g, '\n')
		.replace(/[‘’]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/[—–]/g, ' — ')
		.replace(/-\n(\w)/g, '$1') // de-hyphenate line breaks (PDFs)
		.replace(/\n{2,}/g, '\n\n');
}

export function splitSentences(text: string): string[] {
	const protectedText = cleanText(text).replace(ABBREV, (m) => m.replace('.', '§'));
	// Paragraph breaks always end a sentence. Terminal punctuation, semicolons, colons and
	// dashes end a sentence regardless of the next word's case (best fit to published measures).
	return protectedText
		.split(/\n\s*\n/)
		.flatMap((p) => p.replace(/\s+/g, ' ').split(/(?<=[.!?;:—]["')\]]?)\s+(?=\S)/))
		.map((s) => s.replace(/§/g, '.').trim())
		.filter((s) => tokenize(s).length > 0);
}

export function tokenize(sentence: string): string[] {
	return (sentence.toLowerCase().match(/[a-z]+(?:'[a-z]+)*/g) ?? []).map((w) =>
		w.replace(/'s$/, '')
	);
}

/** Heuristic English syllable count (vowel groups, silent-e and -le handling). */
export function syllables(word: string): number {
	const w = word.replace(/'.*$/, '');
	if (w.length <= 3) return 1;
	const groups = w
		.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '')
		.replace(/^y/, '')
		.match(/[aeiouy]{1,2}/g);
	return Math.max(1, groups ? groups.length : 1);
}

function zipf(word: string, freq: WordFreq): number {
	return freq[word] ?? freq[word.replace(/'.*$/, '')] ?? MIN_ZIPF;
}

export function extractFeatures(text: string, freq: WordFreq): Features {
	const sentences = splitSentences(text).map(tokenize);
	// Group sentences into ~125-word slices, as the Lexile method does.
	const slices: string[][][] = [];
	let cur: string[][] = [];
	let n = 0;
	for (const s of sentences) {
		cur.push(s);
		n += s.length;
		if (n >= SLICE_WORDS) {
			slices.push(cur);
			cur = [];
			n = 0;
		}
	}
	if (cur.length && (n >= SLICE_WORDS / 3 || slices.length === 0)) slices.push(cur);

	let words = 0;
	let zsum = 0;
	let rare = 0;
	const sliceVectors: SliceVector[] = slices.map((slice) => {
		const w = slice.flat();
		let z = 0;
		let r = 0;
		let chars = 0;
		let long = 0;
		let syl = 0;
		let poly = 0;
		for (const word of w) {
			const sy = syllables(word);
			syl += sy;
			if (sy >= 3) poly++;
			const f = zipf(word, freq);
			z += f;
			if (f < 3) r++;
			chars += word.length;
			if (word.length >= 7) long++;
		}
		const bigrams = new Map<string, number>();
		for (const s of slice) for (let i = 1; i < s.length; i++) {
			const k = s[i - 1] + ' ' + s[i];
			bigrams.set(k, (bigrams.get(k) ?? 0) + 1);
		}
		let nb = 0;
		let rep = 0;
		for (const c of bigrams.values()) {
			nb += c;
			if (c > 1) rep += c;
		}
		words += w.length;
		zsum += z;
		rare += r;
		return {
			logSentenceLength: Math.log(w.length / slice.length),
			meanZipf: z / w.length,
			rareWordShare: r / w.length,
			meanWordLength: chars / w.length,
			longWordShare: long / w.length,
			syllablesPerWord: syl / w.length,
			polysyllableShare: poly / w.length,
			lettersPerSyllable: chars / syl,
			typeTokenRatio: new Set(w).size / w.length,
			repeatedBigramShare: nb ? rep / nb : 0
		};
	});
	return {
		words,
		sentences: sentences.length,
		slices: slices.length,
		meanSentenceLength: words / Math.max(sentences.length, 1),
		meanZipf: words ? zsum / words : 0,
		rareWordShare: words ? rare / words : 0,
		sliceVectors
	};
}

export function sliceDifficulty(v: SliceVector, m: Pick<Model, 'intercept' | 'weights'>): number {
	let d = m.intercept;
	for (const [k, w] of Object.entries(m.weights)) d += (w as number) * v[k as SliceFeature];
	return d;
}

const LN3 = Math.log(3); // offset so that P = 0.75 when ability == difficulty

/**
 * Solves for ability θ with mean_i P(θ, d_i) = 0.75, where
 * P = 1 / (1 + exp(-((θ - d_i) / scale + ln 3))). Returns θ and the slice
 * weights p(1-p) (used for gradients during training).
 */
export function raschMeasure(d: number[], scale: number): { theta: number; info: number[] } {
	if (d.length === 0) return { theta: 0, info: [] };
	let theta = d.reduce((a, b) => a + b, 0) / d.length;
	let info: number[] = [];
	for (let it = 0; it < 50; it++) {
		let f = -0.75;
		let df = 0;
		info = d.map((di) => {
			const p = 1 / (1 + Math.exp(-((theta - di) / scale + LN3)));
			f += p / d.length;
			const q = p * (1 - p);
			df += q / scale / d.length;
			return q;
		});
		const step = f / df;
		theta -= step;
		if (Math.abs(step) < 1e-6) break;
	}
	return { theta, info };
}

export function predict(f: Features, m: Model): number {
	return raschMeasure(f.sliceVectors.map((v) => sliceDifficulty(v, m)), m.scale).theta;
}

/** Rounds like published measures (nearest 10L) and formats BR for beginning readers. */
export function formatLexile(score: number): string {
	const r = Math.round(score / 10) * 10;
	return r <= 0 ? `BR${-r}L` : `${r}L`;
}

export function gradeBand(score: number): string {
	// Common CCSS "stretch" bands
	const bands: [number, string][] = [
		[420, 'Kindergarten – Grade 1'],
		[820, 'Grades 2–3'],
		[1010, 'Grades 4–5'],
		[1185, 'Grades 6–8'],
		[1335, 'Grades 9–10'],
		[1385, 'Grades 11–12']
	];
	for (const [max, label] of bands) if (score < max) return label;
	return 'College / Career';
}

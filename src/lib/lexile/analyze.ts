/**
 * Independent text-complexity measure modelled on the two published
 * dimensions of the Lexile framework: semantic difficulty (word frequency)
 * and syntactic complexity (sentence length). Coefficients are fitted
 * against public-domain books with publicly reported Lexile measures.
 */

export type WordFreq = Record<string, number>;

export interface Model {
	intercept: number;
	/** feature name -> coefficient (features are keys of Features) */
	weights: Record<string, number>;
	trainedOn: number;
	rmse: number;
}

export interface Features {
	words: number;
	sentences: number;
	slices: number;
	meanSentenceLength: number;
	logMeanSentenceLength: number;
	meanZipf: number;
	rareWordShare: number;
	meanWordLength: number;
	longWordShare: number;
	sdLogSentenceLength: number;
	meanZipfSq: number;
	lmslXzipf: number;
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

	let lmsl = 0;
	let mz = 0;
	let rare = 0;
	let words = 0;
	let chars = 0;
	let long = 0;
	let lmslSq = 0;
	let cross = 0;
	let mzSq = 0;
	for (const slice of slices) {
		const w = slice.flat();
		const l = Math.log(w.length / slice.length);
		lmsl += l;
		lmslSq += l * l;
		let z = 0;
		for (const word of w) {
			const f = zipf(word, freq);
			z += f;
			if (f < 3) rare++;
			chars += word.length;
			if (word.length >= 7) long++;
		}
		mz += z / w.length;
		mzSq += (z / w.length) ** 2;
		cross += l * (z / w.length);
		words += w.length;
	}
	const k = Math.max(slices.length, 1);
	return {
		words,
		sentences: sentences.length,
		slices: slices.length,
		meanSentenceLength: words / Math.max(sentences.length, 1),
		logMeanSentenceLength: lmsl / k,
		meanZipf: mz / k,
		rareWordShare: words ? rare / words : 0,
		meanWordLength: words ? chars / words : 0,
		longWordShare: words ? long / words : 0,
		sdLogSentenceLength: Math.sqrt(Math.max(lmslSq / k - (lmsl / k) ** 2, 0)),
		meanZipfSq: mzSq / k,
		lmslXzipf: cross / k
	};
}

export function predict(f: Features, m: Model): number {
	let y = m.intercept;
	for (const [k, w] of Object.entries(m.weights)) y += w * (f[k as keyof Features] as number);
	return y;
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

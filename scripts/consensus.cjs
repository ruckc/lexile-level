// Merges web-gathered Lexile mentions into corpus/books.json and sets `lexile` to the
// median of non-adapted mentions. Usage: node scripts/consensus.cjs mentions-*.json
const fs = require('fs');
const books = JSON.parse(fs.readFileSync('corpus/books.json'));
const add = process.argv.slice(2).flatMap((f) => JSON.parse(fs.readFileSync(f)));
for (const b of books) {
	const all = [...(b.mentions || []), ...((add.find((x) => x.id === b.id) || {}).mentions || [])];
	const seen = new Set();
	b.mentions = all.filter((m) => m.lexile && !seen.has(m.url + m.lexile) && seen.add(m.url + m.lexile));
	delete b.sources;
	const v = b.mentions.filter((m) => !m.adapted && !/abridg|adapt|excerpt|graphic|retold/i.test(m.note || '')).map((m) => m.lexile).sort((a, c) => a - c);
	// Consensus = median of the densest cluster of agreeing mentions (within ±50L);
	// abridged editions that weren't flagged form separate, usually lower, clusters.
	// Ties prefer the higher cluster (unabridged texts measure higher). Needs ≥2 agreeing mentions.
	let best = [];
	for (const x of v) {
		const c = v.filter((y) => Math.abs(y - x) <= 50);
		if (c.length > best.length || (c.length === best.length && x > best[0])) best = c;
	}
	b.lexile = best.length >= 2 ? best[Math.floor((best.length - 1) / 2)] : null;
	b.agreeing = best.length;
	b.lexileSpread = v.length ? [v[0], v[v.length - 1]] : null;
	console.log(`${b.title.padEnd(46)} ${String(b.lexile).padStart(5)}  agree=${best.length}/${v.length}  [${v.join(',')}]`);
}
fs.writeFileSync('corpus/books.json', JSON.stringify(books, null, 1) + '\n');

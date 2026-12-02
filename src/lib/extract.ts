export async function extractText(file: File): Promise<string> {
	const name = file.name.toLowerCase();
	if (name.endsWith('.pdf')) return extractPdf(file);
	if (name.endsWith('.docx')) return extractDocx(file);
	const text = await file.text();
	if (name.endsWith('.html') || name.endsWith('.htm')) {
		const doc = new DOMParser().parseFromString(text, 'text/html');
		doc.querySelectorAll('script,style').forEach((e) => e.remove());
		return doc.body?.textContent ?? '';
	}
	return text;
}

async function extractPdf(file: File): Promise<string> {
	const pdfjs = await import('pdfjs-dist');
	const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
	pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
	const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
	const pages: string[] = [];
	for (let i = 1; i <= pdf.numPages; i++) {
		const content = await (await pdf.getPage(i)).getTextContent();
		let out = '';
		for (const item of content.items) {
			if ('str' in item) out += item.str + (item.hasEOL ? '\n' : '');
		}
		pages.push(out);
	}
	return pages.join('\n\n');
}

async function extractDocx(file: File): Promise<string> {
	const mod: any = await import('mammoth');
	const mammoth = mod.extractRawText ? mod : mod.default;
	const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
	return value;
}

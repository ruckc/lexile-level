<script lang="ts">
	import { Page, Container, Stack, Card, FileUpload, Textarea, Button, Callout, DescriptionList, Text, Heading, Link } from '@ruckc/truss-ui';
	import model from '../lib/lexile/model.json';
	import { extractFeatures, predict, formatLexile, gradeBand, type Features } from '../lib/lexile/analyze';
	import { extractText } from '../lib/extract';

	let text = $state('');
	let busy = $state(false);
	let error = $state('');
	let result = $state<{ f: Features; score: number } | null>(null);

	async function onfiles(files: File[]) {
		error = '';
		try {
			text = await extractText(files[0]);
		} catch (e) {
			error = `Could not read file: ${e instanceof Error ? e.message : e}`;
		}
	}

	async function analyze() {
		busy = true;
		error = '';
		try {
			const freq = (await import('../lib/lexile/wordfreq.json')).default;
			const f = extractFeatures(text, freq);
			result = { f, score: predict(f, model) };
		} catch (e) {
			error = `Analysis failed: ${e instanceof Error ? e.message : e}`;
		} finally {
			busy = false;
		}
	}

	const r10 = (n: number) => Math.round(n / 10) * 10;
</script>

<Page title="Open Reading Level" subtitle="A free, private reading-level estimator on the Lexile scale">
	<Container size="md">
		<Stack gap={6}>
			<Text>
				Free and private: everything runs in your browser and nothing is uploaded. This is an independent
				estimate on the Lexile scale, fitted to public-domain books with publicly reported Lexile measures.
				Not affiliated with MetaMetrics; "Lexile" is their trademark.
			</Text>

			<Card>
				<Stack gap={4}>
					<FileUpload accept=".txt,.md,.html,.pdf,.docx" multiple={false} {onfiles} label="Upload a document" />
					<Textarea label="Or paste text" rows={8} bind:value={text} />
					<div>
						<Button onclick={analyze} loading={busy} disabled={!text.trim()}>Analyze</Button>
					</div>
					{#if error}<Callout intent="danger">{error}</Callout>{/if}
				</Stack>
			</Card>

			{#if result}
				<Card>
					<Stack gap={4}>
						<Heading level={2}>{formatLexile(result.score)}</Heading>
						<Text>
							Likely range {r10(result.score - model.rmse)}L to {r10(result.score + model.rmse)}L. Grade band: {gradeBand(result.score)}.
						</Text>
						{#if result.f.words < 125}
							<Callout intent="warning">Under 125 words is too short for a reliable estimate.</Callout>
						{/if}
						<DescriptionList
							layout="grid"
							items={[
								{ term: 'Words', description: String(result.f.words) },
								{ term: 'Sentences', description: String(result.f.sentences) },
								{ term: 'Mean sentence length', description: result.f.meanSentenceLength.toFixed(1) },
								{ term: 'Mean word frequency (higher = more common)', description: result.f.meanZipf.toFixed(2) },
								{ term: 'Rare word share', description: `${(result.f.rareWordShare * 100).toFixed(1)}%` }
							]}
						/>
					</Stack>
				</Card>
			{/if}

			<section>
				<Stack gap={2}>
					<Heading level={2}>How it works</Heading>
					<Text>
						The text is cut into roughly 125-word slices. Each slice gets a difficulty from its sentence
						length (syntax) and how common its words are (semantics, from the open <code>wordfreq</code>
						dataset). The text's measure is the reader level that would comprehend about 75% of the slices
						(a Rasch model, as the Lexile framework describes). Coefficients are fitted to
						{model.trainedOn} public-domain books using consensus Lexile values cited around the web;
						on books held out of training the typical error is about {model.rmse}L.
					</Text>
					<Text>
						Source code: <Link href="https://github.com/ruckc/lexile-level">github.com/ruckc/lexile-level</Link>
					</Text>
				</Stack>
			</section>
		</Stack>
	</Container>
</Page>

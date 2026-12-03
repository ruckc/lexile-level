# Open Lexile re-implementations and related data: research notes

Legend: [seen] = page fetched or result text read directly. [search] = only seen in search-result snippets, not opened.

## 1. Open-source Lexile approximations / similar measures

- **aztack/Lexiler** (Python), https://github.com/aztack/Lexiler [seen]
  - Method: PDF text extraction, then mean sentence length (MSL) and mean log word frequency (MLWF). README says it applies "the Lexile formula with adaptive calibration from a config file".
  - Coefficients: README lists approximate calibration constants by MSL band (MSL<10 ~9.6; 10-15 ~13.2; 15-20 ~14.1; 20-24 ~17.3; 24-30 ~18.8; 30-35 ~20.8; >35 ~21.7+). Unverified third-party values, not MetaMetrics. The formula itself is not written out in the README.
  - Word frequency: no bundled list; uses the `wordfreq` package.
  - License: not stated on the page (no LICENSE file visible). Must confirm before reuse.
  - Usefulness: closest existing match. Good structural reference (MSL + MLWF + calibration by band). Do not treat its constants as authoritative.
- **andreasvc/readability** (Python), https://github.com/andreasvc/readability [search] - surface readability metrics, UNIX-style. Not Lexile. Useful only as a metric library.
- **py-readability-metrics** (Python), https://github.com/michael-stevens/py-readability-metrics [search] - Flesch, FK, Gunning Fog, Coleman-Liau, Dale-Chall. No Lexile. Useful as a validated baseline for comparison.
- **errata-ai/Readability**, https://github.com/errata-ai/Readability [search] - Vale-compatible readability metrics. No Lexile.
- **altarac/Lexile-scoring**, https://relatedrepos.com/gh/altarac/Lexile-scoring [search] - only a listing page was seen. Contents unknown; check the GitHub repo directly.
- No open implementation with published, validated Lexile coefficients was found.

## 2. Published descriptions of the Lexile algorithm

- **MetaMetrics Lexile Framework for Reading Validity Evidence (2022) technical manual**, https://partnerhelp.metametricsinc.com/image/Lexile%20Framework%20for%20Reading%20Validity%20Evidence_2022.pdf [seen, but the PDF was not extractable through WebFetch]
  - This is the most likely source for the variable definitions and early-reading (BR/K-2) features. Needs local text extraction (e.g., `pdftotext`) before anyone quotes it. Not yet checked for equation coefficients.
- **MetaMetrics "About the Lexile Text Analyzer"**, https://partnerhelp.metametricsinc.com/concept/c_laea_about.html [search] and **"Lexile Reading and Text Measures"**, https://partnerhelp.metametricsinc.com/concept/lexile_reading_and_text_measures.html [search]
  - Snippets confirm: Lexile measures use word frequency and sentence length; a "slice" is at least 125 words, extended to the next sentence end if the 125th word falls mid-sentence; the analyzer's corpus is about 600 million words.
- **Early-reading indicators**, https://lexile.com/?p=642 [search]
  - Snippet: analyzer reports early-reading indicators for texts at 650L and below; BR codes (e.g., BR100L) are assigned to beginning-reader texts.
  - Snippet lists nine variables in four indicators: Structure ("Patterns"), Decoding, Syntactic, Semantic. Word-level: Monosyllable Decoding, Syllable Count, Age of Acquisition, Word Rareness, Abstractness. Discourse-level: Intersentential Complexity, PhraseDiversity, Non-Compressibility, Text Density.
  - Source of this snippet is MetaMetrics help pages; the detail was not opened.
- **MetaMetrics K-2 update (2017)**, https://thejournal.com/articles/2017/09/20/metametrics-updates-lexile-framework-for-students-in-grades-k2.aspx [search] - secondary coverage; quotes TextProject's Elfrieda Hiebert.
- **Stenner et al. (1996/1997) original papers** - referenced but not found in results. The Spanish-equation paper (Stenner 2000) is mentioned in snippets but not opened.
- **Lennon & Burdick (2004)**, https://cdn.lexile.com/m/resources/materials/Lennon__Burdick_2004.pdf [search] - a Lexile technical paper; not opened.
- **Rasch-model analysis (third party)**, https://www.rasch.org/pm/pm1-09.pdf and https://rasch.org/pm/pm3-25.pdf [search] - describe the model using mean log word frequency and log mean sentence length. Not opened.
- **Wikipedia Lexile**, https://wikipedia.com/wiki/Lexile [search] - secondary.
- **No published Lexile equation with coefficients was found in any source opened.** Treat any constants as unavailable until the MetaMetrics manual is extracted.

## 3. Labeled datasets (texts with Lexile measures)

- **Nelson, Perfetti, Liben & Liben (2012), "Measures of Text Difficulty"**, PDF: https://achievethecore.org/content/upload/nelson_perfetti_liben_measures_of_text_difficulty_research_ela.pdf [seen via page fetch]
  - The page lists only this PDF (about 2 MB). The page does not say whether it includes passages or Lexile values. The PDF was not opened, so it is unknown whether it contains data.
  - Usefulness: good for validation context; probably not a usable labeled corpus. Check the PDF for appendices.
- **CommonLit CLEAR corpus**, https://blog.commonlit.org/introducing-the-clear-corpus-an-open-dataset-to-advance-research-28ff8cfea84a [search]; GitHub repo URL https://github.com/commonlit/clear-corpus returned 404 when fetched (URL unverified).
  - About 5,000 excerpts. Flesch-Kincaid and CommonLit's own readability fields. MIT license for the dataset and metadata; per-passage licenses vary (some SA).
  - **Lexile column: not verified.** Not seen in the CLEAR description. Do not assume one exists.
  - Usefulness: a large readability corpus with ground-truth labels of a different scale. Not a Lexile source as far as seen.
- **"CommonLit Ease of Readability" on Hugging Face**, https://huggingface.co/datasets/casey-martin/CommonLit-Ease-of-Readability [search]
  - Snippet shows a "Lexile Band" column. This is the only lead for a Lexile column. Not opened; check the dataset card and license before relying on it.
- **Common Core Appendix B exemplars**, https://achievethecore.org/page/1840/ccss-ela-literacy-appendix-b-text-exemplars-and-sample-performance-tasks [search]; Oregon copy https://www.ode.state.or.us/wma/teachlearn/commoncore/ela-appendix-b.pdf [search]
  - Appendix B itself does not give Lexile values per title (per snippet).
  - State and district Lexile maps list exemplar titles on the Lexile scale, marked with double asterisks: Georgia https://www.atlantapublicschools.us/cms/lib/GA01000924/Centricity/Domain/319/Georgia%20Lexile%20Map_8.5x11.pdf ; Wyoming https://edu.wyoming.gov/downloads/assessments/2014/lexile-map.pdf ; Rockdale 2015 https://www.rcboe.org//cms/lib/GA01903614/Centricity/Domain/2186/Lexile%20Map%202015.pdf [search]. These give titles and Lexiles, not texts. Reuse terms: the Oregon PDF limits copying texts.
- **MetaMetrics Lexile Titles Database**, e.g. https://www2.metametricsinc.com/hubfs/Lexile-Titles-Database_KA.pdf [search]
  - Offered as CSV or API for ISBN-level Lexile values (per snippet). Titles only, no text. Lexile's terms restrict database redistribution (snippet quote: "You may not enter the Lexile into a library or media center database or catalog").
- **Newsela Article Corpus**, https://newsela.com/legal/data [search]
  - Articles leveled to multiple grades, with grade and Lexile estimates per Newsela. Access requires an academic application and an NDA. Not freely downloadable.
- **Hugging Face "readability" collections**, e.g. https://huggingface.co/datasets/agentlans/readability/tree/main [search] - reading-level CSVs, not explicitly Lexile. Not checked.
- **Kaggle**: no Kaggle dataset with Lexile columns was found by search.

## 4. Comparable readability formulas validated against Lexile

- **Achieve the Core text complexity bands**, document "Updated Text Complexity Grade Bands and Associated Ranges from Multiple Measures" (ATOS, DRP, Flesch-Kincaid, Lexile, Reading Maturity, TextEvaluator) [search]; Achieve the Core file pages https://achievethecore.org/file/203, https://achievethecore.org/file/204, https://achievethecore.org/file/232, https://achievethecore.org/file/5 [search]. Lists aligned grade ranges per measure. Usefulness: a cross-measure band table, not a direct conversion.
- **Overview of formula generations** (Texas STAAR readability protocol) https://tea.texas.gov/sites/default/files/STAARStudyProtocolFINAL.pdf [search]: Flesch-Kincaid first generation; ATOS and Lexile second; TextEvaluator third.
- **Readability measures and text simplification** https://arxiv.org/html/2511.09536v1 [search] - a recent survey; not opened.
- **Pre-Common Core comparison of Reading Maturity and TextEvaluator** (Nelson et al. line of work) - snippet says these had the highest correlations with student performance and human ratings, with overlapping CIs.
- **Vendor correspondence charts**: OverDrive help https://help.overdrive.com/en-us/0259.html [search] points to Lexile and ATOS grade charts. No direct ATOS-to-Lexile formula found.
- **No published, validated ATOS/FK/TextEvaluator-to-Lexile conversion equation was found.**

## Recommended next steps for us

1. Extract text from the MetaMetrics 2022 validity manual (pdftotext) and check for equations, the 125-word rule, and BR/K-2 variables. Do not trust the Lexiler constants.
2. Check the Hugging Face "CommonLit Ease of Readability" card for a Lexile Band column and its license.
3. Open the Nelson et al. (2012) PDF appendices for any text sample with Lexile values.
4. Check the license of aztack/Lexiler before reusing any code.
5. Treat all Lexile-derived labels as MetaMetrics-owned: confirm redistribution terms before publishing any dataset that includes them.

## Follow-up (verified 2026-12-03)

- **MetaMetrics 2022 validity manual**: extracted with pdftotext. Confirms semantic (log mean word frequency, from a corpus
  assembled from 90,000+ texts) and syntactic (log mean sentence length) components; logits are converted by
  `[(Logit + constant) × CF] + 200 = Lexile`. Constants are *not* published there. For early-reader text (≈650L and below)
  it lists Decoding Demand (syllable count, monosyllable decoding), Semantic Demand (abstractness, rareness, age of
  acquisition), Syntactic Demand (intersentential complexity) and Structure (patterning/repetition).
  → We added `syllablesPerWord`, `polysyllableShare`, `lettersPerSyllable`, `typeTokenRatio`, `repeatedBigramShare`.
  Greedy selection picked log sentence length + type-token ratio + syllables/word: verified LOO error 90L → 73L.
- **CommonLit Ease of Readability (CLEAR mirror)** has a `Lexile Band` column: 3,543 excerpts, 200L-wide bands
  (100–1900). `npm run fetch-clear` + `CLEAR_WEIGHT=0.05 npm run train` uses it as auxiliary data with a learned band
  offset. It made verified error *worse* (≈86L at weights 0.05 and 0.25), likely because its bands come from a different
  analyzer version / very short excerpts. Off by default.

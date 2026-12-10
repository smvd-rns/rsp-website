const STOP_WORDS = new Set([
  "how",
  "what",
  "why",
  "when",
  "where",
  "who",
  "which",
  "whom",
  "to",
  "is",
  "are",
  "am",
  "was",
  "were",
  "be",
  "been",
  "being",
  "the",
  "a",
  "an",
  "in",
  "on",
  "at",
  "for",
  "of",
  "with",
  "by",
  "from",
  "about",
  "into",
  "and",
  "or",
  "but",
  "not",
  "if",
  "so",
  "can",
  "could",
  "should",
  "would",
  "will",
  "shall",
  "may",
  "might",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "we",
  "i",
  "me",
  "my",
  "our",
  "us",
  "you",
  "your",
  "he",
  "she",
  "it",
  "its",
  "they",
  "them",
  "their",
  "this",
  "that",
  "these",
  "those",
  "one",
  "ones",
  "tell",
  "explain",
  "please",
  "continue",
  "continuously",
  "constantly",
]);

const SYNONYM_GROUPS: string[][] = [
  ["chaitanya", "caitanya", "gauranga", "mahaprabhu"],
  ["krishna", "krsna", "govinda", "madhava", "keshava"],
  ["ekadashi", "ekadasi"],
  ["tulsi", "tulasi"],
  ["prasadam", "prasad", "mahaprasad", "mahaprasadam"],
  ["bhagavad", "gita", "bg"],
  ["bhagavatam", "sb", "srimad"],
  ["japa", "chant", "chanting", "rounds", "harinama", "mantra"],
  ["guru", "acharya", "acarya", "master"],
  ["prabhupada", "prabhupad", "srila"],
  ["sadhana", "practice", "regulative", "regulation"],
  ["kirtan", "kirtana", "bhajan"],
  ["arati", "aarti", "arti"],
  ["tilak", "tilaka"],
  ["brahmachari", "brahmacari"],
  ["grihastha", "grhastha", "householder", "marriage", "married"],
  ["diksha", "diksa", "initiation", "harinam"],
  ["temple", "mandir", "deity", "deities", "vigraha"],
  ["anger", "krodha"],
  ["lust", "kama"],
  ["greed", "lobha"],
  ["maya", "illusion"],
  ["fasting", "fast", "upavasa"],
  ["meditation", "meditate", "dhyana"],
  ["prayer", "prayers", "pray"],
  ["service", "seva"],
  ["devotee", "devotees", "vaishnava", "vaisnava"],
  ["ambition", "ambitions", "ambitious", "aspiration", "aspirations"],
  ["change", "transform", "overcome", "redirect", "purify"],
  [
    "fight",
    "fighting",
    "conflict",
    "conflicts",
    "quarrel",
    "quarrels",
    "argument",
    "arguments",
    "argumentative",
    "dispute",
    "disagreement",
    "misunderstanding",
    "clash",
  ],
  ["parents", "parent", "family", "mother", "father"],
];

const SYNONYM_MAP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const word of group) {
    SYNONYM_MAP.set(
      word,
      group.filter((w) => w !== word),
    );
  }
}

export const stemWord = (word: string): string => {
  if (word.length <= 3) return word;
  if (word.endsWith("ies") && word.length > 4) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.endsWith("ing") && word.length > 5) {
    return word.slice(0, -3);
  }
  if (word.endsWith("ed") && word.length > 4) {
    return word.slice(0, -2);
  }
  if (word.endsWith("es") && word.length > 4) {
    return word.slice(0, -2);
  }
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 4) {
    return word.slice(0, -1);
  }
  return word;
};

const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

export const extractSearchTerms = (raw: string): string[] => {
  const tokens = tokenize(raw);
  const meaningful = tokens.filter((t) => !STOP_WORDS.has(t));
  return meaningful.length > 0 ? meaningful : tokens;
};

/**
 * Fast bounded Levenshtein distance with early exit.
 * Returns maxDist + 1 if distance exceeds maxDist.
 */
const boundedEditDistance = (a: string, b: string, maxDist: number): number => {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = curr;
  }
  return prev[b.length];
};

const countOccurrences = (haystackTokens: string[], needle: string): number => {
  let count = 0;
  for (const tok of haystackTokens) {
    if (tok === needle) {
      count += 1;
    } else if (needle.length >= 4 && tok.startsWith(needle)) {
      count += 0.75;
    }
  }
  return count;
};

export interface LocalSearchableFaq {
  id: number;
  category_id: number;
  category_ids?: number[] | null;
  question: string;
  answer: string;
  tags?: string[] | null;
}

/**
 * Computes normalized [0..1] lexical relevance scores using BM25-like term
 * saturation, field weighting (question > tags > answer), stemming,
 * spiritual/transliteration synonyms, and bounded typo tolerance on
 * questions/tags.
 */
export const scoreFaqsLexically = <T extends LocalSearchableFaq>(
  items: T[],
  rawQuery: string,
): Map<number, number> => {
  const scores = new Map<number, number>();
  const terms = extractSearchTerms(rawQuery);
  if (terms.length === 0 || items.length === 0) return scores;

  const qPhrase = rawQuery.trim().toLowerCase();
  const meaningfulPhrase = terms.join(" ");

  const termVariants = terms.map((term) => {
    const stemmed = stemWord(term);
    const syns = SYNONYM_MAP.get(term) ?? SYNONYM_MAP.get(stemmed) ?? [];
    return {
      term,
      stemmed,
      syns,
      maxFuzzy: term.length >= 7 ? 2 : term.length >= 4 ? 1 : 0,
    };
  });

  // Compute document frequency per term for IDF weighting
  const docFreqs = new Array<number>(termVariants.length).fill(0);
  const tokenizedDocs = items.map((item) => {
    const qTokens = tokenize(item.question);
    const tTokens = tokenize((item.tags ?? []).join(" "));
    const aTokens = tokenize(item.answer);
    const qStems = qTokens.map(stemWord);
    const tStems = tTokens.map(stemWord);
    const aStems = aTokens.map(stemWord);

    for (let i = 0; i < termVariants.length; i++) {
      const { term, stemmed, syns } = termVariants[i];
      const hasTerm =
        qStems.includes(stemmed) ||
        tStems.includes(stemmed) ||
        aStems.includes(stemmed) ||
        qTokens.includes(term) ||
        tTokens.includes(term) ||
        aTokens.includes(term) ||
        syns.some(
          (s) =>
            qTokens.includes(s) || tTokens.includes(s) || aTokens.includes(s),
        );
      if (hasTerm) docFreqs[i]++;
    }

    return { item, qTokens, tTokens, aTokens, qStems, tStems, aStems };
  });

  const nDocs = items.length;
  const avgAnswerLen =
    tokenizedDocs.reduce((sum, d) => sum + d.aTokens.length, 0) /
    Math.max(1, nDocs);

  for (const doc of tokenizedDocs) {
    const qLower = doc.item.question.toLowerCase();
    const aLower = doc.item.answer.toLowerCase();
    let rawScore = 0;

    if (qPhrase.length >= 3 && qLower.includes(qPhrase)) {
      rawScore += 6.0;
    } else if (
      meaningfulPhrase.length >= 4 &&
      qLower.includes(meaningfulPhrase)
    ) {
      rawScore += 4.0;
    } else if (
      meaningfulPhrase.length >= 4 &&
      aLower.includes(meaningfulPhrase)
    ) {
      rawScore += 1.5;
    }

    let matchedTerms = 0;
    const answerLenNorm =
      0.75 + 0.25 * (doc.aTokens.length / Math.max(1, avgAnswerLen));

    for (let i = 0; i < termVariants.length; i++) {
      const { term, stemmed, syns, maxFuzzy } = termVariants[i];
      const idf = Math.log(
        1 + (nDocs - docFreqs[i] + 0.5) / (docFreqs[i] + 0.5),
      );

      const qHits =
        countOccurrences(doc.qTokens, term) +
        (stemmed !== term ? countOccurrences(doc.qStems, stemmed) * 0.85 : 0);
      const tHits =
        countOccurrences(doc.tTokens, term) +
        (stemmed !== term ? countOccurrences(doc.tStems, stemmed) * 0.85 : 0);
      const aHits =
        countOccurrences(doc.aTokens, term) +
        (stemmed !== term ? countOccurrences(doc.aStems, stemmed) * 0.85 : 0);

      let synHits = 0;
      if (qHits === 0 && tHits === 0 && aHits === 0 && syns.length > 0) {
        for (const syn of syns) {
          synHits +=
            countOccurrences(doc.qTokens, syn) * 2.6 +
            countOccurrences(doc.tTokens, syn) * 2.0 +
            countOccurrences(doc.aTokens, syn) * 0.7;
        }
      }

      let fuzzyHit = 0;
      if (
        qHits === 0 &&
        tHits === 0 &&
        aHits === 0 &&
        synHits === 0 &&
        maxFuzzy > 0
      ) {
        for (const qt of doc.qTokens) {
          if (boundedEditDistance(term, qt, maxFuzzy) <= maxFuzzy) {
            fuzzyHit = 1.6;
            break;
          }
        }
        if (fuzzyHit === 0) {
          for (const tt of doc.tTokens) {
            if (boundedEditDistance(term, tt, maxFuzzy) <= maxFuzzy) {
              fuzzyHit = 1.3;
              break;
            }
          }
        }
      }

      // BM25-style term frequency saturation
      const tfQ = ((qHits * 2.2) / (qHits + 1.2)) * 3.0;
      const tfT = ((tHits * 2.2) / (tHits + 1.2)) * 2.4;
      const tfA = ((aHits * 2.2) / (aHits + 1.2 * answerLenNorm)) * 1.0;
      const termScore =
        (tfQ + tfT + tfA + synHits + fuzzyHit) * Math.max(0.5, idf);

      if (termScore > 0) {
        matchedTerms++;
        rawScore += termScore;
      }
    }

    if (termVariants.length > 1 && matchedTerms === termVariants.length) {
      rawScore += 3.5;
    }

    if (rawScore > 0) {
      // Smooth saturation in [0..1] so weak matches stay low and strong matches approach 1
      const normalized = 1 - Math.exp(-rawScore / 8);
      scores.set(doc.item.id, Number(normalized.toFixed(4)));
    }
  }

  return scores;
};

export const searchFaqsLocally = <T extends LocalSearchableFaq>(
  items: T[],
  rawQuery: string,
  options?: { categoryId?: number | null; tag?: string | null; limit?: number },
): Array<T & { score: number }> => {
  let filtered = items;
  if (options?.categoryId) {
    const targetCatId = options.categoryId;
    filtered = filtered.filter(
      (item) =>
        item.category_id === targetCatId ||
        Boolean(item.category_ids?.includes(targetCatId)),
    );
  }
  if (options?.tag) {
    const cleanTag = options.tag.toLowerCase();
    filtered = filtered.filter((item) =>
      (item.tags ?? []).some((t) => t.toLowerCase() === cleanTag),
    );
  }

  const trimmed = rawQuery.trim();
  const limit = options?.limit ?? 50;
  if (!trimmed) {
    return filtered.slice(0, limit).map((item) => ({ ...item, score: 1 }));
  }

  const scores = scoreFaqsLexically(filtered, trimmed);
  const scored = filtered
    .map((item) => ({ ...item, score: scores.get(item.id) ?? 0 }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const topScore = scored[0]?.score ?? 0;
  const minScore = Math.max(0.15, topScore * 0.45);
  return scored.filter((item) => item.score >= minScore).slice(0, limit);
};

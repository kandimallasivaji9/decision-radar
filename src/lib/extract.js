// Decision extraction: find sentences in comments/pages that record a decision,
// and pull out what was chosen and which alternatives were explicitly rejected.
import { splitSentences, tokenize, truncate } from './text.js';

// [pattern, weight]. Weights add up; >= 0.6 counts as a decision.
const SIGNALS = [
  [/^\s*(?:\*\*)?(?:decision|decided|resolution|outcome|verdict|ruling)(?:\*\*)?\s*[:\-–]/i, 0.9],
  [/\b(?:we|team|everyone|leadership|architecture review|arb|cab)\s+(?:has |have |had )?(?:decided|agreed|chose|chosen|settled on|signed off|committed to|approved)\b/i, 0.8],
  [/\b(?:we(?:'ve| have)?|i've|i have)\s+(?:decided|agreed|chosen|settled)\b/i, 0.8],
  [/\b(?:final (?:call|decision|answer)|decision (?:is|was) made|it's decided|is decided)\b/i, 0.8],
  [/\b(?:let's|we will|we'll|we are going to|we're going to)\s+(?:go with|use|stick with|standardi[sz]e on|adopt|move to|switch to)\b/i, 0.7],
  [/\b(?:going|go) with\b/i, 0.4],
  [/\b(?:we|the team)\s+(?:will not|won't|are not going to|aren't going to|will no longer|do not|don't)\s+(?:support|build|implement|do|use|ship|add|allow|offer)\b/i, 0.75],
  [/\b(?:agreed|consensus)\s+(?:to|that|on)\b/i, 0.6],
  [/\b(?:approved|rejected|declined|vetoed|deprecated|sunset)\b/i, 0.3],
  [/\b(?:instead of|rather than|over)\s+\w+/i, 0.15],
  [/\bout of scope\b|\bwon't fix\b|\bwontfix\b/i, 0.6],
];

const NEGATIVE = /\b(?:not|no longer|won't|will not|don't|do not|never|drop(?:ped)?|remov(?:e|ed|ing)|deprecat(?:e|ed|ing)|reject(?:ed)?|declin(?:e|ed)|against|out of scope|sunset|stop(?:ped)? (?:using|supporting)|wontfix|won't fix|veto(?:ed)?)\b/i;

// Phrases that mark a sentence as a question / proposal, not a decision.
const HEDGES = /\?\s*$|\b(?:should we|shall we|can we|could we|maybe|perhaps|proposal|propose|suggest|wondering|what if|thoughts\??|tbd|to be decided|undecided|open question)\b/i;

/** Score one sentence. Returns 0..1 confidence that it states a decision. */
export function decisionScore(sentence) {
  let score = 0;
  for (const [re, w] of SIGNALS) if (re.test(sentence)) score += w;
  if (HEDGES.test(sentence)) score -= 0.6;
  return Math.max(0, Math.min(1, score));
}

/** Alternatives explicitly rejected: "Postgres over Mongo", "instead of Redux", "rather than polling", "not Kafka". */
export function rejectedAlternatives(sentence, { raw = false } = {}) {
  const out = new Map();
  // "not X" only counts after a comma/semicolon ("Postgres, not Mongo"); "will not offer" is polarity, not an alternative.
  const re = /(?:\b(?:instead of|rather than|over|no more|drop(?:ping)?|replac(?:e|ing))|[,;]\s*not)\s+(?:the |a |an |our |using |use of )?([A-Za-z0-9][\w.+#-]*(?:\s+[A-Z0-9][\w.+#-]*)?)/g;
  let m;
  while ((m = re.exec(sentence))) {
    const phrase = m[1].trim().replace(/[.,;:]+$/, '');
    const toks = tokenize(phrase);
    if (toks.length && !/^(?:sure|yet|just|really|only|now|ready|needed|time)$/i.test(phrase) && !out.has(toks[0])) {
      out.set(toks[0], phrase.split(/\s+/)[0]);
    }
  }
  return raw ? [...out.values()] : [...out.keys()];
}

export function polarity(sentence) {
  return NEGATIVE.test(sentence) ? 'negative' : 'positive';
}

/** Turn a decision sentence into a short title. */
export function titleFor(sentence) {
  const s = sentence
    .replace(/^\s*(?:\*\*)?(?:decision|decided|resolution|outcome|verdict|ruling)(?:\*\*)?\s*[:\-–]\s*/i, '')
    .replace(/^(?:ok(?:ay)?|so|alright|update)[,:]?\s+/i, '');
  return truncate(s.charAt(0).toUpperCase() + s.slice(1), 90);
}

/**
 * Extract candidate decisions from free text.
 * @param {string} text
 * @param {{minScore?: number}} opts
 * @returns {{statement, title, confidence, polarity, rejected: string[], terms: string[]}[]}
 */
export function extractDecisions(text, { minScore = 0.6 } = {}) {
  const found = [];
  const seen = new Set();
  for (const sentence of splitSentences(text)) {
    const confidence = decisionScore(sentence);
    if (confidence < minScore) continue;
    const key = tokenize(sentence).join(' ');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    found.push({
      statement: truncate(sentence, 400),
      title: titleFor(sentence),
      confidence: Math.round(confidence * 100) / 100,
      polarity: polarity(sentence),
      rejected: rejectedAlternatives(sentence),
      terms: [...new Set(tokenize(sentence))],
    });
  }
  return found;
}

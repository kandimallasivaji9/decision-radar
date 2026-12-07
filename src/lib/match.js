// Matching work against the decision ledger: relevance, "already decided", contradictions.
import { tokenize } from './text.js';
import { polarity } from './extract.js';

/** IDF weights over the ledger, so common words ("api", "service") count less than rare ones ("graphql"). */
export function buildIdf(decisions) {
  const df = new Map();
  for (const d of decisions) {
    for (const t of new Set(d.terms || tokenize(`${d.title} ${d.statement}`))) df.set(t, (df.get(t) || 0) + 1);
  }
  const n = decisions.length || 1;
  return (t) => Math.log(1 + n / (1 + (df.get(t) || 0))) + 0.25;
}

/** IDF-weighted cosine similarity between two term sets. */
export function similarity(aTerms, bTerms, idf) {
  const a = new Set(aTerms);
  const b = new Set(bTerms);
  if (!a.size || !b.size) return { score: 0, shared: [] };
  let dot = 0;
  let na = 0;
  let nb = 0;
  const shared = [];
  for (const t of a) {
    const w = idf(t) ** 2;
    na += w;
    if (b.has(t)) {
      dot += w;
      shared.push(t);
    }
  }
  for (const t of b) nb += idf(t) ** 2;
  return { score: dot / Math.sqrt(na * nb), shared };
}

const PROPOSAL = /\?|\b(?:should we|can we|could we|what if|propose|proposal|suggest|consider|evaluate|spike|investigate|explore|revisit|reconsider|re-?open|migrate to|switch to|move to|replace|introduce|adopt|add support)\b/i;

/**
 * Compare a piece of work (issue/page text) with every active decision.
 * @param {{text: string, issueKey?: string}} work
 * @param {object[]} decisions ledger entries
 * @param {{relatedThreshold?: number, limit?: number}} opts
 */
export function assess(work, decisions, { relatedThreshold = 0.18, limit = 8 } = {}) {
  const active = decisions.filter((d) => d.status !== 'superseded');
  const idf = buildIdf(active);
  const workTerms = tokenize(work.text);
  const workSet = new Set(workTerms);
  const workPolarity = polarity(work.text);
  const isProposal = PROPOSAL.test(work.text);
  const findings = [];

  for (const d of active) {
    if (work.issueKey && d.issueKey === work.issueKey) continue; // decided on this very issue
    const dTerms = d.terms?.length ? d.terms : tokenize(`${d.title} ${d.statement}`);
    const { score, shared } = similarity(workTerms, dTerms, idf);
    const rejectedHit = (d.rejected || []).filter((r) => workSet.has(r));

    let kind = null;
    let reason = '';
    if (rejectedHit.length && (shared.length - rejectedHit.length >= 1 || score >= 0.12)) {
      kind = 'contradicts';
      const label = (stem) => (d.ruledOut || []).find((w) => tokenize(w)[0] === stem) || stem;
      reason = `Mentions ${rejectedHit.map((r) => `"${label(r)}"`).join(', ')}, which this decision explicitly ruled out.`;
    } else if (d.polarity === 'negative' && workPolarity === 'positive' && score >= 0.3) {
      kind = 'contradicts';
      reason = 'Proposes work this decision said the team would not do.';
    } else if (score >= 0.32 && isProposal) {
      kind = 'already-decided';
      reason = 'Reopens a question this decision already settled.';
    } else if (score >= relatedThreshold) {
      kind = 'related';
      reason = 'Covers the same topic as this decision.';
    }
    if (!kind) continue;
    const boost = kind === 'contradicts' ? 1 : kind === 'already-decided' ? 0.5 : 0;
    findings.push({
      decisionId: d.id,
      kind,
      reason,
      score: Math.round(score * 100) / 100,
      rank: score + boost,
      sharedTerms: shared.slice(0, 8),
      decision: d,
    });
  }
  findings.sort((x, y) => y.rank - x.rank);
  const top = findings.slice(0, limit);
  return {
    findings: top,
    summary: {
      contradicts: top.filter((f) => f.kind === 'contradicts').length,
      alreadyDecided: top.filter((f) => f.kind === 'already-decided').length,
      related: top.filter((f) => f.kind === 'related').length,
    },
  };
}

/** Rank decisions by free-text query (used by the "find decisions" action and the ledger search). */
export function search(query, decisions, { limit = 10, includeSuperseded = false } = {}) {
  const pool = includeSuperseded ? decisions : decisions.filter((d) => d.status !== 'superseded');
  const q = tokenize(query);
  if (!q.length) return pool.slice(0, limit).map((d) => ({ score: 0, decision: d }));
  const idf = buildIdf(pool);
  return pool
    .map((d) => {
      const terms = d.terms?.length ? d.terms : tokenize(`${d.title} ${d.statement}`);
      const tagTerms = (d.tags || []).flatMap((t) => tokenize(t));
      const { score } = similarity(q, [...terms, ...tagTerms], idf);
      return { score: Math.round(score * 100) / 100, decision: d };
    })
    .filter((r) => r.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

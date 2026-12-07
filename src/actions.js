// Rovo actions. The same functions back the rovo:agent and the rovo:mcp tools.
// Inputs arrive at the top level of the payload; page context (if any) under payload.context.
import * as svc from './lib/service.js';
import * as ledger from './lib/ledger.js';

const issueKeyOf = (p) => (p.issueKey || p.context?.jira?.issueKey || '').trim().toUpperCase() || null;
const out = (obj) => JSON.stringify(obj, null, 1);

function wrap(fn) {
  return async (payload = {}) => {
    try {
      return await fn(payload);
    } catch (e) {
      console.error(e);
      return out({ error: e.message });
    }
  };
}

export const checkWork = wrap(async (p) => {
  const key = issueKeyOf(p);
  if (!key && !p.text) return out({ error: 'Give an issueKey, or text describing the planned work.' });
  const res = key ? await svc.checkIssue(key) : await svc.checkText(p.text);
  const { decisions } = await svc.withTeams(res.findings.map((f) => f.decision));
  return out({
    checked: key || 'text',
    summary: res.summary,
    findings: res.findings.map((f, i) => ({
      verdict: f.kind,
      reason: f.reason,
      score: f.score,
      decision: svc.brief(decisions[i]),
    })),
    guidance: res.findings.length
      ? 'Report contradictions first. Quote the decision, who made it and when, and link the source. Suggest either aligning the work or superseding the decision explicitly.'
      : 'No recorded decision conflicts with this work.',
  });
});

export const findDecisions = wrap(async (p) => {
  const results = await svc.findDecisions(p.query || '', {
    projectKey: p.projectKey?.toUpperCase(),
    includeSuperseded: !!p.includeSuperseded,
  });
  const { decisions } = await svc.withTeams(results.map((r) => r.decision));
  return out({ count: results.length, decisions: decisions.map((d, i) => ({ relevance: results[i].score, ...svc.brief(d) })) });
});

export const getDecision = wrap(async (p) => {
  const d = await ledger.getDecision(p.decisionId);
  if (!d) return out({ error: `No decision ${p.decisionId}` });
  const [visible] = await svc.visibleTo([d]);
  if (!visible) return out({ error: `No decision ${p.decisionId}` });
  const { decisions } = await svc.withTeams([d]);
  return out({ ...svc.brief(decisions[0]), history: d.history, supersedes: d.supersedes });
});

export const recordDecision = wrap(async (p) => {
  const key = issueKeyOf(p);
  if (!p.statement) return out({ error: 'statement is required' });
  const accountId = p.context?.accountId;
  const { decision, created } = await ledger.recordDecision({
    title: p.title,
    statement: p.statement,
    rationale: p.rationale,
    rejectedAlternatives: p.rejectedAlternatives,
    tags: p.tags,
    issueKey: key,
    source: p.sourceUrl ? { type: 'rovo', url: p.sourceUrl, title: p.sourceTitle || 'Recorded by Rovo' } : { type: 'rovo', title: 'Recorded by Rovo' },
    decidedBy: p.decidedBy ? { displayName: p.decidedBy } : accountId ? { accountId } : null,
    decidedAt: p.decidedOn ? new Date(p.decidedOn).toISOString() : undefined,
  });
  return out({ created, note: created ? 'Recorded.' : 'A matching decision already exists; nothing new was recorded.', decision: svc.brief(decision) });
});

export const supersedeDecision = wrap(async (p) => {
  const d = await svc.visibleTo([await ledger.getDecision(p.decisionId)].filter(Boolean));
  if (!d.length) return out({ error: `No decision ${p.decisionId}` });
  const updated = await ledger.supersede(p.decisionId, { supersededBy: p.supersededBy?.toUpperCase(), reason: p.reason });
  return out({ superseded: svc.brief(updated) });
});

export const getIssueDiscussion = wrap(async (p) => {
  const key = issueKeyOf(p);
  if (!key) return out({ error: 'issueKey is required outside an issue view.' });
  return out(await svc.getDiscussion(key));
});

export const scanForDecisions = wrap(async (p) => {
  const key = issueKeyOf(p);
  const res = p.confluenceSpaceKey || !key ? await svc.scanConfluence({ spaceKey: p.confluenceSpaceKey }) : await svc.scanIssue(key);
  return out({
    scanned: key && !p.confluenceSpaceKey ? key : `Confluence${p.confluenceSpaceKey ? ` space ${p.confluenceSpaceKey}` : ''}`,
    pagesScanned: res.pagesScanned,
    newDecisions: res.created.map(svc.brief),
    alreadyKnown: res.existing.map((d) => d.id),
  });
});

// Use cases shared by the issue panel, ledger page, Rovo actions, MCP tools and triggers.
import * as jira from './atlassian.js';
import * as ledger from './ledger.js';
import { extractDecisions } from './extract.js';
import { assess, search } from './match.js';
import { truncate } from './text.js';

const commentUrl = (site, issueKey, commentId) =>
  `${site}/browse/${issueKey}?focusedCommentId=${commentId}`;

/** Keep only decisions whose source the current user can see (decisions from restricted issues/pages don't leak). */
export async function visibleTo(decisions) {
  const checks = await Promise.all(
    decisions.map(async (d) => {
      try {
        if (d.source?.type === 'confluence-page' && d.source.pageId) return jira.canSeePage(d.source.pageId);
        if (d.issueKey) return jira.canSeeIssue(d.issueKey);
        return true;
      } catch {
        return false;
      }
    }),
  );
  return decisions.filter((_, i) => checks[i]);
}

/** Issue text used for matching: summary weighs double. */
const workText = (issue) => `${issue.summary}\n${issue.summary}\n${issue.description}`;

/** Check one issue against the ledger. */
export async function checkIssue(issueKey, { who = 'user', includeDismissed = false } = {}) {
  const [issue, all, dismissed] = await Promise.all([
    jira.getIssue(issueKey, who),
    ledger.listDecisions(),
    ledger.getDismissed(issueKey),
  ]);
  const result = assess({ text: workText(issue), issueKey }, all);
  let findings = includeDismissed ? result.findings : result.findings.filter((f) => !dismissed.includes(f.decisionId));
  if (who === 'user') {
    const ok = new Set((await visibleTo(findings.map((f) => f.decision))).map((d) => d.id));
    findings = findings.filter((f) => ok.has(f.decisionId));
  }
  return {
    issue: { key: issue.key, summary: issue.summary, projectKey: issue.projectKey, site: issue.site },
    findings,
    summary: countKinds(findings),
    decidedHere: all.filter((d) => d.issueKey === issueKey),
    ledgerSize: all.length,
  };
}

/** Check arbitrary text (a draft issue, a PR description, an MCP client's plan). */
export async function checkText(text) {
  const all = await ledger.listDecisions();
  const result = assess({ text }, all);
  const ok = new Set((await visibleTo(result.findings.map((f) => f.decision))).map((d) => d.id));
  const findings = result.findings.filter((f) => ok.has(f.decisionId));
  return { findings, summary: countKinds(findings) };
}

function countKinds(findings) {
  return {
    contradicts: findings.filter((f) => f.kind === 'contradicts').length,
    alreadyDecided: findings.filter((f) => f.kind === 'already-decided').length,
    related: findings.filter((f) => f.kind === 'related').length,
  };
}

/** Description + comments, for Rovo to read and judge itself. */
export async function getDiscussion(issueKey) {
  const [issue, comments] = await Promise.all([jira.getIssue(issueKey), jira.getComments(issueKey)]);
  return {
    key: issue.key,
    summary: issue.summary,
    status: issue.status,
    description: truncate(issue.description, 4000),
    comments: comments.map((c) => ({
      id: c.id,
      author: c.author?.displayName,
      created: c.created,
      url: commentUrl(issue.site, issue.key, c.id),
      text: truncate(c.text, 1500),
    })),
  };
}

/** Heuristically extract and record decisions from an issue's description and comments. */
export async function scanIssue(issueKey, { who = 'user', minConfidence } = {}) {
  const settings = await ledger.getSettings();
  const min = minConfidence ?? settings.minConfidence;
  const [issue, comments] = await Promise.all([jira.getIssue(issueKey, who), jira.getComments(issueKey, who)]);
  const sources = [
    {
      text: issue.description,
      author: issue.reporter,
      created: null,
      source: { type: 'jira-issue', url: `${issue.site}/browse/${issue.key}`, title: `${issue.key} description` },
    },
    ...comments.map((c) => ({
      text: c.text,
      author: c.author,
      created: c.created,
      source: { type: 'jira-comment', url: commentUrl(issue.site, issue.key, c.id), title: `${issue.key} comment by ${c.author?.displayName || 'unknown'}`, commentId: c.id },
    })),
  ];
  return recordFrom(sources, { issueKey: issue.key, projectKey: issue.projectKey, min });
}

/** Record decisions from one new comment (used by the comment trigger). */
export async function captureComment(issueKey, commentId) {
  const settings = await ledger.getSettings();
  if (!settings.autoCapture) return { created: [], existing: [] };
  const [issue, c] = await Promise.all([jira.getIssue(issueKey, 'app'), jira.getComment(issueKey, commentId, 'app')]);
  return recordFrom(
    [{
      text: c.text,
      author: c.author,
      created: c.created,
      source: { type: 'jira-comment', url: commentUrl(issue.site, issue.key, c.id), title: `${issue.key} comment by ${c.author?.displayName || 'unknown'}`, commentId: c.id },
    }],
    { issueKey: issue.key, projectKey: issue.projectKey, min: settings.minConfidence },
  );
}

/** Scan Confluence decision logs / ADRs / meeting notes. */
export async function scanConfluence({ spaceKey, limit = 25 } = {}) {
  const settings = await ledger.getSettings();
  const pages = await jira.searchDecisionPages({ spaceKey, limit });
  const res = await recordFrom(
    pages.map((p) => ({
      text: p.text,
      author: p.author,
      created: p.created,
      source: { type: 'confluence-page', url: p.url, title: p.title, pageId: p.id, spaceKey: p.spaceKey },
    })),
    { min: settings.minConfidence },
  );
  return { ...res, pagesScanned: pages.length };
}

async function recordFrom(sources, { issueKey = null, projectKey = null, min = 0.6 }) {
  const existing = await ledger.listDecisions();
  const created = [];
  const found = [];
  for (const s of sources) {
    for (const cand of extractDecisions(s.text, { minScore: min })) {
      const { decision, created: isNew } = await ledger.recordDecision(
        {
          ...cand,
          source: s.source,
          issueKey,
          projectKey,
          decidedBy: s.author,
          decidedAt: s.created || undefined,
          tags: projectKey ? [projectKey.toLowerCase()] : [],
        },
        existing,
      );
      if (isNew) {
        created.push(decision);
        existing.push(decision);
      } else found.push(decision);
    }
  }
  return { created, existing: found };
}

/** On a newly created issue: comment once if it contradicts or re-opens a decision. */
export async function warnOnNewIssue(issueKey) {
  const settings = await ledger.getSettings();
  if (!settings.autoComment) return null;
  const { findings } = await checkIssue(issueKey, { who: 'app' });
  const serious = findings.filter((f) => f.kind !== 'related').slice(0, 3);
  if (!serious.length) return null;
  const already = await ledger.markWarned(issueKey, serious.map((f) => f.decisionId));
  const fresh = serious.filter((f) => !already.includes(f.decisionId));
  if (!fresh.length) return null;
  await jira.addComment(issueKey, warningAdf(fresh));
  return fresh.map((f) => f.decisionId);
}

function warningAdf(findings) {
  const para = (...content) => ({ type: 'paragraph', content });
  const t = (text, marks) => (marks ? { type: 'text', text, marks } : { type: 'text', text });
  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'panel',
        attrs: { panelType: findings.some((f) => f.kind === 'contradicts') ? 'warning' : 'info' },
        content: [
          para(t('Decision Radar: ', [{ type: 'strong' }]), t('this issue touches decisions the team has already made.')),
          {
            type: 'bulletList',
            content: findings.map((f) => ({
              type: 'listItem',
              content: [
                para(
                  t(`${f.decision.id} `, [{ type: 'strong' }]),
                  f.decision.source?.url
                    ? t(f.decision.title, [{ type: 'link', attrs: { href: f.decision.source.url } }])
                    : t(f.decision.title),
                  t(` (${f.kind === 'contradicts' ? 'contradicts' : 'already decided'}). ${f.reason}`),
                ),
              ],
            })),
          },
          para(t('Open the Decision Radar panel on this issue to review, dismiss, or mark a decision as superseded.', [{ type: 'em' }])),
        ],
      },
    ],
  };
}

/** Annotate decisions with the decider's teams from Teamwork Graph (when a saved query is configured). */
export async function withTeams(decisions) {
  const { twgTeamsQueryKey } = await ledger.getSettings();
  if (!twgTeamsQueryKey) return { decisions, twg: 'not-configured' };
  const ids = [...new Set(decisions.map((d) => d.decidedBy?.accountId).filter(Boolean))];
  try {
    const entries = await Promise.all(ids.map(async (id) => [id, await jira.teamsForUser(twgTeamsQueryKey, id)]));
    const map = new Map(entries);
    return {
      decisions: decisions.map((d) => ({ ...d, teams: map.get(d.decidedBy?.accountId) || [] })),
      twg: 'ok',
    };
  } catch (e) {
    console.warn('Teamwork Graph lookup failed', e.message);
    return { decisions, twg: 'error', twgError: e.message };
  }
}

export async function findDecisions(query, { projectKey, includeSuperseded = false, limit = 10 } = {}) {
  let all = await ledger.listDecisions();
  if (projectKey) all = all.filter((d) => d.projectKey === projectKey || (d.tags || []).includes(projectKey.toLowerCase()));
  const ranked = search(query || '', all, { limit: limit * 2, includeSuperseded });
  const visible = new Set((await visibleTo(ranked.map((r) => r.decision))).map((d) => d.id));
  return ranked.filter((r) => visible.has(r.decision.id)).slice(0, limit);
}

/** Compact, LLM-friendly view of a decision. */
export function brief(d) {
  return {
    id: d.id,
    title: d.title,
    statement: d.statement,
    rationale: d.rationale || undefined,
    status: d.status,
    ruledOut: (d.ruledOut || d.rejected)?.length ? d.ruledOut || d.rejected : undefined,
    decidedBy: d.decidedBy?.displayName,
    teams: d.teams?.map((t) => t.displayName),
    decidedAt: d.decidedAt?.slice(0, 10),
    source: d.source?.url,
    issueKey: d.issueKey || undefined,
    supersededBy: d.supersededBy || undefined,
  };
}

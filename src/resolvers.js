// Resolver for the UI Kit issue panel and the ledger page.
import Resolver from '@forge/resolver';
import * as svc from './lib/service.js';
import * as ledger from './lib/ledger.js';
import { SAMPLE_DECISIONS } from './lib/samples.js';
import { isJiraAdmin } from './lib/atlassian.js';

const resolver = new Resolver();
const actor = (ctx) => ctx?.accountId || null;
const issueKeyFrom = (ctx, payload) => payload?.issueKey || ctx?.extension?.issue?.key;

resolver.define('panel:load', async ({ payload, context }) => {
  const key = issueKeyFrom(context, payload);
  const res = await svc.checkIssue(key);
  const all = [...res.findings.map((f) => f.decision), ...res.decidedHere];
  const { decisions, twg } = await svc.withTeams(all);
  const byId = new Map(decisions.map((d) => [d.id, d]));
  return {
    ...res,
    findings: res.findings.map((f) => ({ ...f, decision: byId.get(f.decisionId) })),
    decidedHere: res.decidedHere.map((d) => byId.get(d.id)),
    twg,
  };
});

resolver.define('panel:scan', async ({ payload, context }) => svc.scanIssue(issueKeyFrom(context, payload)));

resolver.define('panel:dismiss', async ({ payload, context }) =>
  ledger.dismiss(issueKeyFrom(context, payload), payload.decisionId),
);

resolver.define('decision:record', async ({ payload, context }) => {
  const key = issueKeyFrom(context, payload) || null;
  return ledger.recordDecision({
    ...payload.decision,
    issueKey: key,
    source: key ? { type: 'manual', title: `Recorded on ${key}`, url: payload.decision.sourceUrl } : { type: 'manual', title: 'Recorded in ledger' },
    decidedBy: context.accountId ? { accountId: context.accountId, displayName: payload.decision.decidedByName } : null,
  });
});

resolver.define('decision:supersede', async ({ payload, context }) =>
  ledger.supersede(payload.decisionId, { supersededBy: payload.supersededBy, reason: payload.reason }, actor(context)),
);

resolver.define('decision:reactivate', async ({ payload, context }) =>
  ledger.updateDecision(payload.decisionId, { status: 'active', supersededBy: null }, actor(context)),
);

resolver.define('ledger:list', async ({ payload }) => {
  const q = payload?.query?.trim();
  let list = q
    ? (await svc.findDecisions(q, { includeSuperseded: true, limit: 200 })).map((r) => r.decision)
    : await svc.visibleTo(await ledger.listDecisions());
  if (payload?.status && payload.status !== 'all') list = list.filter((d) => d.status === payload.status);
  const { decisions, twg, twgError } = await svc.withTeams(list.slice(0, 200));
  return { decisions, twg, twgError };
});

resolver.define('ledger:check-text', async ({ payload }) => svc.checkText(payload.text || ''));

resolver.define('ledger:scan-confluence', async ({ payload }) => svc.scanConfluence({ spaceKey: payload?.spaceKey || undefined }));

resolver.define('settings:get', async () => ({ ...(await ledger.getSettings()), canEdit: await isJiraAdmin() }));
resolver.define('settings:save', async ({ payload }) => {
  if (!(await isJiraAdmin())) throw new Error('Only Jira admins can change Decision Radar settings.');
  const { autoCapture, autoComment, twgTeamsQueryKey } = payload || {};
  const patch = Object.fromEntries(
    Object.entries({ autoCapture, autoComment, twgTeamsQueryKey }).filter(([, v]) => v !== undefined),
  );
  return { ...(await ledger.saveSettings(patch)), canEdit: true };
});

resolver.define('demo:seed', async ({ payload }) => {
  const existing = await ledger.listDecisions();
  const created = [];
  for (const s of SAMPLE_DECISIONS) {
    const { decision, created: isNew } = await ledger.recordDecision(
      { ...s, projectKey: payload?.projectKey || s.projectKey, source: { type: 'sample', title: 'Sample decision' } },
      existing,
    );
    if (isNew) {
      created.push(decision);
      existing.push(decision);
    } else if (decision.source?.type === 'sample') {
      await ledger.refreshDerived(decision);
    }
  }
  return { created: created.length };
});

export const handler = resolver.getDefinitions();

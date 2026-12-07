// Thin wrappers over Jira, Confluence and Teamwork Graph REST/GraphQL APIs.
// `who` is 'user' for user-initiated calls (respects the caller's permissions) or 'app' for triggers.
import api, { route } from '@forge/api';
import { adfToText, htmlToText } from './text.js';

const as = (who) => (who === 'app' ? api.asApp() : api.asUser());

async function json(res, what) {
  if (res.ok) return res.status === 204 ? null : res.json();
  const body = await res.text().catch(() => '');
  const err = new Error(`${what} failed: ${res.status} ${body.slice(0, 200)}`);
  err.status = res.status;
  throw err;
}

const siteFromSelf = (self = '') => {
  try {
    return new URL(self).origin;
  } catch {
    return '';
  }
};

/** Issue with summary/description as plain text plus the site URL. */
export async function getIssue(issueKey, who = 'user') {
  const res = await as(who).requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,project,assignee,reporter,labels,created`,
  );
  const issue = await json(res, `Reading ${issueKey}`);
  const f = issue.fields || {};
  return {
    id: issue.id,
    key: issue.key,
    site: siteFromSelf(issue.self),
    summary: f.summary || '',
    description: adfToText(f.description).trim(),
    status: f.status?.name,
    projectKey: f.project?.key,
    labels: f.labels || [],
    assignee: f.assignee ? { accountId: f.assignee.accountId, displayName: f.assignee.displayName } : null,
    reporter: f.reporter ? { accountId: f.reporter.accountId, displayName: f.reporter.displayName } : null,
  };
}

export async function getComments(issueKey, who = 'user', max = 100) {
  const res = await as(who).requestJira(
    route`/rest/api/3/issue/${issueKey}/comment?orderBy=created&maxResults=${max}`,
  );
  const data = await json(res, `Reading comments on ${issueKey}`);
  return (data.comments || []).map((c) => ({
    id: c.id,
    author: c.author ? { accountId: c.author.accountId, displayName: c.author.displayName } : null,
    created: c.created,
    text: adfToText(c.body).trim(),
  }));
}

export async function getComment(issueKey, commentId, who = 'app') {
  const res = await as(who).requestJira(route`/rest/api/3/issue/${issueKey}/comment/${commentId}`);
  const c = await json(res, `Reading comment ${commentId}`);
  return {
    id: c.id,
    author: c.author ? { accountId: c.author.accountId, displayName: c.author.displayName } : null,
    created: c.created,
    text: adfToText(c.body).trim(),
  };
}

/** Confluence pages linked from the issue (remote links). These are scanned for decisions too. */
export async function getRemoteLinks(issueKey, who = 'user') {
  const res = await as(who).requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
  const links = await json(res, `Reading links on ${issueKey}`);
  return (links || []).map((l) => ({ url: l.object?.url, title: l.object?.title, app: l.application?.type }));
}

export async function addComment(issueKey, adfBody, who = 'app') {
  const res = await as(who).requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    // In Jira Service Management, API comments are public (customer-visible) by default.
    // Decisions are internal context, so post as an internal note. Non-JSM projects ignore this property.
    body: JSON.stringify({ body: adfBody, properties: [{ key: 'sd.public.comment', value: { internal: true } }] }),
  });
  return json(res, `Commenting on ${issueKey}`);
}

/** Can the current user see this issue? Used to avoid leaking decisions from restricted issues. */
export async function canSeeIssue(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary`);
  return res.ok;
}

export async function isJiraAdmin() {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  const data = await json(res, 'Checking permissions');
  return !!data.permissions?.ADMINISTER?.havePermission;
}

export async function canSeePage(pageId) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}`);
  return res.ok;
}

/**
 * Confluence pages likely to contain decisions: decision logs, ADRs, meeting notes with decisions,
 * and pages using the native decision list.
 */
export async function searchDecisionPages({ spaceKey, limit = 25 } = {}, who = 'user') {
  const scope = spaceKey ? ` AND space = "${String(spaceKey).replace(/"/g, '')}"` : '';
  const cql = `type = page${scope} AND (title ~ "decision" OR title ~ "ADR" OR label in ("decision","decisions","adr","decision-log") OR text ~ "\\"we decided\\"" OR text ~ "\\"decision:\\"" OR text ~ "\\"agreed to\\"") ORDER BY lastmodified DESC`;
  const res = await as(who).requestConfluence(
    route`/wiki/rest/api/content/search?cql=${cql}&limit=${limit}&expand=body.storage,history,space,version`,
  );
  const data = await json(res, 'Searching Confluence');
  const base = data._links?.base || '';
  return (data.results || []).map((p) => ({
    id: p.id,
    title: p.title,
    spaceKey: p.space?.key,
    url: base + (p._links?.webui || ''),
    author: p.history?.createdBy
      ? { accountId: p.history.createdBy.accountId, displayName: p.history.createdBy.displayName }
      : null,
    created: p.history?.createdDate,
    text: decisionAwareText(p.body?.storage?.value || ''),
  }));
}

/** Confluence's native decision items (<ac:task>-like ADF nodes) become explicit "Decision:" lines. */
function decisionAwareText(storage) {
  const marked = storage
    .replace(/<ac:adf-node type="decision-item"[^>]*>/gi, '\nDecision: ')
    .replace(/<ac:structured-macro ac:name="decision"[^>]*>/gi, '\nDecision: ');
  return htmlToText(marked);
}

/**
 * Teamwork Graph: run a persisted (saved) Cypher query by key.
 * Raw Cypher isn't available to new apps, so queries are registered in the TWG Query Builder
 * and referenced by key from the app's settings. Returns [] when not configured.
 */
const TWG_QUERY = `query decisionRadar_graph($queryKey: String!, $queryParams: CypherRequestParams) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25) {
    edges { node { columns { key value {
      __typename
      ... on CypherQueryResultListNode { nodes { id data { __typename ... on AtlassianTeam { id displayName } } } }
    } } } }
  }
}`;

/**
 * Returns rows as { columnKey: [{ id, typename, displayName }] }.
 * @param {string} queryKey saved query key
 * @param {object} queryParams e.g. { id: userAri(accountId) }
 */
export async function runGraphQuery(queryKey, queryParams = {}) {
  if (!queryKey) return [];
  const res = await api.asUser().requestTeamworkGraph(TWG_QUERY, { queryKey, queryParams });
  const data = await json(res, 'Teamwork Graph query');
  if (data?.errors?.length) throw new Error(`Teamwork Graph: ${data.errors[0].message}`);
  const edges = data?.data?.customQuery?.edges || [];
  return edges.map((e) =>
    Object.fromEntries(
      (e.node?.columns || []).map((c) => {
        const nodes = Array.isArray(c.value?.nodes) ? c.value.nodes : c.value?.data ? [c.value] : [];
        return [
          c.key,
          nodes.map((n) => ({ id: n.id || n.data?.id, typename: n.data?.__typename, displayName: n.data?.displayName })),
        ];
      }),
    ),
  );
}

/** Teams a user belongs to, via the saved "user teams" Teamwork Graph query. */
export async function teamsForUser(queryKey, accountId) {
  if (!queryKey || !accountId) return [];
  const rows = await runGraphQuery(queryKey, { id: userAri(accountId) });
  const teams = rows.flatMap((r) => Object.values(r).flat()).filter((n) => n.displayName);
  return [...new Map(teams.map((t) => [t.id, t])).values()];
}

export const userAri = (accountId) => `ari:cloud:identity::user/${accountId}`;

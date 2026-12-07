// The decision ledger, stored in Forge KVS (key-value storage, per installation).
import { kvs, WhereConditions } from '@forge/kvs';
import { tokenize, truncate } from './text.js';
import { polarity, rejectedAlternatives } from './extract.js';
import { similarity, buildIdf } from './match.js';

const PREFIX = 'dec:';
const SEQ = 'meta:seq';
const SETTINGS = 'meta:settings';

export const DEFAULT_SETTINGS = {
  autoCapture: true, // record decisions found in new Jira comments
  autoComment: true, // comment on new issues that contradict a decision
  minConfidence: 0.6,
  twgTeamsQueryKey: '', // saved Teamwork Graph query: user -> teams
};

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...((await kvs.get(SETTINGS)) || {}) };
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await kvs.set(SETTINGS, next);
  return next;
}

async function nextId() {
  const n = ((await kvs.get(SEQ)) || 0) + 1;
  await kvs.set(SEQ, n);
  return `D-${n}`;
}

export async function listDecisions() {
  const out = [];
  let cursor;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(PREFIX)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany();
    out.push(...page.results.map((r) => r.value));
    cursor = page.nextCursor;
  } while (cursor && out.length < 5000);
  return out.sort((a, b) => (b.decidedAt || '').localeCompare(a.decidedAt || ''));
}

export async function getDecision(id) {
  return kvs.get(PREFIX + String(id).toUpperCase());
}

async function put(d) {
  d.updatedAt = new Date().toISOString();
  await kvs.set(PREFIX + d.id, d);
  return d;
}

/** Normalize free-form input (from UI, Rovo, MCP, extraction) into a ledger entry. */
function normalize(input) {
  const statement = truncate(input.statement || input.title || '', 600);
  const title = truncate(input.title || statement, 120);
  const rejectedInput = Array.isArray(input.rejected)
    ? input.rejected
    : String(input.rejected || input.rejectedAlternatives || '').split(/[,;\n]/);
  const given = rejectedInput.map((r) => r.trim()).filter(Boolean);
  const rejected = [...new Set([...given.flatMap((r) => tokenize(r).slice(0, 1)), ...rejectedAlternatives(statement)])];
  // Human-readable version of `rejected` for display.
  const ruledOut = [...new Set([...given, ...rejectedAlternatives(statement, { raw: true })].map((s) => s.toLowerCase()))];
  const tags = (Array.isArray(input.tags) ? input.tags : String(input.tags || '').split(/[,;]/))
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  return {
    title,
    statement,
    rationale: truncate(input.rationale || '', 600),
    polarity: input.polarity || polarity(statement),
    rejected,
    ruledOut,
    tags,
    terms: [...new Set(tokenize(`${title} ${statement} ${tags.join(' ')}`))],
    confidence: input.confidence ?? 1,
    source: input.source || { type: 'manual' },
    issueKey: input.issueKey || null,
    projectKey: input.projectKey || (input.issueKey ? String(input.issueKey).split('-')[0] : null),
    decidedBy: input.decidedBy || null,
    decidedAt: input.decidedAt || new Date().toISOString(),
  };
}

/**
 * Record a decision unless a near-identical one already exists.
 * @returns {{decision, created: boolean}}
 */
export async function recordDecision(input, existing) {
  const entry = normalize(input);
  if (!entry.statement) throw new Error('A decision needs a statement.');
  const all = existing || (await listDecisions());
  const idf = buildIdf(all.length ? all : [entry]);
  const dup = all.find(
    (d) =>
      d.status !== 'superseded' &&
      ((entry.source.url && d.source?.url === entry.source.url && similarity(entry.terms, d.terms, idf).score > 0.6) ||
        similarity(entry.terms, d.terms, idf).score > 0.85),
  );
  if (dup) return { decision: dup, created: false };
  const decision = await put({
    id: await nextId(),
    status: 'active',
    createdAt: new Date().toISOString(),
    history: [{ at: new Date().toISOString(), event: 'recorded', by: entry.decidedBy?.displayName || null }],
    ...entry,
  });
  return { decision, created: true };
}

export async function updateDecision(id, patch, actor) {
  const d = await getDecision(id);
  if (!d) throw new Error(`Decision ${id} not found.`);
  const next = { ...d, ...patch };
  if (patch.statement || patch.title || patch.tags) {
    next.terms = [...new Set(tokenize(`${next.title} ${next.statement} ${(next.tags || []).join(' ')}`))];
    next.rejected = [...new Set([...(d.rejected || []), ...rejectedAlternatives(next.statement)])];
    next.ruledOut = [...new Set([...(d.ruledOut || []), ...rejectedAlternatives(next.statement, { raw: true }).map((s) => s.toLowerCase())])];
  }
  next.history = [...(d.history || []), { at: new Date().toISOString(), event: patch.status || 'edited', by: actor || null }];
  return put(next);
}

/** Mark `id` superseded, optionally by another decision. Keeps the old one for history. */
export async function supersede(id, { supersededBy, reason } = {}, actor) {
  const d = await updateDecision(id, { status: 'superseded', supersededBy: supersededBy || null, supersededReason: reason || '' }, actor);
  if (supersededBy) {
    const n = await getDecision(supersededBy);
    if (n) await put({ ...n, supersedes: [...new Set([...(n.supersedes || []), d.id])] });
  }
  return d;
}

/** Recompute derived fields (terms, ruled-out options) from the statement, e.g. after extraction rules improve. */
export async function refreshDerived(d, input = {}) {
  const fresh = normalize({ ...d, ...input, rejected: input.rejected || [], rejectedAlternatives: input.rejectedAlternatives });
  return put({ ...d, terms: fresh.terms, rejected: fresh.rejected, ruledOut: fresh.ruledOut, polarity: fresh.polarity });
}

export async function deleteDecision(id) {
  await kvs.delete(PREFIX + String(id).toUpperCase());
}

// Per-issue dismissals so "not relevant" findings stay hidden.
export async function getDismissed(issueKey) {
  return (await kvs.get(`dismiss:${issueKey}`)) || [];
}

export async function dismiss(issueKey, decisionId) {
  const list = new Set(await getDismissed(issueKey));
  list.add(decisionId);
  await kvs.set(`dismiss:${issueKey}`, [...list]);
  return [...list];
}

// Remember which issues were already auto-commented, so the bot never comments twice.
export async function markWarned(issueKey, ids) {
  const prev = (await kvs.get(`warned:${issueKey}`)) || [];
  await kvs.set(`warned:${issueKey}`, [...new Set([...prev, ...ids])]);
  return prev;
}

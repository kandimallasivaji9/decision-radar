import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adfToText, tokenize, htmlToText } from '../src/lib/text.js';
import { extractDecisions, decisionScore, rejectedAlternatives } from '../src/lib/extract.js';
import { assess, search } from '../src/lib/match.js';

const mk = (id, statement, extra = {}) => {
  const [d] = extractDecisions(statement, { minScore: 0 });
  return { id, status: 'active', issueKey: 'ARCH-1', ...d, ...extra };
};

test('adfToText flattens nested ADF', () => {
  const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Decision: use ' }, { type: 'text', text: 'Postgres' }] }] };
  assert.equal(adfToText(adf).trim(), 'Decision: use Postgres');
});

test('htmlToText strips storage format', () => {
  assert.equal(htmlToText('<p>We decided&nbsp;to <b>ship</b></p><p>Next</p>'), 'We decided to ship\nNext');
});

test('tokenize stems and drops stopwords', () => {
  assert.deepEqual(tokenize('We are migrating the services to GraphQL'), ['migrat', 'servic', 'graphql']);
});

test('detects clear decisions, ignores questions', () => {
  assert.ok(decisionScore('Decision: we will use PostgreSQL over MongoDB for the orders service.') >= 0.6);
  assert.ok(decisionScore('We agreed to drop IE11 support in Q1.') >= 0.6);
  assert.ok(decisionScore("We won't support SAML for the free tier.") >= 0.6);
  assert.ok(decisionScore('Should we use MongoDB for orders?') < 0.6);
  assert.ok(decisionScore('The build is green again.') < 0.6);
});

test('extracts rejected alternatives', () => {
  assert.deepEqual(rejectedAlternatives('Decision: PostgreSQL over MongoDB for orders'), ['mongodb']);
  assert.deepEqual(rejectedAlternatives("We'll use REST instead of GraphQL for the public API"), ['graphql']);
  assert.deepEqual(rejectedAlternatives('We will use Postgres, not MongoDB.', { raw: true }), ['MongoDB']);
  assert.deepEqual(rejectedAlternatives('Sales will not offer discounts above 20%'), []);
  assert.deepEqual(
    rejectedAlternatives('Move onboarding emails to the lifecycle platform instead of the in-house mailer', { raw: true }),
    ['in-house'],
  );
});

test('extractDecisions from a comment thread', () => {
  const text = `Thanks all for the input.\nShould we consider Kafka?\nDecision: we will use SQS instead of Kafka for order events, ops cost is lower.\nI'll update the runbook.`;
  const ds = extractDecisions(text);
  assert.equal(ds.length, 1);
  assert.deepEqual(ds[0].rejected, ['kafka']);
  assert.match(ds[0].title, /^We will use SQS/);
});

const ledger = [
  mk('D-1', 'Decision: we will use SQS instead of Kafka for order events, ops cost is lower.'),
  mk('D-2', "We won't support Internet Explorer 11 in the customer portal."),
  mk('D-3', 'We agreed to standardize on OpenTelemetry for tracing across all backend services.'),
  mk('D-4', 'Decision: quarterly pricing reviews are owned by the finance team.'),
];

test('flags contradiction via rejected alternative', () => {
  const r = assess({ text: 'Introduce Kafka for order events so analytics can replay them', issueKey: 'SHOP-9' }, ledger);
  assert.equal(r.findings[0].decisionId, 'D-1');
  assert.equal(r.findings[0].kind, 'contradicts');
});

test('flags contradiction of a negative decision', () => {
  const r = assess({ text: 'Add Internet Explorer 11 support to the customer portal checkout', issueKey: 'SHOP-10' }, ledger);
  assert.equal(r.findings[0].decisionId, 'D-2');
  assert.equal(r.findings[0].kind, 'contradicts');
});

test('flags re-litigation as already decided', () => {
  const r = assess({ text: 'Should we evaluate OpenTelemetry tracing for backend services?', issueKey: 'OBS-2' }, ledger);
  assert.equal(r.findings[0].decisionId, 'D-3');
  assert.equal(r.findings[0].kind, 'already-decided');
});

test('unrelated work produces no findings', () => {
  const r = assess({ text: 'Fix typo in onboarding email footer', issueKey: 'MKT-3' }, ledger);
  assert.equal(r.findings.length, 0);
});

test('ignores superseded decisions and decisions from the same issue', () => {
  const l = [...ledger.slice(1), { ...ledger[0], status: 'superseded' }];
  assert.equal(assess({ text: 'Introduce Kafka for order events' }, l).findings.length, 0);
  assert.equal(assess({ text: 'Introduce Kafka for order events', issueKey: 'ARCH-1' }, ledger).findings.length, 0);
});

test('search ranks by relevance', () => {
  const r = search('pricing review owner', ledger);
  assert.equal(r[0].decision.id, 'D-4');
});

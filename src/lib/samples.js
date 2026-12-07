// Sample decisions for a fresh demo site. Clearly labelled as samples in the ledger (source.type = 'sample').
export const SAMPLE_DECISIONS = [
  {
    title: 'Use SQS instead of Kafka for order events',
    statement: 'Decision: we will use Amazon SQS instead of Kafka for order events. Ops cost and on-call load are lower at our volume.',
    rationale: 'Order volume is under 2k msg/s; Kafka would need a dedicated platform owner we do not have.',
    tags: ['architecture', 'events'],
    decidedBy: { displayName: 'Architecture review' },
    decidedAt: '2026-09-14T10:00:00.000Z',
  },
  {
    title: "Don't support Internet Explorer 11 in the customer portal",
    statement: "We won't support Internet Explorer 11 in the customer portal. Under 0.3% of sessions; polyfills cost 40 KB on every page.",
    tags: ['frontend', 'browser-support'],
    decidedBy: { displayName: 'Web platform team' },
    decidedAt: '2026-08-02T10:00:00.000Z',
  },
  {
    title: 'Standardize on OpenTelemetry for tracing',
    statement: 'We agreed to standardize on OpenTelemetry for tracing across all backend services, rather than vendor agents.',
    tags: ['observability'],
    decidedBy: { displayName: 'SRE guild' },
    decidedAt: '2026-10-01T10:00:00.000Z',
  },
  {
    title: 'REST for the public API, not GraphQL',
    statement: "Decision: the public partner API stays REST over GraphQL for v2. Partners asked for OpenAPI specs and simple caching.",
    tags: ['api'],
    decidedBy: { displayName: 'API council' },
    decidedAt: '2026-07-21T10:00:00.000Z',
  },
  {
    title: 'No discounts above 20% without finance sign-off',
    statement: 'Decision: sales will not offer discounts above 20% without finance sign-off, effective Q4.',
    tags: ['sales', 'pricing'],
    decidedBy: { displayName: 'Revenue leadership' },
    decidedAt: '2026-09-30T10:00:00.000Z',
  },
  {
    title: 'Onboarding emails move to the lifecycle platform',
    statement: 'We decided to move all onboarding emails to the lifecycle platform instead of the in-house mailer by January.',
    tags: ['marketing', 'email'],
    decidedBy: { displayName: 'Growth team' },
    decidedAt: '2026-10-20T10:00:00.000Z',
  },
];

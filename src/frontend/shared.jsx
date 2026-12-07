import React from 'react';
import { Inline, Link, Lozenge, Text, User } from '@forge/react';

export const KIND = {
  contradicts: { label: 'Contradicts', appearance: 'error', lozenge: 'removed' },
  'already-decided': { label: 'Already decided', appearance: 'warning', lozenge: 'moved' },
  related: { label: 'Related', appearance: 'information', lozenge: 'inprogress' },
};

export const SOURCE_LABEL = {
  'jira-comment': 'Jira comment',
  'jira-issue': 'Jira issue',
  'confluence-page': 'Confluence',
  rovo: 'Rovo',
  manual: 'Manual',
  sample: 'Sample',
};

export const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '';

/** "Decided by <user> (Team) on <date> · <source link>" */
export function DecisionMeta({ d }) {
  return (
    <Inline space="space.075" alignBlock="center" shouldWrap>
      <Text size="small" color="color.text.subtle">Decided by</Text>
      {d.decidedBy?.accountId ? (
        <User accountId={d.decidedBy.accountId} />
      ) : (
        <Text size="small" weight="semibold">{d.decidedBy?.displayName || 'unknown'}</Text>
      )}
      {d.teams?.length ? (
        <Lozenge appearance="new">{d.teams.map((t) => t.displayName).join(', ')}</Lozenge>
      ) : null}
      <Text size="small" color="color.text.subtle">{`on ${fmtDate(d.decidedAt)}`}</Text>
      {d.source?.url ? (
        <Link href={d.source.url} openNewTab>
          {d.source.title || SOURCE_LABEL[d.source.type] || 'Source'}
        </Link>
      ) : (
        <Text size="small" color="color.text.subtlest">{SOURCE_LABEL[d.source?.type] || ''}</Text>
      )}
    </Inline>
  );
}

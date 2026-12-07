import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  DynamicTable,
  Heading,
  Inline,
  Label,
  LoadingButton,
  Lozenge,
  SectionMessage,
  Select,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
  Toggle,
  Em,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { DecisionMeta, KIND, SOURCE_LABEL, fmtDate } from './shared.jsx';

const STATUS_OPTIONS = [
  { label: 'In force', value: 'active' },
  { label: 'Superseded', value: 'superseded' },
  { label: 'All', value: 'all' },
];

function LedgerTab() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(STATUS_OPTIONS[0]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = async (q = query, s = status) => {
    setLoading(true);
    setError(null);
    try {
      setData(await invoke('ledger:list', { query: q, status: s.value }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (fn) => {
    setLoading(true);
    try {
      await fn();
    } finally {
      await load();
    }
  };

  const decisions = data?.decisions || [];
  const rows = decisions.map((d) => ({
    key: d.id,
    cells: [
      { key: 'id', content: <Text weight="semibold">{d.id}</Text> },
      {
        key: 'decision',
        content: (
          <Stack space="space.050">
            <Text weight="medium">{d.title}</Text>
            {(d.ruledOut || d.rejected)?.length ? (
              <Text size="small" color="color.text.subtle">{`Ruled out: ${(d.ruledOut || d.rejected).join(', ')}`}</Text>
            ) : null}
            <DecisionMeta d={d} />
          </Stack>
        ),
      },
      {
        key: 'status',
        content:
          d.status === 'superseded' ? (
            <Stack space="space.050">
              <Lozenge>Superseded</Lozenge>
              {d.supersededBy ? <Text size="small">{`by ${d.supersededBy}`}</Text> : null}
            </Stack>
          ) : (
            <Lozenge appearance="success">In force</Lozenge>
          ),
      },
      { key: 'source', content: <Text size="small">{SOURCE_LABEL[d.source?.type] || '—'}</Text> },
      { key: 'date', content: <Text size="small">{fmtDate(d.decidedAt)}</Text> },
      {
        key: 'actions',
        content:
          d.status === 'superseded' ? (
            <Button appearance="subtle" onClick={() => act(() => invoke('decision:reactivate', { decisionId: d.id }))}>
              Reinstate
            </Button>
          ) : (
            <Button appearance="subtle" onClick={() => act(() => invoke('decision:supersede', { decisionId: d.id, reason: 'Marked from Decision Ledger' }))}>
              Supersede
            </Button>
          ),
      },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="end">
        <Box xcss={{ flexGrow: 1 }}>
          <Stack space="space.050">
            <Label labelFor="dl-q">Search decisions</Label>
            <Textfield
              id="dl-q"
              placeholder="e.g. message queue, discounts, browser support"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
            />
          </Stack>
        </Box>
        <Box xcss={{ width: '160px' }}>
          <Stack space="space.050">
            <Label labelFor="dl-status">Status</Label>
            <Select
              inputId="dl-status"
              options={STATUS_OPTIONS}
              value={status}
              onChange={(s) => {
                setStatus(s);
                load(query, s);
              }}
            />
          </Stack>
        </Box>
        <Button appearance="primary" onClick={() => load()}>
          Search
        </Button>
      </Inline>
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      {data?.twg === 'error' ? (
        <SectionMessage appearance="warning" title="Teamwork Graph unavailable">
          <Text>{`Team names are hidden: ${data.twgError}`}</Text>
        </SectionMessage>
      ) : null}
      <DynamicTable
        head={{
          cells: [
            { key: 'id', content: 'ID' },
            { key: 'decision', content: 'Decision' },
            { key: 'status', content: 'Status' },
            { key: 'source', content: 'Source' },
            { key: 'date', content: 'Decided' },
            { key: 'actions', content: '' },
          ],
        }}
        rows={rows}
        rowsPerPage={15}
        isLoading={loading}
        emptyView={query ? 'No decisions match that search.' : 'No decisions yet. Add some from the Sources tab, or from any Jira issue.'}
      />
    </Stack>
  );
}

function CheckTab() {
  const [text, setText] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    try {
      setRes(await invoke('ledger:check-text', { text }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack space="space.200">
      <Text>Paste a plan, RFC summary, or draft ticket before it's filed. Decision Radar flags what it would contradict.</Text>
      <TextArea
        placeholder="We plan to introduce Kafka for order events so the analytics team can replay them…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <ButtonGroup>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!text.trim()} onClick={check}>
          Check against decisions
        </LoadingButton>
      </ButtonGroup>
      {res && !res.findings.length ? (
        <SectionMessage appearance="success" title="No conflicts">
          <Text>Nothing in the ledger contradicts or already settles this.</Text>
        </SectionMessage>
      ) : null}
      {res?.findings.map((f) => (
        <SectionMessage key={f.decisionId} appearance={KIND[f.kind].appearance} title={`${f.decision.id} · ${f.decision.title}`}>
          <Stack space="space.075">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={KIND[f.kind].lozenge} isBold>{KIND[f.kind].label}</Lozenge>
              <Text>{f.reason}</Text>
            </Inline>
            <Text><Em>“{f.decision.statement}”</Em></Text>
            <DecisionMeta d={f.decision} />
          </Stack>
        </SectionMessage>
      ))}
    </Stack>
  );
}

function SourcesTab() {
  const [settings, setSettings] = useState(null);
  const [space, setSpace] = useState('');
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    invoke('settings:get').then(setSettings);
  }, []);

  const save = async (patch) => setSettings(await invoke('settings:save', patch));

  const run = async (label, fn) => {
    setBusy(label);
    setNotice(null);
    try {
      setNotice({ ok: true, text: await fn() });
    } catch (e) {
      setNotice({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  };

  if (!settings) return <Text>Loading…</Text>;
  return (
    <Stack space="space.300">
      {notice ? (
        <SectionMessage appearance={notice.ok ? 'success' : 'error'}>
          <Text>{notice.text}</Text>
        </SectionMessage>
      ) : null}

      <Stack space="space.100">
        <Heading size="small">Confluence</Heading>
        <Text>Scan decision logs, ADRs, meeting notes and pages that use the decision list. Leave the space empty to scan every space you can see.</Text>
        <Inline space="space.100" alignBlock="end">
          <Stack space="space.050">
            <Label labelFor="dl-space">Space key</Label>
            <Textfield id="dl-space" placeholder="ENG" value={space} onChange={(e) => setSpace(e.target.value)} />
          </Stack>
          <LoadingButton
            isLoading={busy === 'conf'}
            onClick={() =>
              run('conf', async () => {
                const r = await invoke('ledger:scan-confluence', { spaceKey: space.trim() });
                return `Scanned ${r.pagesScanned} page${r.pagesScanned === 1 ? '' : 's'}: ${r.created.length} new decision${r.created.length === 1 ? '' : 's'}, ${r.existing.length} already known.`;
              })
            }
          >
            Scan Confluence
          </LoadingButton>
        </Inline>
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Automation</Heading>
        <Inline space="space.100" alignBlock="center">
          <Toggle id="t-capture" isDisabled={!settings.canEdit} isChecked={settings.autoCapture} onChange={() => save({ autoCapture: !settings.autoCapture })} />
          <Label labelFor="t-capture">Capture decisions from new Jira comments automatically</Label>
        </Inline>
        <Inline space="space.100" alignBlock="center">
          <Toggle id="t-comment" isDisabled={!settings.canEdit} isChecked={settings.autoComment} onChange={() => save({ autoComment: !settings.autoComment })} />
          <Label labelFor="t-comment">Comment on new issues that contradict or re-open a decision</Label>
        </Inline>
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Teamwork Graph</Heading>
        <Text>
          Show which team owns each decision. Save the "user teams" Cypher query in the Teamwork Graph Query Builder and paste its query key here.
        </Text>
        <Inline space="space.100" alignBlock="end">
          <Stack space="space.050">
            <Label labelFor="dl-twg">Saved query key</Label>
            <Textfield id="dl-twg" isDisabled={!settings.canEdit} defaultValue={settings.twgTeamsQueryKey} onBlur={(e) => save({ twgTeamsQueryKey: e.target.value.trim() })} />
          </Stack>
          <Lozenge appearance={settings.twgTeamsQueryKey ? 'success' : 'default'}>
            {settings.twgTeamsQueryKey ? 'Connected' : 'Not configured'}
          </Lozenge>
        </Inline>
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Try it out</Heading>
        <Text>Load six sample decisions (architecture, frontend, sales, marketing) to see Decision Radar on a fresh site. They're labelled "Sample".</Text>
        <ButtonGroup>
          <LoadingButton
            isLoading={busy === 'seed'}
            onClick={() => run('seed', async () => `Added ${(await invoke('demo:seed')).created} sample decisions.`)}
          >
            Load sample decisions
          </LoadingButton>
        </ButtonGroup>
      </Stack>
    </Stack>
  );
}

function App() {
  // Only the selected tab is mounted, so the ledger reloads whenever you come back to it.
  const [tab, setTab] = useState(0);
  return (
    <Stack space="space.200">
      <Text color="color.text.subtle">Every decision your team made, where it was made, and whether it still holds.</Text>
      <Tabs id="ledger-tabs" selected={tab} onChange={setTab}>
        <TabList>
          <Tab>Decisions</Tab>
          <Tab>Check a plan</Tab>
          <Tab>Sources &amp; settings</Tab>
        </TabList>
        <TabPanel>
          <Box paddingBlock="space.200">{tab === 0 ? <LedgerTab /> : null}</Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">{tab === 1 ? <CheckTab /> : null}</Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">{tab === 2 ? <SourcesTab /> : null}</Box>
        </TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  Em,
  EmptyState,
  Heading,
  Inline,
  Label,
  LoadingButton,
  Lozenge,
  SectionMessage,
  SectionMessageAction,
  Spinner,
  Stack,
  Text,
  TextArea,
  Textfield,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { DecisionMeta, KIND } from './shared.jsx';

function Finding({ f, onDismiss, onSupersede }) {
  const k = KIND[f.kind];
  const d = f.decision;
  return (
    <SectionMessage
      appearance={k.appearance}
      title={`${d.id} · ${d.title}`}
      actions={[
        <SectionMessageAction key="dismiss" onClick={() => onDismiss(d.id)}>
          Not relevant
        </SectionMessageAction>,
        <SectionMessageAction key="supersede" onClick={() => onSupersede(d.id)}>
          Decision no longer holds
        </SectionMessageAction>,
      ]}
    >
      <Stack space="space.075">
        <Box>
          <Lozenge appearance={k.lozenge} isBold>
            {k.label}
          </Lozenge>
        </Box>
        <Text>{f.reason}</Text>
        <Text>
          <Em>“{d.statement}”</Em>
        </Text>
        {d.rationale ? <Text size="small">Why: {d.rationale}</Text> : null}
        <DecisionMeta d={d} />
      </Stack>
    </SectionMessage>
  );
}

function RecordForm({ onSaved, onCancel }) {
  const [title, setTitle] = useState('');
  const [statement, setStatement] = useState('');
  const [rejected, setRejected] = useState('');
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const save = async () => {
    if (!statement.trim()) return setMsg('Write the decision first.');
    setSaving(true);
    try {
      const res = await invoke('decision:record', {
        decision: { title, statement, rationale, rejectedAlternatives: rejected },
      });
      onSaved(res);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box padding="space.150" backgroundColor="color.background.neutral.subtle" xcss={{ borderRadius: 'border.radius' }}>
      <Stack space="space.100">
        <Heading size="xsmall">Record a decision</Heading>
        <Stack space="space.050">
          <Label labelFor="dr-statement">Decision</Label>
          <TextArea
            id="dr-statement"
            placeholder="We will use SQS instead of Kafka for order events."
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
          />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="dr-title">Short title (optional)</Label>
          <Textfield id="dr-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="dr-rejected">Options ruled out (comma-separated)</Label>
          <Textfield id="dr-rejected" placeholder="Kafka, RabbitMQ" value={rejected} onChange={(e) => setRejected(e.target.value)} />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="dr-why">Why (optional)</Label>
          <Textfield id="dr-why" value={rationale} onChange={(e) => setRationale(e.target.value)} />
        </Stack>
        {msg ? <Text color="color.text.danger">{msg}</Text> : null}
        <ButtonGroup>
          <LoadingButton appearance="primary" isLoading={saving} onClick={save}>
            Save decision
          </LoadingButton>
          <Button appearance="subtle" onClick={onCancel}>
            Cancel
          </Button>
        </ButtonGroup>
      </Stack>
    </Box>
  );
}

function App() {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const load = async () => {
    setError(null);
    try {
      setData(await invoke('panel:load', { issueKey }));
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (issueKey) load();
  }, [issueKey]);

  const run = async (label, fn) => {
    setBusy(label);
    setNotice(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const scan = () =>
    run('scan', async () => {
      const res = await invoke('panel:scan', { issueKey });
      setNotice(
        res.created.length
          ? `Captured ${res.created.length} new decision${res.created.length > 1 ? 's' : ''}: ${res.created.map((d) => d.id).join(', ')}.`
          : res.existing.length
            ? 'No new decisions. The ones in this thread are already in the ledger.'
            : 'No decisions found in this issue yet.',
      );
    });

  const dismiss = (decisionId) => run('dismiss', () => invoke('panel:dismiss', { issueKey, decisionId }));
  const supersede = (decisionId) =>
    run('supersede', () => invoke('decision:supersede', { decisionId, reason: `Marked as no longer holding from ${issueKey}` }));

  if (error) {
    return (
      <SectionMessage appearance="error" title="Decision Radar couldn't load">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Checking decisions" />;

  const { findings, summary, decidedHere, ledgerSize } = data;

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        {summary.contradicts ? <Lozenge appearance="removed" isBold>{`${summary.contradicts} contradiction${summary.contradicts > 1 ? 's' : ''}`}</Lozenge> : null}
        {summary.alreadyDecided ? <Lozenge appearance="moved" isBold>{`${summary.alreadyDecided} already decided`}</Lozenge> : null}
        {summary.related ? <Lozenge appearance="inprogress">{`${summary.related} related`}</Lozenge> : null}
        {!findings.length ? <Lozenge appearance="success">No conflicts</Lozenge> : null}
        <Text size="small" color="color.text.subtlest">{`Checked against ${ledgerSize} decision${ledgerSize === 1 ? '' : 's'}`}</Text>
      </Inline>

      {notice ? (
        <SectionMessage appearance="success">
          <Text>{notice}</Text>
        </SectionMessage>
      ) : null}

      {ledgerSize === 0 ? (
        <EmptyState
          header="The decision ledger is empty"
          description="Scan this issue's comments, record a decision, or open the Decision Ledger page to scan Confluence."
        />
      ) : null}

      {findings.map((f) => (
        <Finding key={f.decisionId} f={f} onDismiss={dismiss} onSupersede={supersede} />
      ))}

      {decidedHere.length ? (
        <Stack space="space.100">
          <Heading size="xsmall">Decided on this issue</Heading>
          {decidedHere.map((d) => (
            <Box key={d.id} padding="space.100" xcss={{ borderLeftWidth: 'border.width.outline', borderLeftStyle: 'solid', borderLeftColor: d.status === 'superseded' ? 'color.border' : 'color.border.success' }}>
              <Stack space="space.050">
                <Inline space="space.100" alignBlock="center">
                  <Text weight="semibold">{`${d.id} · ${d.title}`}</Text>
                  {d.status === 'superseded' ? <Lozenge>Superseded</Lozenge> : <Lozenge appearance="success">In force</Lozenge>}
                </Inline>
                <DecisionMeta d={d} />
              </Stack>
            </Box>
          ))}
        </Stack>
      ) : null}

      {showForm ? (
        <RecordForm
          onSaved={(res) => {
            setShowForm(false);
            setNotice(res.created ? `Recorded ${res.decision.id}.` : `Already in the ledger as ${res.decision.id}.`);
            load();
          }}
          onCancel={() => setShowForm(false)}
        />
      ) : (
        <ButtonGroup>
          <LoadingButton isLoading={busy === 'scan'} onClick={scan}>
            Scan comments for decisions
          </LoadingButton>
          <Button onClick={() => setShowForm(true)}>Record a decision</Button>
        </ButtonGroup>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

# Decision Radar

**Know what your team already decided, before you build against it.**

Teams lose weeks re-litigating settled questions and shipping work that quietly contradicts what was agreed. The decision lives in comment #47 on a Jira ticket from August, or in a Confluence ADR nobody links to. Decision Radar keeps a ledger of decisions taken from Jira and Confluence, then checks new work against it.

Codegeist 2026 category: **Apps for Software Teams**. It works just as well for business teams; the sample data includes sales and marketing decisions.
Bonus categories: **Rovo agents** (`rovo:agent` + 7 `action`s), **Atlassian MCP** (`rovo:mcp`), **Teamwork Graph** (decision owners' teams).

## What it does

| Where | What |
|---|---|
| Jira issue panel | Checks the issue against every decision still in force. Each match shows as **Contradicts** (red), **Already decided** (amber) or **Related**, with who decided it, when, their team, and a link to the source comment or page. One click to dismiss a match or mark the decision superseded. Also scans the thread for decisions, or records one by hand. |
| New issues (trigger) | When someone files an issue that contradicts or re-opens a decision, Decision Radar comments on it once with the decision and a link. |
| New comments (trigger) | Comments like "Decision: we'll use SQS instead of Kafka" are captured into the ledger automatically, including **ruled-out alternatives** (Kafka). |
| Decision Ledger (Jira global page) | Searchable ledger with supersede/reinstate. **Check a plan** pastes an RFC or draft ticket before it's filed. **Sources** scans Confluence decision logs, ADRs and decision lists, and holds the admin-only settings. |
| Rovo agent | "Does this issue contradict anything we decided?", "What have we decided about our API?", "Capture the decisions from this thread". The agent reads the discussion itself and asks before recording anything. |
| MCP server | Claude, Cursor or any MCP client can call `check-work-against-decisions`, `find-decisions`, `get-decision`, `get-issue-discussion` and `record-decision`. A coding agent can check its plan before it writes code. |

## How the check works

`src/lib/` is plain JavaScript with no Forge imports, and it's unit-tested (`npm test`).

- **Extraction** (`extract.js`): scores each sentence on decision signals ("Decision:", "we agreed to", "we won't support", "final call") and subtracts points for questions and proposals ("should we…?", "maybe"). It records polarity (do / won't do) and **rejected alternatives** ("X *instead of* Y", "*over* Y", "*rather than* Y").
- **Matching** (`match.js`): IDF-weighted cosine similarity over stemmed terms, with IDF computed from the ledger, so rare words like "kafka" count more than "service". A match is a **contradiction** when the work mentions an alternative the decision ruled out, or proposes something a "won't do" decision rejected. It's **already decided** when the work is a question or proposal on a settled topic.
- **Permissions**: user-facing reads run `asUser()`. A decision only shows to someone who can see its source issue or page, so decisions from restricted projects stay hidden. Only Jira admins can change settings.
- **Teamwork Graph**: each decider's teams come from a saved Cypher query, shown as a team lozenge on every decision and returned in Rovo/MCP answers.

## Setup

```bash
npm install
forge login                 # Atlassian email + API token
forge register              # writes your app id into manifest.yml
forge deploy
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence   # for Confluence scanning
```

Then open **Apps → Decision Ledger → Sources & settings → Load sample decisions**.

### Teamwork Graph (optional)

1. Open the Teamwork Graph Query Builder (as an app contributor) and save this query:
   ```cypher
   MATCH (user:AtlassianUser {ari: $id})-[:atlassian_user_is_in_atlassian_team]->(team:AtlassianTeam)
   RETURN collect(distinct team) as teams
   ```
2. Paste its query key into **Sources & settings → Teamwork Graph**.
3. A site admin grants the app's graph scopes (`read:graph:user:atlassian`, `read:graph:team:atlassian`).

### MCP

A site admin enables the app's MCP tools in **Atlassian Administration → Connected apps**. Then:

```bash
claude mcp add --transport http decision-radar https://mcp.atlassian.com/forge/<app-uuid>
```

## Demo script (under 5 min)

1. **Problem (30s)**: "We agreed on SQS in September. In December someone files 'Introduce Kafka for order events'. Nobody remembers."
2. **Ledger (40s)**: load the samples, search "queue", show the source link and team.
3. **Trigger (60s)**: create *SHOP-xx "Introduce Kafka for order events so analytics can replay them"*. The bot comment appears, and the panel shows a red **Contradicts D-1**.
4. **Capture (60s)**: on another issue, comment "Decision: we'll ship the partner webhooks with HMAC signatures rather than mTLS." Refresh and it's in the ledger. File "Add mTLS for partner webhooks" and it's flagged.
5. **Rovo (50s)**: ask the agent "Does this issue contradict anything we decided?", then "Capture the decisions from this thread".
6. **MCP (40s)**: in Claude Code: "Before I implement this plan, check it against our team decisions."
7. **Close (20s)**: who it's for, and why it matters.

## Development

```bash
npm test          # unit tests for extraction and matching
forge tunnel      # live-reload against your dev site
forge lint
```

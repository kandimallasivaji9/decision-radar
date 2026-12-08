# Devpost submission draft

**Project name:** Decision Radar
**Tagline (≤ 200 chars):** Know what your team already decided, before you build against it. Decision Radar flags Jira work that contradicts or re-opens team decisions, using Jira, Confluence, Rovo and MCP.

**Category:** Apps for Software Teams
**Bonus prizes:** Best Agents (Rovo), Best app with Atlassian MCP, Best apps with Teamwork Graph integration

**Links**
- Install link: see SUBMISSION.md
- Code: https://github.com/kandimallasivaji9/decision-radar
- Video: https://youtu.be/4yPokgucQ_8

---

## Inspiration
Every team has had the meeting where someone asks "didn't we already decide this?", and nobody can find where. Decisions live in comment threads and meeting notes, so they get re-argued or quietly contradicted. The Codegeist brief names "what's already been decided" as part of the context teams need, so we built the thing that remembers it.

## What it does
Decision Radar keeps a **decision ledger** for your Jira and Confluence site and checks new work against it.

- **Captures decisions automatically** from Jira comments ("Decision: …", "we agreed to…", "we won't support…") and from Confluence decision logs, ADRs and decision lists. It records who decided, when, the source link, and the **alternatives that were ruled out**.
- **Flags conflicts where work happens.** A Jira issue panel marks each match as *Contradicts*, *Already decided* or *Related*, with the decision, its owner and a link to the original discussion. One click dismisses a match or marks the decision superseded.
- **Warns early.** When a new issue contradicts a decision, the app comments once. In Jira Service Management that comment is an internal note, so customers never see it.
- **Checks plans before they become tickets.** Paste an RFC or draft into "Check a plan".
- **Rovo agent** with 7 reusable actions: check work, find decisions, get one decision, read a discussion, record, supersede, scan. The agent reads threads itself and asks before recording anything.
- **MCP server** (`rovo:mcp`): coding agents and AI tools can check their plan against team decisions before writing code.
- **Teamwork Graph:** shows the team behind each decision through a saved Cypher query (user → teams).

## How we built it
- **Forge** (Node 24 runtime, UI Kit) with `jira:issuePanel`, `jira:globalPage`, two product triggers (`avi:jira:commented:issue`, `avi:jira:created:issue`), `rovo:agent`, 7 `action` modules, `rovo:mcp`, and Forge KVS for the ledger.
- **Extraction** scores each sentence on decision signals, docks points for questions and proposals, and records whether it's a "do" or "won't do" and which alternatives were rejected ("X *instead of* Y", "*rather than* Y", "Y, *not* Z").
- **Matching** uses IDF-weighted cosine similarity, with weights computed from the ledger itself, so rare words like "kafka" count more than "service". A **contradiction** is work that brings back a ruled-out alternative, or proposes something a "won't do" decision rejected. **Already decided** is a question or proposal on a topic that's settled.
- **Permissions:** user-facing reads run as the user. A decision only shows to people who can see its source issue or page. Settings are Jira-admin only. Nothing leaves Atlassian ("Runs on Atlassian" eligible).
- The core logic is pure JavaScript with unit tests (`npm test`).

## Challenges we ran into
- **Customer-visible bot comments.** Live testing on a Jira Service Management project showed that comments added through the API are public by default, so internal decisions could leak to customers. We now post them as internal notes.
- **Telling decisions from discussion.** "Should we use Kafka?" and "We will not offer discounts" both look like decisions to a naive matcher. Hedging detection and polarity handling took several rounds.
- **Teamwork Graph for new apps** only allows saved queries, not raw Cypher, so the integration is built around a configurable saved-query key.

## Accomplishments that we're proud of
- It works end to end on a real site: Confluence page → ledger → a new Jira issue flagged within seconds.
- One set of Forge actions serves the UI, the Rovo agent and the MCP server.
- It respects permissions, so the ledger never shows decisions from places a user can't see.

## What we learned
Context is worth most at the moment someone is about to act. A decision log nobody opens doesn't help; a warning on the ticket being filed does.

## What's next for Decision Radar
- Bitbucket pull request checks ("this PR reintroduces a ruled-out library").
- Pushing decisions into Teamwork Graph as first-class objects.
- A decision-drift report: which decisions are contradicted most often and may need revisiting.
- Marketplace listing.

## Built with
forge, jira, confluence, jira-service-management, rovo, mcp, teamwork-graph, javascript, react, ui-kit

# Demo video script (target 4:30, hard limit 5:00)

Record at 1920×1080 with the browser zoomed to 110–125% so text reads on YouTube. Use QuickTime (File → New Screen Recording) or OBS. Rehearse once, record each scene separately, and trim in iMovie.

**Before recording:**
- Ledger has the 6 samples plus the Confluence decisions.
- Delete DEMO-1/DEMO-2, or start a fresh project, so new keys are clean.
- Have the Confluence decision-log page open in a tab.
- Rovo chat works (on the demo site).

| # | Time | Screen | Voiceover (say it in your own words) |
|---|---|---|---|
| 1 | 0:00–0:25 | Title card: "Decision Radar: know what your team already decided" | "Every team has re-argued a decision it already made, or shipped something that quietly contradicts it. The decision exists, but it's buried in comment forty-seven of a ticket from August. Decision Radar fixes that, inside Jira and Confluence." |
| 2 | 0:25–1:00 | Decision Ledger → Decisions tab. Search "queue". | "This is the decision ledger: every decision, where it was made, who made it, and whether it still holds. Decisions come in automatically from Jira comments and Confluence pages. Notice 'ruled out: kafka': it tracks what the team rejected, not just what it chose." |
| 3 | 1:00–1:45 | Create issue "Introduce Kafka for order events so analytics can replay them". Wait, refresh, show the bot comment, open the radar panel. | "Now someone files new work. Within seconds Decision Radar comments, as an internal note so customers never see it. The panel shows a red contradiction: decision D-1 chose SQS over Kafka. You see who decided, when, and a link to the original discussion. If it no longer holds, one click marks it superseded." |
| 4 | 1:45–2:25 | On another issue, comment "Decision: we'll sign partner webhooks with HMAC rather than mTLS." Then Ledger → Check a plan: "Require mTLS client certificates for partner webhooks". | "Capturing decisions takes no extra work: write 'Decision:' in a comment like you already do. And before anyone files a ticket, they can paste a plan or RFC here. It's flagged against the decision we just made." |
| 5 | 2:25–2:50 | Confluence decision-log page, then Sources → Scan Confluence → result. | "The same works for Confluence decision logs and ADRs. It picked up the two real decisions and skipped the open question." |
| 6 | 2:50–3:40 | Rovo chat → pick Decision Radar → "Does DEMO-1 contradict anything we decided?", then "Capture the decisions from this thread". | "The Rovo agent uses the same ledger. It reads the thread itself, proposes decisions, and asks before recording anything. It's 7 Forge actions, reusable by other agents." |
| 7 | 3:40–4:10 | Claude Code (or another MCP client) with the decision-radar MCP server: "Before I implement this plan, check it against our team decisions." | "The same tools are an MCP server, so a coding agent can check its plan against team decisions before writing a line of code." |
| 8 | 4:10–4:30 | Back to the ledger. Optionally show the team lozenge from Teamwork Graph. | "Decisions only show to people who can see where they were made. Only admins change settings, and everything runs on Atlassian. Decision Radar: know what your team already decided, before you build against it." |

**Upload:** YouTube, visibility **Public**. Title: "Decision Radar – Codegeist 2026 (Forge app for Jira, Confluence & Rovo)".

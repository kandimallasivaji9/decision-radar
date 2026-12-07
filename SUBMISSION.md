# Codegeist 2026 submission notes

**Category:** Apps for Software Teams
**Bonus prizes:** Best Agents (Rovo: `rovo:agent` + 7 `action` modules), Best app with Atlassian MCP (`rovo:mcp`), Best apps with Teamwork Graph integration

## Install link (for judges)

https://developer.atlassian.com/console/install/7895febd-22ff-4901-bee9-64017b32c061?signature=AYABeGQl%2Buj82BxrT3vfGaGt5PMAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBKg473A53u2MfLRVdwxaLXgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDHWQa1cozkD98opOvQIBEIA7J0TLOlyXy%2BnSdjQCLFVxTT1IgORpgJur9ugCmvzNi1Q%2Fh3p0hTet09vHqeSITu3n%2FX1im8Vr4DP3ExYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGbLd4FGoRSRyAkyAofKYVpAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMF%2FDnvMt1QST%2BHXVAAgEQgDsrd7rZrJs%2FfEgxM6P6EFoYVW1TypdKuPCjBrWxHHeSrcpj82gJ8xRsKP1q41OofWsu0huKtXZAwk3G9AAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVrbK08EEWBHoAtNYfqQv1YAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwTbSGYu0xZrHuih30CARCAO2MUdPDHh%2FCyhf7HFsHQ2Dm5rH6YkBSYn1JXteS8TYw6NdjaqyZSUVzm%2BfnRrADwvHaRbAD%2FteMuYI64AgAAAAAMAAAQAAAAAAAAAAAAAAAAAODTbUCsEaQlBrHcJssI2WD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLL%2FGRoOIo06Wgje8SsHC3NaDC1zsBFD3fdjzD9A%2F63I0qxUmFQvaU5efJF5r%2F1vRjBGGNadFmF9gpvP77NXEM8L%2Fo%3D&product=jira&product=confluence

## How to try it (5 minutes)

1. Open the link above, choose your site, and install the app into **Jira** and **Confluence**.
2. In Jira, open **Apps → Decision Ledger → Sources & settings → Load sample decisions**.
3. **Check a plan** tab: paste `Introduce Kafka for order events so analytics can replay them`. It's flagged as contradicting D-1.
4. Create an issue with that summary in any project. Within a few seconds Decision Radar comments on it, and the **Decision Radar** panel (radar icon under the issue title) shows the contradiction.
5. Comment `Decision: we'll sign partner webhooks with HMAC rather than mTLS.` on any issue. It's captured into the ledger automatically.
6. Confluence: write a page with a "Decision: …" line, then **Sources & settings → Scan Confluence**.
7. Rovo: open Rovo chat, pick **Decision Radar**, and ask "Does DEMO-1 contradict anything we decided?"
8. MCP: an admin enables tools under **Admin → Apps → Sites → Connected apps → Decision Radar → Expose tools**, then:
   `claude mcp add --transport http decision-radar https://mcp.atlassian.com/forge/7895febd-22ff-4901-bee9-64017b32c061`

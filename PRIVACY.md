# Decision Radar: Privacy Policy

_Last updated: December 7, 2026_

Decision Radar is a Forge app for Jira and Confluence. It runs entirely on Atlassian's Forge platform. It has no servers of its own and sends no data outside Atlassian.

## What the app stores

The app stores the following in Forge storage, which belongs to your Atlassian site installation:

- **Decisions**: the decision text, a short title, an optional rationale, the options it ruled out, tags, and status (in force or superseded).
- **Where each decision came from**: the Jira issue key, comment link or Confluence page link.
- **Who made the decision**: the person's Atlassian account ID and display name, as shown on the source comment or page.
- **App settings**, plus per-issue records of dismissed matches and warnings already posted.

This data stays until someone removes it or the app is uninstalled. Uninstalling the app deletes its Forge storage, following Atlassian's data retention rules.

## What the app reads

To find and check decisions, the app reads Jira issues and comments and Confluence pages through Atlassian's APIs. It can also read team membership from Teamwork Graph, if an admin sets that up. User-facing features run with the viewing user's own permissions. A decision is only shown to someone who can see the issue or page it came from.

## What the app writes

The app adds a comment to a new Jira issue when the issue conflicts with a recorded decision. In Jira Service Management projects, that comment is an internal note. Admins can turn this off.

## Sharing

The app does not sell, share or send data to third parties, and it uses no analytics or tracking.

## Contact

Questions or requests: open an issue in this repository.

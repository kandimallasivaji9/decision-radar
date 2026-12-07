// Product event triggers: keep the ledger fresh and warn early.
import * as svc from './lib/service.js';

/** avi:jira:commented:issue — capture decisions as they're written. */
export async function onComment(event) {
  const key = event?.issue?.key;
  const commentId = event?.comment?.id;
  if (!key || !commentId) return;
  try {
    const { created } = await svc.captureComment(key, commentId);
    if (created.length) console.log(`Captured ${created.map((d) => d.id).join(', ')} from ${key}`);
  } catch (e) {
    console.error(`Capture failed for ${key}/${commentId}: ${e.message}`);
  }
}

/** avi:jira:created:issue — warn on new work that contradicts or re-opens a decision. */
export async function onIssueCreated(event) {
  const key = event?.issue?.key;
  if (!key) return;
  try {
    const warned = await svc.warnOnNewIssue(key);
    if (warned) console.log(`Warned ${key} about ${warned.join(', ')}`);
  } catch (e) {
    console.error(`Check failed for ${key}: ${e.message}`);
  }
}

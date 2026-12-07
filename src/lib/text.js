// Text utilities: ADF flattening, sentence splitting, tokenizing.
// Pure functions, no Forge imports, so they run under `node --test`.

const STOPWORDS = new Set(`a about above after again against all also am an and any are aren't as at be because been
before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down
during each few for from further had hadn't has hasn't have haven't having he her here hers herself him himself his
how i if in into is isn't it it's its itself just let's me more most mustn't my myself no nor not of off on once only
or other ought our ours ourselves out over own same shan't she should shouldn't so some such than that that's the
their theirs them themselves then there there's these they this those through to too under until up very was wasn't
we were weren't what what's when where which while who whom why will with won't would wouldn't you your yours
yourself yourselves us use using used via per etc e.g i.e please thanks thank hi hey ok okay yes yeah also maybe
need needs want wants think thought going go goes went get gets got make makes made like just still now new one two
decided decide decision decisions agreed agree agreement chose choose chosen settled final call team we'll we've we're
issue ticket story task bug epic jira confluence page comment`.split(/\s+/).filter(Boolean));

/** Flatten an Atlassian Document Format node (or plain string) into text. */
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  let out = '';
  if (node.type === 'text' && typeof node.text === 'string') out += node.text;
  if (node.type === 'mention' && node.attrs?.text) out += node.attrs.text;
  if (node.type === 'hardBreak') out += '\n';
  if (Array.isArray(node.content)) out += node.content.map(adfToText).join('');
  const blocky = ['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'tableRow', 'decisionItem', 'taskItem', 'panel', 'rule'];
  if (blocky.includes(node.type)) out += '\n';
  return out;
}

/** Strip Confluence storage-format / HTML to text, keeping block boundaries as newlines. */
export function htmlToText(html = '') {
  return String(html)
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/tr|\/ac:task|\/ac:adf-node)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n+/g, '\n')
    .trim();
}

/** Split text into sentences / lines, keeping them reasonably short. */
export function splitSentences(text = '') {
  return String(text)
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 8);
}

/** Very light stemmer: enough to match "migrations" ~ "migrate" ~ "migrating". */
export function stem(word) {
  let w = word;
  if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  for (const suf of ['ations', 'ation', 'ings', 'ing', 'ers', 'ed', 'es', 'er', 'ly', 's']) {
    if (w.length - suf.length >= 4 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  if (w.length > 4 && w.endsWith('e')) w = w.slice(0, -1);
  return w;
}

/** Tokenize into stemmed, stopword-free terms. Keeps tech tokens like "s3", "oauth2", "node.js". */
export function tokenize(text = '') {
  const raw = String(text)
    .toLowerCase()
    .replace(/[`*_~>#|[\]{}()"“”‘’]/g, ' ')
    .split(/[^a-z0-9.+#'-]+/);
  const out = [];
  for (let t of raw) {
    t = t.replace(/^[.'+-]+|[.'+-]+$/g, '');
    if (t.length < 2 || STOPWORDS.has(t) || /^\d+$/.test(t)) continue;
    out.push(stem(t));
  }
  return out;
}

export function termSet(text) {
  return new Set(tokenize(text));
}

export function truncate(s = '', n = 280) {
  const str = String(s).replace(/\s+/g, ' ').trim();
  return str.length > n ? str.slice(0, n - 1).trimEnd() + '…' : str;
}

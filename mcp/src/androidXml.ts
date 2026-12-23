// Generated from src/lib/androidXml.ts by `npm run sync:shared`. Do not edit.
/**
 * Android string resources: <string>, <plurals> and <string-array>.
 * Keep this file free of imports: `npm run sync:shared` copies it into @jsonlink/mcp.
 *
 * Plural and array items become one key each, written the way they are exported again:
 *   <plurals name="items"><item quantity="one">…   -> items[one]
 *   <string-array name="days"><item>…              -> days[0], days[1], …
 */

export interface AndroidResource {
  key: string;
  value: string;
  description?: string;
}

const QUANTITIES = ['zero', 'one', 'two', 'few', 'many', 'other'];
const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r' };

function codePoint(value: number, fallback: string): string {
  return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : fallback;
}

function decodeValue(raw: string): string {
  return raw
    .split(/(<!\[CDATA\[[\s\S]*?\]\]>)/)
    .map(part =>
      part.startsWith('<![CDATA[')
        ? part.slice(9, -3)
        : part.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(lt|gt|amp|quot|apos));/gi, (m, dec, hex, name) => {
            if (name) return ENTITIES[name.toLowerCase()];
            return codePoint(dec ? parseInt(dec, 10) : parseInt(hex, 16), m);
          })
    )
    .join('')
    .replace(/\\(?:u([0-9a-f]{4})|(['"\\ntr@?]))/gi, (m, hex, ch) => {
      if (hex) return String.fromCharCode(parseInt(hex, 16));
      return ch === undefined ? m : (ESCAPES[ch] ?? ch);
    });
}

function encodeValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');
}

interface XmlElement {
  attributes: string;
  body: string;
}

/** Linear scan for non-nested elements; skips comments and self-closing tags. */
function findElements(xml: string, tags: string[]): Array<XmlElement & { tag: string }> {
  const found: Array<XmlElement & { tag: string }> = [];
  let cursor = 0;
  while (cursor < xml.length) {
    const start = xml.indexOf('<', cursor);
    if (start === -1) break;
    if (xml.startsWith('<!--', start)) {
      const end = xml.indexOf('-->', start + 4);
      if (end === -1) break;
      cursor = end + 3;
      continue;
    }
    const tag = tags.find(t => xml.startsWith(t, start + 1) && /[\s/>]/.test(xml[start + 1 + t.length] ?? ''));
    const openEnd = tag ? xml.indexOf('>', start) : -1;
    if (!tag || openEnd === -1) {
      cursor = start + 1;
      continue;
    }
    const attributes = xml.slice(start + 1 + tag.length, openEnd);
    if (attributes.endsWith('/')) {
      found.push({ tag, attributes, body: '' });
      cursor = openEnd + 1;
      continue;
    }
    const close = xml.indexOf(`</${tag}>`, openEnd + 1);
    if (close === -1) break;
    found.push({ tag, attributes, body: xml.slice(openEnd + 1, close) });
    cursor = close + tag.length + 3;
  }
  return found;
}

function attribute(attributes: string, name: string): string | undefined {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attributes);
  return match ? (match[1] ?? match[2]).trim() : undefined;
}

export function parseAndroidResources(xml: string): AndroidResource[] {
  const resources: AndroidResource[] = [];
  for (const { tag, attributes, body } of findElements(xml, ['string-array', 'string', 'plurals'])) {
    const name = attribute(attributes, 'name');
    if (!name) continue;
    if (tag === 'string') {
      resources.push({ key: name, value: decodeValue(body) });
      continue;
    }
    findElements(body, ['item']).forEach((item, index) => {
      const suffix = tag === 'plurals' ? attribute(item.attributes, 'quantity') : String(index);
      if (suffix) resources.push({ key: `${name}[${suffix}]`, value: decodeValue(item.body) });
    });
  }
  return resources;
}

/** Android resource names allow only letters, digits and underscores. */
function resourceName(key: string): string {
  return key.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
}

function comment(description?: string): string {
  if (!description?.trim()) return '';
  return `    <!-- ${description.replace(/--/g, '- -').replace(/-$/, '- ')} -->\n`;
}

export function generateAndroidResources(resources: AndroidResource[]): string {
  const groups = new Map<string, Array<{ suffix: string; value: string }>>();
  const groupOf = (key: string) => {
    const match = /^(.+)\[(zero|one|two|few|many|other|\d+)\]$/.exec(key);
    if (!match) return null;
    const tag = QUANTITIES.includes(match[2]) ? 'plurals' : 'string-array';
    return { id: `${tag}:${match[1]}`, tag, name: match[1], suffix: match[2] };
  };

  for (const { key, value } of resources) {
    const group = groupOf(key);
    if (!group) continue;
    if (!groups.has(group.id)) groups.set(group.id, []);
    groups.get(group.id)!.push({ suffix: group.suffix, value });
  }

  let xml = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by JSON Link -->\n<resources>\n';
  for (const { key, value, description } of resources) {
    const group = groupOf(key);
    if (!group) {
      xml += `${comment(description)}    <string name="${resourceName(key)}">${encodeValue(value)}</string>\n`;
      continue;
    }

    const items = groups.get(group.id);
    if (!items) continue; // already written with the first item of its group
    groups.delete(group.id);

    const isPlural = group.tag === 'plurals';
    const order = (suffix: string) => (isPlural ? QUANTITIES.indexOf(suffix) : Number(suffix));
    const written = items
      // Languages use different quantities; an untranslated one must not become blank text.
      .filter(item => !isPlural || item.value !== '')
      .sort((a, b) => order(a.suffix) - order(b.suffix));
    // Leaving the whole resource out lets Android fall back to the default language.
    if (written.every(item => item.value === '')) continue;

    xml += `${comment(description)}    <${group.tag} name="${resourceName(group.name)}">\n`;
    for (const item of written) {
      const open = isPlural ? `<item quantity="${item.suffix}">` : '<item>';
      xml += `        ${open}${encodeValue(item.value)}</item>\n`;
    }
    xml += `    </${group.tag}>\n`;
  }
  return `${xml}</resources>\n`;
}

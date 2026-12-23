// Generated from src/lib/placeholders.ts by `npm run sync:shared`. Do not edit.
/**
 * Interpolation placeholder grammar shared by the web app, @jsonlink/mcp and @jsonlink/vite-plugin.
 * Keep this file free of imports: `npm run sync:shared` copies it into the published packages.
 */

/** ICU arguments, Mustache, printf and positional tokens. */
export const VARIABLE_REGEX =
  /(?:\{\{[a-zA-Z0-9_.-]+\}\}|\{[a-zA-Z0-9_.-]+(?:,\s*(?:number|date|time)(?:,[^{}]+)?)?\}|%[0-9]*\$?[a-zA-Z]|%\([a-zA-Z0-9_.-]+\)[a-zA-Z]|\$[0-9]+)/g;

const ICU_SELECTOR_REGEX = /\{([a-zA-Z0-9_.-]+)\s*,\s*(plural|selectordinal|select)\b/g;

export interface IcuBlock {
  name: string;
  /** `#` stands for the number only inside plural and selectordinal blocks. */
  isNumeric: boolean;
  start: number;
  /** Index of the closing brace, or the text length when it is missing. */
  end: number;
  /** Indexes of the `{` that open a branch body, e.g. the brace in `one {# item}`. */
  branchStarts: number[];
}

export function findIcuBlocks(text: string): IcuBlock[] {
  const blocks: IcuBlock[] = [];
  const regex = new RegExp(ICU_SELECTOR_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const block: IcuBlock = {
      name: match[1],
      isNumeric: match[2] !== 'select',
      start: match.index,
      end: text.length,
      branchStarts: [],
    };
    let depth = 0;
    for (let i = match.index; i < text.length; i++) {
      if (text[i] === '{') {
        if (depth === 1) block.branchStarts.push(i);
        depth++;
      } else if (text[i] === '}') {
        depth--;
        if (depth === 0) {
          block.end = i;
          break;
        }
      }
    }
    blocks.push(block);
  }
  return blocks;
}

/** Unique placeholders in source notation, e.g. `['{count}', '#', '%s']`. */
export function parsePlaceholders(text: string): string[] {
  if (!text || typeof text !== 'string') return [];
  const results = new Set<string>();
  const branchStarts = new Set<number>();

  for (const block of findIcuBlocks(text)) {
    results.add(`{${block.name}}`);
    if (block.isNumeric && text.slice(block.start, block.end).includes('#')) results.add('#');
    block.branchStarts.forEach(index => branchStarts.add(index));
  }

  const regex = new RegExp(VARIABLE_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    // `one {Item}` is a branch whose text is "Item", not a variable called Item.
    if (!branchStarts.has(match.index)) results.add(match[0]);
  }

  return Array.from(results);
}

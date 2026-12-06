export type ChangelogCategory =
  | 'Added'
  | 'Changed'
  | 'Fixed'
  | 'Security'
  | 'Removed'
  | 'Deprecated';

export interface ChangelogEntry {
  text: string;
  subItems: string[];
}

export interface ChangelogSection {
  category: ChangelogCategory;
  items: ChangelogEntry[];
}

export interface ChangelogRelease {
  version: string;
  date?: string;
  isUnreleased: boolean;
  sections: ChangelogSection[];
}

const VALID_CATEGORIES = new Set<ChangelogCategory>([
  'Added',
  'Changed',
  'Fixed',
  'Security',
  'Removed',
  'Deprecated',
]);

/**
 * Parses Keep a Changelog formatted markdown into structured release objects.
 */
export function parseChangelogMarkdown(markdown: string): ChangelogRelease[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const releases: ChangelogRelease[] = [];

  let currentRelease: ChangelogRelease | null = null;
  let currentSection: ChangelogSection | null = null;
  let currentEntry: ChangelogEntry | null = null;

  const flushSection = () => {
    if (currentRelease && currentSection && currentSection.items.length > 0) {
      currentRelease.sections.push(currentSection);
    }
    currentSection = null;
    currentEntry = null;
  };

  const flushRelease = () => {
    flushSection();
    if (currentRelease) {
      releases.push(currentRelease);
    }
    currentRelease = null;
  };

  for (const rawLine of lines) {
    const releaseMatch = rawLine.match(/^##\s+\[([^\]]+)\](?:\s+-\s+(\S+))?\s*$/);
    if (releaseMatch) {
      flushRelease();
      const version = releaseMatch[1].trim();
      const date = releaseMatch[2]?.trim();
      currentRelease = {
        version,
        date,
        isUnreleased: version.toLowerCase() === 'unreleased',
        sections: [],
      };
      continue;
    }

    if (!currentRelease) continue;

    const sectionMatch = rawLine.match(/^###\s+([A-Za-z]+)\s*$/);
    if (sectionMatch) {
      const cat = sectionMatch[1] as ChangelogCategory;
      if (VALID_CATEGORIES.has(cat)) {
        flushSection();
        currentSection = { category: cat, items: [] };
      }
      continue;
    }

    if (!currentSection) continue;

    // Indented sub-bullet (2+ spaces before `-`)
    const subMatch = rawLine.match(/^\s{2,}-\s+(.+)$/);
    if (subMatch && currentEntry) {
      currentEntry.subItems.push(subMatch[1].trim());
      continue;
    }

    // Top-level bullet
    const itemMatch = rawLine.match(/^-\s+(.+)$/);
    if (itemMatch) {
      currentEntry = { text: itemMatch[1].trim(), subItems: [] };
      currentSection.items.push(currentEntry);
    }
  }

  flushRelease();
  return releases;
}

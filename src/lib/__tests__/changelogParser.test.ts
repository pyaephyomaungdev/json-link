import { describe, it, expect } from 'vitest';
import { parseChangelogMarkdown } from '../changelogParser';

describe('changelogParser', () => {
  it('parses Unreleased and dated SemVer releases with nested sub-items', () => {
    const md = [
      '# Changelog',
      '',
      '## [Unreleased]',
      '',
      '### Added',
      '- **Feature A**: Top-level summary.',
      '  - Sub-item 1',
      '  - Sub-item 2',
      '',
      '### Security',
      '- Upgraded `vite` to `6.4.6`.',
      '',
      '## [1.2.0] - 2026-10-25',
      '',
      '### Fixed',
      '- Fixed alignment issue.',
    ].join('\r\n');

    const releases = parseChangelogMarkdown(md);
    expect(releases).toHaveLength(2);

    expect(releases[0].version).toBe('Unreleased');
    expect(releases[0].isUnreleased).toBe(true);
    expect(releases[0].date).toBeUndefined();
    expect(releases[0].sections).toHaveLength(2);
    expect(releases[0].sections[0].category).toBe('Added');
    expect(releases[0].sections[0].items[0]).toEqual({
      text: '**Feature A**: Top-level summary.',
      subItems: ['Sub-item 1', 'Sub-item 2'],
    });
    expect(releases[0].sections[1].category).toBe('Security');

    expect(releases[1].version).toBe('1.2.0');
    expect(releases[1].isUnreleased).toBe(false);
    expect(releases[1].date).toBe('2026-10-25');
    expect(releases[1].sections[0].category).toBe('Fixed');
  });
});

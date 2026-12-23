import React, { useEffect, useMemo, useState } from 'react';
import rawChangelog from '../../CHANGELOG.md?raw';
import {
  ChangelogCategory,
  ChangelogRelease,
  parseChangelogMarkdown,
} from '@/lib/changelogParser';
import { onSameTabLinkClick } from '@/lib/sameTabLink';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { GithubIcon } from '@/components/GithubIcon';
import { ArrowLeft, Calendar, Moon, Star, Sun } from 'lucide-react';

interface ChangelogPageProps {
  onBack: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenDocs?: () => void;
  onOpenAbout?: () => void;
  onOpenLegal?: (tab: 'privacy' | 'terms' | 'cookies') => void;
}

const GITHUB_URL = 'https://github.com/pyaephyomaungdev/json-link';
const RELEASES_URL = 'https://github.com/pyaephyomaungdev/json-link/releases';

const CATEGORY_BADGE_STYLES: Record<ChangelogCategory, string> = {
  Added: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  Changed: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30',
  Fixed: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  Security: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  Deprecated: 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30',
  Removed: 'bg-muted text-muted-foreground border-border',
};

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        tokens.push(
          <a
            key={keyIdx++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline underline-offset-4 font-medium"
          >
            {renderInlineMarkdown(linkMatch[1])}
          </a>
        );
      } else {
        tokens.push(token);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx++} className="font-semibold text-foreground">
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-[1px] rounded bg-muted/90 border border-border/70 font-mono text-[11px] text-foreground align-baseline"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export function ChangelogPage({
  onBack,
  isDark,
  onToggleTheme,
  onOpenDocs,
  onOpenAbout,
  onOpenLegal,
}: ChangelogPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<ChangelogCategory | 'All'>('All');

  const releases = useMemo(() => parseChangelogMarkdown(rawChangelog).filter(release => !release.isUnreleased), []);

  const latestReleasedVersion = useMemo(() => {
    const released = releases.find(r => !r.isUnreleased);
    return released ? `v${released.version}` : 'v1.2.4';
  }, [releases]);

  const availableCategories = useMemo(() => {
    const seen = new Set<ChangelogCategory>();
    for (const rel of releases) {
      for (const sec of rel.sections) {
        seen.add(sec.category);
      }
    }
    return Array.from(seen);
  }, [releases]);

  const filteredReleases: ChangelogRelease[] = useMemo(() => {
    if (selectedCategory === 'All') return releases;
    return releases
      .map(rel => ({
        ...rel,
        sections: rel.sections.filter(sec => sec.category === selectedCategory),
      }))
      .filter(rel => rel.sections.length > 0);
  }, [releases, selectedCategory]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  const scrollToRelease = (version: string) => {
    const el = document.getElementById(`release-${version}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="h-screen w-full max-w-full flex flex-col overflow-hidden bg-background text-foreground selection:bg-primary/20">
      {/* Top Header — matches AboutPage & DocsPage */}
      <header className="border-b border-border bg-card px-3 sm:px-6 h-12 flex items-center justify-between shrink-0 select-none z-10 w-full max-w-full">
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="gap-1.5 text-xs font-semibold cursor-pointer text-muted-foreground hover:text-foreground hover:bg-muted"
          title="Back to Workspace (Esc)"
        >
          <ArrowLeft className="size-3.5" />
          <span className="hidden sm:inline">Back to Workspace</span>
          <span className="sm:hidden">Back</span>
        </Button>

        <div className="flex items-center gap-2">
          <Badge variant="success" className="font-mono text-[10px]">
            {latestReleasedVersion}
          </Badge>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-7 px-2 sm:px-2.5 text-xs gap-1.5 cursor-pointer border-border hover:bg-accent/80 hover:border-amber-500/40 text-foreground transition-all shadow-2xs group hidden sm:inline-flex shrink-0"
          >
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Star JSON Link on GitHub"
              aria-label="Star JSON Link on GitHub"
            >
              <GithubIcon className="size-3.5 text-foreground shrink-0" />
              <span className="font-medium text-xs">Star on GitHub</span>
              <Star className="size-3 text-amber-500 fill-amber-400 shrink-0 group-hover:scale-110 transition-transform" />
            </a>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleTheme}
            className="size-8 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
            title={isDark ? 'Light Mode' : 'Dark Mode'}
            aria-label={isDark ? 'Light Mode' : 'Dark Mode'}
          >
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
        </div>
      </header>

      {/* Scrollable Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden relative scroll-smooth w-full max-w-full">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col gap-10 relative z-0">
          {/* Hero Section */}
          <section className="flex flex-col items-center text-center">
            <div className="mb-3">
              <Logo size="lg" />
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight max-w-2xl text-balance text-foreground">
              Changelog
            </h1>

            <p className="mt-3 text-sm sm:text-base text-muted-foreground max-w-2xl text-pretty leading-relaxed">
              Release history, community-suggested improvements, and security updates for JSON Link.
            </p>

            {/* Category Filter Pills */}
            <div
              className="flex flex-wrap items-center justify-center gap-2 mt-6"
              role="group"
              aria-label="Filter changelog by category"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  selectedCategory === 'All'
                    ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                    : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/60'
                }`}
              >
                All
              </button>
              {availableCategories.map(category => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    selectedCategory === category
                      ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                      : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* Quick Version Jump Links */}
            {filteredReleases.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs">
                <span className="text-muted-foreground">Jump to:</span>
                {filteredReleases.map(rel => (
                  <button
                    key={rel.version}
                    type="button"
                    onClick={() => scrollToRelease(rel.version)}
                    className="font-mono text-xs px-2 py-0.5 rounded bg-muted/60 hover:bg-muted text-foreground border border-border/80 transition-colors cursor-pointer"
                  >
                    {rel.isUnreleased ? 'Unreleased' : `v${rel.version}`}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Release Cards */}
          <section className="flex flex-col gap-6" aria-label="Release history">
            {filteredReleases.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center space-y-3">
                <p className="text-sm text-muted-foreground">
                  No changelog entries match the selected category.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedCategory('All')}
                  className="text-xs cursor-pointer"
                >
                  Show all changes
                </Button>
              </div>
            ) : (
              filteredReleases.map(release => {
                const entryCount = release.sections.reduce(
                  (acc, sec) => acc + sec.items.length,
                  0
                );

                return (
                  <article
                    key={release.version}
                    id={`release-${release.version}`}
                    className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-2xs space-y-5 scroll-mt-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/70">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-mono text-xs font-semibold px-2.5 py-1 rounded-md border ${
                            release.isUnreleased
                              ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30'
                              : 'bg-primary/10 text-primary border-primary/25'
                          }`}
                        >
                          {release.isUnreleased ? 'Unreleased' : `v${release.version}`}
                        </span>
                        {release.date && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                            <Calendar className="size-3.5 shrink-0" />
                            {release.date}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {entryCount} {entryCount === 1 ? 'change' : 'changes'}
                      </span>
                    </div>

                    <div className="space-y-5">
                      {release.sections.map(section => (
                        <div key={section.category} className="space-y-2.5">
                          <div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${CATEGORY_BADGE_STYLES[section.category]}`}
                            >
                              {section.category}
                            </span>
                          </div>

                          <ul className="space-y-3 text-xs sm:text-[13px] text-muted-foreground leading-[1.9] pl-1">
                            {section.items.map((item, idx) => (
                              <li key={idx} className="space-y-2">
                                <div className="flex items-start gap-2.5">
                                  <span
                                    aria-hidden="true"
                                    className="mt-[9px] size-1.5 rounded-full bg-primary/60 shrink-0"
                                  />
                                  <div className="min-w-0 flex-1">
                                    {renderInlineMarkdown(item.text)}
                                  </div>
                                </div>
                                {item.subItems.length > 0 && (
                                  <ul className="pl-5 space-y-2 text-xs text-muted-foreground/90 leading-[1.85]">
                                    {item.subItems.map((sub, subIdx) => (
                                      <li key={subIdx} className="flex items-start gap-2">
                                        <span
                                          aria-hidden="true"
                                          className="mt-[8px] size-1 rounded-full bg-muted-foreground/50 shrink-0"
                                        />
                                        <div className="min-w-0 flex-1">
                                          {renderInlineMarkdown(sub)}
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* Footer — matches AboutPage */}
          <footer className="border-t border-border/60 pt-6 pb-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3">
              {onOpenDocs && (
                <>
                  <a
                    href="/docs"
                    onClick={e => onSameTabLinkClick(e, onOpenDocs)}
                    className="hover:text-foreground transition-colors cursor-pointer"
                  >
                    Docs
                  </a>
                  <span>·</span>
                </>
              )}
              {onOpenAbout && (
                <>
                  <a
                    href="/about"
                    onClick={e => onSameTabLinkClick(e, onOpenAbout)}
                    className="hover:text-foreground transition-colors cursor-pointer"
                  >
                    About
                  </a>
                  <span>·</span>
                </>
              )}
              <a
                href="/privacy"
                onClick={e => onSameTabLinkClick(e, () => onOpenLegal?.('privacy'))}
                className="hover:text-foreground transition-colors cursor-pointer"
              >
                Privacy
              </a>
              <span>·</span>
              <a
                href="/terms"
                onClick={e => onSameTabLinkClick(e, () => onOpenLegal?.('terms'))}
                className="hover:text-foreground transition-colors cursor-pointer"
              >
                Terms
              </a>
              <span>·</span>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-primary transition-colors underline underline-offset-4"
              >
                GitHub Releases
              </a>
            </div>
            <span className="font-mono">{latestReleasedVersion}</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

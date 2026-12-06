import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { KeyCollisionWarning } from '@/lib/parser';

interface KeyCollisionWarningPanelProps {
  collisions: KeyCollisionWarning[];
}

export const KeyCollisionWarningPanel: React.FC<KeyCollisionWarningPanelProps> = ({
  collisions,
}) => {
  if (collisions.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-2.5"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5 min-w-0">
          <div className="font-semibold text-amber-900 dark:text-amber-200">
            Flattened key collision warning ({collisions.length})
          </div>
          <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
            Multiple distinct JSON Pointer paths collapse to the same flattened row. Only the last
            value is kept when creating or updating the workspace.
          </p>
        </div>
      </div>

      <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
        {collisions.map((collision, idx) => (
          <div
            key={`${collision.lang}-${collision.key}-${idx}`}
            className="rounded-lg border border-amber-500/30 bg-background/90 p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono font-semibold text-foreground truncate">
                  {collision.key}
                </span>
                {collision.lang && (
                  <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                    {collision.lang}
                  </span>
                )}
              </div>
              {collision.fileName && (
                <span className="text-[10px] text-muted-foreground font-mono truncate">
                  {collision.fileName}
                </span>
              )}
            </div>

            <div className="space-y-1">
              {collision.entries.map((entry, entryIdx) => {
                const isKept = entryIdx === collision.entries.length - 1;
                return (
                  <div
                    key={`${entry.pointer}-${entryIdx}`}
                    className="flex items-center justify-between gap-2 text-[11px] bg-muted/40 px-2 py-1 rounded border border-border/60"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <code className="font-mono text-foreground font-medium shrink-0">
                        {entry.pointer}
                      </code>
                      {!collision.fileName && entry.fileName && (
                        <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                          ({entry.fileName})
                        </span>
                      )}
                      <span className="text-muted-foreground truncate">
                        &ldquo;{entry.value}&rdquo;
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                        isKept
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-semibold'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {isKept ? 'kept' : 'overwritten'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

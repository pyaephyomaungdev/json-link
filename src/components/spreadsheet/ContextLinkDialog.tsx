import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { sanitizeContextUrl } from '@/lib/utils';

export interface ContextLinkDialogProps {
  contextUrlEdit: { key: string; value: string; error?: string; } | null;
  onUpdateContextUrl: ((key: string, contextUrl?: string) => void) | undefined;
  setContextUrlEdit: React.Dispatch<React.SetStateAction<{ key: string; value: string; error?: string; } | null>>;
}

/** Inline Context Link Edit Dialog */
export function ContextLinkDialog({
  contextUrlEdit,
  onUpdateContextUrl,
  setContextUrlEdit,
}: ContextLinkDialogProps) {
  return (
    <Dialog open={Boolean(contextUrlEdit)} onOpenChange={open => !open && setContextUrlEdit(null)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">Set Visual Context Link</DialogTitle>
          <DialogDescription className="text-xs font-mono truncate">
            {contextUrlEdit?.key}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2 text-xs">
          <label htmlFor="inline-context-url-input" className="text-xs font-medium text-foreground block">
            Figma / Screenshot URL (http:// or https://)
          </label>
          <Input
            id="inline-context-url-input"
            type="url"
            value={contextUrlEdit?.value ?? ''}
            onChange={e =>
              setContextUrlEdit(prev => (prev ? { ...prev, value: e.target.value, error: undefined } : null))
            }
            placeholder="https://figma.com/file/..."
            className="font-mono text-xs"
          />
          {contextUrlEdit?.error && (
            <p className="text-[11px] text-destructive font-medium">{contextUrlEdit.error}</p>
          )}
        </DialogBody>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (contextUrlEdit && onUpdateContextUrl) {
                onUpdateContextUrl(contextUrlEdit.key, undefined);
              }
              setContextUrlEdit(null);
            }}
            className="text-xs cursor-pointer"
          >
            Clear Link
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (!contextUrlEdit || !onUpdateContextUrl) return;
              const trimmed = contextUrlEdit.value.trim();
              if (!trimmed) {
                onUpdateContextUrl(contextUrlEdit.key, undefined);
                setContextUrlEdit(null);
                return;
              }
              const safe = sanitizeContextUrl(trimmed);
              if (!safe) {
                setContextUrlEdit(prev =>
                  prev ? { ...prev, error: 'Please enter a valid http:// or https:// URL.' } : null
                );
                return;
              }
              onUpdateContextUrl(contextUrlEdit.key, safe);
              setContextUrlEdit(null);
            }}
            className="text-xs cursor-pointer"
          >
            Save Link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

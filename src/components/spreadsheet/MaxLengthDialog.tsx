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

export interface MaxLengthDialogProps {
  maxLengthEdit: { key: string; value: string; } | null;
  onUpdateMaxLength: ((key: string, maxLength?: number) => void) | undefined;
  setMaxLengthEdit: React.Dispatch<React.SetStateAction<{ key: string; value: string; } | null>>;
}

/** Inline Max Length Edit Dialog */
export function MaxLengthDialog({
  maxLengthEdit,
  onUpdateMaxLength,
  setMaxLengthEdit,
}: MaxLengthDialogProps) {
  return (
    <Dialog open={Boolean(maxLengthEdit)} onOpenChange={open => !open && setMaxLengthEdit(null)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">Set Max Character Limit</DialogTitle>
          <DialogDescription className="text-xs font-mono truncate">
            {maxLengthEdit?.key}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2 text-xs">
          <label htmlFor="inline-max-length-input" className="text-xs font-medium text-foreground block">
            Max Characters (leave empty to remove limit)
          </label>
          <Input
            id="inline-max-length-input"
            type="number"
            min={1}
            value={maxLengthEdit?.value ?? ''}
            onChange={e =>
              setMaxLengthEdit(prev => (prev ? { ...prev, value: e.target.value } : null))
            }
            placeholder="e.g. 24"
            className="font-mono text-xs"
          />
        </DialogBody>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (maxLengthEdit && onUpdateMaxLength) {
                onUpdateMaxLength(maxLengthEdit.key, undefined);
              }
              setMaxLengthEdit(null);
            }}
            className="text-xs cursor-pointer"
          >
            Clear Limit
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (maxLengthEdit && onUpdateMaxLength) {
                const parsed = parseInt(maxLengthEdit.value.trim(), 10);
                onUpdateMaxLength(
                  maxLengthEdit.key,
                  Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
                );
              }
              setMaxLengthEdit(null);
            }}
            className="text-xs cursor-pointer"
          >
            Save Limit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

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

export interface RenameLanguageDialogProps {
  onRenameLanguage: ((oldLang: string, newLang: string) => void) | undefined;
  renameLangTarget: string | null;
  renameLangValue: string;
  setRenameLangTarget: React.Dispatch<React.SetStateAction<string | null>>;
  setRenameLangValue: React.Dispatch<React.SetStateAction<string>>;
}

/** Rename Language Column Modal */
export function RenameLanguageDialog({
  onRenameLanguage,
  renameLangTarget,
  renameLangValue,
  setRenameLangTarget,
  setRenameLangValue,
}: RenameLanguageDialogProps) {
  return (
    <Dialog
      open={Boolean(renameLangTarget)}
      onOpenChange={open => {
        if (!open) setRenameLangTarget(null);
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-foreground">
            Rename Language Column
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
            Change the column code for <code className="font-mono text-primary font-bold">{renameLangTarget?.toUpperCase()}</code> across the active project.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={e => {
            e.preventDefault();
            const trimmed = renameLangValue.trim().toLowerCase();
            if (
              renameLangTarget &&
              trimmed &&
              trimmed !== renameLangTarget.toLowerCase()
            ) {
              onRenameLanguage?.(renameLangTarget, trimmed);
            }
            setRenameLangTarget(null);
          }}
        >
          <DialogBody className="space-y-3 text-xs">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rename-lang-code-input" className="text-xs font-semibold text-foreground">
                Language Code:
              </label>
              <Input
                id="rename-lang-code-input"
                value={renameLangValue}
                onChange={e => setRenameLangValue(e.target.value)}
                placeholder="e.g. es, fr, ja, th"
                className="h-8 text-xs font-mono"
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRenameLangTarget(null)}
              className="h-8 text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                !renameLangValue.trim() ||
                renameLangValue.trim().toLowerCase() ===
                renameLangTarget?.toLowerCase()
              }
              className="h-8 text-xs font-semibold cursor-pointer"
            >
              Rename Column
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

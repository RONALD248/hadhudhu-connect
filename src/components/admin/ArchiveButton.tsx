import { useState } from 'react';
import { Trash2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';

interface ArchiveButtonProps {
  /** Called when the admin confirms. Should perform the archive mutation. */
  onConfirm: (reason: string) => Promise<void> | void;
  /** Human label for what's being archived, e.g. "payment", "pledge". */
  entityLabel: string;
  /** Optional short summary of the record (e.g. member + amount) shown in the dialog. */
  entitySummary?: string;
  /** Loading indicator from the mutation. */
  isPending?: boolean;
  /** Size of the trigger button. Defaults to icon. */
  size?: 'icon' | 'sm';
}

/**
 * Trash-icon button that opens a single confirmation dialog for Super Admin to
 * archive (soft-delete) a record with a reason. Renders nothing for non-admins.
 * Archived records are hidden from lists but preserved for audit — every action
 * is written to activity_logs by the database trigger.
 */
export function ArchiveButton({
  onConfirm,
  entityLabel,
  entitySummary,
  isPending,
  size = 'icon',
}: ArchiveButtonProps) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  if (user?.role !== 'super_admin') return null;

  const handleConfirm = async () => {
    await onConfirm(reason.trim());
    setReason('');
    setOpen(false);
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size={size}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
          aria-label={`Archive ${entityLabel}`}
          title={`Archive ${entityLabel}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive this {entityLabel}?</AlertDialogTitle>
          <AlertDialogDescription>
            {entitySummary && (
              <span className="block mb-2 font-medium text-foreground">{entitySummary}</span>
            )}
            This record will be hidden from lists and reports but kept in the audit trail.
            Add a short reason so this correction is traceable.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="archive-reason">Reason for correction</Label>
          <Textarea
            id="archive-reason"
            placeholder="e.g. Duplicate entry, wrong amount, recorded to wrong member…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleConfirm();
            }}
            disabled={isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Archiving…
              </>
            ) : (
              'Archive'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

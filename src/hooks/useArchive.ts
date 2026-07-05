import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

/**
 * Tables that support the is_deleted / deleted_reason soft-delete pattern.
 * The database trigger `log_soft_delete` writes to activity_logs on archive.
 */
export type ArchivableTable =
  | 'payments'
  | 'pledges'
  | 'events'
  | 'church_services'
  | 'attendance_records'
  | 'payment_confirmations';

interface ArchiveInput {
  id: string;
  reason: string;
}

/**
 * Super Admin soft-delete hook. Marks a row as archived and records the reason.
 * RLS ensures only super_admin can perform this update; the DB trigger logs it.
 */
export function useArchiveRecord(table: ArchivableTable, invalidateKeys: string[][]) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, reason }: ArchiveInput) => {
      const { error } = await supabase
        .from(table)
        .update({
          is_deleted: true,
          deleted_reason: reason || null,
        })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      invalidateKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
      toast({
        title: 'Record archived',
        description: 'The entry has been hidden and logged for audit.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Could not archive',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

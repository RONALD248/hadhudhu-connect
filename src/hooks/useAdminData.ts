import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export type AdminTable =
  | 'payments'
  | 'pledges'
  | 'payment_categories'
  | 'payment_confirmations'
  | 'profiles'
  | 'events'
  | 'church_services'
  | 'attendance_records'
  | 'departments';

export type AdminRow = Record<string, unknown> & { id: string };

/** Related query keys refreshed after an admin edit/delete. */
const RELATED_KEYS: Record<AdminTable, string[]> = {
  payments: ['payments', 'pledges', 'my_receipts', 'payment_confirmations'],
  pledges: ['pledges', 'payments'],
  payment_categories: ['payment_categories', 'payments', 'pledges'],
  payment_confirmations: ['payment_confirmations', 'my_receipts'],
  profiles: ['profiles'],
  events: ['events'],
  church_services: ['church_services', 'attendance'],
  attendance_records: ['attendance', 'church_services'],
  departments: ['departments', 'member_departments'],
};

export function useAdminTable(table: AdminTable, orderBy: string = 'created_at') {
  return useQuery({
    queryKey: ['admin_table', table],
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .order(orderBy, { ascending: false })
        .limit(500);

      if (error) throw error;
      return (data || []) as unknown as AdminRow[];
    },
  });
}

function useInvalidate(table: AdminTable) {
  const queryClient = useQueryClient();
  return () => {
    ['admin_table', ...RELATED_KEYS[table], 'activity_logs'].forEach((key) =>
      queryClient.invalidateQueries({ queryKey: [key] })
    );
  };
}

export function useAdminUpdateRow(table: AdminTable) {
  const invalidate = useInvalidate(table);
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Record<string, unknown> }) => {
      const { data, error } = await supabase
        .from(table)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .update(values as any)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: 'Record updated', description: 'The correction has been saved.' });
    },
    onError: (error: Error) =>
      toast({ title: 'Update failed', description: error.message, variant: 'destructive' }),
  });
}

export function useAdminDeleteRow(table: AdminTable) {
  const invalidate = useInvalidate(table);
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: 'Record deleted', description: 'The record was permanently removed.' });
    },
    onError: (error: Error) =>
      toast({ title: 'Delete failed', description: error.message, variant: 'destructive' }),
  });
}

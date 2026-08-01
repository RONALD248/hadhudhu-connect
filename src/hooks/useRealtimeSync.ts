import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Table -> react-query keys that must be refreshed when the table changes.
 */
const TABLE_QUERY_KEYS: Record<string, string[]> = {
  payments: ['payments', 'pledges', 'pledge_payments', 'my_receipts', 'payment_confirmations', 'activity_logs'],
  payment_confirmations: ['payment_confirmations', 'my_receipts', 'payments'],
  pledges: ['pledges', 'payments'],
  payment_categories: ['payment_categories'],
  payment_settings: ['payment_settings'],
  profiles: ['profiles'],
  user_roles: ['user_roles', 'profiles'],
  events: ['events'],
  church_services: ['church_services', 'attendance'],
  attendance_records: ['attendance', 'attendance_records', 'church_services'],
  departments: ['departments', 'member_departments'],
  member_departments: ['member_departments', 'departments'],
  activity_logs: ['activity_logs'],
};

/**
 * Subscribes once to postgres changes for every synced table and invalidates
 * the matching react-query caches so the whole app stays live.
 */
export function useRealtimeSync(enabled: boolean = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    const channel = supabase.channel('app-realtime-sync');

    Object.entries(TABLE_QUERY_KEYS).forEach(([table, keys]) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => {
          keys.forEach((key) => {
            queryClient.invalidateQueries({ queryKey: [key] });
          });
        }
      );
    });

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, enabled]);
}

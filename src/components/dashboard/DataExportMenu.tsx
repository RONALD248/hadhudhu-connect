import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { usePayments, usePledges, usePaymentCategories } from '@/hooks/usePayments';
import { useProfiles } from '@/hooks/useProfiles';
import { usePaymentConfirmations } from '@/hooks/usePaymentConfirmations';
import { exportTreasuryCSV, exportTreasuryXLSX } from '@/lib/treasuryExport';

interface DataExportMenuProps {
  filenamePrefix: string;
  label?: string;
}

export function DataExportMenu({ filenamePrefix, label = 'Export Data' }: DataExportMenuProps) {
  const { data: payments } = usePayments();
  const { data: pledges } = usePledges();
  const { data: confirmations } = usePaymentConfirmations();
  const { data: profiles } = useProfiles();
  const { data: categories } = usePaymentCategories();

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const input = {
      payments: payments || [],
      pledges: pledges || [],
      confirmations: confirmations || [],
      profiles: profiles || [],
      categories: categories || [],
    };
    try {
      if (kind === 'csv') exportTreasuryCSV(input, filenamePrefix);
      else exportTreasuryXLSX(input, filenamePrefix);
      toast.success(`Data exported as ${kind.toUpperCase()}`);
    } catch (e) {
      console.error(e);
      toast.error('Export failed');
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Download className="h-4 w-4" />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => handleExport('xlsx')} className="gap-2">
          <FileSpreadsheet className="h-4 w-4" />
          Excel (.xlsx)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleExport('csv')} className="gap-2">
          <FileText className="h-4 w-4" />
          CSV (.csv)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

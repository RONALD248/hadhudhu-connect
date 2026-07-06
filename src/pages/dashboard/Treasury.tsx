import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { TreasurerDashboard } from '@/components/dashboard/TreasurerDashboard';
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

export default function Treasury() {
  const { user } = useAuth();
  const { data: payments } = usePayments();
  const { data: pledges } = usePledges();
  const { data: confirmations } = usePaymentConfirmations();
  const { data: profiles } = useProfiles();
  const { data: categories } = usePaymentCategories();

  if (!user) return null;
  if (!['super_admin', 'treasurer'].includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const input = {
      payments: payments || [],
      pledges: pledges || [],
      confirmations: confirmations || [],
      profiles: profiles || [],
      categories: categories || [],
    };
    try {
      if (kind === 'csv') exportTreasuryCSV(input);
      else exportTreasuryXLSX(input);
      toast.success(`Treasury data exported as ${kind.toUpperCase()}`);
    } catch (e) {
      console.error(e);
      toast.error('Export failed');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="page-header flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Treasury</h1>
          <p className="page-subtitle">
            Financial oversight, verification workflow, pledges & collections
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="gap-2">
              <Download className="h-4 w-4" />
              Export Data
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
      </div>
      <TreasurerDashboard />
    </div>
  );
}

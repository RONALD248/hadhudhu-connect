import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { TreasurerDashboard } from '@/components/dashboard/TreasurerDashboard';

export default function Treasury() {
  const { user } = useAuth();

  if (!user) return null;

  const allowed = ['super_admin', 'treasurer'];
  if (!allowed.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">Treasury</h1>
        <p className="page-subtitle">
          Financial oversight, verification workflow, pledges & collections
        </p>
      </div>
      <TreasurerDashboard />
    </div>
  );
}

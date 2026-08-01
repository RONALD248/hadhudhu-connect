import { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageMeta } from '@/components/seo/PageMeta';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Loader2, Pencil, RotateCcw, Search, ShieldAlert, Trash2 } from 'lucide-react';
import {
  AdminRow,
  AdminTable,
  useAdminDeleteRow,
  useAdminTable,
  useAdminUpdateRow,
} from '@/hooks/useAdminData';

type FieldType = 'text' | 'number' | 'date' | 'datetime' | 'boolean';

interface FieldConfig {
  key: string;
  label: string;
  type: FieldType;
  readOnly?: boolean;
}

interface TableConfig {
  table: AdminTable;
  label: string;
  description: string;
  orderBy: string;
  fields: FieldConfig[];
  /** columns shown in the list */
  columns: string[];
  softDelete: boolean;
}

const TABLE_CONFIGS: TableConfig[] = [
  {
    table: 'payments',
    label: 'Payments',
    description: 'Correct amounts, dates, methods or references on any recorded contribution.',
    orderBy: 'payment_date',
    softDelete: true,
    columns: ['payment_date', 'amount', 'payment_method', 'reference_number', 'description'],
    fields: [
      { key: 'amount', label: 'Amount (KES)', type: 'number' },
      { key: 'payment_date', label: 'Payment date', type: 'date' },
      { key: 'payment_method', label: 'Payment method', type: 'text' },
      { key: 'reference_number', label: 'Reference number', type: 'text' },
      { key: 'description', label: 'Notes', type: 'text' },
      { key: 'category_id', label: 'Category ID', type: 'text' },
      { key: 'user_id', label: 'Member user ID', type: 'text' },
    ],
  },
  {
    table: 'pledges',
    label: 'Pledges',
    description: 'Adjust pledged or fulfilled amounts, due dates and status.',
    orderBy: 'created_at',
    softDelete: true,
    columns: ['amount', 'fulfilled_amount', 'status', 'due_date', 'description'],
    fields: [
      { key: 'amount', label: 'Pledged amount', type: 'number' },
      { key: 'fulfilled_amount', label: 'Fulfilled amount', type: 'number' },
      { key: 'status', label: 'Status', type: 'text' },
      { key: 'due_date', label: 'Due date', type: 'date' },
      { key: 'description', label: 'Description', type: 'text' },
    ],
  },
  {
    table: 'payment_confirmations',
    label: 'Confirmations',
    description: 'Fix receipt numbers or reset an approval that was recorded in error.',
    orderBy: 'created_at',
    softDelete: true,
    columns: ['receipt_number', 'status', 'treasurer_confirmed_at', 'secretary_confirmed_at'],
    fields: [
      { key: 'receipt_number', label: 'Receipt number', type: 'text' },
      { key: 'status', label: 'Status', type: 'text' },
      { key: 'treasurer_confirmed_at', label: 'Treasurer confirmed at', type: 'datetime' },
      { key: 'secretary_confirmed_at', label: 'Secretary confirmed at', type: 'datetime' },
    ],
  },
  {
    table: 'payment_categories',
    label: 'Categories',
    description: 'Rename categories, adjust targets or deactivate duplicates.',
    orderBy: 'created_at',
    softDelete: false,
    columns: ['name', 'code', 'target_amount', 'is_active'],
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'code', label: 'Code', type: 'text' },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'target_amount', label: 'Target amount', type: 'number' },
      { key: 'is_active', label: 'Active', type: 'boolean' },
    ],
  },
  {
    table: 'profiles',
    label: 'Members',
    description: 'Correct member details captured incorrectly during registration.',
    orderBy: 'created_at',
    softDelete: false,
    columns: ['first_name', 'last_name', 'phone', 'membership_number', 'is_active'],
    fields: [
      { key: 'first_name', label: 'First name', type: 'text' },
      { key: 'last_name', label: 'Last name', type: 'text' },
      { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'membership_number', label: 'Membership number', type: 'text' },
      { key: 'address', label: 'Address', type: 'text' },
      { key: 'occupation', label: 'Occupation', type: 'text' },
      { key: 'is_active', label: 'Active', type: 'boolean' },
    ],
  },
  {
    table: 'events',
    label: 'Events',
    description: 'Edit or remove events added by mistake.',
    orderBy: 'event_date',
    softDelete: true,
    columns: ['title', 'event_date', 'location', 'description'],
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'event_date', label: 'Date', type: 'date' },
      { key: 'start_time', label: 'Start time', type: 'text' },
      { key: 'end_time', label: 'End time', type: 'text' },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'description', label: 'Description', type: 'text' },
    ],
  },
  {
    table: 'church_services',
    label: 'Services',
    description: 'Correct service details used for attendance tracking.',
    orderBy: 'service_date',
    softDelete: true,
    columns: ['title', 'service_type', 'service_date', 'location'],
    fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'service_date', label: 'Date', type: 'date' },
      { key: 'start_time', label: 'Start time', type: 'text' },
      { key: 'end_time', label: 'End time', type: 'text' },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'description', label: 'Description', type: 'text' },
    ],
  },
  {
    table: 'attendance_records',
    label: 'Attendance',
    description: 'Remove or annotate check-ins recorded against the wrong member.',
    orderBy: 'checked_in_at',
    softDelete: true,
    columns: ['checked_in_at', 'user_id', 'service_id', 'notes'],
    fields: [
      { key: 'notes', label: 'Notes', type: 'text' },
      { key: 'checked_in_at', label: 'Checked in at', type: 'datetime' },
    ],
  },
  {
    table: 'departments',
    label: 'Departments',
    description: 'Rename departments or deactivate ones no longer in use.',
    orderBy: 'created_at',
    softDelete: false,
    columns: ['name', 'description', 'is_active'],
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'is_active', label: 'Active', type: 'boolean' },
    ],
  },
];

function formatCell(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const str = String(value);
  return str.length > 42 ? `${str.slice(0, 42)}…` : str;
}

function toInputValue(value: unknown, type: FieldType) {
  if (value === null || value === undefined) return '';
  if (type === 'datetime') {
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 16);
  }
  return String(value);
}

function TablePanel({ config }: { config: TableConfig }) {
  const { data, isLoading } = useAdminTable(config.table, config.orderBy);
  const updateRow = useAdminUpdateRow(config.table);
  const deleteRow = useAdminDeleteRow(config.table);

  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<AdminRow | null>(null);
  const [form, setForm] = useState<Record<string, string | boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<AdminRow | null>(null);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data || [])
      .filter((row) => (config.softDelete && !showArchived ? !row.is_deleted : true))
      .filter((row) => (term ? JSON.stringify(row).toLowerCase().includes(term) : true));
  }, [data, search, showArchived, config.softDelete]);

  const openEdit = (row: AdminRow) => {
    setEditing(row);
    const initial: Record<string, string | boolean> = {};
    config.fields.forEach((f) => {
      initial[f.key] = f.type === 'boolean' ? Boolean(row[f.key]) : toInputValue(row[f.key], f.type);
    });
    setForm(initial);
  };

  const handleSave = async () => {
    if (!editing) return;
    const values: Record<string, unknown> = {};
    config.fields.forEach((f) => {
      const raw = form[f.key];
      if (f.type === 'boolean') values[f.key] = Boolean(raw);
      else if (raw === '' || raw === undefined) values[f.key] = null;
      else if (f.type === 'number') values[f.key] = Number(raw);
      else if (f.type === 'datetime') values[f.key] = new Date(String(raw)).toISOString();
      else values[f.key] = raw;
    });
    await updateRow.mutateAsync({ id: editing.id, values });
    setEditing(null);
  };

  const handleArchiveToggle = async (row: AdminRow) => {
    await updateRow.mutateAsync({
      id: row.id,
      values: row.is_deleted
        ? { is_deleted: false, deleted_reason: null }
        : { is_deleted: true, deleted_reason: 'Archived by super admin' },
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{config.label}</CardTitle>
        <CardDescription>{config.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={`Search ${config.label.toLowerCase()}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={`Search ${config.label}`}
            />
          </div>
          {config.softDelete && (
            <Button
              variant={showArchived ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowArchived((v) => !v)}
            >
              {showArchived ? 'Showing archived' : 'Show archived'}
            </Button>
          )}
          <Badge variant="secondary">{rows.length} records</Badge>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">No records found.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  {config.columns.map((col) => (
                    <TableHead key={col}>{col.replace(/_/g, ' ')}</TableHead>
                  ))}
                  <TableHead className="w-[150px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} className={row.is_deleted ? 'opacity-60' : undefined}>
                    {config.columns.map((col) => (
                      <TableCell key={col}>{formatCell(row[col])}</TableCell>
                    ))}
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(row)}
                          aria-label="Edit record"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {config.softDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleArchiveToggle(row)}
                            aria-label={row.is_deleted ? 'Restore record' : 'Archive record'}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          onClick={() => setDeleteTarget(row)}
                          aria-label="Delete record permanently"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit {config.label.replace(/s$/, '')}</DialogTitle>
            <DialogDescription>
              Changes are saved immediately and recorded in the activity log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {config.fields.map((field) => (
              <div key={field.key} className="space-y-2">
                <Label htmlFor={`f-${field.key}`}>{field.label}</Label>
                {field.type === 'boolean' ? (
                  <Button
                    id={`f-${field.key}`}
                    type="button"
                    variant={form[field.key] ? 'default' : 'outline'}
                    onClick={() => setForm((p) => ({ ...p, [field.key]: !p[field.key] }))}
                  >
                    {form[field.key] ? 'Yes' : 'No'}
                  </Button>
                ) : (
                  <Input
                    id={`f-${field.key}`}
                    type={
                      field.type === 'number'
                        ? 'number'
                        : field.type === 'date'
                        ? 'date'
                        : field.type === 'datetime'
                        ? 'datetime-local'
                        : 'text'
                    }
                    value={String(form[field.key] ?? '')}
                    onChange={(e) => setForm((p) => ({ ...p, [field.key]: e.target.value }))}
                  />
                )}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={updateRow.isPending}>
              {updateRow.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this record permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the record from {config.label.toLowerCase()} for good. For financial data,
              archiving is usually safer because it preserves the audit trail.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deleteTarget) await deleteRow.mutateAsync(deleteTarget.id);
                setDeleteTarget(null);
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

export default function DataManagement() {
  const { user } = useAuth();

  if (!user) return null;
  if (user.role !== 'super_admin') return <Navigate to="/dashboard" replace />;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageMeta
        title="Data Management | Hadhudhu SDA Church"
        description="Super admin console to correct, archive or delete any record captured in the church management system."
        path="/dashboard/data-management"
      />

      <div className="page-header">
        <h1 className="page-title">Data Management</h1>
        <p className="page-subtitle">
          Correct, archive or permanently remove any record captured by any user.
        </p>
      </div>

      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="flex items-start gap-3 py-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 text-warning" />
          <p className="text-sm text-muted-foreground">
            Every change here is logged against your account. Prefer archiving over permanent
            deletion for financial records so the audit trail stays intact.
          </p>
        </CardContent>
      </Card>

      <Tabs defaultValue={TABLE_CONFIGS[0].table}>
        <TabsList className="flex h-auto flex-wrap justify-start">
          {TABLE_CONFIGS.map((c) => (
            <TabsTrigger key={c.table} value={c.table}>
              {c.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABLE_CONFIGS.map((c) => (
          <TabsContent key={c.table} value={c.table} className="mt-4">
            <TablePanel config={c} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Plus, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CatalogTable, StatusBadge } from "@/components/catalog-table";
import { hasPermission } from "@/lib/auth";
import { fetchBranches, fetchStaff, Branch, StaffMember } from "@/lib/staff";
import {
  DepartmentRecord,
  DepartmentPayload,
  CatalogStatus,
  fetchDepartments,
  createDepartment,
  updateDepartment,
  deactivateDepartment,
  reactivateDepartment,
} from "@/lib/catalogs";

export function DepartmentsTab() {
  const [rows, setRows] = useState<DepartmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("active");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [doctors, setDoctors] = useState<StaffMember[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DepartmentRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<DepartmentRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [perms, setPerms] = useState({ canCreate: false, canManage: false });
  useEffect(() => {
    setPerms({ canCreate: hasPermission("department:manage"), canManage: hasPermission("department:manage") });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    fetchBranches().then(setBranches).catch(() => {});
    fetchStaff({ role: "DOCTOR", status: "active", pageSize: 100 }).then((r) => setDoctors(r.data)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchDepartments(status, search));
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load departments.");
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDeactivateConfirmed = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      await deactivateDepartment(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate department.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (d: DepartmentRecord) => {
    try {
      await reactivateDepartment(d.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate department.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Departments</h3>
          <p className="text-sm text-muted-foreground">Clinical departments and their assigned head</p>
        </div>
        {perms.canCreate && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="self-start"
          >
            <Plus className="h-4 w-4 mr-2" /> Add Department
          </Button>
        )}
      </div>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name or code..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as CatalogStatus)}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All statuses</option>
          </select>
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
        <CatalogTable
          rows={rows}
          loading={loading}
          emptyLabel="No departments match these filters."
          canUpdate={perms.canManage}
          canDelete={perms.canManage}
          onEdit={(d) => {
            setEditing(d);
            setFormOpen(true);
          }}
          onDeactivate={setConfirmTarget}
          onReactivate={handleReactivate}
          columns={[
            {
              header: "Department",
              render: (d) => (
                <div>
                  <div className="font-medium">{d.name}</div>
                  <div className="text-xs text-muted-foreground font-mono">{d.code}</div>
                </div>
              ),
            },
            { header: "Head Doctor", render: (d) => d.headDoctor?.fullName ?? d.headDoctor?.username ?? "—", className: "text-muted-foreground" },
            { header: "Branch", render: (d) => d.branch?.name ?? "—", className: "text-muted-foreground" },
            { header: "Status", render: (d) => <StatusBadge isDeleted={d.isDeleted} /> },
          ]}
        />
      </Card>

      <DepartmentFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        branches={branches}
        doctors={doctors}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />

      <Dialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        title="Deactivate department?"
        maxWidth="max-w-sm"
      >
        {confirmTarget && (
          <div className="space-y-4">
            <p className="text-sm">
              Deactivate <span className="font-medium">{confirmTarget.name}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmTarget(null)} disabled={confirmBusy}>
                Cancel
              </Button>
              <Button onClick={handleDeactivateConfirmed} disabled={confirmBusy} variant="destructive">
                {confirmBusy ? "Deactivating..." : "Deactivate"}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function DepartmentFormDialog({
  open,
  onClose,
  editing,
  branches,
  doctors,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: DepartmentRecord | null;
  branches: Branch[];
  doctors: StaffMember[];
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [branchId, setBranchId] = useState("");
  const [headDoctorId, setHeadDoctorId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setCode(editing.code);
      setDescription(editing.description ?? "");
      setBranchId(editing.branchId ?? "");
      setHeadDoctorId(editing.headDoctorId ?? "");
    } else {
      setName("");
      setCode("");
      setDescription("");
      setBranchId(branches.find((b) => b.isPrimary)?.id ?? "");
      setHeadDoctorId("");
    }
    setFormError(null);
  }, [open, editing, branches]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload: DepartmentPayload = { name, code, description, branchId, headDoctorId };
      if (isEdit && editing) await updateDepartment(editing.id, payload);
      else await createDepartment(payload);
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save department.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit department" : "Add department"} maxWidth="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Name</label>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className={labelClass}>Code</label>
            <input className={inputClass} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Description</label>
            <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Branch</label>
            <select className={inputClass} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">Unassigned</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Head Doctor</label>
            <select className={inputClass} value={headDoctorId} onChange={(e) => setHeadDoctorId(e.target.value)}>
              <option value="">Unassigned</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName ?? d.username}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create department"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

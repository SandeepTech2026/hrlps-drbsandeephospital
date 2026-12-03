"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Pencil,
  UserX,
  UserCheck,
  KeyRound,
  AlertTriangle,
  RefreshCw,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { hasPermission } from "@/lib/auth";
import {
  StaffMember,
  StaffRole,
  ROLE_LABELS,
  STAFF_ROLES,
  Department,
  Branch,
  fetchStaff,
  fetchDepartments,
  fetchBranches,
  createStaffMember,
  updateStaffMember,
  deactivateStaffMember,
  reactivateStaffMember,
  resetStaffPassword,
  CreateStaffPayload,
  UpdateStaffPayload,
} from "@/lib/staff";

const PAGE_SIZE = 10;

export default function StaffPage() {
  const [rows, setRows] = useState<StaffMember[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<StaffRole | "">("");
  const [status, setStatus] = useState<"active" | "inactive" | "all">("active");

  const [departments, setDepartments] = useState<Department[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<StaffMember | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [tempPassword, setTempPassword] = useState<{ member: StaffMember; password: string } | null>(null);

  // Permission checks read localStorage, which doesn't exist during SSR.
  // Default to false (matching the server render) and resolve after mount so
  // the first client render doesn't disagree with the server's HTML.
  const [perms, setPerms] = useState({ canCreate: false, canUpdate: false, canDelete: false });
  useEffect(() => {
    setPerms({
      canCreate: hasPermission("staff:create"),
      canUpdate: hasPermission("staff:update"),
      canDelete: hasPermission("staff:delete"),
    });
  }, []);
  const { canCreate, canUpdate, canDelete } = perms;

  // Debounce the search box into the actual query param.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    fetchDepartments().then(setDepartments).catch(() => {});
    fetchBranches().then(setBranches).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStaff({ search, role, status, page, pageSize: PAGE_SIZE });
      setRows(res.data);
      setTotal(res.total);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load staff.");
    } finally {
      setLoading(false);
    }
  }, [search, role, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (m: StaffMember) => {
    setEditing(m);
    setFormOpen(true);
  };

  const handleDeactivateConfirmed = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      await deactivateStaffMember(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate staff member.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (m: StaffMember) => {
    try {
      await reactivateStaffMember(m.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate staff member.");
    }
  };

  const handleResetPassword = async (m: StaffMember) => {
    try {
      const res = await resetStaffPassword(m.id);
      setTempPassword({ member: m, password: res.temporaryPassword });
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reset password.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Staff Directory</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage doctors, receptionists, pharmacists and lab technicians
          </p>
        </div>
        {canCreate && (
          <Button onClick={openCreate} className="self-start">
            <Plus className="h-4 w-4 mr-2" /> Add Staff
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name, username or email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value as StaffRole | "");
              setPage(1);
            }}
            className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm"
          >
            <option value="">All roles</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as typeof status);
              setPage(1);
            }}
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
        {loading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">No staff members match these filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Staff</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m, i) => (
                  <motion.tr
                    key={m.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.02 }}
                    className="border-b border-border/60 last:border-0 hover:bg-accent/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                          {(m.fullName ?? m.username).slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium truncate">{m.fullName ?? m.username}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            @{m.username}
                            {m.specialization ? ` · ${m.specialization}` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RoleBadge role={m.role} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{m.department?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <div className="truncate max-w-[200px]">{m.email ?? "—"}</div>
                      <div className="text-xs">{m.phone ?? ""}</div>
                    </td>
                    <td className="px-4 py-3">
                      {m.isDeleted ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-500">
                          Inactive
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {canUpdate && (
                          <button
                            onClick={() => openEdit(m)}
                            title="Edit"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {canUpdate && (
                          <button
                            onClick={() => handleResetPassword(m)}
                            title="Reset password"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                        )}
                        {canDelete && !m.isDeleted && (
                          <button
                            onClick={() => setConfirmTarget(m)}
                            title="Deactivate"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        )}
                        {canUpdate && m.isDeleted && (
                          <button
                            onClick={() => handleReactivate(m)}
                            title="Reactivate"
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500 transition-colors"
                          >
                            <UserCheck className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {!loading && total > 0 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded-md border border-border disabled:opacity-40 hover:bg-accent transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded-md border border-border disabled:opacity-40 hover:bg-accent transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <StaffFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        departments={departments}
        branches={branches}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />

      <Dialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        title="Deactivate staff member?"
        description="They will be immediately signed out of all devices and won't be able to log in until reactivated."
        maxWidth="max-w-sm"
      >
        {confirmTarget && (
          <div className="space-y-4">
            <p className="text-sm">
              Deactivate <span className="font-medium">{confirmTarget.fullName ?? confirmTarget.username}</span>?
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

      <TempPasswordDialog data={tempPassword} onClose={() => setTempPassword(null)} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

const ROLE_TONES: Record<StaffRole, { text: string; bg: string }> = {
  DOCTOR: { text: "text-blue-500", bg: "bg-blue-500/10" },
  RECEPTIONIST: { text: "text-sky-500", bg: "bg-sky-500/10" },
  PHARMACIST: { text: "text-violet-500", bg: "bg-violet-500/10" },
  LAB_TECHNICIAN: { text: "text-orange-500", bg: "bg-orange-500/10" },
};

function RoleBadge({ role }: { role: StaffRole }) {
  const t = ROLE_TONES[role];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${t.bg} ${t.text}`}>
      {ROLE_LABELS[role]}
    </span>
  );
}

function TableSkeleton() {
  return (
    <div className="p-4 space-y-3 animate-pulse">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-12 rounded-lg bg-secondary" />
      ))}
    </div>
  );
}

function TempPasswordDialog({
  data,
  onClose,
}: {
  data: { member: StaffMember; password: string } | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [data]);

  const copy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard access denied — the password is still visible to copy manually
    }
  };

  return (
    <Dialog
      open={!!data}
      onClose={onClose}
      title="Password reset"
      description={data ? `New temporary password for ${data.member.fullName ?? data.member.username}` : undefined}
      maxWidth="max-w-sm"
    >
      {data && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary px-3 py-2.5 font-mono text-sm">
            <span className="truncate">{data.password}</span>
            <button
              onClick={copy}
              className="shrink-0 p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
              title="Copy"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            All active sessions for this account have been signed out. Share this password securely — it will not be
            shown again.
          </p>
          <div className="flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function StaffFormDialog({
  open,
  onClose,
  editing,
  departments,
  branches,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: StaffMember | null;
  departments: Department[];
  branches: Branch[];
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("DOCTOR");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setUsername(editing.username);
      setPassword("");
      setRole(editing.role);
      setFullName(editing.fullName ?? "");
      setEmail(editing.email ?? "");
      setPhone(editing.phone ?? "");
      setSpecialization(editing.specialization ?? "");
      setRegistrationNumber(editing.registrationNumber ?? "");
      setBranchId(editing.branchId ?? "");
      setDepartmentId(editing.departmentId ?? "");
    } else {
      setUsername("");
      setPassword("");
      setRole("DOCTOR");
      setFullName("");
      setEmail("");
      setPhone("");
      setSpecialization("");
      setRegistrationNumber("");
      setBranchId(branches.find((b) => b.isPrimary)?.id ?? "");
      setDepartmentId("");
    }
    setFormError(null);
  }, [open, editing, branches]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (isEdit && editing) {
        const payload: UpdateStaffPayload = {
          role,
          fullName,
          email,
          phone,
          specialization,
          registrationNumber: role === "DOCTOR" ? registrationNumber : "",
          branchId,
          departmentId,
        };
        await updateStaffMember(editing.id, payload);
      } else {
        if (password.length < 6) {
          setFormError("Password must be at least 6 characters");
          setSaving(false);
          return;
        }
        const payload: CreateStaffPayload = {
          username,
          password,
          role,
          fullName,
          email,
          phone,
          specialization,
          registrationNumber: role === "DOCTOR" ? registrationNumber : "",
          branchId,
          departmentId,
        };
        await createStaffMember(payload);
      }
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save staff member.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit staff member" : "Add staff member"}
      description={isEdit ? "Update role, department and contact details." : "Create a new staff account."}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Username</label>
            <input
              className={inputClass}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isEdit}
              required
              placeholder="e.g. dr.sharma"
            />
          </div>
          {!isEdit && (
            <div>
              <label className={labelClass}>Password</label>
              <input
                type="password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Min 6 characters"
              />
            </div>
          )}
          <div>
            <label className={labelClass}>Full name (as printed on receipts and prescriptions)</label>
            <input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={80} placeholder="e.g. Jane Sharma" />
          </div>
          <div>
            <label className={labelClass}>Role</label>
            <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Email</label>
            <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@hospital.com" />
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" />
          </div>
          {role === "DOCTOR" && (
            <div>
              <label className={labelClass}>Specialization</label>
              <input
                className={inputClass}
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="e.g. General Physician"
              />
            </div>
          )}
          {role === "DOCTOR" && (
            <div>
              <label className={labelClass}>Medical registration number (printed on prescriptions)</label>
              <input
                className={inputClass}
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                maxLength={60}
                placeholder="e.g. APMC 12345"
              />
            </div>
          )}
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
            <label className={labelClass}>Department</label>
            <select className={inputClass} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">Unassigned</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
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
            {saving ? (
              <span className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 animate-spin" /> Saving...
              </span>
            ) : isEdit ? (
              "Save changes"
            ) : (
              "Create staff"
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

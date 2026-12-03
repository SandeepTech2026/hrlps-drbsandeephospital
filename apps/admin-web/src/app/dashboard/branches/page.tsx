"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Plus, AlertTriangle, Star } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CatalogTable, StatusBadge } from "@/components/catalog-table";
import { hasPermission } from "@/lib/auth";
import { CatalogStatus } from "@/lib/catalogs";
import {
  BranchRecord,
  BranchPayload,
  fetchBranchesDirectory,
  createBranchRecord,
  updateBranchRecord,
  deactivateBranchRecord,
  reactivateBranchRecord,
} from "@/lib/branches";

export default function BranchesPage() {
  const [rows, setRows] = useState<BranchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("active");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<BranchRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [perms, setPerms] = useState({ canManage: false });
  useEffect(() => {
    setPerms({ canManage: hasPermission("branch:manage") });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchBranchesDirectory(status, search));
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load branches.");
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
    setError(null);
    try {
      await deactivateBranchRecord(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate branch.");
      setConfirmTarget(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (b: BranchRecord) => {
    try {
      await reactivateBranchRecord(b.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate branch.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Branches</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Hospital locations — one branch is always marked primary</p>
        </div>
        {perms.canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="self-start"
          >
            <Plus className="h-4 w-4 mr-2" /> Add Branch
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
          <select value={status} onChange={(e) => setStatus(e.target.value as CatalogStatus)} className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm">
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
          emptyLabel="No branches match these filters."
          canUpdate={perms.canManage}
          canDelete={perms.canManage}
          onEdit={(b) => {
            setEditing(b);
            setFormOpen(true);
          }}
          onDeactivate={setConfirmTarget}
          onReactivate={handleReactivate}
          columns={[
            {
              header: "Branch",
              render: (b) => (
                <div className="flex items-center gap-2">
                  {b.isPrimary && <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400 shrink-0" />}
                  <div>
                    <div className="font-medium">{b.name}</div>
                    <div className="text-xs text-muted-foreground font-mono">{b.code}</div>
                  </div>
                </div>
              ),
            },
            { header: "City", render: (b) => b.city ?? "—", className: "text-muted-foreground" },
            { header: "Phone", render: (b) => b.phone ?? "—", className: "text-muted-foreground" },
            { header: "Email", render: (b) => b.email ?? "—", className: "text-muted-foreground" },
            { header: "Status", render: (b) => <StatusBadge isDeleted={b.isDeleted} /> },
          ]}
        />
      </Card>

      <BranchFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />

      <Dialog open={!!confirmTarget} onClose={() => setConfirmTarget(null)} title="Deactivate branch?" maxWidth="max-w-sm">
        {confirmTarget && (
          <div className="space-y-4">
            {confirmTarget.isPrimary ? (
              <p className="text-sm text-destructive">
                <span className="font-medium">{confirmTarget.name}</span> is the primary branch and cannot be deactivated.
                Assign another branch as primary first.
              </p>
            ) : (
              <p className="text-sm">
                Deactivate <span className="font-medium">{confirmTarget.name}</span>?
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmTarget(null)} disabled={confirmBusy}>
                Cancel
              </Button>
              {!confirmTarget.isPrimary && (
                <Button onClick={handleDeactivateConfirmed} disabled={confirmBusy} variant="destructive">
                  {confirmBusy ? "Deactivating..." : "Deactivate"}
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function BranchFormDialog({
  open,
  onClose,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: BranchRecord | null;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setCode(editing.code);
      setCity(editing.city ?? "");
      setAddress(editing.address ?? "");
      setPhone(editing.phone ?? "");
      setEmail(editing.email ?? "");
      setIsPrimary(editing.isPrimary);
    } else {
      setName("");
      setCode("");
      setCity("");
      setAddress("");
      setPhone("");
      setEmail("");
      setIsPrimary(false);
    }
    setFormError(null);
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload: BranchPayload = { name, code, city, address, phone, email, isPrimary };
      if (isEdit && editing) await updateBranchRecord(editing.id, payload);
      else await createBranchRecord(payload);
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save branch.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit branch" : "Add branch"} maxWidth="max-w-lg">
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
          <div>
            <label className={labelClass}>City</label>
            <input className={inputClass} value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Address</label>
            <input className={inputClass} value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Email</label>
            <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              type="checkbox"
              id="isPrimary"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="h-4 w-4 rounded accent-primary cursor-pointer"
            />
            <label htmlFor="isPrimary" className="text-sm cursor-pointer">
              Set as primary branch
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create branch"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

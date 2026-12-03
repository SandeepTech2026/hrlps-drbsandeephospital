"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Plus, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CatalogTable, StatusBadge } from "@/components/catalog-table";
import { hasPermission } from "@/lib/auth";
import {
  LabTestRecord,
  LabTestPayload,
  CatalogStatus,
  fetchLabTests,
  createLabTest,
  updateLabTestRecord,
  deactivateLabTest,
  reactivateLabTest,
} from "@/lib/catalogs";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function LabTestsTab() {
  const [rows, setRows] = useState<LabTestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("active");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LabTestRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<LabTestRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [perms, setPerms] = useState({ canCreate: false, canUpdate: false, canDelete: false });
  useEffect(() => {
    setPerms({
      canCreate: hasPermission("labtest:create"),
      canUpdate: hasPermission("labtest:update"),
      canDelete: hasPermission("labtest:delete"),
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchLabTests(status, search));
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load lab tests.");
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
      await deactivateLabTest(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate lab test.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (t: LabTestRecord) => {
    try {
      await reactivateLabTest(t.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate lab test.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Lab Test Catalog</h3>
          <p className="text-sm text-muted-foreground">The one list of lab tests: what the doctor can order and what the lab bills. Changing a price here changes what is charged from the next bill.</p>
        </div>
        {perms.canCreate && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="self-start"
          >
            <Plus className="h-4 w-4 mr-2" /> Add Lab Test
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
          emptyLabel="No lab tests match these filters."
          canUpdate={perms.canUpdate}
          canDelete={perms.canDelete}
          onEdit={(t) => {
            setEditing(t);
            setFormOpen(true);
          }}
          onDeactivate={setConfirmTarget}
          onReactivate={handleReactivate}
          columns={[
            {
              header: "Test",
              render: (t) => (
                <div>
                  <div className="font-medium">{t.name}</div>
                  <div className="text-xs text-muted-foreground font-mono">{t.code}</div>
                </div>
              ),
            },
            { header: "Category", render: (t) => t.category ?? "—", className: "text-muted-foreground" },
            { header: "Sample", render: (t) => t.sampleType ?? "—", className: "text-muted-foreground" },
            { header: "Turnaround", render: (t) => (t.turnaroundHours ? `${t.turnaroundHours}h` : "—"), className: "text-muted-foreground" },
            { header: "Price", render: (t) => <span className="font-semibold text-primary">{inr.format(t.price)}</span> },
            { header: "Status", render: (t) => <StatusBadge isDeleted={t.isDeleted} /> },
          ]}
        />
      </Card>

      <LabTestFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />

      <Dialog open={!!confirmTarget} onClose={() => setConfirmTarget(null)} title="Deactivate lab test?" maxWidth="max-w-sm">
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

function LabTestFormDialog({
  open,
  onClose,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: LabTestRecord | null;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [sampleType, setSampleType] = useState("");
  const [unit, setUnit] = useState("");
  const [normalRange, setNormalRange] = useState("");
  const [price, setPrice] = useState("");
  const [turnaroundHours, setTurnaroundHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setCode(editing.code);
      setName(editing.name);
      setCategory(editing.category ?? "");
      setSampleType(editing.sampleType ?? "");
      setUnit(editing.unit ?? "");
      setNormalRange(editing.normalRange ?? "");
      setPrice(String(editing.price));
      setTurnaroundHours(editing.turnaroundHours ? String(editing.turnaroundHours) : "");
    } else {
      setCode("");
      setName("");
      setCategory("");
      setSampleType("");
      setUnit("");
      setNormalRange("");
      setPrice("");
      setTurnaroundHours("");
    }
    setFormError(null);
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload: LabTestPayload = {
        code,
        name,
        category,
        sampleType,
        unit,
        normalRange,
        price: Number(price),
        turnaroundHours: turnaroundHours ? Number(turnaroundHours) : undefined,
      };
      if (isEdit && editing) await updateLabTestRecord(editing.id, payload);
      else await createLabTest(payload);
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save lab test.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit lab test" : "Add lab test"} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Code</label>
            <input className={inputClass} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required disabled={isEdit} />
          </div>
          <div>
            <label className={labelClass}>Name</label>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className={labelClass}>Category</label>
            <input className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Hematology" />
          </div>
          <div>
            <label className={labelClass}>Sample Type</label>
            <input className={inputClass} value={sampleType} onChange={(e) => setSampleType(e.target.value)} placeholder="Blood" />
          </div>
          <div>
            <label className={labelClass}>Unit</label>
            <input className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Normal Range</label>
            <input className={inputClass} value={normalRange} onChange={(e) => setNormalRange(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Price (₹)</label>
            <input type="number" min="0" step="1" className={inputClass} value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
          <div>
            <label className={labelClass}>Turnaround (hours)</label>
            <input type="number" min="0" step="1" className={inputClass} value={turnaroundHours} onChange={(e) => setTurnaroundHours(e.target.value)} />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create lab test"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

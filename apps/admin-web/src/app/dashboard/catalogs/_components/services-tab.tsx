"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Plus, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CatalogTable, StatusBadge } from "@/components/catalog-table";
import { hasPermission } from "@/lib/auth";
import {
  ServiceRecord,
  ServicePayload,
  ServiceType,
  SERVICE_TYPE_LABELS,
  CatalogStatus,
  fetchServices,
  createService,
  updateServiceRecord,
  deactivateService,
  reactivateService,
} from "@/lib/catalogs";

// Lab tests are kept on the Lab Tests tab (the one list of lab tests), so
// they are neither listed nor offered as a type here.
const SERVICE_TYPES = (Object.keys(SERVICE_TYPE_LABELS) as ServiceType[]).filter((t) => t !== "LAB_TEST");
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function ServicesTab() {
  const [rows, setRows] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("active");
  const [type, setType] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ServiceRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [perms, setPerms] = useState({ canCreate: false, canUpdate: false, canDelete: false });
  useEffect(() => {
    setPerms({
      canCreate: hasPermission("service:create"),
      canUpdate: hasPermission("service:update"),
      canDelete: hasPermission("service:delete"),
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
      setRows((await fetchServices(status, search, type)).filter((s) => s.type !== "LAB_TEST"));
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load services.");
    } finally {
      setLoading(false);
    }
  }, [status, search, type]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDeactivateConfirmed = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      await deactivateService(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate service.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (s: ServiceRecord) => {
    try {
      await reactivateService(s.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate service.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Services</h3>
          <p className="text-sm text-muted-foreground">Billable services: consultations, procedures, scans and other charges. Lab tests are on the Lab Tests tab.</p>
        </div>
        {perms.canCreate && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="self-start"
          >
            <Plus className="h-4 w-4 mr-2" /> Add Service
          </Button>
        )}
      </div>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select value={type} onChange={(e) => setType(e.target.value)} className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm">
            <option value="">All types</option>
            {SERVICE_TYPES.map((t) => (
              <option key={t} value={t}>
                {SERVICE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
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
          emptyLabel="No services match these filters."
          canUpdate={perms.canUpdate}
          canDelete={perms.canDelete}
          onEdit={(s) => {
            setEditing(s);
            setFormOpen(true);
          }}
          onDeactivate={setConfirmTarget}
          onReactivate={handleReactivate}
          columns={[
            { header: "Service", render: (s) => <span className="font-medium">{s.name}</span> },
            {
              header: "Type",
              render: (s) => <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-accent">{SERVICE_TYPE_LABELS[s.type]}</span>,
            },
            { header: "Price", render: (s) => <span className="font-semibold text-primary">{inr.format(s.price)}</span> },
            { header: "Status", render: (s) => <StatusBadge isDeleted={s.isDeleted} /> },
          ]}
        />
      </Card>

      <ServiceFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />

      <Dialog open={!!confirmTarget} onClose={() => setConfirmTarget(null)} title="Deactivate service?" maxWidth="max-w-sm">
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

function ServiceFormDialog({
  open,
  onClose,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: ServiceRecord | null;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;
  const [name, setName] = useState("");
  const [type, setType] = useState<ServiceType>("OP_CONSULTATION");
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setType(editing.type);
      setPrice(String(editing.price));
    } else {
      setName("");
      setType("OP_CONSULTATION");
      setPrice("");
    }
    setFormError(null);
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload: ServicePayload = { name, type, price: Number(price) };
      if (isEdit && editing) await updateServiceRecord(editing.id, payload);
      else await createService(payload);
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save service.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit service" : "Add service"} maxWidth="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
          </div>
        )}
        <div>
          <label className={labelClass}>Name</label>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className={labelClass}>Type</label>
          <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as ServiceType)}>
            {SERVICE_TYPES.map((t) => (
              <option key={t} value={t}>
                {SERVICE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Price (₹)</label>
          <input type="number" min="0" step="1" className={inputClass} value={price} onChange={(e) => setPrice(e.target.value)} required />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create service"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

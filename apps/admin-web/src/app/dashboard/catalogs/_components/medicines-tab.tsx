"use client";

import { formatDate } from "@hrlps/ui";
import { useCallback, useEffect, useState } from "react";
import { Search, Plus, AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CatalogTable, StatusBadge } from "@/components/catalog-table";
import { hasPermission } from "@/lib/auth";
import {
  MedicineRecord,
  MedicinePayload,
  CreateMedicinePayload,
  CatalogStatus,
  fetchMedicinesDirectory,
  createMedicine,
  updateMedicineRecord,
  deactivateMedicine,
  reactivateMedicine,
} from "@/lib/catalogs";

const PAGE_SIZE = 10;
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function MedicinesTab() {
  const [rows, setRows] = useState<MedicineRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("active");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MedicineRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<MedicineRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [perms, setPerms] = useState({ canCreate: false, canUpdate: false, canDelete: false });
  useEffect(() => {
    setPerms({
      canCreate: hasPermission("medicine:create"),
      canUpdate: hasPermission("medicine:update"),
      canDelete: hasPermission("medicine:delete"),
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMedicinesDirectory({ search, status, page, pageSize: PAGE_SIZE });
      setRows(res.data);
      setTotal(res.total);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load medicines.");
    } finally {
      setLoading(false);
    }
  }, [search, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleDeactivateConfirmed = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      await deactivateMedicine(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate medicine.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (m: MedicineRecord) => {
    try {
      await reactivateMedicine(m.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate medicine.");
    }
  };

  const isLowStock = (m: MedicineRecord) => m.stockQuantity <= (m.reorderLevel ?? 10);
  const isExpired = (m: MedicineRecord) => new Date(m.expiryDate) < new Date();

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Medicines</h3>
          <p className="text-sm text-muted-foreground">Pharmacy catalog: pricing, stock and expiry</p>
        </div>
        {perms.canCreate && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="self-start"
          >
            <Plus className="h-4 w-4 mr-2" /> Add Medicine
          </Button>
        )}
      </div>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name, code or batch..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as CatalogStatus);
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
        <CatalogTable
          rows={rows}
          loading={loading}
          emptyLabel="No medicines match these filters."
          canUpdate={perms.canUpdate}
          canDelete={perms.canDelete}
          onEdit={(m) => {
            setEditing(m);
            setFormOpen(true);
          }}
          onDeactivate={setConfirmTarget}
          onReactivate={handleReactivate}
          columns={[
            {
              header: "Medicine",
              render: (m) => (
                <div>
                  <div className="font-medium">{m.name}</div>
                  <div className="text-xs text-muted-foreground font-mono">{m.medicineCode ?? "—"}</div>
                </div>
              ),
            },
            {
              header: "Stock",
              render: (m) => (
                <span className={isLowStock(m) ? "font-semibold text-orange-500" : ""}>
                  {m.stockQuantity} {isLowStock(m) && "⚠"}
                </span>
              ),
            },
            {
              header: "Expiry",
              render: (m) => (
                <span className={isExpired(m) ? "font-semibold text-rose-500" : "text-muted-foreground"}>
                  {formatDate(m.expiryDate)}
                </span>
              ),
            },
            { header: "Price", render: (m) => <span className="font-semibold text-primary">{inr.format(m.sellingPrice)}</span> },
            { header: "Status", render: (m) => <StatusBadge isDeleted={m.isDeleted} /> },
          ]}
        />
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

      <MedicineFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />

      <Dialog open={!!confirmTarget} onClose={() => setConfirmTarget(null)} title="Deactivate medicine?" maxWidth="max-w-sm">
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

function MedicineFormDialog({
  open,
  onClose,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: MedicineRecord | null;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [stockQuantity, setStockQuantity] = useState("");
  const [reorderLevel, setReorderLevel] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setCategory(editing.category ?? "");
      setManufacturer(editing.manufacturer ?? "");
      setPurchasePrice(String(editing.purchasePrice));
      setSellingPrice(String(editing.sellingPrice));
      setStockQuantity(String(editing.stockQuantity));
      setReorderLevel(editing.reorderLevel ? String(editing.reorderLevel) : "");
      setBatchNumber(editing.batchNumber);
      setExpiryDate(editing.expiryDate.slice(0, 10));
    } else {
      setName("");
      setCategory("");
      setManufacturer("");
      setPurchasePrice("");
      setSellingPrice("");
      setStockQuantity("");
      setReorderLevel("");
      setBatchNumber("");
      setExpiryDate("");
    }
    setFormError(null);
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (isEdit && editing) {
        const payload: MedicinePayload = {
          name,
          category,
          manufacturer,
          purchasePrice: Number(purchasePrice),
          sellingPrice: Number(sellingPrice),
          stockQuantity: Number(stockQuantity),
          reorderLevel: reorderLevel ? Number(reorderLevel) : undefined,
          batchNumber,
          expiryDate,
        };
        await updateMedicineRecord(editing.id, payload);
      } else {
        const payload: CreateMedicinePayload = {
          name,
          purchasePrice: Number(purchasePrice),
          sellingPrice: Number(sellingPrice),
          stockQuantity: Number(stockQuantity),
          batchNumber,
          expiryDate,
        };
        await createMedicine(payload);
      }
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save medicine.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit medicine" : "Add medicine"} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Name</label>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          {isEdit && (
            <>
              <div>
                <label className={labelClass}>Category</label>
                <input className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Manufacturer</label>
                <input className={inputClass} value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} />
              </div>
            </>
          )}
          <div>
            <label className={labelClass}>Purchase Price (₹)</label>
            <input type="number" min="0" step="0.01" className={inputClass} value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} required />
          </div>
          <div>
            <label className={labelClass}>Selling Price (₹)</label>
            <input type="number" min="0" step="0.01" className={inputClass} value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} required />
          </div>
          <div>
            <label className={labelClass}>Stock Quantity</label>
            <input type="number" min="0" step="1" className={inputClass} value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} required />
          </div>
          {isEdit && (
            <div>
              <label className={labelClass}>Reorder Level</label>
              <input type="number" min="0" step="1" className={inputClass} value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} />
            </div>
          )}
          <div>
            <label className={labelClass}>Batch Number</label>
            <input className={inputClass} value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} required />
          </div>
          <div>
            <label className={labelClass}>Expiry Date</label>
            <input type="date" className={inputClass} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} required />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create medicine"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

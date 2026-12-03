"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Plus, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CatalogTable, StatusBadge } from "@/components/catalog-table";
import { hasPermission } from "@/lib/auth";
import { CatalogStatus } from "@/lib/catalogs";
import {
  NotificationTemplateRecord,
  TemplatePayload,
  NotificationChannel,
  NOTIFICATION_CHANNELS,
  fetchTemplates,
  createTemplateRecord,
  updateTemplateRecord,
  deactivateTemplateRecord,
  reactivateTemplateRecord,
} from "@/lib/notifications";

const CHANNEL_TONES: Record<NotificationChannel, string> = {
  SMS: "bg-sky-500/10 text-sky-500",
  WHATSAPP: "bg-emerald-500/10 text-emerald-500",
  EMAIL: "bg-violet-500/10 text-violet-500",
};

export function TemplatesTab() {
  const [rows, setRows] = useState<NotificationTemplateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CatalogStatus>("active");
  const [channel, setChannel] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationTemplateRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<NotificationTemplateRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [perms, setPerms] = useState({ canManage: false });
  useEffect(() => {
    setPerms({ canManage: hasPermission("notification:manage") });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchTemplates(status, search, channel));
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load templates.");
    } finally {
      setLoading(false);
    }
  }, [status, search, channel]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDeactivateConfirmed = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      await deactivateTemplateRecord(confirmTarget.id);
      setConfirmTarget(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to deactivate template.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleReactivate = async (t: NotificationTemplateRecord) => {
    try {
      await reactivateTemplateRecord(t.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to reactivate template.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-muted-foreground">Reusable message templates for SMS, WhatsApp and email</p>
        {perms.canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="self-start"
          >
            <Plus className="h-4 w-4 mr-2" /> Add Template
          </Button>
        )}
      </div>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name or key..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary outline-none text-sm">
            <option value="">All channels</option>
            {NOTIFICATION_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c}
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
          emptyLabel="No templates match these filters."
          canUpdate={perms.canManage}
          canDelete={perms.canManage}
          onEdit={(t) => {
            setEditing(t);
            setFormOpen(true);
          }}
          onDeactivate={setConfirmTarget}
          onReactivate={handleReactivate}
          columns={[
            {
              header: "Template",
              render: (t) => (
                <div>
                  <div className="font-medium">{t.name}</div>
                  <div className="text-xs text-muted-foreground font-mono">{t.key}</div>
                </div>
              ),
            },
            {
              header: "Channel",
              render: (t) => <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${CHANNEL_TONES[t.channel]}`}>{t.channel}</span>,
            },
            { header: "Body", render: (t) => <span className="text-muted-foreground line-clamp-1 max-w-xs block">{t.body}</span> },
            { header: "Status", render: (t) => <StatusBadge isDeleted={t.isDeleted} /> },
          ]}
        />
      </Card>

      <TemplateFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />

      <Dialog open={!!confirmTarget} onClose={() => setConfirmTarget(null)} title="Deactivate template?" maxWidth="max-w-sm">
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

function TemplateFormDialog({
  open,
  onClose,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: NotificationTemplateRecord | null;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!editing;
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [channel, setChannel] = useState<NotificationChannel>("SMS");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setKey(editing.key);
      setChannel(editing.channel);
      setSubject(editing.subject ?? "");
      setBody(editing.body);
    } else {
      setName("");
      setKey("");
      setChannel("SMS");
      setSubject("");
      setBody("");
    }
    setFormError(null);
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload: TemplatePayload = { name, key, channel, subject, body };
      if (isEdit && editing) await updateTemplateRecord(editing.id, payload);
      else await createTemplateRecord(payload);
      await onSaved();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || "Failed to save template.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all";
  const labelClass = "text-xs font-medium text-muted-foreground mb-1 block";

  return (
    <Dialog open={open} onClose={onClose} title={isEdit ? "Edit template" : "Add template"} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Name</label>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required placeholder="Appointment Reminder" />
          </div>
          <div>
            <label className={labelClass}>Key</label>
            <input
              className={`${inputClass} font-mono`}
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase().replace(/\s+/g, "_"))}
              required
              disabled={isEdit}
              placeholder="APPOINTMENT_REMINDER"
            />
          </div>
          <div>
            <label className={labelClass}>Channel</label>
            <select className={inputClass} value={channel} onChange={(e) => setChannel(e.target.value as NotificationChannel)}>
              {NOTIFICATION_CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {channel === "EMAIL" && (
            <div>
              <label className={labelClass}>Subject</label>
              <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className={labelClass}>Body</label>
            <textarea
              className={`${inputClass} h-24 py-2`}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              placeholder="Hi {{patientName}}, your appointment is on {{date}} at {{time}}."
            />
            <p className="text-xs text-muted-foreground mt-1">Use {"{{placeholder}}"} tokens for dynamic values.</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create template"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

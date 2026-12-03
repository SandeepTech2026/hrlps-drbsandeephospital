"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, AlertTriangle, Lock, Save, RotateCcw, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/lib/auth";
import { ROLE_LABELS, StaffRole } from "@/lib/staff";
import { PermissionEntry, fetchPermissionCatalog, fetchRoleMatrix, updateRolePermissionsApi } from "@/lib/rbac";

const ALL_ROLES = ["SUPER_ADMIN", "DOCTOR", "RECEPTIONIST", "PHARMACIST", "LAB_TECHNICIAN"] as const;
type AnyRole = (typeof ALL_ROLES)[number];

const ROLE_DISPLAY: Record<AnyRole, string> = {
  SUPER_ADMIN: "Owner",
  ...ROLE_LABELS,
} as Record<AnyRole, string>;

export default function RolesPage() {
  const [catalog, setCatalog] = useState<PermissionEntry[]>([]);
  const [serverMatrix, setServerMatrix] = useState<Record<string, string[]>>({});
  const [pending, setPending] = useState<Record<string, Set<string>>>({});
  const [editableRoles, setEditableRoles] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const [canManage, setCanManage] = useState(false);
  useEffect(() => {
    setCanManage(hasPermission("role:manage"));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cat, mat] = await Promise.all([fetchPermissionCatalog(), fetchRoleMatrix()]);
      setCatalog(cat);
      setServerMatrix(mat.matrix);
      setEditableRoles(mat.editableRoles);
      const next: Record<string, Set<string>> = {};
      for (const role of mat.editableRoles) next[role] = new Set(mat.matrix[role] ?? []);
      setPending(next);
    } catch (err: any) {
      setError(err?.response?.data?.error || "Unable to load roles and permissions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? catalog.filter((p) => p.key.toLowerCase().includes(q) || p.module.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q))
      : catalog;
    const byModule = new Map<string, PermissionEntry[]>();
    for (const p of filtered) {
      if (!byModule.has(p.module)) byModule.set(p.module, []);
      byModule.get(p.module)!.push(p);
    }
    return [...byModule.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [catalog, search]);

  const dirtyRoles = useMemo(() => {
    return editableRoles.filter((role) => {
      const server = new Set(serverMatrix[role] ?? []);
      const local = pending[role] ?? new Set();
      if (server.size !== local.size) return true;
      for (const k of local) if (!server.has(k)) return true;
      return false;
    });
  }, [editableRoles, serverMatrix, pending]);

  const toggle = (role: string, key: string) => {
    setPending((prev) => {
      const next = { ...prev };
      const set = new Set(next[role]);
      if (set.has(key)) set.delete(key);
      else set.add(key);
      next[role] = set;
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await Promise.all(dirtyRoles.map((role) => updateRolePermissionsApi(role, [...pending[role]])));
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to save role permissions.");
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    const next: Record<string, Set<string>> = {};
    for (const role of editableRoles) next[role] = new Set(serverMatrix[role] ?? []);
    setPending(next);
  };

  if (!loading && !canManage) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="h-14 w-14 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <Lock className="h-7 w-7 text-destructive" />
        </div>
        <h3 className="text-lg font-semibold">Restricted</h3>
        <p className="text-muted-foreground text-sm mt-1">Only the hospital owner can manage roles and permissions.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Roles &amp; Permissions</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Control what each role can see and do. Changes apply to new logins immediately, and to signed-in
          sessions on their next token refresh.
        </p>
      </div>

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardContent className="p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by permission, module or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
            />
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3 animate-pulse">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-10 rounded-lg bg-secondary" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground sticky top-0 bg-card z-10">
                  <th className="px-4 py-3 min-w-[280px]">Permission</th>
                  {ALL_ROLES.map((role) => (
                    <th key={role} className="px-3 py-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        {role === "SUPER_ADMIN" && <Lock className="h-3 w-3" />}
                        {ROLE_DISPLAY[role]}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grouped.length === 0 ? (
                  <tr>
                    <td colSpan={ALL_ROLES.length + 1} className="py-12 text-center text-muted-foreground text-sm">
                      No permissions match this search.
                    </td>
                  </tr>
                ) : (
                  grouped.map(([module, perms]) => (
                    <FragmentGroup key={module} module={module} perms={perms} pending={pending} editableRoles={editableRoles} toggle={toggle} />
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {dirtyRoles.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 md:left-64 border-t border-border bg-card/95 backdrop-blur-sm px-6 py-4 flex items-center justify-between shadow-lg z-30">
          <div className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span className="font-medium">
              Unsaved changes for {dirtyRoles.length} role{dirtyRoles.length > 1 ? "s" : ""}
            </span>
            <span className="text-muted-foreground">({dirtyRoles.map((r) => ROLE_DISPLAY[r as AnyRole]).join(", ")})</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleDiscard} disabled={saving}>
              <RotateCcw className="h-4 w-4 mr-2" /> Discard
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              <Save className="h-4 w-4 mr-2" /> {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentGroup({
  module,
  perms,
  pending,
  editableRoles,
  toggle,
}: {
  module: string;
  perms: PermissionEntry[];
  pending: Record<string, Set<string>>;
  editableRoles: string[];
  toggle: (role: string, key: string) => void;
}) {
  return (
    <>
      <tr className="bg-accent/30">
        <td colSpan={ALL_ROLES.length + 1} className="px-4 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          {module}
        </td>
      </tr>
      {perms.map((p) => (
        <tr key={p.id} className="border-b border-border/60 last:border-0 hover:bg-accent/20 transition-colors">
          <td className="px-4 py-2.5">
            <div className="font-mono text-xs font-medium">{p.key}</div>
            {p.description && <div className="text-xs text-muted-foreground">{p.description}</div>}
          </td>
          {ALL_ROLES.map((role) => (
            <td key={role} className="px-3 py-2.5 text-center">
              {role === "SUPER_ADMIN" ? (
                <input type="checkbox" checked disabled className="h-4 w-4 rounded accent-muted-foreground cursor-not-allowed opacity-60" />
              ) : editableRoles.includes(role) ? (
                <input
                  type="checkbox"
                  checked={pending[role]?.has(p.key) ?? false}
                  onChange={() => toggle(role, p.key)}
                  className="h-4 w-4 rounded accent-primary cursor-pointer"
                />
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

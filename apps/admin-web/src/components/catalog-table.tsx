"use client";

import { ReactNode } from "react";
import { motion } from "framer-motion";
import { Pencil, XCircle, CheckCircle2 } from "lucide-react";

export function StatusBadge({ isDeleted }: { isDeleted: boolean }) {
  return isDeleted ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-500">
      Inactive
    </span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500">
      Active
    </span>
  );
}

export interface CatalogColumn<T> {
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
}

interface CatalogTableProps<T extends { id: string; isDeleted: boolean }> {
  rows: T[];
  loading: boolean;
  columns: CatalogColumn<T>[];
  emptyLabel: string;
  canUpdate: boolean;
  canDelete: boolean;
  onEdit?: (row: T) => void;
  onDeactivate?: (row: T) => void;
  onReactivate?: (row: T) => void;
}

export function CatalogTable<T extends { id: string; isDeleted: boolean }>({
  rows,
  loading,
  columns,
  emptyLabel,
  canUpdate,
  canDelete,
  onEdit,
  onDeactivate,
  onReactivate,
}: CatalogTableProps<T>) {
  if (loading) {
    return (
      <div className="p-4 space-y-3 animate-pulse">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-12 rounded-lg bg-secondary" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <div className="py-16 text-center text-muted-foreground text-sm">{emptyLabel}</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
            {columns.map((col) => (
              <th key={col.header} className="px-4 py-3">
                {col.header}
              </th>
            ))}
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <motion.tr
              key={row.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.02 }}
              className="border-b border-border/60 last:border-0 hover:bg-accent/40 transition-colors"
            >
              {columns.map((col) => (
                <td key={col.header} className={`px-4 py-3 ${col.className ?? ""}`}>
                  {col.render(row)}
                </td>
              ))}
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-1">
                  {canUpdate && onEdit && (
                    <button
                      onClick={() => onEdit(row)}
                      title="Edit"
                      className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                  {canDelete && !row.isDeleted && onDeactivate && (
                    <button
                      onClick={() => onDeactivate(row)}
                      title="Deactivate"
                      className="p-1.5 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  )}
                  {canUpdate && row.isDeleted && onReactivate && (
                    <button
                      onClick={() => onReactivate(row)}
                      title="Reactivate"
                      className="p-1.5 rounded-md text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500 transition-colors"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </td>
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

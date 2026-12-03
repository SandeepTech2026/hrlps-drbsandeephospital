"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { api } from "@/lib/api";

export interface PatientOption {
  id: string;
  firstName: string;
  lastName: string;
  patientCode: string;
  mobile: string;
}

// Debounced search-select for picking a patient in scheduling forms.
// Uses the legacy flat-array GET /patients?query= endpoint (the same one
// OP registration already relies on) rather than the paginated directory.
export function PatientPicker({
  value,
  onChange,
  placeholder = "Search patient by name, code or mobile...",
}: {
  value: PatientOption | null;
  onChange: (patient: PatientOption | null) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PatientOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get<PatientOption[]>("/patients", { params: { query } });
        setResults(res.data);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  if (value) {
    return (
      <div className="flex items-center justify-between h-10 px-3 rounded-lg bg-input/50 border border-border text-sm">
        <span className="truncate">
          {value.firstName} {value.lastName}{" "}
          <span className="text-muted-foreground font-mono text-xs">({value.patientCode})</span>
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="text-muted-foreground hover:text-foreground shrink-0"
          aria-label="Clear selected patient"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={placeholder}
          className="w-full h-10 pl-9 pr-3 rounded-lg bg-input/50 border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all"
        />
      </div>
      {open && query.trim() && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-border bg-card shadow-lg max-h-60 overflow-y-auto">
          {loading ? (
            <div className="p-3 text-sm text-muted-foreground">Searching...</div>
          ) : results.length === 0 ? (
            <div className="p-3 text-sm text-muted-foreground">No patients found.</div>
          ) : (
            results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onChange(p);
                  setQuery("");
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors"
              >
                <div className="font-medium">
                  {p.firstName} {p.lastName}
                </div>
                <div className="text-xs text-muted-foreground">
                  {p.patientCode} · {p.mobile}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

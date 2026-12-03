"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, Button, Input, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Skeleton } from "@hrlps/ui";
import { Search, UserPlus, User as UserIcon } from "lucide-react";
import { api } from "@/lib/api";

interface Patient {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  gender: string;
  mobile: string;
  dateOfBirth: string;
}

function useDebounced<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value);
  useMemo(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return debounced;
}

export default function PatientSearchPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 350);

  const { data: patients, isLoading } = useQuery<Patient[]>({
    queryKey: ["patients", "search", debouncedQuery],
    queryFn: async () => (await api.get(`/patients${debouncedQuery ? `?query=${encodeURIComponent(debouncedQuery)}` : ""}`)).data,
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Patients</h2>
          <p className="text-muted-foreground text-sm mt-1">Search the existing patient directory</p>
        </div>
        <Button className="gap-2" onClick={() => router.push("/dashboard/patients/register")}>
          <UserPlus className="h-4 w-4" />
          New Patient
        </Button>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Search className="h-5 w-5 text-primary" />
            Search
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            placeholder="Search by name, mobile, or patient code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />

          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Patient</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(patients ?? []).map((p) => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/patient/${p.id}`)}>
                    <TableCell className="font-medium flex items-center gap-2">
                      <UserIcon className="h-4 w-4 text-muted-foreground" />
                      {p.firstName} {p.lastName}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{p.patientCode}</TableCell>
                    <TableCell>{p.gender}</TableCell>
                    <TableCell>{p.mobile}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm">View Profile</Button>
                    </TableCell>
                  </TableRow>
                ))}
                {(patients ?? []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No patients found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

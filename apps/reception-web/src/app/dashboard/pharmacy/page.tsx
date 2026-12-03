"use client";

import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, Badge, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Skeleton, formatDateTime } from "@hrlps/ui";
import { Pill } from "lucide-react";
import { api } from "@/lib/api";

interface Prescription {
  id: string;
  createdAt: string;
  patient: { firstName: string; lastName: string; patientCode: string };
  items: Array<{ id: string; medicineName: string; dosage: string }>;
}

/**
 * Read-only status view — reception can see what's unbilled but never
 * generate the bill or dispense; those mutations stay locked to PHARMACIST.
 */
export default function PharmacyPage() {
  const { data: prescriptions, isLoading } = useQuery<Prescription[]>({
    queryKey: ["pharmacy-prescriptions-pending"],
    queryFn: async () => (await api.get("/pharmacy/prescriptions/pending")).data,
    refetchInterval: 15000,
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Pharmacy Status</h2>
        <p className="text-muted-foreground text-sm mt-1">Read-only visibility — billing and dispensing are managed by the Pharmacy department</p>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Pill className="h-5 w-5 text-purple-500" />
            Unbilled Prescriptions
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Patient</TableHead>
                  <TableHead>Medicines</TableHead>
                  <TableHead>Prescribed</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(prescriptions ?? []).map((rx) => (
                  <TableRow key={rx.id}>
                    <TableCell>
                      <div className="font-medium">{rx.patient.firstName} {rx.patient.lastName}</div>
                      <div className="text-xs text-muted-foreground">{rx.patient.patientCode}</div>
                    </TableCell>
                    <TableCell className="text-sm">{rx.items.map((i) => i.medicineName).join(", ")}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDateTime(rx.createdAt)}</TableCell>
                    <TableCell className="text-right"><Badge variant="warning">Unbilled</Badge></TableCell>
                  </TableRow>
                ))}
                {(prescriptions ?? []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-8">No unbilled prescriptions.</TableCell>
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

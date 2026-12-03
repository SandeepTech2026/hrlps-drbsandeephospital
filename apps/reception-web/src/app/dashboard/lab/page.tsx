"use client";

import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, Badge, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Skeleton, formatDateTime } from "@hrlps/ui";
import { FlaskConical } from "lucide-react";
import { api } from "@/lib/api";

interface LabOrder {
  id: string;
  status: string;
  createdAt: string;
  patient: { firstName: string; lastName: string; patientCode: string };
  service: { name: string };
}

const statusVariant = (status: string): "default" | "success" | "warning" => {
  if (status === "COMPLETED") return "success";
  if (status === "PENDING") return "warning";
  return "default";
};

/**
 * Read-only status view — reception can see what's pending but never bill or
 * mark tests complete; those mutations stay locked to LAB_TECHNICIAN.
 */
export default function LabPage() {
  const { data: orders, isLoading } = useQuery<LabOrder[]>({
    queryKey: ["lab-orders-pending"],
    queryFn: async () => (await api.get("/lab/orders/pending")).data,
    refetchInterval: 15000,
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Laboratory Status</h2>
        <p className="text-muted-foreground text-sm mt-1">Read-only visibility — billing and results are managed by the Lab department</p>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-orange-500" />
            Open Lab Orders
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
                  <TableHead>Test</TableHead>
                  <TableHead>Ordered</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(orders ?? []).map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <div className="font-medium">{o.patient.firstName} {o.patient.lastName}</div>
                      <div className="text-xs text-muted-foreground">{o.patient.patientCode}</div>
                    </TableCell>
                    <TableCell>{o.service.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</TableCell>
                    <TableCell className="text-right"><Badge variant={statusVariant(o.status)}>{o.status === "PAID" ? "Paid, test in progress" : "Waiting for payment"}</Badge></TableCell>
                  </TableRow>
                ))}
                {(orders ?? []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-8">No open lab orders.</TableCell>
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

"use client";

import { formatDate, formatDateTime, doctorName } from "@hrlps/ui";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Card, CardContent, CardHeader, CardTitle,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Badge, Button, Avatar, AvatarFallback, Skeleton, Input,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  FormField,
} from "@hrlps/ui";
import { ArrowLeft, User, History, Pencil } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";

export default function PatientProfilePage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;
  const [amendTarget, setAmendTarget] = useState<any>(null);
  const { user } = useAuthStore();
  const canAmend = (c: any) => user?.role === "SUPER_ADMIN" || c.doctorId === user?.id;

  const { data: patient, isLoading } = useQuery({
    queryKey: ["patient", patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}`)).data,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (!patient) return <div>Patient not found.</div>;

  const age = Math.floor((Date.now() - new Date(patient.dateOfBirth).getTime()) / (365.25 * 24 * 3600 * 1000));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Patient Profile</h2>
          <p className="text-muted-foreground text-sm mt-1">Complete historical record — loaded from existing hospital records</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Personal Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-center mb-2">
              <Avatar className="h-20 w-20">
                <AvatarFallback className="text-lg">{patient.firstName?.[0]}{patient.lastName?.[0]}</AvatarFallback>
              </Avatar>
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold">{patient.firstName} {patient.lastName}</h3>
              <p className="text-primary font-mono font-medium">{patient.patientCode}</p>
            </div>

            <div className="space-y-3 pt-4 border-t border-border text-sm">
              <Row label="Age / Gender" value={`${age} yrs / ${patient.gender}`} />
              <Row label="Blood Group" value={patient.bloodGroup || "—"} />
              <Row label="Mobile" value={patient.mobile} />
              <Row label="DOB" value={formatDate(patient.dateOfBirth)} />
              <Row label="Allergies" value={patient.allergies || "None recorded"} />
              <Row label="Existing Diseases" value={patient.existingDiseases || "None recorded"} />
              <Row label="Branch" value={patient.branch?.name || "—"} />
              <Row label="Registered" value={formatDate(patient.createdAt)} />
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-8">
          <Card className="bg-card/50 backdrop-blur-sm">
            <CardContent className="pt-6">
              <Tabs defaultValue="visits">
                <TabsList className="flex flex-wrap h-auto gap-1">
                  <TabsTrigger value="visits">Visits</TabsTrigger>
                  <TabsTrigger value="diagnoses">Diagnoses</TabsTrigger>
                  <TabsTrigger value="prescriptions">Prescriptions</TabsTrigger>
                  <TabsTrigger value="labs">Lab Reports</TabsTrigger>
                  <TabsTrigger value="procedures">Procedures</TabsTrigger>
                  <TabsTrigger value="operations">Operations</TabsTrigger>
                  <TabsTrigger value="admissions">Admissions</TabsTrigger>
                  <TabsTrigger value="appointments">Appointments</TabsTrigger>
                </TabsList>

                <TabsContent value="visits" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {Empty(patient.opVisits)}
                  {(patient.opVisits ?? []).map((v: any) => (
                    <div key={v.id} className="p-3 border border-border rounded-lg flex justify-between text-sm">
                      <div>
                        <div className="font-medium">{v.opNumber}</div>
                        <div className="text-xs text-muted-foreground">{formatDateTime(v.visitDate)}</div>
                      </div>
                      <Badge variant={v.status === "FREE_FOLLOW_UP" ? "secondary" : "default"}>{v.status}</Badge>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="diagnoses" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {Empty(patient.consultations)}
                  {(patient.consultations ?? []).map((c: any) => (
                    <div key={c.id} className="p-3 border border-border rounded-lg text-sm">
                      <div className="flex justify-between items-start">
                        <span className="font-semibold text-blue-500">{c.diagnosis || "—"}{c.diagnosisIcdCode ? ` (${c.diagnosisIcdCode})` : ""}</span>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          {c.currentVersion > 1 && <Badge variant="secondary">v{c.currentVersion}</Badge>}
                          <span className="text-xs text-muted-foreground">{formatDate(c.createdAt)}</span>
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">{doctorName(c.doctor)} · {c.status}</div>
                      {c.advice && <div className="text-xs mt-1">Advice: {c.advice}</div>}
                      {c.status === "COMPLETED" && canAmend(c) && (
                        <Button variant="outline" size="sm" className="mt-2" onClick={() => setAmendTarget(c)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" /> Amend
                        </Button>
                      )}
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="prescriptions" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {Empty(patient.prescriptions)}
                  {(patient.prescriptions ?? []).map((p: any) => (
                    <div key={p.id} className="p-3 border border-border rounded-lg text-sm">
                      <div className="text-xs text-muted-foreground mb-2">{formatDate(p.createdAt)}</div>
                      {p.items.map((i: any) => (
                        <div key={i.id} className="flex justify-between">
                          <span className="font-medium">{i.medicineName}{i.strength ? ` (${i.strength})` : ""}</span>
                          <span className="text-muted-foreground text-xs">{i.morningDose}-{i.afternoonDose}-{i.nightDose} · {i.duration}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="labs" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {Empty(patient.labOrders)}
                  {(patient.labOrders ?? []).map((l: any) => (
                    <div key={l.id} className="p-3 border border-border rounded-lg flex justify-between text-sm">
                      <div>
                        <div className="font-medium">{l.service?.name}</div>
                        <div className="text-xs text-muted-foreground">{formatDate(l.createdAt)} · {l.priority}</div>
                      </div>
                      <Badge variant={l.status === "COMPLETED" ? "success" : "secondary"}>{l.status}</Badge>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="procedures" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {Empty(patient.procedureBills)}
                  {(patient.procedureBills ?? []).map((pb: any) => (
                    <div key={pb.id} className="p-3 border border-border rounded-lg flex justify-between text-sm">
                      <div>
                        <div className="font-medium">{pb.procedure?.name}</div>
                        <div className="text-xs text-muted-foreground">{formatDate(pb.createdAt)}</div>
                      </div>
                      <span className="font-mono text-xs">₹{pb.amount}</span>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="operations" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {Empty(patient.surgeries)}
                  {(patient.surgeries ?? []).map((s: any) => (
                    <div key={s.id} className="p-3 border border-border rounded-lg flex justify-between text-sm">
                      <div>
                        <div className="font-medium">{s.surgeryType}</div>
                        <div className="text-xs text-muted-foreground">{formatDate(s.scheduledDate)}</div>
                      </div>
                      <Badge>{s.status}</Badge>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="admissions" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {(patient.admissionRecommendations ?? []).filter((r: any) => r.status === "PENDING").map((r: any) => (
                    <div key={r.id} className="p-3 border border-amber-500/40 bg-amber-500/5 rounded-lg flex justify-between text-sm">
                      <div>
                        <div className="font-medium">Recommended: {r.type}</div>
                        <div className="text-xs text-muted-foreground">{r.reason}</div>
                      </div>
                      <Badge variant="warning">Awaiting bed</Badge>
                    </div>
                  ))}
                  {Empty(patient.admissions) && (patient.admissionRecommendations ?? []).length === 0 && (
                    <p className="text-sm text-muted-foreground italic">No records found.</p>
                  )}
                  {(patient.admissions ?? []).map((a: any) => (
                    <div key={a.id} className="p-3 border border-border rounded-lg text-sm">
                      <div className="flex justify-between">
                        <span className="font-medium">{a.admissionNumber}</span>
                        <Badge>{a.status}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">{a.reasonForAdmission} · Bed {a.bed?.bedNumber}</div>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="appointments" className="space-y-2 mt-4 max-h-[28rem] overflow-y-auto">
                  {Empty(patient.appointments)}
                  {(patient.appointments ?? []).map((a: any) => (
                    <div key={a.id} className="p-3 border border-border rounded-lg flex justify-between text-sm">
                      <div>
                        <div className="font-medium">{a.reason || "Appointment"}</div>
                        <div className="text-xs text-muted-foreground">{formatDateTime(a.scheduledAt)} · {doctorName(a.doctor)}</div>
                      </div>
                      <Badge variant={a.status === "COMPLETED" ? "success" : "secondary"}>{a.status}</Badge>
                    </div>
                  ))}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={!!amendTarget} onOpenChange={(open) => !open && setAmendTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Amend consultation</DialogTitle></DialogHeader>
          {amendTarget && <AmendForm consultation={amendTarget} onClose={() => setAmendTarget(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AmendForm({ consultation, onClose }: { consultation: any; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [diagnosis, setDiagnosis] = useState(consultation.diagnosis ?? "");
  const [diagnosisIcdCode, setDiagnosisIcdCode] = useState(consultation.diagnosisIcdCode ?? "");
  const [advice, setAdvice] = useState(consultation.advice ?? "");

  const { data: history } = useQuery({
    queryKey: ["amendments", consultation.id],
    queryFn: async () => (await api.get(`/consultations/${consultation.id}/amendments`)).data,
  });

  const amendMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/consultations/${consultation.id}/amend`, {
        reason,
        fields: { diagnosis, diagnosisIcdCode: diagnosisIcdCode || null, advice: advice || null },
      })).data,
    onSuccess: () => {
      toast.success("Amendment recorded — this is now the current version");
      queryClient.invalidateQueries({ queryKey: ["patient", consultation.patientId] });
      onClose();
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to create amendment"),
  });

  return (
    <div className="space-y-4">
      {history && history.length > 0 && (
        <div className="border border-border rounded-md p-3 space-y-2 max-h-40 overflow-y-auto">
          <div className="text-xs font-medium flex items-center gap-1 text-muted-foreground"><History className="h-3.5 w-3.5" /> Amendment history</div>
          {history.map((h: any) => (
            <div key={h.id} className="text-xs">
              <span className="font-medium">v{h.versionNumber}</span> — {h.reason} <span className="text-muted-foreground">({h.amendedByUser?.fullName || h.amendedByUser?.username}, {formatDateTime(h.amendedAt)})</span>
            </div>
          ))}
        </div>
      )}
      <FormField label="Diagnosis"><Input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} /></FormField>
      <FormField label="ICD Code"><Input value={diagnosisIcdCode} onChange={(e) => setDiagnosisIcdCode(e.target.value)} /></FormField>
      <FormField label="Advice"><Input value={advice} onChange={(e) => setAdvice(e.target.value)} /></FormField>
      <FormField label="Reason for amendment" required hint="Mandatory — recorded in the immutable audit trail">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Corrected diagnosis after reviewing lab trends" />
      </FormField>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!reason.trim() || amendMutation.isPending} onClick={() => amendMutation.mutate()}>
          Save amendment
        </Button>
      </DialogFooter>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}

function Empty(list: unknown[] | undefined) {
  if (list && list.length > 0) return null;
  return <p className="text-sm text-muted-foreground italic">No records found.</p>;
}

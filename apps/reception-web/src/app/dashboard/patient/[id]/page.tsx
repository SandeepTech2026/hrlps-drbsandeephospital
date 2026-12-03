"use client";

import { formatDate, formatDateTime, doctorName, formatRupees } from "@hrlps/ui";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Card, CardContent, CardHeader, CardTitle, Button, Badge, Skeleton,
  Tabs, TabsList, TabsTrigger, TabsContent, Avatar, AvatarImage, AvatarFallback,
} from "@hrlps/ui";
import { ArrowLeft, User, Activity, Pill, FlaskConical, Receipt, CalendarClock, Phone, MapPin, BedDouble } from "lucide-react";
import { api } from "@/lib/api";
import { usePatientPhoto } from "@/lib/photo";

interface PatientDetail {
  id: string;
  patientCode: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  mobile: string;
  alternateMobile?: string | null;
  address: string;
  city?: string | null;
  state?: string | null;
  photoUrl?: string | null;
  bloodGroup?: string | null;
  createdAt: string;
  branch?: { id: string; name: string } | null;
  // IP admissions (with their discharge bill, if any) as returned by the API.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admissions: any[];
  opVisits: Array<{
    id: string; opNumber: string; receiptNumber: string; tokenNumber: string | null;
    visitDate: string; amountPaid: number; consultationValidUntil: string; status: string;
  }>;
  consultations: Array<{
    id: string; diagnosis: string; notes: string | null; createdAt: string;
    doctor: { username: string; fullName: string | null };
  }>;
  prescriptions: Array<{
    id: string; createdAt: string;
    items: Array<{ id: string; medicineName: string; dosage: string; frequency: string; duration: string }>;
  }>;
  labOrders: Array<{ id: string; status: string; createdAt: string; service: { name: string } }>;
  labBills: Array<{ id: string; billNumber: string; amount: number; paymentMode: string; createdAt: string }>;
  medicineBills: Array<{ id: string; prescriptionId: string; billNumber: string; amount: number; paymentMode: string; createdAt: string }>;
  appointments: Array<{
    id: string; appointmentNumber: string; scheduledAt: string; status: string;
    doctor: { username: string; fullName: string | null };
    department: { name: string } | null;
  }>;
}

// One "Dr." in front of the full name, however the name was typed in.
const doctorLabel = doctorName;

function age(dob: string) {
  const d = new Date(dob);
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

const statusVariant = (status: string): "default" | "success" | "warning" | "secondary" => {
  if (["COMPLETED", "PAID"].includes(status)) return "success";
  if (["PENDING", "NEW_OP_REQUIRED"].includes(status)) return "warning";
  if (status === "FREE_FOLLOW_UP") return "secondary";
  return "default";
};

export default function PatientProfilePage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;

  const { data: patient, isLoading, isError } = useQuery<PatientDetail>({
    queryKey: ["patient", patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}`)).data,
    enabled: !!patientId,
  });

  const handlePrintDischargeBill = async (admission: any) => {
    try {
      const res = await api.get(`/admissions/${admission.id}/discharge-bill.pdf`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `discharge-bill-${admission.dischargeBill.billNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert("Failed to download discharge bill.");
    }
  };

  const photoSrc = usePatientPhoto(patient?.photoUrl);

  // Prints the receipt of any visit again. The server records every print.
  const handlePrintReceipt = async (visitId: string, number: string) => {
    try {
      const res = await api.get(`/op-visits/${visitId}/receipt.pdf`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `receipt-${number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      window.alert("The receipt could not be opened. Please try again.");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-4 h-96" />
          <Skeleton className="lg:col-span-8 h-96" />
        </div>
      </div>
    );
  }

  if (isError || !patient) {
    return (
      <div className="text-center py-20 text-muted-foreground">
        Patient not found.
        <div className="mt-4">
          <Button variant="outline" onClick={() => router.back()}>Go Back</Button>
        </div>
      </div>
    );
  }

  const outstandingBills =
    patient.labOrders.filter((l) => l.status === "PENDING").length +
    patient.prescriptions.filter((p) => !patient.medicineBills.some((b) => b.prescriptionId === p.id)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Patient Profile</h2>
          <p className="text-muted-foreground text-sm mt-1">Complete historical record</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Summary */}
        <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm h-fit">
          <CardContent className="pt-6 space-y-4">
            <div className="flex justify-center mb-2">
              <Avatar className="h-24 w-24 border border-primary/20">
                {photoSrc && <AvatarImage src={photoSrc} alt={patient.firstName} />}
                <AvatarFallback className="text-2xl bg-primary/10 text-primary">
                  {patient.firstName[0]}{patient.lastName[0]}
                </AvatarFallback>
              </Avatar>
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold">
                {patient.firstName} {patient.middleName ? `${patient.middleName} ` : ""}{patient.lastName}
              </h3>
              <p className="text-primary font-mono font-medium">{patient.patientCode}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-lg border border-border text-center">
                <p className="text-xs text-muted-foreground">Visits</p>
                <p className="text-lg font-bold">{patient.opVisits.length}</p>
              </div>
              <div className="p-3 rounded-lg border border-border text-center">
                <p className="text-xs text-muted-foreground">Outstanding</p>
                <p className="text-lg font-bold">{outstandingBills}</p>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-border text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Gender</span><span className="font-medium">{patient.gender}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Age</span><span className="font-medium">{age(patient.dateOfBirth)} yrs</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Blood Group</span><span className="font-medium">{patient.bloodGroup || "—"}</span></div>
              <div className="flex justify-between items-center"><span className="text-muted-foreground flex items-center gap-1"><Phone className="h-3.5 w-3.5" />Mobile</span><span className="font-medium">{patient.mobile}</span></div>
              <div className="flex justify-between items-start"><span className="text-muted-foreground flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />City</span><span className="font-medium">{patient.city || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Branch</span><span className="font-medium">{patient.branch?.name || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Registered</span><span className="font-medium">{formatDate(patient.createdAt)}</span></div>
            </div>
          </CardContent>
        </Card>

        {/* History */}
        <div className="lg:col-span-8">
          <Tabs defaultValue="visits">
            <TabsList className="flex overflow-x-auto w-full no-scrollbar">
              <TabsTrigger value="visits" className="flex-shrink-0">Visits</TabsTrigger>
              <TabsTrigger value="consultations" className="flex-shrink-0">Consultations</TabsTrigger>
              <TabsTrigger value="prescriptions" className="flex-shrink-0">Prescriptions</TabsTrigger>
              <TabsTrigger value="lab" className="flex-shrink-0">Lab</TabsTrigger>
              <TabsTrigger value="appointments" className="flex-shrink-0">Appointments</TabsTrigger>
              <TabsTrigger value="admissions" className="flex-shrink-0">Admissions</TabsTrigger>
              <TabsTrigger value="billing" className="flex-shrink-0">Billing & Docs</TabsTrigger>
            </TabsList>

            <TabsContent value="visits">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2"><Receipt className="h-5 w-5 text-primary" />Visit History</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {patient.opVisits.length === 0 && <p className="text-sm text-muted-foreground">No visits yet.</p>}
                  {patient.opVisits.map((v) => (
                    <div key={v.id} className="p-4 border border-border rounded-lg flex justify-between items-center">
                      <div>
                        <div className="font-semibold">{v.opNumber}</div>
                        <div className="text-xs text-muted-foreground">{formatDateTime(v.visitDate)} • Token {v.tokenNumber ?? "—"}</div>
                      </div>
                      <div className="text-right">
                        <Badge variant={statusVariant(v.status)}>{v.status.replace(/_/g, " ")}</Badge>
                        <div className="text-sm font-medium mt-1">{formatRupees(v.amountPaid)}</div>
                        <Button size="sm" variant="outline" className="h-7 text-xs mt-2" onClick={() => handlePrintReceipt(v.id, v.receiptNumber ?? v.opNumber)}>
                          Print receipt
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="consultations">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2"><Activity className="h-5 w-5 text-blue-500" />Consultations</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {patient.consultations.length === 0 && <p className="text-sm text-muted-foreground">No past consultations.</p>}
                  {patient.consultations.map((c) => (
                    <div key={c.id} className="p-4 border border-border rounded-lg">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-blue-500">{c.diagnosis}</span>
                        <span className="text-xs text-muted-foreground">{formatDate(c.createdAt)}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{doctorLabel(c.doctor)}</p>
                      {c.notes && <p className="text-sm mt-1">{c.notes}</p>}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="prescriptions">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2"><Pill className="h-5 w-5 text-purple-500" />Prescriptions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {patient.prescriptions.length === 0 && <p className="text-sm text-muted-foreground">No prescriptions.</p>}
                  {patient.prescriptions.map((p) => (
                    <div key={p.id} className="p-3 border border-border rounded-lg text-sm">
                      <div className="text-xs text-muted-foreground mb-2">{formatDate(p.createdAt)}</div>
                      {p.items.map((i) => (
                        <div key={i.id} className="flex justify-between py-0.5">
                          <span className="font-medium">{i.medicineName}</span>
                          <span className="text-muted-foreground">{i.dosage} • {i.frequency} • {i.duration}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="lab">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2"><FlaskConical className="h-5 w-5 text-orange-500" />Lab Reports</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {patient.labOrders.length === 0 && <p className="text-sm text-muted-foreground">No lab orders.</p>}
                  {patient.labOrders.map((l) => (
                    <div key={l.id} className="p-3 border border-border rounded-lg flex justify-between items-center text-sm">
                      <span>{l.service.name}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground">{formatDate(l.createdAt)}</span>
                        <Badge variant={statusVariant(l.status)}>{l.status}</Badge>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="appointments">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2"><CalendarClock className="h-5 w-5 text-emerald-500" />Appointments</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {patient.appointments.length === 0 && <p className="text-sm text-muted-foreground">No appointments.</p>}
                  {patient.appointments.map((a) => (
                    <div key={a.id} className="p-3 border border-border rounded-lg flex justify-between items-center text-sm">
                      <div>
                        <div className="font-medium">{doctorLabel(a.doctor)}</div>
                        <div className="text-xs text-muted-foreground">{a.department?.name || "—"} • {formatDateTime(a.scheduledAt)}</div>
                      </div>
                      <Badge variant={statusVariant(a.status)}>{a.status.replace(/_/g, " ")}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="admissions">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2"><BedDouble className="h-5 w-5 text-indigo-500" />IP Admissions & Billing</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {patient.admissions.length === 0 && <p className="text-sm text-muted-foreground">No IP admissions.</p>}
                  {patient.admissions.map((adm: any) => (
                    <div key={adm.id} className="p-4 border border-border rounded-lg space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="font-semibold text-indigo-500">{adm.admissionNumber}</div>
                          <div className="text-xs text-muted-foreground">
                            Admitted: {formatDateTime(adm.admissionDate)}
                            {adm.dischargeDate && ` • Discharged: ${formatDateTime(adm.dischargeDate)}`}
                          </div>
                        </div>
                        <Badge variant={statusVariant(adm.status)}>{adm.status}</Badge>
                      </div>
                      <div className="text-sm">
                        <span className="font-medium">Reason:</span> {adm.reasonForAdmission}
                      </div>
                      <div className="text-sm">
                        <span className="font-medium">Bed:</span> {adm.bed?.bedNumber} ({adm.bed?.room?.roomType})
                      </div>
                      
                      {adm.dischargeBill && (
                        <div className="mt-3 pt-3 border-t border-border flex justify-between items-center bg-indigo-500/5 p-2 rounded">
                          <div className="flex items-center gap-2">
                            <Receipt className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">Final Discharge Bill ({adm.dischargeBill.billNumber})</span>
                          </div>
                          <div className="font-bold text-lg">
                            ₹{adm.dischargeBill.totalAmount.toLocaleString()}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="billing">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2"><Receipt className="h-5 w-5 text-green-500" />Billing & Documents</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  
                  {/* IP Bills */}
                  <div>
                    <h4 className="font-semibold text-sm text-muted-foreground mb-2 uppercase">IP Discharge Bills & Summaries</h4>
                    {patient.admissions.filter((a: any) => a.dischargeBill).length === 0 && <p className="text-sm text-muted-foreground">No IP Bills found.</p>}
                    {patient.admissions.filter((a: any) => a.dischargeBill).map((adm: any) => (
                      <div key={adm.id} className="p-3 border border-border rounded-lg flex justify-between items-center text-sm mb-2 bg-green-500/5">
                        <div>
                          <div className="font-medium">Discharge Bill: {adm.dischargeBill.billNumber}</div>
                          <div className="text-xs text-muted-foreground">{formatDateTime(adm.dischargeBill.createdAt)} • IP: {adm.admissionNumber}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold">₹{adm.dischargeBill.totalAmount}</span>
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handlePrintDischargeBill(adm)}>Summary</Button>
                          <Button size="sm" variant="default" className="h-7 text-xs" onClick={() => handlePrintDischargeBill(adm)}>Print Bill</Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pharmacy Bills */}
                  <div>
                    <h4 className="font-semibold text-sm text-muted-foreground mb-2 uppercase">Pharmacy Bills</h4>
                    {patient.medicineBills.length === 0 && <p className="text-sm text-muted-foreground">No pharmacy bills.</p>}
                    {patient.medicineBills.map((b: any) => (
                      <div key={b.id} className="p-3 border border-border rounded-lg flex justify-between items-center text-sm mb-2">
                        <div>
                          <div className="font-medium">{b.billNumber}</div>
                          <div className="text-xs text-muted-foreground">{formatDateTime(b.createdAt)}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant={statusVariant(b.status)}>{b.status}</Badge>
                          <span className="font-bold">₹{b.totalAmount}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Lab Bills */}
                  <div>
                    <h4 className="font-semibold text-sm text-muted-foreground mb-2 uppercase">Lab Bills</h4>
                    {patient.labBills.length === 0 && <p className="text-sm text-muted-foreground">No lab bills.</p>}
                    {patient.labBills.map((b: any) => (
                      <div key={b.id} className="p-3 border border-border rounded-lg flex justify-between items-center text-sm mb-2">
                        <div>
                          <div className="font-medium">{b.billNumber}</div>
                          <div className="text-xs text-muted-foreground">{formatDateTime(b.createdAt)}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant={statusVariant(b.status)}>{b.status}</Badge>
                          <span className="font-bold">₹{b.totalAmount}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

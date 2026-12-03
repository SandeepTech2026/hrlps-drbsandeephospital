"use client";

import { formatDate, doctorName } from "@hrlps/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Card, CardContent, CardHeader, CardTitle,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Badge, Button, Input, Skeleton, Avatar, AvatarFallback,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Command, CommandInput, CommandList, CommandEmpty, CommandItem,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  FormField,
} from "@hrlps/ui";
import { ArrowLeft, X, FileDown, CheckCircle2, Share2, CalendarClock, BedDouble } from "lucide-react";
import { api } from "@/lib/api";

/* ------------------------------- types ------------------------------- */

interface DraftMedicine {
  medicineId?: string | null;
  medicineName: string;
  strength?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  morningDose?: number;
  afternoonDose?: number;
  nightDose?: number;
  quantity?: number;
  instructions?: string;
}
interface DraftLabOrder {
  serviceId: string;
  serviceName?: string;
  priority?: "ROUTINE" | "URGENT";
  instructions?: string;
}
interface Vitals {
  temperature?: number;
  pulse?: number;
  bpSystolic?: number;
  bpDiastolic?: number;
  heightCm?: number;
  weightKg?: number;
  spo2?: number;
  sugar?: number;
}
interface Consultation {
  id: string;
  queueEntryId: string | null;
  patientId: string;
  status: "DRAFT" | "COMPLETED";
  diagnosis: string;
  diagnosisIcdCode: string | null;
  chiefComplaint: string | null;
  historyOfPresentIllness: string | null;
  pastMedicalHistory: string | null;
  examination: string | null;
  advice: string | null;
  notes: string | null;
  temperature: number | null;
  pulse: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  heightCm: number | null;
  weightKg: number | null;
  spo2: number | null;
  sugar: number | null;
  draftPayload: { medicines?: DraftMedicine[]; labOrders?: DraftLabOrder[]; procedureServiceIds?: string[] } | null;
  patient: { firstName: string; lastName: string; patientCode: string };
  admissionRecommendations: Array<{ id: string; type: string; reason: string; status: string }>;
  followUpAppointment?: { scheduledAt: string; notes: string | null } | null;
}
interface Medicine {
  id: string;
  name: string;
  category: string | null;
}
interface Service {
  id: string;
  name: string;
  type: string;
  price: number;
}
interface Doctor {
  id: string;
  username: string;
  fullName: string | null;
  specialization: string | null;
}

interface FormState {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  pastMedicalHistory: string;
  examination: string;
  diagnosis: string;
  diagnosisIcdCode: string;
  advice: string;
  vitals: Vitals;
  medicines: DraftMedicine[];
  labOrders: DraftLabOrder[];
  procedureServiceIds: string[];
}

const emptyForm: FormState = {
  chiefComplaint: "",
  historyOfPresentIllness: "",
  pastMedicalHistory: "",
  examination: "",
  diagnosis: "",
  diagnosisIcdCode: "",
  advice: "",
  vitals: {},
  medicines: [],
  labOrders: [],
  procedureServiceIds: [],
};

function toForm(c: Consultation): FormState {
  return {
    chiefComplaint: c.chiefComplaint ?? "",
    historyOfPresentIllness: c.historyOfPresentIllness ?? "",
    pastMedicalHistory: c.pastMedicalHistory ?? "",
    examination: c.examination ?? "",
    diagnosis: c.diagnosis ?? "",
    diagnosisIcdCode: c.diagnosisIcdCode ?? "",
    advice: c.advice ?? "",
    vitals: {
      temperature: c.temperature ?? undefined,
      pulse: c.pulse ?? undefined,
      bpSystolic: c.bpSystolic ?? undefined,
      bpDiastolic: c.bpDiastolic ?? undefined,
      heightCm: c.heightCm ?? undefined,
      weightKg: c.weightKg ?? undefined,
      spo2: c.spo2 ?? undefined,
      sugar: c.sugar ?? undefined,
    },
    medicines: c.draftPayload?.medicines ?? [],
    labOrders: c.draftPayload?.labOrders ?? [],
    procedureServiceIds: c.draftPayload?.procedureServiceIds ?? [],
  };
}

// Procedure billing and inpatient admission are not released yet. Their
// controls stay off this screen until those modules are switched on; the
// server refuses them as well.
const PROCEDURES_AVAILABLE = false;
const ADMISSIONS_AVAILABLE = false;

const ALL_SECTIONS = [
  "complaint", "history", "pmh", "vitals", "diagnosis", "medicines", "labs", "procedures", "advice", "followup",
] as const;
type Section = (typeof ALL_SECTIONS)[number];
const SECTIONS: readonly Section[] = ALL_SECTIONS.filter((s) => PROCEDURES_AVAILABLE || s !== "procedures");
const SECTION_LABEL: Record<Section, string> = {
  complaint: "Chief Complaint",
  history: "History of Illness",
  pmh: "Past Medical History",
  vitals: "Examination & Vitals",
  diagnosis: "Diagnosis",
  medicines: "Medicines",
  labs: "Lab Orders",
  procedures: "Procedures",
  advice: "Advice",
  followup: "Follow-up / Referral",
};

/* ------------------------------- page ------------------------------- */

export default function ConsultationWorkspace() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const queueEntryId = params.queueEntryId as string;

  const [section, setSection] = useState<Section>("complaint");
  const [form, setForm] = useState<FormState>(emptyForm);
  const hydrated = useRef(false);
  const [medicineSearch, setMedicineSearch] = useState("");
  const [labSearch, setLabSearch] = useState("");
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [referralOpen, setReferralOpen] = useState(false);
  const [admissionOpen, setAdmissionOpen] = useState(false);

  const consultationQuery = useQuery<Consultation>({
    queryKey: ["consultation", queueEntryId],
    queryFn: async () => (await api.post("/consultations/start", { queueEntryId })).data,
    staleTime: Infinity, // this is a start-or-resume call, not a plain GET — refetching would re-POST
    retry: false,
  });

  const consultation = consultationQuery.data;
  const justHydrated = useRef(false);

  useEffect(() => {
    if (consultation && !hydrated.current) {
      setForm(toForm(consultation));
      hydrated.current = true;
      justHydrated.current = true; // skip the autosave effect's very next run — it'd otherwise resave the untouched, just-loaded data
    }
  }, [consultation]);

  // Patient card + history — lazy: only fetched once the consultation (and so patientId) is known.
  const patientQuery = useQuery({
    queryKey: ["patient", consultation?.patientId],
    queryFn: async () => (await api.get(`/patients/${consultation!.patientId}`)).data,
    enabled: !!consultation?.patientId,
  });

  const medicineCatalog = useQuery<Medicine[]>({
    queryKey: ["medicines", medicineSearch],
    queryFn: async () => (await api.get("/inventory/medicines", { params: { search: medicineSearch } })).data,
    enabled: medicineSearch.length > 0,
  });
  const labCatalog = useQuery<Service[]>({
    queryKey: ["services", "LAB_TEST", labSearch],
    queryFn: async () => (await api.get("/services", { params: { type: "LAB_TEST", search: labSearch || undefined } })).data,
  });
  const procedureCatalog = useQuery<Service[]>({
    queryKey: ["services", "PROCEDURE"],
    queryFn: async () => (await api.get("/services", { params: { type: "PROCEDURE" } })).data,
    enabled: PROCEDURES_AVAILABLE,
  });
  const doctorsQuery = useQuery<Doctor[]>({
    queryKey: ["staff", "DOCTOR"],
    queryFn: async () => (await api.get("/staff", { params: { role: "DOCTOR", pageSize: 100 } })).data.data,
    enabled: referralOpen,
  });

  // Autosave — debounced PATCH whenever the form changes after the initial hydration.
  const saveMutation = useMutation({
    mutationFn: async (body: Partial<FormState>) => (await api.patch(`/consultations/${consultation!.id}`, body)).data,
    onError: () => toast.error("Autosave failed — your last change may not be saved"),
  });
  useEffect(() => {
    if (!hydrated.current || !consultation) return;
    if (justHydrated.current) {
      justHydrated.current = false;
      return;
    }
    const t = setTimeout(() => {
      saveMutation.mutate(form);
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const completeMutation = useMutation({
    mutationFn: async () => (await api.post(`/consultations/${consultation!.id}/complete`)).data,
    onSuccess: async () => {
      toast.success("Consultation completed");
      queryClient.invalidateQueries({ queryKey: ["doctor-queue"] });
      try {
        const pdfRes = await api.get(`/consultations/${consultation!.id}/pdf`, { responseType: "blob" });
        const url = window.URL.createObjectURL(new Blob([pdfRes.data]));
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `prescription-${consultation!.id}.pdf`);
        document.body.appendChild(link);
        link.click();
        link.remove();
      } catch {
        // PDF download best-effort — completion already succeeded
      }
      router.push("/dashboard");
    },
    onError: (err: any) => {
      const details = err.response?.data?.details as string[] | undefined;
      toast.error(details?.join(", ") || err.response?.data?.error || "Failed to complete consultation");
    },
  });

  const followUpMutation = useMutation({
    mutationFn: async (body: { date: string; reason: string }) => (await api.post(`/consultations/${consultation!.id}/follow-up`, body)).data,
    onSuccess: () => {
      toast.success("Follow-up scheduled");
      queryClient.invalidateQueries({ queryKey: ["doctor-consultation", queueEntryId] });
      setFollowUpOpen(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to schedule follow-up"),
  });

  const referralMutation = useMutation({
    mutationFn: async (body: any) => (await api.post(`/consultations/${consultation!.id}/referral`, body)).data,
    onSuccess: () => {
      toast.success("Referral recorded — consultation closed as Referred");
      queryClient.invalidateQueries({ queryKey: ["doctor-queue"] });
      setReferralOpen(false);
      router.push("/dashboard");
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to create referral"),
  });

  const admissionMutation = useMutation({
    mutationFn: async (body: { type: string; reason: string }) => (await api.post(`/consultations/${consultation!.id}/admission-recommendation`, body)).data,
    onSuccess: () => {
      toast.success("Admission recommended — Reception has been notified");
      queryClient.invalidateQueries({ queryKey: ["doctor-consultation", queueEntryId] });
      setAdmissionOpen(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.error || "Failed to recommend admission"),
  });

  const validation = useMemo(() => {
    const errors: string[] = [];
    if (!form.diagnosis.trim()) errors.push("Diagnosis is required");
    if (form.medicines.length === 0 && !form.advice.trim()) errors.push("At least one medicine or doctor advice is required");
    return errors;
  }, [form]);

  const bmi = useMemo(() => {
    const { heightCm, weightKg } = form.vitals;
    if (!heightCm || !weightKg) return null;
    return (weightKg / Math.pow(heightCm / 100, 2)).toFixed(1);
  }, [form.vitals]);

  if (consultationQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (consultationQuery.isError || !consultation) {
    return (
      <Card className="p-8 text-center">
        <p className="text-destructive font-medium">
          {(consultationQuery.error as any)?.response?.data?.error || "Could not load this consultation"}
        </p>
        <Button variant="outline" className="mt-4" onClick={() => router.push("/dashboard")}>
          Back to Queue
        </Button>
      </Card>
    );
  }

  const patient = patientQuery.data;
  const age = patient ? Math.floor((Date.now() - new Date(patient.dateOfBirth).getTime()) / (365.25 * 24 * 3600 * 1000)) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => router.push("/dashboard")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-xl font-bold">{consultation.patient.firstName} {consultation.patient.lastName}</h2>
            <p className="text-xs text-muted-foreground">{consultation.patient.patientCode} · {consultation.status === "DRAFT" ? "In Consultation" : "Completed"}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {saveMutation.isPending ? "Saving..." : saveMutation.isSuccess ? <span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Saved</span> : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Patient Card */}
        <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Patient Card</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!patient ? (
              <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}</div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <Avatar className="h-14 w-14">
                    <AvatarFallback>{patient.firstName?.[0]}{patient.lastName?.[0]}</AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="font-semibold">{patient.firstName} {patient.lastName}</div>
                    <div className="text-xs text-muted-foreground">{patient.patientCode} · {age ?? "?"} yrs · {patient.gender}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div><span className="text-muted-foreground">Blood Group:</span> {patient.bloodGroup || "—"}</div>
                  <div><span className="text-muted-foreground">Mobile:</span> {patient.mobile}</div>
                  <div><span className="text-muted-foreground">Allergies:</span> {patient.allergies || "None recorded"}</div>
                  <div><span className="text-muted-foreground">Existing Diseases:</span> {patient.existingDiseases || "None recorded"}</div>
                </div>

                <Tabs defaultValue="visits">
                  <TabsList className="grid grid-cols-3 h-auto">
                    <TabsTrigger value="visits" className="text-xs">Visits</TabsTrigger>
                    <TabsTrigger value="rx" className="text-xs">Rx</TabsTrigger>
                    <TabsTrigger value="labs" className="text-xs">Labs</TabsTrigger>
                  </TabsList>
                  <TabsContent value="visits" className="space-y-2 max-h-56 overflow-y-auto">
                    {(patient.consultations ?? []).length === 0 && <p className="text-xs text-muted-foreground">No past consultations.</p>}
                    {(patient.consultations ?? []).map((c: any) => (
                      <div key={c.id} className="text-xs p-2 rounded border border-border">
                        <div className="font-medium">{c.diagnosis || "—"}</div>
                        <div className="text-muted-foreground">{formatDate(c.createdAt)} · {doctorName(c.doctor)}</div>
                      </div>
                    ))}
                  </TabsContent>
                  <TabsContent value="rx" className="space-y-2 max-h-56 overflow-y-auto">
                    {(patient.prescriptions ?? []).length === 0 && <p className="text-xs text-muted-foreground">No past prescriptions.</p>}
                    {(patient.prescriptions ?? []).map((p: any) => (
                      <div key={p.id} className="text-xs p-2 rounded border border-border">
                        <div className="text-muted-foreground mb-1">{formatDate(p.createdAt)}</div>
                        {p.items.map((i: any) => <div key={i.id}>{i.medicineName} — {i.dosage || `${i.morningDose}-${i.afternoonDose}-${i.nightDose}`}</div>)}
                      </div>
                    ))}
                  </TabsContent>
                  <TabsContent value="labs" className="space-y-2 max-h-56 overflow-y-auto">
                    {(patient.labOrders ?? []).length === 0 && <p className="text-xs text-muted-foreground">No past lab orders.</p>}
                    {(patient.labOrders ?? []).map((l: any) => (
                      <div key={l.id} className="text-xs p-2 rounded border border-border flex justify-between">
                        <span>{l.service?.name}</span>
                        <Badge variant={l.status === "COMPLETED" ? "success" : "secondary"}>{l.status}</Badge>
                      </div>
                    ))}
                  </TabsContent>
                </Tabs>
              </>
            )}
          </CardContent>
        </Card>

        {/* Consultation Form */}
        <Card className="lg:col-span-8 bg-card/50 backdrop-blur-sm">
          <CardContent className="pt-6">
            <Tabs value={section} onValueChange={(v) => setSection(v as Section)}>
              <TabsList className="flex flex-wrap h-auto gap-1">
                {SECTIONS.map((s) => <TabsTrigger key={s} value={s} className="text-xs">{SECTION_LABEL[s]}</TabsTrigger>)}
              </TabsList>

              <TabsContent value="complaint" className="space-y-3 mt-4">
                <FormField label="Chief Complaint">
                  <textarea className="w-full h-28 p-3 rounded-md border border-input bg-transparent text-sm" value={form.chiefComplaint}
                    onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })} placeholder="What brought the patient in today?" />
                </FormField>
              </TabsContent>

              <TabsContent value="history" className="space-y-3 mt-4">
                <FormField label="History of Present Illness">
                  <textarea className="w-full h-32 p-3 rounded-md border border-input bg-transparent text-sm" value={form.historyOfPresentIllness}
                    onChange={(e) => setForm({ ...form, historyOfPresentIllness: e.target.value })} />
                </FormField>
              </TabsContent>

              <TabsContent value="pmh" className="space-y-3 mt-4">
                <FormField label="Past Medical History">
                  <textarea className="w-full h-32 p-3 rounded-md border border-input bg-transparent text-sm" value={form.pastMedicalHistory}
                    onChange={(e) => setForm({ ...form, pastMedicalHistory: e.target.value })} />
                </FormField>
              </TabsContent>

              <TabsContent value="vitals" className="space-y-4 mt-4">
                <FormField label="Examination">
                  <textarea className="w-full h-24 p-3 rounded-md border border-input bg-transparent text-sm" value={form.examination}
                    onChange={(e) => setForm({ ...form, examination: e.target.value })} />
                </FormField>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {([
                    ["temperature", "Temp (°F)"], ["pulse", "Pulse (/min)"],
                    ["bpSystolic", "BP Systolic"], ["bpDiastolic", "BP Diastolic"],
                    ["heightCm", "Height (cm)"], ["weightKg", "Weight (kg)"],
                    ["spo2", "SpO2 (%)"], ["sugar", "Sugar (mg/dL)"],
                  ] as [keyof Vitals, string][]).map(([key, label]) => (
                    <FormField key={key} label={label}>
                      <Input type="number" value={form.vitals[key] ?? ""} onChange={(e) =>
                        setForm({ ...form, vitals: { ...form.vitals, [key]: e.target.value === "" ? undefined : Number(e.target.value) } })} />
                    </FormField>
                  ))}
                  <FormField label="BMI"><Input disabled value={bmi ?? "—"} /></FormField>
                </div>
              </TabsContent>

              <TabsContent value="diagnosis" className="space-y-3 mt-4">
                <FormField label="Diagnosis" required>
                  <Input value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} placeholder="e.g. Acute viral pharyngitis" />
                </FormField>
                <FormField label="ICD Code" hint="Optional ICD-10 code">
                  <Input value={form.diagnosisIcdCode} onChange={(e) => setForm({ ...form, diagnosisIcdCode: e.target.value })} placeholder="e.g. J02.9" />
                </FormField>
              </TabsContent>

              <TabsContent value="medicines" className="space-y-3 mt-4">
                <Command className="border border-border rounded-md" shouldFilter={false}>
                  <CommandInput placeholder="Search medicine catalog..." value={medicineSearch} onValueChange={setMedicineSearch} />
                  {medicineSearch.length > 0 && (
                    <CommandList>
                      <CommandEmpty>{medicineCatalog.isLoading ? "Searching..." : "No medicines found"}</CommandEmpty>
                      {(medicineCatalog.data ?? []).map((m) => (
                        <CommandItem key={m.id} onSelect={() => {
                          setForm({ ...form, medicines: [...form.medicines, { medicineId: m.id, medicineName: m.name, morningDose: 1, afternoonDose: 0, nightDose: 1, duration: "5 days", quantity: 10 }] });
                          setMedicineSearch("");
                        }}>
                          {m.name} {m.category ? <span className="ml-2 text-xs text-muted-foreground">{m.category}</span> : null}
                        </CommandItem>
                      ))}
                    </CommandList>
                  )}
                </Command>

                <div className="space-y-2">
                  {form.medicines.length === 0 && <p className="text-sm text-muted-foreground italic">No medicines prescribed.</p>}
                  {form.medicines.map((m, idx) => (
                    <div key={idx} className="p-3 border border-border rounded-md space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-medium text-sm">{m.medicineName}</span>
                        <Button variant="ghost" size="icon" onClick={() => setForm({ ...form, medicines: form.medicines.filter((_, i) => i !== idx) })}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
                        <Input placeholder="Strength" value={m.strength ?? ""} onChange={(e) => updateMedicine(idx, { strength: e.target.value })} />
                        <Input type="number" placeholder="Morning" value={m.morningDose ?? 0} onChange={(e) => updateMedicine(idx, { morningDose: Number(e.target.value) })} />
                        <Input type="number" placeholder="Afternoon" value={m.afternoonDose ?? 0} onChange={(e) => updateMedicine(idx, { afternoonDose: Number(e.target.value) })} />
                        <Input type="number" placeholder="Night" value={m.nightDose ?? 0} onChange={(e) => updateMedicine(idx, { nightDose: Number(e.target.value) })} />
                        <Input placeholder="Duration" value={m.duration ?? ""} onChange={(e) => updateMedicine(idx, { duration: e.target.value })} />
                        <Input type="number" placeholder="Quantity" value={m.quantity ?? ""} onChange={(e) => updateMedicine(idx, { quantity: Number(e.target.value) })} />
                      </div>
                      <Input placeholder="Instructions (e.g. after food)" value={m.instructions ?? ""} onChange={(e) => updateMedicine(idx, { instructions: e.target.value })} />
                    </div>
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="labs" className="space-y-3 mt-4">
                <Command className="border border-border rounded-md" shouldFilter={false}>
                  <CommandInput placeholder="Search lab test catalog..." value={labSearch} onValueChange={setLabSearch} />
                  <CommandList>
                    <CommandEmpty>{labCatalog.isLoading ? "Searching..." : "No lab tests found"}</CommandEmpty>
                    {(labCatalog.data ?? []).filter((s) => !form.labOrders.some((l) => l.serviceId === s.id)).map((s) => (
                      <CommandItem key={s.id} onSelect={() => setForm({ ...form, labOrders: [...form.labOrders, { serviceId: s.id, serviceName: s.name, priority: "ROUTINE" }] })}>
                        {s.name} <span className="ml-2 text-xs text-muted-foreground">₹{s.price}</span>
                      </CommandItem>
                    ))}
                  </CommandList>
                </Command>
                <div className="space-y-2">
                  {form.labOrders.length === 0 && <p className="text-sm text-muted-foreground italic">No lab tests ordered.</p>}
                  {form.labOrders.map((l, idx) => (
                    <div key={l.serviceId} className="p-3 border border-border rounded-md flex items-center gap-2">
                      <span className="flex-1 text-sm font-medium">{l.serviceName}</span>
                      <Select value={l.priority ?? "ROUTINE"} onValueChange={(v) => updateLabOrder(idx, { priority: v as "ROUTINE" | "URGENT" })}>
                        <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ROUTINE">Routine</SelectItem>
                          <SelectItem value="URGENT">Urgent</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input placeholder="Instructions" className="w-48" value={l.instructions ?? ""} onChange={(e) => updateLabOrder(idx, { instructions: e.target.value })} />
                      <Button variant="ghost" size="icon" onClick={() => setForm({ ...form, labOrders: form.labOrders.filter((_, i) => i !== idx) })}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="procedures" className="space-y-3 mt-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {(procedureCatalog.data ?? []).map((s) => (
                    <label key={s.id} className="flex items-center gap-2 p-2 border border-border rounded-md cursor-pointer">
                      <input type="checkbox" checked={form.procedureServiceIds.includes(s.id)} onChange={(e) => {
                        setForm({
                          ...form,
                          procedureServiceIds: e.target.checked
                            ? [...form.procedureServiceIds, s.id]
                            : form.procedureServiceIds.filter((id) => id !== s.id),
                        });
                      }} />
                      <span className="text-sm">{s.name}</span>
                    </label>
                  ))}
                  {(procedureCatalog.data ?? []).length === 0 && <p className="text-sm text-muted-foreground italic">No procedures in catalog.</p>}
                </div>
              </TabsContent>

              <TabsContent value="advice" className="space-y-3 mt-4">
                <FormField label="Doctor Advice">
                  <textarea className="w-full h-28 p-3 rounded-md border border-input bg-transparent text-sm" value={form.advice}
                    onChange={(e) => setForm({ ...form, advice: e.target.value })} placeholder="Free-text advice for the patient" />
                </FormField>
              </TabsContent>

              <TabsContent value="followup" className="space-y-3 mt-4">
                  <div className="flex flex-wrap gap-3">
                    {!consultation.followUpAppointment && (
                      <Button variant="outline" onClick={() => setFollowUpOpen(true)}>
                        <CalendarClock className="h-4 w-4 mr-2" /> Schedule Follow-up
                      </Button>
                    )}
                    <Button variant="outline" onClick={() => setReferralOpen(true)}>
                      <Share2 className="h-4 w-4 mr-2" /> Refer Patient
                    </Button>
                    {ADMISSIONS_AVAILABLE && (
                      <Button variant="outline" onClick={() => setAdmissionOpen(true)}>
                        <BedDouble className="h-4 w-4 mr-2" /> Recommend Admission
                      </Button>
                    )}
                  </div>

                  {consultation.followUpAppointment && (
                    <div className="space-y-2 pt-2">
                      <div className="p-3 border border-emerald-500/40 bg-emerald-500/5 rounded-md flex justify-between text-sm">
                        <div>
                          <div className="font-medium">Scheduled Follow-up</div>
                          <div className="text-xs text-muted-foreground">
                            {formatDate(consultation.followUpAppointment.scheduledAt)}
                            {consultation.followUpAppointment.notes ? ` — ${consultation.followUpAppointment.notes}` : ""}
                          </div>
                        </div>
                        <Badge variant="success">SCHEDULED</Badge>
                      </div>
                    </div>
                  )}

                  {consultation.admissionRecommendations?.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {consultation.admissionRecommendations.map((r: any) => (
                      <div key={r.id} className="p-3 border border-amber-500/40 bg-amber-500/5 rounded-md flex justify-between text-sm">
                        <div>
                          <div className="font-medium">{r.type}</div>
                          <div className="text-xs text-muted-foreground">{r.reason}</div>
                        </div>
                        <Badge variant={r.status === "PENDING" ? "warning" : "success"}>{r.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      <Card className="p-4 flex items-center justify-between sticky bottom-0 bg-card/95 backdrop-blur-sm">
        <div className="text-sm">
          {validation.length > 0 ? (
            <span className="text-destructive">{validation.join(" · ")}</span>
          ) : (
            <span className="text-emerald-500 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> Ready to complete</span>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push("/dashboard")}>Save & Exit</Button>
          <Button onClick={() => completeMutation.mutate()} disabled={validation.length > 0 || completeMutation.isPending}>
            <FileDown className="h-4 w-4 mr-2" /> Complete & Generate Prescription
          </Button>
        </div>
      </Card>

      <Dialog open={followUpOpen} onOpenChange={setFollowUpOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Schedule Follow-up</DialogTitle></DialogHeader>
          <FollowUpForm onSubmit={(v) => followUpMutation.mutate(v)} pending={followUpMutation.isPending} />
        </DialogContent>
      </Dialog>

      <Dialog open={referralOpen} onOpenChange={setReferralOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Refer Patient</DialogTitle></DialogHeader>
          <ReferralForm doctors={doctorsQuery.data ?? []} onSubmit={(v) => referralMutation.mutate(v)} pending={referralMutation.isPending} />
        </DialogContent>
      </Dialog>

      <Dialog open={admissionOpen} onOpenChange={setAdmissionOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Recommend Admission</DialogTitle></DialogHeader>
          <AdmissionForm onSubmit={(v) => admissionMutation.mutate(v)} pending={admissionMutation.isPending} />
        </DialogContent>
      </Dialog>
    </div>
  );

  function updateMedicine(idx: number, patch: Partial<DraftMedicine>) {
    setForm((f) => ({ ...f, medicines: f.medicines.map((m, i) => (i === idx ? { ...m, ...patch } : m)) }));
  }
  function updateLabOrder(idx: number, patch: Partial<DraftLabOrder>) {
    setForm((f) => ({ ...f, labOrders: f.labOrders.map((l, i) => (i === idx ? { ...l, ...patch } : l)) }));
  }
}

function FollowUpForm({ onSubmit, pending }: { onSubmit: (v: { date: string; reason: string }) => void; pending: boolean }) {
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-3">
      <FormField label="Date" required><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></FormField>
      <FormField label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Review after 1 week" /></FormField>
      <DialogFooter>
        <Button disabled={!date || pending} onClick={() => onSubmit({ date, reason })}>Schedule</Button>
      </DialogFooter>
    </div>
  );
}

function ReferralForm({ doctors, onSubmit, pending }: { doctors: Doctor[]; onSubmit: (v: any) => void; pending: boolean }) {
  const [type, setType] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const [doctorId, setDoctorId] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-3">
      <FormField label="Referral Type">
        <Select value={type} onValueChange={(v) => setType(v as "INTERNAL" | "EXTERNAL")}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="INTERNAL">Internal Doctor</SelectItem>
            <SelectItem value="EXTERNAL">External Hospital</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      {type === "INTERNAL" ? (
        <FormField label="Doctor">
          <Select value={doctorId} onValueChange={setDoctorId}>
            <SelectTrigger><SelectValue placeholder="Select doctor" /></SelectTrigger>
            <SelectContent>
              {doctors.map((d) => <SelectItem key={d.id} value={d.id}>{doctorName(d)} {d.specialization ? `— ${d.specialization}` : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        </FormField>
      ) : (
        <FormField label="Hospital Name" required><Input value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} /></FormField>
      )}
      <FormField label="Reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
      <DialogFooter>
        <Button
          disabled={pending || !reason || (type === "INTERNAL" ? !doctorId : !hospitalName)}
          onClick={() => onSubmit({ type, doctorId: type === "INTERNAL" ? doctorId : undefined, hospitalName: type === "EXTERNAL" ? hospitalName : undefined, reason })}
        >
          Refer
        </Button>
      </DialogFooter>
    </div>
  );
}

const ADMISSION_TYPES = [
  { value: "OBSERVATION", label: "Observation" },
  { value: "DAY_CARE", label: "Day Care" },
  { value: "IP", label: "IP Admission" },
  { value: "ICU", label: "ICU" },
  { value: "EMERGENCY", label: "Emergency" },
];

function AdmissionForm({ onSubmit, pending }: { onSubmit: (v: { type: string; reason: string }) => void; pending: boolean }) {
  const [type, setType] = useState("OBSERVATION");
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">No bed is assigned here — Reception picks a bed and admits the patient from their queue of pending recommendations.</p>
      <FormField label="Admission Type">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {ADMISSION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Monitor overnight for dehydration" /></FormField>
      <DialogFooter>
        <Button disabled={pending || !reason.trim()} onClick={() => onSubmit({ type, reason })}>
          Recommend Admission
        </Button>
      </DialogFooter>
    </div>
  );
}

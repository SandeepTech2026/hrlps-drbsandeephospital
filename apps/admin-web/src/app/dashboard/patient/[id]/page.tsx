"use client";

import { formatDate, doctorName } from "@hrlps/ui";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  User,
  Activity,
  FlaskConical,
  Pill,
  Pencil,
  AlertTriangle,
  RefreshCw,
  Stethoscope,
  CalendarClock,
  BedDouble,
} from "lucide-react";
import { fetchPatientById } from "@/lib/patients";
import { fetchBranches, Branch } from "@/lib/staff";
import { PatientFormDialog } from "@/components/patient-form-dialog";
import { hasPermission } from "@/lib/auth";

export default function PatientProfilePage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;

  const [patient, setPatient] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [editOpen, setEditOpen] = useState(false);

  const [canUpdate, setCanUpdate] = useState(false);
  useEffect(() => {
    setCanUpdate(hasPermission("patient:update"));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPatientById(patientId);
      setPatient(data);
    } catch (err: any) {
      if (err?.response?.status === 404) setError("Patient not found.");
      else setError(err?.response?.data?.error || "Unable to load patient.");
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    load();
    fetchBranches().then(setBranches).catch(() => {});
  }, [load]);

  if (loading) return <ProfileSkeleton />;

  if (error || !patient) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="h-14 w-14 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <AlertTriangle className="h-7 w-7 text-destructive" />
        </div>
        <h3 className="text-lg font-semibold">{error ?? "Something went wrong"}</h3>
        <Button variant="outline" className="mt-5" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Go back
        </Button>
      </div>
    );
  }

  const fmtDate = (d: string) => formatDate(d);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h2 className="text-2xl font-bold tracking-tight">Patient Profile</h2>
          <p className="text-muted-foreground text-sm mt-1">Complete historical record</p>
        </div>
        {canUpdate && (
          <Button onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4 mr-2" /> Edit
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Personal Details */}
        <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Personal Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-center mb-2">
              <div className="h-24 w-24 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
                <User className="h-12 w-12 text-primary" />
              </div>
            </div>
            <div className="text-center mb-2">
              <h3 className="text-xl font-bold">
                {patient.firstName} {patient.lastName}
              </h3>
              <p className="text-primary font-mono font-medium">{patient.patientCode}</p>
              {patient.isDeleted ? (
                <span className="inline-flex items-center mt-2 px-2 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-500">
                  Inactive
                </span>
              ) : (
                <span className="inline-flex items-center mt-2 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500">
                  Active
                </span>
              )}
            </div>

            <div className="space-y-3 pt-4 border-t border-border text-sm">
              <Row label="Mobile" value={patient.mobile} />
              <Row label="Gender" value={patient.gender} />
              <Row label="DOB" value={fmtDate(patient.dateOfBirth)} />
              <Row label="Address" value={patient.address} />
              <Row label="Emergency Contact" value={patient.emergencyContact || "—"} />
              <Row label="Branch" value={patient.branch?.name ?? "—"} />
              <Row label="Registered" value={fmtDate(patient.createdAt)} />
            </div>
          </CardContent>
        </Card>

        {/* Medical History */}
        <div className="lg:col-span-8 space-y-6">
          <HistoryCard
            title="Clinical Consultations"
            icon={<Activity className="h-5 w-5 text-blue-500" />}
            items={patient.consultations}
            empty="No past consultations."
            render={(c: any) => (
              <div key={c.id} className="p-4 border border-border rounded-lg bg-card">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-semibold text-blue-500">{c.diagnosis}</span>
                  <span className="text-xs text-muted-foreground">{fmtDate(c.createdAt)}</span>
                </div>
                <p className="text-sm">Consulting Doctor: {doctorName(c.doctor) || "—"}</p>
                {c.notes && <p className="text-xs text-muted-foreground mt-1">{c.notes}</p>}
              </div>
            )}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <HistoryCard
              title="Prescriptions"
              icon={<Pill className="h-5 w-5 text-purple-500" />}
              items={patient.prescriptions}
              empty="No prescriptions."
              render={(p: any) => (
                <div key={p.id} className="p-3 border border-border rounded-lg bg-card text-sm">
                  <div className="text-xs text-muted-foreground mb-2">{fmtDate(p.createdAt)}</div>
                  {p.items.map((i: any) => (
                    <div key={i.id} className="flex justify-between">
                      <span className="font-medium">{i.medicineName}</span>
                      <span className="text-muted-foreground">{i.dosage}</span>
                    </div>
                  ))}
                </div>
              )}
            />

            <HistoryCard
              title="Lab Reports"
              icon={<FlaskConical className="h-5 w-5 text-orange-500" />}
              items={patient.labOrders}
              empty="No lab orders."
              render={(l: any) => (
                <div key={l.id} className="p-3 border border-border rounded-lg bg-card text-sm">
                  <div className="flex justify-between mb-2">
                    <span className="text-xs text-muted-foreground">{fmtDate(l.createdAt)}</span>
                    <span className="text-xs font-bold text-emerald-500">{l.status}</span>
                  </div>
                  <div>{l.service?.name ?? "—"}</div>
                </div>
              )}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <HistoryCard
              title="OP Visits"
              icon={<Stethoscope className="h-5 w-5 text-sky-500" />}
              items={patient.opVisits}
              empty="No OP visits."
              render={(v: any) => (
                <div key={v.id} className="p-3 border border-border rounded-lg bg-card text-sm">
                  <div className="flex justify-between mb-1">
                    <span className="font-mono text-xs text-muted-foreground">{v.opNumber}</span>
                    <span className="text-xs text-muted-foreground">{fmtDate(v.visitDate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{v.status.replace(/_/g, " ")}</span>
                    <span className="font-medium">₹{v.amountPaid}</span>
                  </div>
                </div>
              )}
            />

            <HistoryCard
              title="Appointments"
              icon={<CalendarClock className="h-5 w-5 text-indigo-500" />}
              items={patient.appointments}
              empty="No appointments."
              render={(a: any) => (
                <div key={a.id} className="p-3 border border-border rounded-lg bg-card text-sm">
                  <div className="flex justify-between mb-1">
                    <span className="font-medium">{doctorName(a.doctor) || "—"}</span>
                    <span className="text-xs text-muted-foreground">{fmtDate(a.scheduledAt)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{a.department?.name ?? "—"}</span>
                    <span className="font-semibold">{a.status.replace(/_/g, " ")}</span>
                  </div>
                </div>
              )}
            />
          </div>

          <HistoryCard
            title="Admissions"
            icon={<BedDouble className="h-5 w-5 text-rose-500" />}
            items={patient.admissions}
            empty="No admissions on record."
            render={(a: any) => (
              <div key={a.id} className="p-4 border border-border rounded-lg bg-card text-sm">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-mono text-xs text-muted-foreground">{a.admissionNumber}</span>
                  <span className="text-xs font-bold text-rose-500">{a.status.replace(/_/g, " ")}</span>
                </div>
                <p>{a.reasonForAdmission}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {fmtDate(a.admissionDate)} · Bed {a.bed?.bedNumber} ({a.bed?.room?.roomType ?? "—"})
                </p>
              </div>
            )}
          />
        </div>
      </div>

      <PatientFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        patient={patient}
        branches={branches}
        onSaved={async () => {
          setEditOpen(false);
          await load();
        }}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}

function HistoryCard({
  title,
  icon,
  items,
  empty,
  render,
}: {
  title: string;
  icon: React.ReactNode;
  items: any[];
  empty: string;
  render: (item: any) => React.ReactNode;
}) {
  return (
    <Card className="bg-card/50 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!items || items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <div className="space-y-3">{items.map(render)}</div>
        )}
      </CardContent>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center gap-4">
        <div className="h-10 w-10 rounded-lg bg-secondary" />
        <div className="h-8 w-56 rounded-lg bg-secondary" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 h-96 rounded-xl bg-secondary" />
        <div className="lg:col-span-8 space-y-6">
          <div className="h-40 rounded-xl bg-secondary" />
          <div className="h-40 rounded-xl bg-secondary" />
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, User, Activity, FileText, FlaskConical, Pill } from "lucide-react";
import { api } from "@/lib/api";

export default function PatientProfilePage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;

  const [patient, setPatient] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // In a real implementation we would fetch the patient data including history
    // api.get(\`/patients/\${patientId}\`).then(res => setPatient(res.data)).finally(() => setLoading(false));
    
    // Mocking for UI representation
    setTimeout(() => {
      setPatient({
        id: patientId,
        firstName: "John",
        lastName: "Doe",
        patientCode: "PAT-000001",
        mobile: "+91 9876543210",
        dateOfBirth: "1990-05-15",
        gender: "Male",
        createdAt: new Date().toISOString(),
        opVisits: [
          { id: '1', date: new Date().toISOString(), status: 'NEW_OP_REQUIRED', amountPaid: 300 }
        ],
        consultations: [
          { id: 'c1', date: new Date().toISOString(), diagnosis: 'Viral Fever', doctor: 'Dr. Smith' }
        ],
        prescriptions: [
          { id: 'p1', date: new Date().toISOString(), items: [{ name: 'Paracetamol', dosage: '1-1-1' }] }
        ],
        labOrders: [
          { id: 'l1', date: new Date().toISOString(), tests: ['Complete Blood Count'], status: 'COMPLETED' }
        ]
      });
      setLoading(false);
    }, 500);
  }, [patientId]);

  if (loading) return <div className="flex justify-center items-center h-64">Loading patient profile...</div>;
  if (!patient) return <div>Patient not found.</div>;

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
        {/* Personal Details */}
        <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Personal Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-center mb-6">
              <div className="h-24 w-24 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
                <User className="h-12 w-12 text-primary" />
              </div>
            </div>
            <div className="text-center mb-6">
              <h3 className="text-xl font-bold">{patient.firstName} {patient.lastName}</h3>
              <p className="text-primary font-mono font-medium">{patient.patientCode}</p>
            </div>
            
            <div className="space-y-3 pt-4 border-t border-border text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Mobile</span>
                <span className="font-medium">{patient.mobile}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Gender</span>
                <span className="font-medium">{patient.gender}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">DOB</span>
                <span className="font-medium">{new Date(patient.dateOfBirth).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Registered</span>
                <span className="font-medium">{new Date(patient.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Medical History */}
        <div className="lg:col-span-8 space-y-6">
          <Card className="bg-card/50 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Activity className="h-5 w-5 text-blue-500" />
                Clinical Consultations
              </CardTitle>
            </CardHeader>
            <CardContent>
              {patient.consultations.length === 0 ? <p className="text-sm text-muted-foreground">No past consultations.</p> : (
                <div className="space-y-3">
                  {patient.consultations.map((c: any) => (
                    <div key={c.id} className="p-4 border border-border rounded-lg bg-card">
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-semibold text-blue-500">{c.diagnosis}</span>
                        <span className="text-xs text-muted-foreground">{new Date(c.date).toLocaleDateString()}</span>
                      </div>
                      <p className="text-sm">Consulting Doctor: {c.doctor}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Pill className="h-5 w-5 text-purple-500" />
                  Prescriptions
                </CardTitle>
              </CardHeader>
              <CardContent>
                {patient.prescriptions.length === 0 ? <p className="text-sm text-muted-foreground">No prescriptions.</p> : (
                  <div className="space-y-3">
                    {patient.prescriptions.map((p: any) => (
                      <div key={p.id} className="p-3 border border-border rounded-lg bg-card text-sm">
                        <div className="text-xs text-muted-foreground mb-2">{new Date(p.date).toLocaleDateString()}</div>
                        {p.items.map((i: any, idx: number) => (
                          <div key={idx} className="flex justify-between">
                            <span className="font-medium">{i.name}</span>
                            <span className="text-muted-foreground">{i.dosage}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <FlaskConical className="h-5 w-5 text-orange-500" />
                  Lab Reports
                </CardTitle>
              </CardHeader>
              <CardContent>
                {patient.labOrders.length === 0 ? <p className="text-sm text-muted-foreground">No lab orders.</p> : (
                  <div className="space-y-3">
                    {patient.labOrders.map((l: any) => (
                      <div key={l.id} className="p-3 border border-border rounded-lg bg-card text-sm">
                        <div className="flex justify-between mb-2">
                          <span className="text-xs text-muted-foreground">{new Date(l.date).toLocaleDateString()}</span>
                          <span className="text-xs font-bold text-emerald-500">{l.status}</span>
                        </div>
                        <div>{l.tests.join(', ')}</div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

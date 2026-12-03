"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Bed, Users, LogIn, Activity, Clock, CreditCard, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, Button } from "@hrlps/ui";
import { api } from "@/lib/api";

export default function IPDashboard() {
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [beds, setBeds] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  
  // Form States
  const [showAdmitForm, setShowAdmitForm] = useState(false);
  const [patientId, setPatientId] = useState("");
  const [bedId, setBedId] = useState("");
  const [reason, setReason] = useState("");
  const [recommendationId, setRecommendationId] = useState<string | null>(null);

  const [transferAdmissionId, setTransferAdmissionId] = useState<string | null>(null);
  const [transferBedId, setTransferBedId] = useState("");

  const fetchData = async () => {
    try {
      const [admRes, bedsRes, patientsRes, recRes] = await Promise.all([
        api.get('/admissions'),
        api.get('/facilities/beds'),
        api.get('/patients'),
        api.get('/admissions/recommendations')
      ]);
      setAdmissions(admRes.data);
      setBeds(bedsRes.data);
      setPatients(patientsRes.data);
      setRecommendations(recRes.data);
    } catch (error) {
      console.error("Failed to fetch IP data", error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/admissions', {
        patientId,
        bedId,
        reasonForAdmission: reason,
        admittingDoctorId: "auto-assign-or-select", // Simplified for MVP
        recommendationId
      });
      alert("Patient Admitted Successfully!");
      setShowAdmitForm(false);
      setRecommendationId(null);
      fetchData();
    } catch (error) {
      alert("Failed to admit patient");
    }
  };

  const startAdmitFromRecommendation = (rec: any) => {
    setPatientId(rec.patientId);
    setReason(rec.reason);
    setRecommendationId(rec.id);
    setShowAdmitForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDischarge = async (admissionId: string) => {
    if (!confirm("Are you sure you want to generate the final discharge bill and discharge this patient?")) return;
    try {
      await api.post(`/admissions/${admissionId}/discharge`, { paymentMode: 'CASH' });
      alert("Patient Discharged Successfully! Final bill generated.");
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || "Failed to discharge patient");
    }
  };

  const handleTransfer = async () => {
    if (!transferAdmissionId || !transferBedId) return;
    try {
      await api.post(`/admissions/${transferAdmissionId}/transfer`, { newBedId: transferBedId });
      alert("Patient Transferred Successfully!");
      setTransferAdmissionId(null);
      setTransferBedId("");
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || "Failed to transfer patient");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Inpatient (IP) Management</h1>
          <p className="text-muted-foreground">Manage admissions, bed allocations, and discharges.</p>
        </div>
        <Button onClick={() => {
          setShowAdmitForm(!showAdmitForm);
          if (!showAdmitForm) setRecommendationId(null); // Reset recommendation link when manually opening
        }}>
          <LogIn className="mr-2 h-4 w-4" />
          {showAdmitForm ? "Cancel" : "Manual Admission"}
        </Button>
      </div>

      {showAdmitForm && (
        <Card className="bg-card/50 backdrop-blur-sm border-primary/20">
          <CardHeader>
            <CardTitle>{recommendationId ? "Admit Patient (From Recommendation)" : "Admit Patient"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium">Select Patient</label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={patientId} onChange={(e) => setPatientId(e.target.value)} required disabled={!!recommendationId}>
                  <option value="">-- Choose Patient --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.firstName} {p.lastName} ({p.patientCode})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Select Available Bed</label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={bedId} onChange={(e) => setBedId(e.target.value)} required>
                  <option value="">-- Choose Bed --</option>
                  {beds.filter(b => b.status === 'AVAILABLE').map(b => (
                    <option key={b.id} value={b.id}>{b.bedNumber} - {b.bedType} (₹{b.dailyCharge}/day)</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Reason for Admission</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={reason} onChange={(e) => setReason(e.target.value)} required />
              </div>
              <div className="md:col-span-3 flex justify-end">
                <Button type="submit">Confirm Admission</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Pending Recommendations */}
      {recommendations.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold mb-4 text-amber-600 dark:text-amber-400 flex items-center">
            <AlertCircle className="mr-2 h-5 w-5" /> Pending Doctor Recommendations
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recommendations.map(rec => (
              <Card key={rec.id} className="border-amber-500/40 bg-amber-500/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">{rec.patient?.firstName} {rec.patient?.lastName}</CardTitle>
                  <div className="text-xs text-muted-foreground">ID: {rec.patient?.patientCode}</div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-sm">
                    <strong>Type:</strong> {rec.type}<br/>
                    <strong>Reason:</strong> {rec.reason}<br/>
                    <strong>Doctor:</strong> {rec.consultation?.doctor?.fullName}
                  </div>
                  <Button className="w-full" variant="outline" onClick={() => startAdmitFromRecommendation(rec)}>
                    Assign Bed & Admit
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Bed Matrix */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Bed Matrix</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {beds.map((bed) => (
            <motion.div whileHover={{ scale: 1.05 }} key={bed.id} className={`p-4 rounded-xl border flex flex-col items-center justify-center text-center ${bed.status === 'AVAILABLE' ? 'bg-green-500/10 border-green-500/50 text-green-700 dark:text-green-400' : 'bg-red-500/10 border-red-500/50 text-red-700 dark:text-red-400'}`}>
              <Bed className="h-8 w-8 mb-2 opacity-80" />
              <span className="font-bold text-lg">{bed.bedNumber}</span>
              <span className="text-xs uppercase tracking-wider">{bed.status}</span>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Current Admissions */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Current Admissions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {admissions.filter(a => a.status !== 'DISCHARGED').map((adm) => (
            <Card key={adm.id} className="overflow-hidden">
              <div className="h-2 bg-blue-500 w-full"></div>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex justify-between">
                  <span>{adm.patient.firstName} {adm.patient.lastName}</span>
                  <span className="text-xs bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 px-2 py-1 rounded-full">{adm.admissionNumber}</span>
                </CardTitle>
                <div className="text-sm text-muted-foreground flex items-center gap-1">
                  <Bed className="h-3 w-3" /> Bed: {adm.bed.bedNumber}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm"><strong>Reason:</strong> {adm.reasonForAdmission}</p>
                <p className="text-sm text-muted-foreground"><Clock className="h-3 w-3 inline mr-1" /> Admitted: {new Date(adm.admissionDate).toLocaleDateString()}</p>
                <div className="pt-3 border-t flex flex-col gap-3">
                  <div className="flex justify-between">
                    <Button variant="outline" size="sm" onClick={() => setTransferAdmissionId(transferAdmissionId === adm.id ? null : adm.id)}>Transfer Bed</Button>
                    <Button variant="destructive" size="sm" onClick={() => handleDischarge(adm.id)}>Discharge</Button>
                  </div>
                  {transferAdmissionId === adm.id && (
                    <div className="bg-accent/50 p-3 rounded-md flex gap-2 items-center border border-border">
                      <select className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-sm" value={transferBedId} onChange={(e) => setTransferBedId(e.target.value)}>
                        <option value="">-- Choose New Bed --</option>
                        {beds.filter(b => b.status === 'AVAILABLE').map(b => (
                          <option key={b.id} value={b.id}>{b.bedNumber} - {b.bedType}</option>
                        ))}
                      </select>
                      <Button size="sm" onClick={handleTransfer} disabled={!transferBedId}>Confirm</Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

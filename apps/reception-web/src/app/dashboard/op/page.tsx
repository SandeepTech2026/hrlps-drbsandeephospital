"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, Button, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, PaymentModeSelect, PaymentModeValue, paymentModeLabel, formatDate, doctorName } from "@hrlps/ui";
import { Search, UserPlus, FileText, CheckCircle2, Stethoscope } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";

interface Patient {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  mobile: string;
}

/** What registering the selected patient would cost right now, as decided by the server. */
interface FeePreview {
  visitType: "NEW_OP_REQUIRED" | "FREE_FOLLOW_UP";
  amountDue: number;
  consultationValidUntil: string;
}

interface Doctor {
  id: string;
  username: string;
  fullName: string | null;
  specialization: string | null;
}

export default function OPRegistrationPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const [opResult, setOpResult] = useState<any>(null);
  const [feePreview, setFeePreview] = useState<FeePreview | null>(null);
  const [feeError, setFeeError] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentModeValue | "">("");
  const [paymentReference, setPaymentReference] = useState("");
  const [generating, setGenerating] = useState(false);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [assignedDoctorName, setAssignedDoctorName] = useState<string | null>(null);

  useEffect(() => {
    api.get("/staff?role=DOCTOR").then((res) => setDoctors(res.data.data)).catch(() => {});
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSearching(true);
    try {
      const res = await api.get(`/patients?query=${searchQuery}`);
      setPatients(res.data);
    } catch (err) {
      console.error("Search failed");
    } finally {
      setIsSearching(false);
    }
  };

  // Ask the server whether this visit carries a fee or is a free follow-up, so
  // the front desk knows what to collect before registering. The server makes
  // the same decision again when the visit is created.
  const loadFeePreview = async (patientId: string) => {
    setFeePreview(null);
    setFeeError(null);
    try {
      const res = await api.get(`/op-visits/preview?patientId=${patientId}`);
      setFeePreview(res.data);
    } catch (err: any) {
      setFeeError(err.response?.data?.error || "Could not check the consultation fee");
    }
  };

  const handleSelectPatient = (patient: Patient) => {
    setSelectedPatient(patient);
    setOpResult(null);
    setPaymentMode("");
    setPaymentReference("");
    loadFeePreview(patient.id);
  };

  const feeDue = (feePreview?.amountDue ?? 0) > 0;
  const canGenerate = !!feePreview && !generating && (!feeDue || paymentMode !== "");

  const handleGenerateOP = async () => {
    if (!selectedPatient || !canGenerate) return;
    setGenerating(true);
    try {
      const res = await api.post('/op-visits', {
        patientId: selectedPatient.id,
        ...(feeDue ? { paymentMode, paymentReference: paymentReference.trim() || undefined } : {}),
      });
      setOpResult(res.data);
      setSelectedDoctorId("");
      setAssignedDoctorName(null);
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to generate OP visit");
      // The fee can change between the check and the registration (for
      // example a follow-up window that has just ended), so check it again.
      loadFeePreview(selectedPatient.id);
    } finally {
      setGenerating(false);
    }
  };

  const handleAssignDoctor = async () => {
    if (!opResult || !selectedDoctorId) return;
    setAssigning(true);
    try {
      await api.put(`/op-visits/${opResult.id}/assign-doctor`, { doctorId: selectedDoctorId });
      const doc = doctors.find((d) => d.id === selectedDoctorId);
      setAssignedDoctorName(doctorName(doc) || null);
      toast.success("Doctor assigned — patient added to their queue");
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to assign doctor");
    } finally {
      setAssigning(false);
    }
  };

  const handlePrintReceipt = async () => {
    if (!opResult) return;
    try {
      const res = await api.get(`/op-visits/${opResult.id}/receipt.pdf`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `receipt-${opResult.receiptNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      toast.error("Failed to generate receipt");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">OP Registration</h2>
        <Button className="gap-2" onClick={() => router.push("/dashboard/patients/register")}>
          <UserPlus className="h-4 w-4" />
          New Patient
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Search Panel */}
        <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Search className="h-5 w-5 text-primary" />
              Find Patient
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSearch} className="flex gap-2 mb-6">
              <input
                type="text"
                placeholder="Name, Mobile, or PAT-XXX"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 min-w-0 h-10 px-3 rounded-md border border-input bg-transparent text-sm"
              />
              <Button type="submit" disabled={isSearching}>Find</Button>
            </form>

            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
              {patients.map(p => (
                <div
                  key={p.id}
                  onClick={() => handleSelectPatient(p)}
                  className={`p-4 rounded-lg border cursor-pointer transition-all ${selectedPatient?.id === p.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
                >
                  <div className="font-semibold">{p.firstName} {p.lastName}</div>
                  <div className="text-sm text-muted-foreground">{p.patientCode} • {p.mobile}</div>
                </div>
              ))}
              {patients.length === 0 && !isSearching && (
                <div className="text-center text-muted-foreground text-sm py-8">
                  No patients found
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Action Panel */}
        <Card className="lg:col-span-8 bg-card/50 backdrop-blur-sm min-h-[400px]">
          <CardHeader>
            <CardTitle className="text-lg">Registration Actions</CardTitle>
          </CardHeader>
          <CardContent>
            {!selectedPatient ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground py-20">
                <FileText className="h-16 w-16 mb-4 opacity-20" />
                <p>Select a patient to generate OP</p>
              </div>
            ) : !opResult ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <div className="p-6 bg-accent/50 rounded-xl border border-border">
                  <h3 className="text-xl font-bold mb-1">{selectedPatient.firstName} {selectedPatient.lastName}</h3>
                  <p className="text-muted-foreground">{selectedPatient.patientCode}</p>
                </div>

                {feeError ? (
                  <div className="p-4 rounded-xl border border-destructive/40 bg-destructive/10 text-sm text-destructive flex items-center justify-between gap-4">
                    <span>{feeError}</span>
                    <Button variant="outline" size="sm" onClick={() => loadFeePreview(selectedPatient.id)}>Try again</Button>
                  </div>
                ) : !feePreview ? (
                  <div className="h-24 rounded-xl bg-secondary animate-pulse" aria-label="Checking the consultation fee" />
                ) : feeDue ? (
                  <div className="p-6 rounded-xl border border-border bg-card space-y-5">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <p className="text-sm text-muted-foreground">New consultation</p>
                        <p className="text-sm text-muted-foreground">Fee to collect</p>
                      </div>
                      <p className="text-3xl font-bold">₹{feePreview.amountDue}</p>
                    </div>
                    <PaymentModeSelect
                      mode={paymentMode}
                      onModeChange={setPaymentMode}
                      reference={paymentReference}
                      onReferenceChange={setPaymentReference}
                      disabled={generating}
                    />
                  </div>
                ) : (
                  <div className="p-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10">
                    <p className="font-semibold text-emerald-600">Free follow-up</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Covered by the earlier consultation until {formatDate(feePreview.consultationValidUntil)}. No payment to collect.
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <Button size="lg" onClick={handleGenerateOP} disabled={!canGenerate} className="w-full sm:w-auto">
                    {generating ? "Generating..." : feeDue ? "Collect & Generate OP" : "Generate OP & Token"}
                  </Button>
                  {feeDue && paymentMode === "" && (
                    <p className="text-sm text-muted-foreground">Choose how the fee was paid.</p>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-6 text-center py-10">
                <div className="flex justify-center mb-4">
                  <CheckCircle2 className="h-20 w-20 text-emerald-500" />
                </div>
                <h3 className="text-2xl font-bold">OP Generated Successfully</h3>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
                  <div className="p-4 border border-border rounded-xl bg-card">
                    <p className="text-sm text-muted-foreground">Token</p>
                    <p className="text-2xl font-bold text-primary">{opResult.queueEntry?.tokenNumber ?? opResult.tokenNumber}</p>
                  </div>
                  <div className="p-4 border border-border rounded-xl bg-card">
                    <p className="text-sm text-muted-foreground">Status</p>
                    <p className="text-lg font-bold text-emerald-500">{opResult.status.replace(/_/g, ' ')}</p>
                  </div>
                  <div className="p-4 border border-border rounded-xl bg-card">
                    <p className="text-sm text-muted-foreground">Amount Paid</p>
                    <p className="text-2xl font-bold">₹{opResult.amountPaid}</p>
                    {opResult.amountPaid > 0 && (
                      <p className="text-xs text-muted-foreground mt-1">{paymentModeLabel(opResult.paymentMode)}</p>
                    )}
                  </div>
                  <div className="p-4 border border-border rounded-xl bg-card">
                    <p className="text-sm text-muted-foreground">Valid Until</p>
                    <p className="text-lg font-bold">{formatDate(opResult.consultationValidUntil)}</p>
                  </div>
                </div>

                <div className="max-w-md mx-auto text-left pt-6">
                  <div className="p-5 border border-border rounded-xl bg-card space-y-3">
                    <div className="flex items-center gap-2 font-semibold">
                      <Stethoscope className="h-4 w-4 text-primary" />
                      Assign Doctor
                    </div>
                    {assignedDoctorName ? (
                      <p className="text-sm text-emerald-500 font-medium">Assigned to {assignedDoctorName}</p>
                    ) : (
                      <div className="flex gap-2">
                        <Select value={selectedDoctorId} onValueChange={setSelectedDoctorId}>
                          <SelectTrigger className="flex-1">
                            <SelectValue placeholder="Select a doctor">
                              {doctorName(doctors.find((d) => d.id === selectedDoctorId))}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {doctors.map((d) => (
                              <SelectItem key={d.id} value={d.id}>
                                {doctorName(d)}{d.specialization ? ` — ${d.specialization}` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button onClick={handleAssignDoctor} disabled={!selectedDoctorId || assigning}>
                          {assigning ? "Assigning..." : "Assign"}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4">
                  <Button variant="outline" className="gap-2" onClick={handlePrintReceipt}>
                    <FileText className="h-4 w-4" />
                    Print Receipt
                  </Button>
                </div>
              </motion.div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

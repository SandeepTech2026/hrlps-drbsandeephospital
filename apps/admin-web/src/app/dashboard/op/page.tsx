"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Search, UserPlus, FileText, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { PaymentModeSelect, PaymentModeValue, formatDate } from "@hrlps/ui";

interface Patient {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  mobile: string;
}

export default function OPRegistrationPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  
  const [opResult, setOpResult] = useState<any>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentModeValue | "">("");
  const [paymentReference, setPaymentReference] = useState("");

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

  const handleGenerateOP = async () => {
    if (!selectedPatient) return;
    try {
      // The server decides whether a fee is due. The payment mode is used only
      // when it is; a free follow-up records no payment.
      const res = await api.post('/op-visits', {
        patientId: selectedPatient.id,
        ...(paymentMode ? { paymentMode, paymentReference: paymentReference.trim() || undefined } : {}),
      });
      setOpResult(res.data);
      setPaymentMode("");
      setPaymentReference("");
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to generate OP visit");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">OP Registration</h2>
        <Button className="gap-2">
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
                className="flex-1 h-10 px-3 rounded-md border border-input bg-transparent text-sm"
              />
              <Button type="submit" disabled={isSearching}>Find</Button>
            </form>

            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
              {patients.map(p => (
                <div 
                  key={p.id}
                  onClick={() => { setSelectedPatient(p); setOpResult(null); }}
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
                
                <div className="p-6 rounded-xl border border-border bg-card space-y-2">
                  <PaymentModeSelect
                    mode={paymentMode}
                    onModeChange={setPaymentMode}
                    reference={paymentReference}
                    onReferenceChange={setPaymentReference}
                  />
                  <p className="text-xs text-muted-foreground">Needed when a consultation fee is due. Not used for a free follow-up.</p>
                </div>

                <div className="flex gap-4">
                  <Button size="lg" onClick={handleGenerateOP} className="w-full sm:w-auto">
                    Generate OP & Token
                  </Button>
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
                    <p className="text-2xl font-bold text-primary">{opResult.tokenNumber}</p>
                  </div>
                  <div className="p-4 border border-border rounded-xl bg-card">
                    <p className="text-sm text-muted-foreground">Status</p>
                    <p className="text-lg font-bold text-emerald-500">{opResult.status.replace(/_/g, ' ')}</p>
                  </div>
                  <div className="p-4 border border-border rounded-xl bg-card">
                    <p className="text-sm text-muted-foreground">Amount Paid</p>
                    <p className="text-2xl font-bold">₹{opResult.amountPaid}</p>
                  </div>
                  <div className="p-4 border border-border rounded-xl bg-card">
                    <p className="text-sm text-muted-foreground">Valid Until</p>
                    <p className="text-lg font-bold">{formatDate(opResult.consultationValidUntil)}</p>
                  </div>
                </div>

                <div className="pt-8">
                  <Button variant="outline" className="gap-2">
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

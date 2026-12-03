"use client";

import { useState, useEffect } from "react";
import { Shield, FileText, CheckCircle, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function InsuranceDashboard() {
  const [claims, setClaims] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);

  // Form State
  const [patientId, setPatientId] = useState("");
  const [providerId, setProviderId] = useState("");
  const [dischargeBillId, setDischargeBillId] = useState("");
  const [claimAmount, setClaimAmount] = useState("");

  const fetchData = async () => {
    try {
      const [claimRes, provRes] = await Promise.all([
        api.get('/insurance/claims'),
        api.get('/insurance/providers')
      ]);
      setClaims(claimRes.data);
      setProviders(provRes.data);
    } catch (error) {
      console.error("Failed to fetch Insurance data", error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/insurance/claims', {
        patientId,
        providerId,
        dischargeBillId: dischargeBillId || undefined,
        claimAmount: parseFloat(claimAmount)
      });
      alert("Claim Submitted to TPA Successfully!");
      setPatientId("");
      setDischargeBillId("");
      setClaimAmount("");
      fetchData();
    } catch (error) {
      alert("Failed to submit claim");
    }
  };

  const updateClaimStatus = async (id: string, status: string) => {
    try {
      let approvedAmount = null;
      if (status === 'APPROVED' || status === 'PARTIALLY_APPROVED') {
        const amt = prompt("Enter the exact amount approved by the TPA (₹):");
        if (!amt) return; // Cancelled
        approvedAmount = parseFloat(amt);
      }

      await api.put(`/insurance/claims/${id}/status`, { status, approvedAmount });
      alert(`Claim marked as ${status}. Revenue updated in Finance Ledger.`);
      fetchData();
    } catch (error) {
      alert("Failed to update claim status");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Insurance & TPA Claims</h1>
          <p className="text-muted-foreground">Manage patient cashless claims and track receivables.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Submit Claim Form */}
        <Card className="bg-card/50 backdrop-blur-sm md:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> File New Claim</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitClaim} className="space-y-4">
              <div>
                <label className="text-sm font-medium">Patient ID</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={patientId} onChange={(e) => setPatientId(e.target.value)} required />
              </div>
              <div>
                <label className="text-sm font-medium">Insurance Provider (TPA)</label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={providerId} onChange={(e) => setProviderId(e.target.value)} required>
                  <option value="">-- Select TPA --</option>
                  {providers.map(p => <option key={p.id} value={p.id}>{p.providerName}</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Discharge Bill ID (Optional)</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={dischargeBillId} onChange={(e) => setDischargeBillId(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Requested Claim Amount (₹)</label>
                <input type="number" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={claimAmount} onChange={(e) => setClaimAmount(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full">Submit Claim to TPA</Button>
            </form>
          </CardContent>
        </Card>

        {/* Claims Board */}
        <div className="md:col-span-2 space-y-4">
          <h2 className="text-xl font-bold">Active Claims Tracking</h2>
          
          <div className="grid grid-cols-1 gap-4 max-h-[600px] overflow-y-auto pr-2">
            {claims.map((claim) => (
              <Card key={claim.id} className="relative overflow-hidden">
                <div className={`absolute top-0 left-0 w-1 h-full ${claim.status === 'APPROVED' ? 'bg-green-500' : claim.status === 'PENDING' ? 'bg-yellow-500' : 'bg-red-500'}`}></div>
                <CardContent className="p-4 pl-6 flex justify-between items-center">
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      {claim.claimNumber} <span className="text-xs bg-muted px-2 py-1 rounded-full">{claim.provider.providerName}</span>
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">Patient: {claim.patient.firstName} {claim.patient.lastName}</div>
                    <div className="text-sm mt-1">
                      <strong>Requested:</strong> ₹{claim.claimAmount}
                      {claim.approvedAmount && <span className="text-green-600 ml-2"><strong>Approved:</strong> ₹{claim.approvedAmount}</span>}
                    </div>
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    {claim.status === 'PENDING' ? (
                      <>
                        <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => updateClaimStatus(claim.id, 'APPROVED')}>Approve</Button>
                        <Button size="sm" variant="destructive" onClick={() => updateClaimStatus(claim.id, 'REJECTED')}>Reject</Button>
                      </>
                    ) : (
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${claim.status === 'APPROVED' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {claim.status}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
            {claims.length === 0 && <div className="text-muted-foreground">No active claims found.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pill, Search, ShoppingCart, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";

export default function PharmacyPage() {
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [selectedRx, setSelectedRx] = useState<any>(null);
  const [medicines, setMedicines] = useState<any[]>([]);
  
  const [billingResult, setBillingResult] = useState<any>(null);

  useEffect(() => {
    // In a real app we'd fetch actual unbilled prescriptions
    // api.get('/pharmacy/unbilled').then(res => setPrescriptions(res.data));
    api.get('/inventory').then(res => setMedicines(res.data)).catch(() => null);

    setPrescriptions([
      { id: '1', patientName: 'John Doe', doctorName: 'Dr. Smith', date: new Date().toISOString(), items: [
        { medicineName: 'Paracetamol 500mg', quantity: 10, prescribedDosage: '1-1-1' },
        { medicineName: 'Amoxicillin 250mg', quantity: 5, prescribedDosage: '1-0-1' }
      ]},
      { id: '2', patientName: 'Jane Smith', doctorName: 'Dr. Adam', date: new Date().toISOString(), items: [
        { medicineName: 'Cetirizine 10mg', quantity: 10, prescribedDosage: '0-0-1' }
      ]}
    ]);
  }, []);

  const calculateTotal = () => {
    if (!selectedRx) return 0;
    return selectedRx.items.reduce((acc: number, item: any) => {
      const invMed = medicines.find(m => m.name === item.medicineName);
      const price = invMed ? invMed.sellingPrice : 0;
      return acc + (price * item.quantity);
    }, 0);
  };

  const handleBill = async () => {
    if (!selectedRx) return;
    try {
      const itemsToBill = selectedRx.items.map((item: any) => ({
        medicineId: medicines.find(m => m.name === item.medicineName)?.id || 'mock-id',
        quantity: item.quantity
      }));

      const res = await api.post('/pharmacy/bill', { items: itemsToBill });
      setBillingResult(res.data);
    } catch (err) {
      alert("Billing failed. Ensure sufficient stock.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-8rem)]">
      {/* Rx Queue */}
      <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm h-full flex flex-col">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg flex items-center gap-2">
            <Pill className="h-5 w-5 text-purple-500" />
            Unbilled Prescriptions
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto space-y-3">
          {prescriptions.map(rx => (
            <div 
              key={rx.id}
              onClick={() => { setSelectedRx(rx); setBillingResult(null); }}
              className={`p-4 rounded-lg border cursor-pointer transition-all ${selectedRx?.id === rx.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="font-semibold">{rx.patientName}</div>
              <div className="text-sm text-muted-foreground flex justify-between">
                <span>{rx.doctorName}</span>
                <span>{rx.items.length} items</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Billing Panel */}
      <Card className="lg:col-span-8 bg-card/50 backdrop-blur-sm h-full flex flex-col overflow-hidden">
        {!selectedRx ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <ShoppingCart className="h-16 w-16 mb-4 opacity-20" />
            <p>Select a prescription to process billing</p>
          </div>
        ) : !billingResult ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col h-full">
            <CardHeader className="border-b border-border bg-accent/30 py-4">
              <CardTitle className="text-xl">Billing: {selectedRx.patientName}</CardTitle>
              <p className="text-sm text-muted-foreground">Prescribed by {selectedRx.doctorName}</p>
            </CardHeader>

            <CardContent className="flex-1 overflow-y-auto p-6">
              <div className="space-y-4">
                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-accent/50 text-left">
                      <tr>
                        <th className="p-3 font-medium">Medicine</th>
                        <th className="p-3 font-medium text-center">Qty</th>
                        <th className="p-3 font-medium text-right">Unit Price</th>
                        <th className="p-3 font-medium text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedRx.items.map((item: any, idx: number) => {
                        const invMed = medicines.find(m => m.name === item.medicineName);
                        const price = invMed ? invMed.sellingPrice : 0;
                        const lineTotal = price * item.quantity;
                        const inStock = invMed ? invMed.stock >= item.quantity : false;

                        return (
                          <tr key={idx} className="bg-card">
                            <td className="p-3">
                              <div className="font-medium">{item.medicineName}</div>
                              <div className="text-xs text-muted-foreground">{item.prescribedDosage}</div>
                              {!inStock && <div className="text-xs text-destructive mt-1">Insufficient Stock!</div>}
                            </td>
                            <td className="p-3 text-center">{item.quantity}</td>
                            <td className="p-3 text-right">₹{price}</td>
                            <td className="p-3 text-right font-medium">₹{lineTotal}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end pt-4">
                  <div className="text-right">
                    <p className="text-sm text-muted-foreground mb-1">Grand Total</p>
                    <p className="text-4xl font-bold text-primary">₹{calculateTotal()}</p>
                  </div>
                </div>
              </div>
            </CardContent>

            <div className="p-4 border-t border-border bg-card">
              <div className="flex justify-between items-center text-sm text-muted-foreground">
                <p>Prices are strictly fixed by Super Admin.</p>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setSelectedRx(null)}>Cancel</Button>
                  <Button onClick={handleBill} className="bg-emerald-500 hover:bg-emerald-600 text-white">Confirm Payment</Button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center justify-center h-full text-center p-6 space-y-6">
            <CheckCircle2 className="h-20 w-20 text-emerald-500" />
            <div>
              <h3 className="text-2xl font-bold">Payment Successful</h3>
              <p className="text-muted-foreground mt-2">Inventory stock has been automatically reduced.</p>
            </div>
            <div className="bg-card border border-border rounded-xl p-6 w-full max-w-sm">
              <p className="text-sm text-muted-foreground mb-1">Bill Number</p>
              <p className="text-xl font-mono font-bold mb-4">{billingResult.billNumber}</p>
              <p className="text-sm text-muted-foreground mb-1">Amount Collected</p>
              <p className="text-3xl font-bold text-emerald-500">₹{billingResult.amount}</p>
            </div>
            <Button variant="outline" onClick={() => { setBillingResult(null); setSelectedRx(null); }}>
              Back to Queue
            </Button>
          </motion.div>
        )}
      </Card>
    </div>
  );
}

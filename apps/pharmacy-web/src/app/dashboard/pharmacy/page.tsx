"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pill, Search, ShoppingCart, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { Input, printBill, PaymentModeSelect, PaymentModeValue, paymentModeLabel, formatRupees, doctorName, personName, HospitalDetails } from "@hrlps/ui";

export default function PharmacyPage() {
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [selectedRx, setSelectedRx] = useState<any>(null);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  
  const [billingResult, setBillingResult] = useState<any>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentModeValue | "">("");
  const [paymentReference, setPaymentReference] = useState("");
  const [billing, setBilling] = useState(false);
  const [hospital, setHospital] = useState<HospitalDetails | null>(null);

  // Closing a prescription without a bill (patient buys elsewhere, not in stock...).
  const [closing, setClosing] = useState(false);
  const [closeReason, setCloseReason] = useState("");
  const [closeBusy, setCloseBusy] = useState(false);

  // Today's bills, for printing a bill again.
  const [todaysBills, setTodaysBills] = useState<any[]>([]);
  const [showBills, setShowBills] = useState(false);
  const loadTodaysBills = () => api.get('/pharmacy/bills').then(res => setTodaysBills(res.data)).catch(() => null);

  const selectPrescription = (rx: any) => {
    setSelectedRx(rx);
    setBillingResult(null);
    setPaymentMode("");
    setPaymentReference("");
    setClosing(false);
    setCloseReason("");
  };

  useEffect(() => {
    api.get('/pharmacy/prescriptions/pending').then(res => {
      // Map the backend format to what the frontend expects
      const formatted = res.data.map((rx: any) => ({
        id: rx.id,
        patientName: `${rx.patient.firstName} ${rx.patient.lastName}`,
        patientCode: rx.patient.patientCode,
        mobile: rx.patient.mobile,
        doctorName: doctorName(rx.consultation?.doctor) || "—",
        date: rx.createdAt,
        items: rx.items.map((item: any) => ({
          medicineId: item.medicineId,
          medicineName: item.medicineName,
          // When the doctor wrote no quantity the pharmacist must enter the
          // quantity actually dispensed; nothing is assumed.
          quantity: Number.isInteger(item.quantity) && item.quantity > 0 ? item.quantity : 0,
          quantityFromDoctor: Number.isInteger(item.quantity) && item.quantity > 0,
          prescribedDosage: [item.dosage, item.duration].filter(Boolean).join(" for ")
        }))
      }));
      setPrescriptions(formatted);
    });
    api.get('/inventory/medicines').then(res => setMedicines(res.data)).catch(() => null);
    // Hospital details for the printed bill's letterhead.
    api.get('/hospital').then(res => setHospital(res.data)).catch(() => null);
    loadTodaysBills();
  }, []);

  const handleClose = async () => {
    const reason = closeReason.trim();
    if (!selectedRx || reason.length < 3 || closeBusy) return;
    setCloseBusy(true);
    try {
      await api.post(`/pharmacy/prescriptions/${selectedRx.id}/close`, { reason });
      setPrescriptions((list) => list.filter((rx) => rx.id !== selectedRx.id));
      setSelectedRx(null);
      setClosing(false);
      setCloseReason("");
    } catch (err: any) {
      alert(err.response?.data?.error || "The prescription could not be closed.");
    } finally {
      setCloseBusy(false);
    }
  };

  // Print a saved bill again. The server records every reprint, and the
  // paper says "Duplicate copy" so it cannot pass as the original.
  const handleReprint = async (billId: string) => {
    try {
      const bill = (await api.post(`/pharmacy/bills/${billId}/reprint`)).data;
      printBill({
        hospital,
        title: "Pharmacy Bill (Duplicate copy)",
        showDrugLicence: true,
        patient: { name: `${bill.patient.firstName} ${bill.patient.lastName}`, code: bill.patient.patientCode, mobile: bill.patient.mobile },
        bill: {
          billNumber: bill.billNumber,
          date: bill.createdAt,
          paymentMode: paymentModeLabel(bill.paymentMode),
          collectedBy: personName(bill.collectedBy),
          doctor: doctorName(bill.prescription?.consultation?.doctor) || null,
        },
        items: bill.items.map((item: any) => ({ description: item.medicine?.name ?? "Medicine", quantity: item.quantity, amount: item.unitPrice * item.quantity })),
        totalAmount: bill.amount,
      });
    } catch (err: any) {
      alert(err.response?.data?.error || "The bill could not be opened.");
    }
  };

  const handlePrintBill = () => {
    if (!selectedRx || !billingResult) return;
    printBill({
      hospital,
      title: "Pharmacy Bill",
      showDrugLicence: true,
      patient: { name: selectedRx.patientName, code: selectedRx.patientCode, mobile: selectedRx.mobile },
      bill: {
        billNumber: billingResult.billNumber,
        date: billingResult.createdAt || new Date(),
        paymentMode: paymentModeLabel(billingResult.paymentMode),
        collectedBy: personName(billingResult.collectedBy),
        doctor: selectedRx.doctorName === "—" ? null : selectedRx.doctorName,
      },
      // The lines come from the saved bill, so the print shows exactly what
      // was billed and at what price.
      items: (billingResult.items ?? []).map((item: any) => ({
        description: item.medicine?.name ?? "Medicine",
        quantity: item.quantity,
        amount: item.unitPrice * item.quantity,
      })),
      totalAmount: billingResult.amount,
    });
  };

  const calculateTotal = () => {
    if (!selectedRx) return 0;
    return selectedRx.items.reduce((acc: number, item: any) => {
      const invMed = catalogMedicine(item);
      const price = invMed ? invMed.sellingPrice : 0;
      return acc + (price * item.quantity);
    }, 0);
  };

  // The catalog medicine for a prescribed item: the one the doctor picked, or
  // the same name when the doctor typed it by hand. A medicine the pharmacy
  // does not keep has no catalog entry; it is shown but never billed.
  const catalogMedicine = (item: any) =>
    medicines.find(m => m.id === item.medicineId) || medicines.find(m => m.name === item.medicineName);

  const billableItems = selectedRx ? selectedRx.items.filter((item: any) => catalogMedicine(item)) : [];
  const quantitiesComplete = billableItems.every((item: any) => Number.isInteger(item.quantity) && item.quantity > 0);
  const canBill = billableItems.length > 0 && quantitiesComplete;

  const setItemQuantity = (index: number, value: string) => {
    const quantity = /^\d{1,4}$/.test(value) ? Number(value) : 0;
    setSelectedRx((current: any) =>
      current ? { ...current, items: current.items.map((item: any, i: number) => (i === index ? { ...item, quantity } : item)) } : current
    );
  };

  const handleBill = async () => {
    if (!selectedRx || paymentMode === "" || billing || !canBill) return;
    setBilling(true);
    try {
      const itemsToBill = billableItems.map((item: any) => ({
        medicineId: catalogMedicine(item).id,
        quantity: item.quantity
      }));

      const res = await api.post('/pharmacy/bill', { 
        prescriptionId: selectedRx.id,
        paymentMode,
        paymentReference: paymentReference.trim() || undefined,
        items: itemsToBill 
      });
      setBillingResult(res.data);
      loadTodaysBills();
    } catch (err: any) {
      alert(err.response?.data?.error || "Billing failed. Ensure sufficient stock.");
    } finally {
      setBilling(false);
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
          <div className="relative mt-2">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search patients..."
              className="pl-8 bg-background/50"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto space-y-3">
          {prescriptions
            .filter(rx => {
              if (!searchQuery.trim()) return true;
              const qParts = searchQuery.toLowerCase().split(' ').filter(Boolean);
              const composite = `${rx.patientName} ${rx.patientCode} ${rx.mobile || ''}`.toLowerCase();
              return qParts.every(part => composite.includes(part));
            })
            .map(rx => (
            <div 
              key={rx.id}
              onClick={() => selectPrescription(rx)}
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
        <div className="border-t border-border">
          <button
            type="button"
            className="w-full flex items-center justify-between px-6 py-3 text-sm font-medium hover:bg-accent/40"
            onClick={() => setShowBills((open) => !open)}
            aria-expanded={showBills}
          >
            <span>Bills today ({todaysBills.length})</span>
            <span className="text-muted-foreground">{showBills ? "Hide" : "Show"}</span>
          </button>
          {showBills && (
            <div className="max-h-56 overflow-y-auto px-4 pb-4 space-y-2">
              {todaysBills.length === 0 && <p className="text-sm text-muted-foreground px-2">No bills yet today.</p>}
              {todaysBills.map((bill) => (
                <div key={bill.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="font-mono text-xs">{bill.billNumber}</div>
                    <div className="truncate">{bill.patient.firstName} {bill.patient.lastName} · {formatRupees(bill.amount)}</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => handleReprint(bill.id)}>Reprint</Button>
                </div>
              ))}
            </div>
          )}
        </div>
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
                        const invMed = catalogMedicine(item);
                        const price = invMed ? invMed.sellingPrice : 0;
                        const lineTotal = price * item.quantity;
                        const inStock = invMed ? invMed.stockQuantity >= item.quantity : false;

                        return (
                          <tr key={idx} className="bg-card">
                            <td className="p-3">
                              <div className="font-medium">{item.medicineName}</div>
                              <div className="text-xs text-muted-foreground">{item.prescribedDosage}</div>
                              {!invMed && <div className="text-xs text-amber-500 mt-1">Not kept by this pharmacy. Not included in the bill.</div>}
                              {invMed && item.quantity > 0 && !inStock && <div className="text-xs text-destructive mt-1">Insufficient Stock!</div>}
                              {invMed && !item.quantityFromDoctor && <div className="text-xs text-amber-500 mt-1">No quantity on the prescription. Enter the quantity given.</div>}
                            </td>
                            <td className="p-3 text-center">
                              {invMed && !item.quantityFromDoctor ? (
                                <input
                                  type="number"
                                  min={1}
                                  step={1}
                                  inputMode="numeric"
                                  aria-label={`Quantity of ${item.medicineName}`}
                                  value={item.quantity > 0 ? item.quantity : ""}
                                  onChange={(e) => setItemQuantity(idx, e.target.value)}
                                  disabled={billing}
                                  className="h-9 w-20 rounded-md border border-input bg-background px-2 text-center text-sm"
                                />
                              ) : (
                                item.quantity > 0 ? item.quantity : "—"
                              )}
                            </td>
                            <td className="p-3 text-right">{invMed ? formatRupees(price) : "—"}</td>
                            <td className="p-3 text-right font-medium">{invMed ? formatRupees(lineTotal) : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col gap-6 pt-4 md:flex-row md:items-end md:justify-between">
                  <PaymentModeSelect
                    mode={paymentMode}
                    onModeChange={setPaymentMode}
                    reference={paymentReference}
                    onReferenceChange={setPaymentReference}
                    disabled={billing}
                  />
                  <div className="text-right">
                    <p className="text-sm text-muted-foreground mb-1">Grand Total</p>
                    <p className="text-4xl font-bold text-primary">{formatRupees(calculateTotal())}</p>
                  </div>
                </div>
              </div>
            </CardContent>

            <div className="p-4 border-t border-border bg-card">
              {closing && (
                <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
                  <p className="text-sm font-medium">Close this prescription without a bill</p>
                  <p className="text-xs text-muted-foreground">
                    Use this only when no medicine is given from this pharmacy. The reason is recorded with your name and the owner sees it.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {["Patient will buy elsewhere", "Medicines not in stock", "Patient declined the medicines"].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setCloseReason(r)}
                        className={`px-3 py-1.5 rounded-md border text-xs ${closeReason === r ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <Input
                    aria-label="Reason"
                    placeholder="Reason (required)"
                    value={closeReason}
                    maxLength={200}
                    onChange={(e) => setCloseReason(e.target.value)}
                  />
                  <div className="flex justify-end gap-3">
                    <Button variant="outline" disabled={closeBusy} onClick={() => { setClosing(false); setCloseReason(""); }}>Keep it open</Button>
                    <Button disabled={closeBusy || closeReason.trim().length < 3} onClick={handleClose}>
                      {closeBusy ? "Saving..." : "Close without bill"}
                    </Button>
                  </div>
                </div>
              )}
              <div className="flex justify-between items-center text-sm text-muted-foreground">
                <div className="flex items-center gap-4">
                  <p>Prices are set by the hospital owner.</p>
                  {!closing && (
                    <button type="button" className="underline hover:text-foreground" onClick={() => setClosing(true)}>
                      Not dispensed
                    </button>
                  )}
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setSelectedRx(null)}>Cancel</Button>
                  <Button onClick={handleBill} disabled={paymentMode === "" || billing || !canBill} className="bg-emerald-500 hover:bg-emerald-600 text-white">
                    {billing ? "Saving..." : billableItems.length === 0 ? "Nothing to bill" : !quantitiesComplete ? "Enter quantities" : paymentMode === "" ? "Choose payment mode" : "Confirm Payment"}
                  </Button>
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
              <p className="text-3xl font-bold text-emerald-500">{formatRupees(billingResult.amount)}</p>
              <p className="text-sm text-muted-foreground mt-2">{paymentModeLabel(billingResult.paymentMode)}</p>
            </div>
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  // This prescription is billed now; take it off the unbilled list.
                  setPrescriptions((list) => list.filter((rx) => rx.id !== selectedRx.id));
                  setBillingResult(null);
                  setSelectedRx(null);
                }}
              >
                Back to Queue
              </Button>
              <Button onClick={handlePrintBill}>
                Print Bill
              </Button>
            </div>
          </motion.div>
        )}
      </Card>
    </div>
  );
}

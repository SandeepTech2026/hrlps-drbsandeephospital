"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FlaskConical, Search, FileText, TestTube } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { Input, printBill, PaymentModeSelect, PaymentModeValue, paymentModeLabel, formatRupees, formatDateTime, doctorName, personName, HospitalDetails } from "@hrlps/ui";

export default function LabPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [billingResult, setBillingResult] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [hospital, setHospital] = useState<HospitalDetails | null>(null);
  const [completing, setCompleting] = useState(false);

  // Today's bills, for printing a bill again.
  const [todaysBills, setTodaysBills] = useState<any[]>([]);
  const [showBills, setShowBills] = useState(false);
  const loadTodaysBills = () => api.get('/lab/bills').then(res => setTodaysBills(res.data)).catch(() => null);

  // Print a saved bill again. The server records every reprint, and the
  // paper says "Duplicate copy" so it cannot pass as the original.
  const handleReprint = async (billId: string) => {
    try {
      const bill = (await api.post(`/lab/bills/${billId}/reprint`)).data;
      printBill({
        hospital,
        title: "Laboratory Bill (Duplicate copy)",
        patient: { name: `${bill.patient.firstName} ${bill.patient.lastName}`, code: bill.patient.patientCode, mobile: bill.patient.mobile },
        bill: {
          billNumber: bill.billNumber,
          date: bill.createdAt,
          paymentMode: paymentModeLabel(bill.paymentMode),
          collectedBy: personName(bill.collectedBy),
          doctor: doctorName(bill.items[0]?.labOrder?.consultation?.doctor) || null,
        },
        items: bill.items.map((item: any) => ({ description: item.labOrder?.service?.name ?? "Lab test", amount: item.unitPrice })),
        totalAmount: bill.amount,
      });
    } catch (err: any) {
      alert(err.response?.data?.error || "The bill could not be opened.");
    }
  };
  const [paymentMode, setPaymentMode] = useState<PaymentModeValue | "">("");
  const [paymentReference, setPaymentReference] = useState("");
  const [billing, setBilling] = useState(false);

  const fetchOrders = () => {
    api.get('/lab/orders/pending').then(res => {
      const formatted = res.data.map((order: any) => ({
        id: order.id,
        patientName: `${order.patient.firstName} ${order.patient.lastName}`,
        patientCode: order.patient.patientCode,
        mobile: order.patient.mobile,
        doctorName: doctorName(order.consultation?.doctor),
        date: order.createdAt,
        status: order.status,
        tests: [order.service.name]
      }));
      setOrders(formatted);
    });
  };

  useEffect(() => {
    fetchOrders();
    api.get('/services').then(res => setServices(res.data.filter((s: any) => s.type === 'LAB_TEST'))).catch(() => null);
    // Hospital details for the printed bill's letterhead.
    api.get('/hospital').then(res => setHospital(res.data)).catch(() => null);
    loadTodaysBills();
  }, []);

  const handlePrintBill = () => {
    if (!selectedOrder || !billingResult) return;
    printBill({
      hospital,
      title: "Laboratory Bill",
      patient: { name: selectedOrder.patientName, code: selectedOrder.patientCode, mobile: selectedOrder.mobile },
      bill: {
        billNumber: billingResult.billNumber,
        date: billingResult.createdAt || new Date(),
        paymentMode: paymentModeLabel(billingResult.paymentMode),
        collectedBy: personName(billingResult.collectedBy),
        doctor: selectedOrder.doctorName,
      },
      // The lines come from the saved bill, so the print shows what was billed.
      items: (billingResult.items ?? []).map((item: any) => ({
        description: item.labOrder?.service?.name ?? "Lab test",
        amount: item.unitPrice,
      })),
      totalAmount: billingResult.amount,
    });
  };

  const calculateTotal = () => {
    if (!selectedOrder) return 0;
    return selectedOrder.tests.reduce((acc: number, testName: string) => {
      const service = services.find(s => s.name === testName);
      return acc + (service ? service.price : 0);
    }, 0);
  };

  const handleBill = async () => {
    if (!selectedOrder || paymentMode === "" || billing) return;
    setBilling(true);
    try {
      const res = await api.post('/lab/bill', { 
        labOrderIds: [selectedOrder.id],
        paymentMode,
        paymentReference: paymentReference.trim() || undefined
      });
      setBillingResult(res.data);
      loadTodaysBills();
      // Optionally update status in local state so UI proceeds
      setSelectedOrder({ ...selectedOrder, status: 'PAID' });
    } catch (err: any) {
      alert(err.response?.data?.error || "Billing failed.");
    } finally {
      setBilling(false);
    }
  };

  const handleComplete = async () => {
    if (!selectedOrder || completing) return;
    setCompleting(true);
    try {
      await api.put(`/lab/orders/${selectedOrder.id}/complete`);
      setSelectedOrder(null);
      setBillingResult(null);
      fetchOrders();
    } catch (err: any) {
      alert(err.response?.data?.error || "The test could not be marked as completed.");
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-8rem)]">
      {/* Orders Queue */}
      <Card className="lg:col-span-4 bg-card/50 backdrop-blur-sm h-full flex flex-col">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-orange-500" />
            Lab Orders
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
          {orders
            .filter(order => {
              if (!searchQuery.trim()) return true;
              const qParts = searchQuery.toLowerCase().split(' ').filter(Boolean);
              const composite = `${order.patientName} ${order.patientCode} ${order.mobile || ''}`.toLowerCase();
              return qParts.every(part => composite.includes(part));
            })
            .map(order => (
            <div 
              key={order.id}
              onClick={() => { setSelectedOrder(order); setBillingResult(null); setPaymentMode(""); setPaymentReference(""); }}
              className={`p-4 rounded-lg border cursor-pointer transition-all ${selectedOrder?.id === order.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold">{order.patientName}</span>
                <span className={`text-xs font-bold px-2 py-1 rounded-full ${order.status === 'PENDING' ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                  {order.status === 'PENDING' ? 'To bill' : 'Paid'}
                </span>
              </div>
              <div className="text-sm text-muted-foreground">{order.tests.join(', ')}</div>
              <div className="text-xs text-muted-foreground mt-1">{order.patientCode} · {formatDateTime(order.date)}</div>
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

      {/* Action Panel */}
      <Card className="lg:col-span-8 bg-card/50 backdrop-blur-sm h-full flex flex-col overflow-hidden">
        {!selectedOrder ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <FileText className="h-16 w-16 mb-4 opacity-20" />
            <p>Select a lab order to process</p>
          </div>
        ) : selectedOrder.status === 'PENDING' && !billingResult ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col h-full">
            <CardHeader className="border-b border-border bg-accent/30 py-4">
              <CardTitle className="text-xl">Lab Billing: {selectedOrder.patientName}</CardTitle>
              <p className="text-sm text-muted-foreground text-rose-500 font-semibold">Payment required before collecting samples.</p>
            </CardHeader>

            <CardContent className="flex-1 overflow-y-auto p-6">
              <div className="space-y-4">
                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-accent/50 text-left">
                      <tr>
                        <th className="p-3 font-medium">Test Name</th>
                        <th className="p-3 font-medium text-right">Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedOrder.tests.map((testName: string, idx: number) => {
                        const service = services.find(s => s.name === testName);
                        const price = service ? service.price : 0;

                        return (
                          <tr key={idx} className="bg-card">
                            <td className="p-3 font-medium">{testName}</td>
                            <td className="p-3 text-right font-medium">{formatRupees(price)}</td>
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
              <div className="flex justify-between items-center text-sm text-muted-foreground">
                <p>Prices are set by the hospital owner.</p>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setSelectedOrder(null)}>Cancel</Button>
                  <Button onClick={handleBill} disabled={paymentMode === "" || billing} className="bg-emerald-500 hover:bg-emerald-600 text-white">
                    {billing ? "Saving..." : paymentMode === "" ? "Choose payment mode" : "Collect Payment"}
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : selectedOrder.status === 'PAID' || billingResult ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col h-full">
              <CardHeader className="border-b border-border bg-accent/30 py-4 flex flex-row justify-between items-center">
                <div>
                  <CardTitle className="text-xl">Sample Collection</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Patient: {selectedOrder.patientName} ({selectedOrder.patientCode}){selectedOrder.doctorName ? ` · ${selectedOrder.doctorName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-sm font-bold border border-emerald-500/20">
                    Paid
                  </span>
                  {billingResult && (
                    <Button size="sm" variant="outline" onClick={handlePrintBill}>
                      Print Bill
                    </Button>
                  )}
                </div>
              </CardHeader>
            <CardContent className="flex flex-col items-center justify-center p-10 flex-1">
              <TestTube className="h-16 w-16 text-muted-foreground mb-4 opacity-50" />
              <h3 className="text-xl font-bold mb-2">{selectedOrder.tests.join(', ')}</h3>
              <p className="text-muted-foreground text-center max-w-md mb-8">
                Payment is recorded. Collect the sample now. When the test is done and the report has been
                given to the patient, mark it as completed. It then leaves this list.
              </p>
              <Button className="h-12 px-6" onClick={handleComplete} disabled={completing}>
                {completing ? "Saving..." : "Mark Test Completed"}
              </Button>
            </CardContent>
          </motion.div>
        ) : null}
      </Card>
    </div>
  );
}

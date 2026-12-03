"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FlaskConical, Search, CheckCircle2, Upload, FileText } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";

export default function LabPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [billingResult, setBillingResult] = useState<any>(null);

  useEffect(() => {
    // In a real app we'd fetch actual pending orders
    // api.get('/lab/orders').then(res => setOrders(res.data));
    api.get('/services').then(res => setServices(res.data.filter((s: any) => s.type === 'LAB_TEST'))).catch(() => null);

    setOrders([
      { id: '1', patientName: 'John Doe', doctorName: 'Dr. Smith', date: new Date().toISOString(), status: 'PENDING', tests: ['Complete Blood Count', 'Lipid Profile'] },
      { id: '2', patientName: 'Jane Smith', doctorName: 'Dr. Adam', date: new Date().toISOString(), status: 'PAID', tests: ['Thyroid Panel'] }
    ]);
  }, []);

  const calculateTotal = () => {
    if (!selectedOrder) return 0;
    return selectedOrder.tests.reduce((acc: number, testName: string) => {
      const service = services.find(s => s.name === testName);
      return acc + (service ? service.price : 0);
    }, 0);
  };

  const handleBill = async () => {
    if (!selectedOrder) return;
    try {
      const res = await api.post('/lab/bill', { orderIds: [selectedOrder.id] });
      setBillingResult(res.data);
    } catch (err) {
      alert("Billing failed.");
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
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto space-y-3">
          {orders.map(order => (
            <div 
              key={order.id}
              onClick={() => { setSelectedOrder(order); setBillingResult(null); }}
              className={`p-4 rounded-lg border cursor-pointer transition-all ${selectedOrder?.id === order.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold">{order.patientName}</span>
                <span className={`text-xs font-bold px-2 py-1 rounded-full ${order.status === 'PENDING' ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                  {order.status}
                </span>
              </div>
              <div className="text-sm text-muted-foreground">{order.tests.join(', ')}</div>
            </div>
          ))}
        </CardContent>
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
                            <td className="p-3 text-right font-medium">₹{price}</td>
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
                <p>Prices are fixed by Super Admin.</p>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setSelectedOrder(null)}>Cancel</Button>
                  <Button onClick={handleBill} className="bg-emerald-500 hover:bg-emerald-600 text-white">Collect Payment</Button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : selectedOrder.status === 'PAID' || billingResult ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col h-full">
            <CardHeader className="border-b border-border bg-accent/30 py-4 flex flex-row justify-between items-center">
              <div>
                <CardTitle className="text-xl">Sample Collection & Results</CardTitle>
                <p className="text-sm text-muted-foreground">Patient: {selectedOrder.patientName}</p>
              </div>
              <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-sm font-bold border border-emerald-500/20">
                Payment Verified
              </span>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center p-10 flex-1">
              <Upload className="h-16 w-16 text-muted-foreground mb-4 opacity-50" />
              <h3 className="text-xl font-bold mb-2">Upload Test Results</h3>
              <p className="text-muted-foreground text-center max-w-md mb-8">
                The payment has been confirmed. You may now collect the sample and upload the finalized PDF report here once ready.
              </p>
              <div className="flex gap-4">
                 <Button variant="outline" className="h-12 px-6">Select PDF File</Button>
                 <Button className="h-12 px-6">Upload & Complete</Button>
              </div>
            </CardContent>
          </motion.div>
        ) : null}
      </Card>
    </div>
  );
}

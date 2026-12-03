"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Package, Truck, AlertTriangle, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function AdvancedInventoryPage() {
  const [activeTab, setActiveTab] = useState("purchases");
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);

  // Forms
  const [supplierName, setSupplierName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [mobile, setMobile] = useState("");

  const [purSupplierId, setPurSupplierId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [purchaseItems, setPurchaseItems] = useState([{ medicineId: "", quantity: 0, purchasePrice: 0 }]);

  const [adjMedicineId, setAdjMedicineId] = useState("");
  const [adjQuantity, setAdjQuantity] = useState(0);
  const [adjType, setAdjType] = useState("Damaged");
  const [adjReason, setAdjReason] = useState("");

  const fetchData = async () => {
    try {
      const [suppRes, medRes] = await Promise.all([
        api.get('/inventory/suppliers'),
        api.get('/inventory/medicines')
      ]);
      setSuppliers(suppRes.data);
      setMedicines(medRes.data);
    } catch (error) {
      console.error("Failed to fetch data", error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/inventory/suppliers', { supplierName, contactPerson, mobile });
      alert("Supplier Added!");
      fetchData();
    } catch (e) { alert("Error adding supplier"); }
  };

  const handleAddPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/inventory/purchases', {
        supplierId: purSupplierId,
        invoiceNumber,
        invoiceDate,
        items: purchaseItems.map(item => ({
          medicineId: item.medicineId,
          quantity: parseInt(item.quantity as any),
          purchasePrice: parseFloat(item.purchasePrice as any)
        }))
      });
      alert("Purchase Recorded & Stock Updated (GRN Generated)!");
      fetchData();
    } catch (e) { alert("Error recording purchase"); }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/inventory/adjust', {
        medicineId: adjMedicineId,
        quantity: parseInt(adjQuantity as any),
        adjustmentType: adjType,
        reason: adjReason
      });
      alert("Stock Adjusted Successfully!");
      fetchData();
    } catch (e) { alert("Error adjusting stock"); }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Advanced Inventory</h1>
          <p className="text-muted-foreground">Manage GRN, Suppliers, and Stock Adjustments.</p>
        </div>
      </div>

      <div className="flex gap-4 border-b">
        <button onClick={() => setActiveTab('purchases')} className={`pb-2 px-4 font-semibold ${activeTab === 'purchases' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground'}`}>Purchases (GRN)</button>
        <button onClick={() => setActiveTab('suppliers')} className={`pb-2 px-4 font-semibold ${activeTab === 'suppliers' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground'}`}>Suppliers</button>
        <button onClick={() => setActiveTab('adjustments')} className={`pb-2 px-4 font-semibold ${activeTab === 'adjustments' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground'}`}>Stock Adjustments</button>
      </div>

      {activeTab === 'purchases' && (
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Truck className="h-5 w-5" /> Inward Purchase Entry (GRN)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddPurchase} className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">Supplier</label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={purSupplierId} onChange={(e) => setPurSupplierId(e.target.value)} required>
                    <option value="">-- Choose Supplier --</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{s.supplierName}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Invoice Number</label>
                  <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} required />
                </div>
                <div>
                  <label className="text-sm font-medium">Invoice Date</label>
                  <input type="date" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} required />
                </div>
              </div>

              <div className="space-y-2 border p-4 rounded-lg">
                <h4 className="font-semibold">Items</h4>
                {purchaseItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-4">
                    <select className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={item.medicineId} onChange={(e) => { const newItems = [...purchaseItems]; newItems[idx].medicineId = e.target.value; setPurchaseItems(newItems); }} required>
                      <option value="">-- Choose Medicine --</option>
                      {medicines.map(m => <option key={m.id} value={m.id}>{m.name} (Current: {m.stockQuantity})</option>)}
                    </select>
                    <input type="number" placeholder="Qty" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={item.quantity} onChange={(e) => { const newItems = [...purchaseItems]; newItems[idx].quantity = e.target.value as any; setPurchaseItems(newItems); }} required />
                    <input type="number" step="0.01" placeholder="Purchase Price (₹)" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={item.purchasePrice} onChange={(e) => { const newItems = [...purchaseItems]; newItems[idx].purchasePrice = e.target.value as any; setPurchaseItems(newItems); }} required />
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => setPurchaseItems([...purchaseItems, { medicineId: "", quantity: 0, purchasePrice: 0 }])}>+ Add Item</Button>
              </div>

              <div className="flex justify-end">
                <Button type="submit">Submit Purchase & Update Stock</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {activeTab === 'suppliers' && (
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Manage Suppliers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleAddSupplier} className="grid grid-cols-4 gap-4 items-end">
              <div>
                <label className="text-sm font-medium">Supplier Name</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} required />
              </div>
              <div>
                <label className="text-sm font-medium">Contact Person</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} required />
              </div>
              <div>
                <label className="text-sm font-medium">Mobile</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={mobile} onChange={(e) => setMobile(e.target.value)} required />
              </div>
              <Button type="submit">Add Supplier</Button>
            </form>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {suppliers.map(s => (
                <div key={s.id} className="border p-4 rounded-lg">
                  <div className="font-bold">{s.supplierName}</div>
                  <div className="text-sm text-muted-foreground">{s.contactPerson} • {s.mobile}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === 'adjustments' && (
        <Card className="bg-card/50 backdrop-blur-sm border-red-500/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-500"><AlertTriangle className="h-5 w-5" /> Stock Adjustment</CardTitle>
            <p className="text-sm text-muted-foreground">Adjust stock for damages, expiries, or corrections. Only the hospital owner can do this.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdjustStock} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Select Medicine</label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={adjMedicineId} onChange={(e) => setAdjMedicineId(e.target.value)} required>
                    <option value="">-- Choose Medicine --</option>
                    {medicines.map(m => <option key={m.id} value={m.id}>{m.name} (Current: {m.stockQuantity})</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Adjustment Type</label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={adjType} onChange={(e) => setAdjType(e.target.value)}>
                    <option value="Damaged">Damaged (Loss)</option>
                    <option value="Expired">Expired (Loss)</option>
                    <option value="Lost">Lost (Loss)</option>
                    <option value="Manual Correction">Manual Correction (+/-)</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Quantity (Use Negative for Loss)</label>
                  <input type="number" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={adjQuantity} onChange={(e) => setAdjQuantity(e.target.value as any)} required />
                </div>
                <div>
                  <label className="text-sm font-medium">Reason / Remarks</label>
                  <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} required />
                </div>
              </div>
              <div className="flex justify-end">
                <Button variant="destructive" type="submit">Approve & Adjust Stock</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

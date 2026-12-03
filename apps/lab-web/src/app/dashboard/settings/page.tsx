"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Settings, Shield, Pill, FlaskConical, Building2 } from "lucide-react";
import { motion } from "framer-motion";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("hospital");

  const tabs = [
    { id: "hospital", label: "Hospital Details", icon: Building2 },
    { id: "inventory", label: "Medicine Pricing", icon: Pill },
    { id: "services", label: "Lab Catalog", icon: FlaskConical },
    { id: "security", label: "Security & Audit", icon: Shield },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">System Settings</h2>
        <p className="text-muted-foreground text-sm mt-1">Manage global configurations and core catalogs</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigation */}
        <Card className="lg:w-64 bg-card/50 backdrop-blur-sm h-fit">
          <CardContent className="p-3">
            <nav className="space-y-1">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${activeTab === tab.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'}`}
                >
                  <tab.icon className={`h-4 w-4 mr-3 ${activeTab === tab.id ? 'text-primary-foreground' : 'text-muted-foreground'}`} />
                  {tab.label}
                </button>
              ))}
            </nav>
          </CardContent>
        </Card>

        {/* Content Area */}
        <div className="flex-1">
          {activeTab === "hospital" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle>Hospital Profile</CardTitle>
                  <CardDescription>Update the hospital's registered details and receipt headers.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Hospital Name</label>
                      <input type="text" defaultValue="City General Hospital" className="w-full h-10 px-3 rounded-md border border-input bg-transparent text-sm" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Registration Number</label>
                      <input type="text" defaultValue="REG-2023-4451X" className="w-full h-10 px-3 rounded-md border border-input bg-transparent text-sm" />
                    </div>
                    <div className="space-y-2 col-span-2">
                      <label className="text-sm font-medium">Address</label>
                      <input type="text" defaultValue="123 Health Avenue, Medical District" className="w-full h-10 px-3 rounded-md border border-input bg-transparent text-sm" />
                    </div>
                  </div>
                  <Button>Save Changes</Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {activeTab === "inventory" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle>Medicine Pricing Control</CardTitle>
                  <CardDescription>Only Super Admin can update these fixed prices. Changes will be audited.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="rounded-lg border border-border overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-accent/50 text-left">
                        <tr>
                          <th className="p-3 font-medium">Medicine Name</th>
                          <th className="p-3 font-medium">Stock</th>
                          <th className="p-3 font-medium">Purchase Price</th>
                          <th className="p-3 font-medium text-right">Selling Price</th>
                          <th className="p-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {[
                          { name: "Paracetamol 500mg", stock: 1500, pp: 1.5, sp: 2.0 },
                          { name: "Amoxicillin 250mg", stock: 450, pp: 8.0, sp: 12.0 },
                          { name: "Cetirizine 10mg", stock: 800, pp: 2.5, sp: 5.0 },
                        ].map((m, i) => (
                          <tr key={i} className="bg-card">
                            <td className="p-3 font-medium">{m.name}</td>
                            <td className="p-3">{m.stock} Units</td>
                            <td className="p-3">₹{m.pp}</td>
                            <td className="p-3 text-right font-bold text-primary">₹{m.sp}</td>
                            <td className="p-3 text-right"><Button variant="outline" size="sm">Edit</Button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {activeTab === "services" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle>Services & Lab Catalog</CardTitle>
                  <CardDescription>Define billable services and their fixed costs.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex justify-end mb-4">
                    <Button>+ Add New Service</Button>
                  </div>
                  <div className="rounded-lg border border-border overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-accent/50 text-left">
                        <tr>
                          <th className="p-3 font-medium">Service Name</th>
                          <th className="p-3 font-medium">Category</th>
                          <th className="p-3 font-medium text-right">Fixed Price</th>
                          <th className="p-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {[
                          { name: "Complete Blood Count", type: "LAB_TEST", price: 450 },
                          { name: "Lipid Profile", type: "LAB_TEST", price: 800 },
                          { name: "OP Consultation", type: "CONSULTATION", price: 300 },
                        ].map((s, i) => (
                          <tr key={i} className="bg-card">
                            <td className="p-3 font-medium">{s.name}</td>
                            <td className="p-3"><span className="text-xs px-2 py-1 bg-accent rounded-full">{s.type}</span></td>
                            <td className="p-3 text-right font-bold text-primary">₹{s.price}</td>
                            <td className="p-3 text-right"><Button variant="outline" size="sm">Edit</Button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {activeTab === "security" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="bg-card/50 backdrop-blur-sm border-destructive/20">
                <CardHeader>
                  <CardTitle className="text-destructive flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                    Security Settings
                  </CardTitle>
                  <CardDescription>Global security policies and audit configurations.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between p-4 border border-border rounded-lg">
                    <div>
                      <p className="font-semibold">Force Strict Audit Logging</p>
                      <p className="text-sm text-muted-foreground">All data mutations are currently being recorded.</p>
                    </div>
                    <Button disabled variant="secondary">Active</Button>
                  </div>
                  
                  <div className="flex items-center justify-between p-4 border border-border rounded-lg">
                    <div>
                      <p className="font-semibold text-rose-500">Purge Audit Logs</p>
                      <p className="text-sm text-muted-foreground">Permanently delete audit logs older than 5 years.</p>
                    </div>
                    <Button variant="destructive">Purge Logs</Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

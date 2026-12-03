"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Activity, Calendar as CalendarIcon, User, DollarSign, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function OTDashboard() {
  const [surgeries, setSurgeries] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);

  // Form State
  const [patientId, setPatientId] = useState("");
  const [surgeonId, setSurgeonId] = useState("");
  const [surgeryType, setSurgeryType] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");

  const fetchData = async () => {
    try {
      const [surgRes, patRes, docRes] = await Promise.all([
        api.get('/surgeries'),
        api.get('/patients'),
        api.get('/staff', { params: { role: 'DOCTOR', status: 'active' } })
      ]);
      setSurgeries(surgRes.data);
      setPatients(patRes.data);
      setDoctors(docRes.data.data);
    } catch (error) {
      console.error("Failed to fetch OT data", error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/surgeries', {
        patientId,
        surgeonId,
        surgeryType,
        scheduledDate,
        estimatedCost: parseFloat(estimatedCost)
      });
      alert("Surgery Scheduled Successfully!");
      setShowForm(false);
      setPatientId("");
      setSurgeonId("");
      setSurgeryType("");
      setScheduledDate("");
      setEstimatedCost("");
      fetchData();
    } catch (error) {
      alert("Failed to schedule surgery");
    }
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      await api.put(`/surgeries/${id}/status`, { status });
      fetchData();
    } catch (error) {
      alert("Failed to update status");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Operation Theatre (OT)</h1>
          <p className="text-muted-foreground">Manage surgery schedules and OT availability.</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}>
          <Plus className="mr-2 h-4 w-4" />
          {showForm ? "Cancel" : "Schedule Surgery"}
        </Button>
      </div>

      {showForm && (
        <Card className="bg-card/50 backdrop-blur-sm border-primary/20">
          <CardHeader>
            <CardTitle>Schedule New Surgery</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSchedule} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Select Patient</label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={patientId} onChange={(e) => setPatientId(e.target.value)} required>
                  <option value="">-- Choose Patient --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.firstName} {p.lastName} ({p.patientCode})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Surgeon</label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={surgeonId} onChange={(e) => setSurgeonId(e.target.value)} required>
                  <option value="">-- Choose Surgeon --</option>
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>{d.fullName || d.username}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Surgery Type</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={surgeryType} onChange={(e) => setSurgeryType(e.target.value)} required placeholder="e.g. Appendectomy" />
              </div>
              <div>
                <label className="text-sm font-medium">Scheduled Date & Time</label>
                <input type="datetime-local" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} required />
              </div>
              <div>
                <label className="text-sm font-medium">Estimated Cost (₹)</label>
                <input type="number" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={estimatedCost} onChange={(e) => setEstimatedCost(e.target.value)} required min="0" />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <Button type="submit">Confirm Schedule</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Surgeries List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {surgeries.map((surgery) => (
          <Card key={surgery.id} className="relative overflow-hidden">
            <div className={`absolute top-0 left-0 w-1 h-full ${surgery.status === 'COMPLETED' ? 'bg-green-500' : surgery.status === 'IN_PROGRESS' ? 'bg-yellow-500' : surgery.status === 'CANCELLED' ? 'bg-red-500' : 'bg-blue-500'}`}></div>
            <CardHeader className="pb-2 pl-6">
              <CardTitle className="text-lg flex justify-between">
                <span>{surgery.surgeryType}</span>
                <span className="text-xs font-normal border px-2 py-1 rounded-full">{surgery.status}</span>
              </CardTitle>
              <div className="text-sm text-muted-foreground">{surgery.surgeryNumber}</div>
            </CardHeader>
            <CardContent className="pl-6 space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <User className="h-4 w-4 text-muted-foreground" />
                <span>{surgery.patient.firstName} {surgery.patient.lastName}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Activity className="h-4 w-4 text-muted-foreground" />
                <span>{surgery.surgeon?.fullName || surgery.surgeon?.username}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                <span>{new Date(surgery.scheduledDate).toLocaleString()}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                <span>Est: ₹{surgery.estimatedCost}</span>
              </div>
              
              <div className="pt-4 flex gap-2">
                {surgery.status === 'SCHEDULED' && (
                  <Button size="sm" className="w-full bg-yellow-600 hover:bg-yellow-700" onClick={() => updateStatus(surgery.id, 'IN_PROGRESS')}>Start Surgery</Button>
                )}
                {surgery.status === 'IN_PROGRESS' && (
                  <Button size="sm" className="w-full bg-green-600 hover:bg-green-700" onClick={() => updateStatus(surgery.id, 'COMPLETED')}>Complete</Button>
                )}
                {(surgery.status === 'SCHEDULED' || surgery.status === 'IN_PROGRESS') && (
                  <Button size="sm" variant="outline" className="text-red-500" onClick={() => updateStatus(surgery.id, 'CANCELLED')}>Cancel</Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

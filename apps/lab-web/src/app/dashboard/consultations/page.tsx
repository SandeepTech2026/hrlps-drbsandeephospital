"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Stethoscope, ClipboardList, Activity, FlaskConical, Pill } from "lucide-react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";

export default function ConsultationsPage() {
  const [queue, setQueue] = useState<any[]>([]);
  const [selectedVisit, setSelectedVisit] = useState<any>(null);

  // Form State
  const [diagnosis, setDiagnosis] = useState("");
  const [notes, setNotes] = useState("");
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [labOrders, setLabOrders] = useState<string[]>([]);
  
  // Catalogs
  const [services, setServices] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);

  useEffect(() => {
    // In a real app we'd fetch the queue and catalogs
    // api.get('/op-visits/queue').then(res => setQueue(res.data));
    api.get('/services').then(res => setServices(res.data.filter((s: any) => s.type === 'LAB_TEST'))).catch(()=>null);
    api.get('/inventory').then(res => setMedicines(res.data)).catch(()=>null);
    
    // Mocking queue
    setQueue([
      { id: '1', patient: { firstName: 'John', lastName: 'Doe', patientCode: 'PAT-000001' }, tokenNumber: 'T-001' },
      { id: '2', patient: { firstName: 'Jane', lastName: 'Smith', patientCode: 'PAT-000002' }, tokenNumber: 'T-002' }
    ]);
  }, []);

  const handleAddPrescription = () => {
    setPrescriptions([...prescriptions, { medicineName: "", dosage: "", frequency: "", duration: "" }]);
  };

  const submitConsultation = async () => {
    try {
      const res = await api.post('/consultations', {
        patientId: selectedVisit.patient.id || 'mock-id',
        diagnosis,
        notes,
        prescriptionItems: prescriptions,
        labOrders
      });
      
      const consultationId = res.data.id;
      
      // Download PDF
      const pdfRes = await api.get(`/consultations/${consultationId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([pdfRes.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `prescription-${consultationId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      
      alert('Consultation saved successfully and PDF generated');
      setSelectedVisit(null);
    } catch (err) {
      console.error(err);
      alert('Failed to save consultation');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-8rem)]">
      {/* Queue Panel */}
      <Card className="lg:col-span-3 bg-card/50 backdrop-blur-sm h-full flex flex-col">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" />
            Patient Queue
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto space-y-3">
          {queue.map(visit => (
            <div 
              key={visit.id}
              onClick={() => setSelectedVisit(visit)}
              className={`p-4 rounded-lg border cursor-pointer transition-all ${selectedVisit?.id === visit.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="flex justify-between items-center mb-1">
                <span className="font-bold text-lg text-primary">{visit.tokenNumber}</span>
                <span className="text-xs text-muted-foreground">Waiting</span>
              </div>
              <div className="font-semibold">{visit.patient.firstName} {visit.patient.lastName}</div>
              <div className="text-sm text-muted-foreground">{visit.patient.patientCode}</div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Consultation Interface */}
      <Card className="lg:col-span-9 bg-card/50 backdrop-blur-sm h-full flex flex-col overflow-hidden">
        {!selectedVisit ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <Stethoscope className="h-16 w-16 mb-4 opacity-20" />
            <p>Select a patient from the queue to start</p>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col h-full">
            <CardHeader className="border-b border-border bg-accent/30 py-4">
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle className="text-xl">{selectedVisit.patient.firstName} {selectedVisit.patient.lastName}</CardTitle>
                  <p className="text-sm text-muted-foreground">{selectedVisit.patient.patientCode} • Token: {selectedVisit.tokenNumber}</p>
                </div>
                <Button variant="outline" className="text-primary border-primary">Patient History</Button>
              </div>
            </CardHeader>

            <CardContent className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Clinical Notes */}
              <div className="space-y-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  Clinical Assessment
                </h3>
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="Primary Diagnosis"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    className="w-full h-10 px-3 rounded-md border border-input bg-transparent text-sm font-medium"
                  />
                  <textarea
                    placeholder="Clinical Notes & Observations..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full h-24 p-3 rounded-md border border-input bg-transparent text-sm resize-none"
                  />
                </div>
              </div>

              {/* e-Prescription */}
              <div className="space-y-4 border-t border-border pt-6">
                <div className="flex justify-between items-center">
                  <h3 className="font-semibold flex items-center gap-2">
                    <Pill className="h-4 w-4 text-purple-500" />
                    e-Prescription
                  </h3>
                  <Button variant="secondary" size="sm" onClick={handleAddPrescription}>+ Add Medicine</Button>
                </div>
                <div className="space-y-3">
                  {prescriptions.map((rx, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <select 
                        className="flex-1 h-9 px-3 rounded-md border border-input bg-transparent text-sm"
                        value={rx.medicineName}
                        onChange={(e) => {
                          const newRx = [...prescriptions];
                          newRx[idx].medicineName = e.target.value;
                          setPrescriptions(newRx);
                        }}
                      >
                        <option value="">Select Medicine</option>
                        {medicines.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
                      </select>
                      <input placeholder="Dosage" className="w-24 h-9 px-3 rounded-md border border-input bg-transparent text-sm" />
                      <input placeholder="Freq" className="w-24 h-9 px-3 rounded-md border border-input bg-transparent text-sm" />
                      <input placeholder="Days" className="w-20 h-9 px-3 rounded-md border border-input bg-transparent text-sm" />
                    </div>
                  ))}
                  {prescriptions.length === 0 && <p className="text-sm text-muted-foreground italic">No medicines prescribed.</p>}
                </div>
              </div>

              {/* Lab Orders */}
              <div className="space-y-4 border-t border-border pt-6">
                <h3 className="font-semibold flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-orange-500" />
                  Lab Orders
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {services.map(service => (
                    <label key={service.id} className="flex items-center space-x-2 p-3 border border-border rounded-lg cursor-pointer hover:bg-accent">
                      <input 
                        type="checkbox" 
                        value={service.id}
                        onChange={(e) => {
                          if (e.target.checked) setLabOrders([...labOrders, service.id]);
                          else setLabOrders(labOrders.filter(id => id !== service.id));
                        }}
                      />
                      <span className="text-sm">{service.name}</span>
                    </label>
                  ))}
                  {services.length === 0 && <p className="text-sm text-muted-foreground italic col-span-3">No lab services available.</p>}
                </div>
              </div>
            </CardContent>

            <div className="p-4 border-t border-border bg-card">
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setSelectedVisit(null)}>Cancel</Button>
                <Button onClick={submitConsultation}>Complete & Generate PDF</Button>
              </div>
            </div>
          </motion.div>
        )}
      </Card>
    </div>
  );
}

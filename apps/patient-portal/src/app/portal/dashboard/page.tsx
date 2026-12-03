"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { FileText, TestTube, Receipt, LogOut } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// A custom api wrapper for patient since it uses a different token
import axios from 'axios';
const patientApi = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5050/api',
});
patientApi.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('patientToken') : null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default function PortalDashboard() {
  const router = useRouter();
  const [patient, setPatient] = useState<any>(null);
  const [history, setHistory] = useState<{
    prescriptions: any[];
    labReports: any[];
    bills: any[];
  } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('patientToken');
    const data = localStorage.getItem('patientData');
    if (!token || !data) {
      router.push('/portal/login');
      return;
    }
    setPatient(JSON.parse(data));

    const fetchHistory = async () => {
      try {
        const res = await patientApi.get('/portal/history');
        setHistory(res.data);
      } catch (error) {
        console.error("Failed to fetch history", error);
      }
    };
    fetchHistory();
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem('patientToken');
    localStorage.removeItem('patientData');
    router.push('/portal/login');
  };

  if (!patient || !history) return <div className="p-10 text-center">Loading Portal...</div>;

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-6">
      <div className="flex justify-between items-center bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border">
        <div>
          <h1 className="text-2xl font-bold">Welcome, {patient.firstName} {patient.lastName}</h1>
          <p className="text-muted-foreground text-sm">Patient ID: {patient.patientCode}</p>
        </div>
        <Button variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" onClick={handleLogout}>
          <LogOut className="h-4 w-4 mr-2" /> Logout
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Prescriptions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-blue-500" /> Prescriptions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 max-h-[400px] overflow-y-auto">
            {history.prescriptions.map((p) => (
              <div key={p.id} className="p-3 border rounded-lg bg-slate-50 dark:bg-slate-900">
                <div className="text-sm font-bold flex justify-between">
                  <span>{new Date(p.createdAt).toLocaleDateString()}</span>
                  <span className="text-muted-foreground">Dr. {p.consultation.doctor.username}</span>
                </div>
                <ul className="mt-2 text-sm space-y-1">
                  {p.items.map((item: any) => (
                    <li key={item.id} className="flex justify-between">
                      <span>{item.medicineName}</span>
                      <span className="text-muted-foreground">{item.dosage} ({item.frequency})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {history.prescriptions.length === 0 && <p className="text-sm text-muted-foreground">No prescriptions found.</p>}
          </CardContent>
        </Card>

        {/* Lab Reports */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><TestTube className="h-5 w-5 text-purple-500" /> Lab Reports</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 max-h-[400px] overflow-y-auto">
            {history.labReports.map((report) => (
              <div key={report.id} className="p-3 border rounded-lg bg-slate-50 dark:bg-slate-900 flex justify-between items-center">
                <div>
                  <div className="font-bold text-sm">{report.service.name}</div>
                  <div className="text-xs text-muted-foreground">{new Date(report.createdAt).toLocaleDateString()}</div>
                </div>
                <Button size="sm" variant="outline" className="text-xs">Download PDF</Button>
              </div>
            ))}
            {history.labReports.length === 0 && <p className="text-sm text-muted-foreground">No lab reports found.</p>}
          </CardContent>
        </Card>

        {/* Bills */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Receipt className="h-5 w-5 text-emerald-500" /> Discharge Bills</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 max-h-[400px] overflow-y-auto">
            {history.bills.map((bill) => (
              <div key={bill.id} className="p-3 border rounded-lg bg-slate-50 dark:bg-slate-900 flex justify-between items-center">
                <div>
                  <div className="font-bold text-sm">{bill.billNumber}</div>
                  <div className="text-xs text-muted-foreground">{new Date(bill.createdAt).toLocaleDateString()}</div>
                </div>
                <div className="font-bold">₹{bill.totalAmount}</div>
              </div>
            ))}
            {history.bills.length === 0 && <p className="text-sm text-muted-foreground">No discharge bills found.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

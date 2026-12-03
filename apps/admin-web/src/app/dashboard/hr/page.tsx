"use client";

import { useState, useEffect } from "react";
import { Users, FileText, CheckCircle, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function HRPayrollDashboard() {
  const [attendance, setAttendance] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  
  // Payroll Form
  const [userId, setUserId] = useState("");
  const [month, setMonth] = useState("");
  const [baseSalary, setBaseSalary] = useState("");

  const fetchData = async () => {
    try {
      const [attRes] = await Promise.all([
        api.get('/hr/attendance')
      ]);
      setAttendance(attRes.data);
    } catch (error) {
      console.error("Failed to fetch HR data", error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleProcessPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/hr/payroll', {
        userId,
        month,
        baseSalary: parseFloat(baseSalary)
      });
      alert("Payroll Processed Successfully!");
      setUserId("");
      setMonth("");
      setBaseSalary("");
    } catch (error: any) {
      alert(error.response?.data?.error || "Failed to process payroll");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">HR & Payroll</h1>
          <p className="text-muted-foreground">Manage Staff Attendance and Doctor Commissions.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Attendance Log */}
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Clock className="h-5 w-5" /> Recent Attendance Log</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-muted text-muted-foreground sticky top-0">
                  <tr>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Staff</th>
                    <th className="px-4 py-2">Role</th>
                    <th className="px-4 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((rec: any) => (
                    <tr key={rec.id} className="border-b">
                      <td className="px-4 py-2">{new Date(rec.date).toLocaleDateString()}</td>
                      <td className="px-4 py-2 font-medium">{rec.user.username}</td>
                      <td className="px-4 py-2">{rec.user.role}</td>
                      <td className={`px-4 py-2 font-bold ${rec.status === 'PRESENT' ? 'text-green-500' : 'text-red-500'}`}>
                        {rec.status}
                      </td>
                    </tr>
                  ))}
                  {attendance.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-4 text-center text-muted-foreground">No recent attendance records</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Process Payroll */}
        <Card className="bg-card/50 backdrop-blur-sm border-blue-500/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
              <FileText className="h-5 w-5" /> Process Monthly Payroll
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProcessPayroll} className="space-y-4">
              <div>
                <label className="text-sm font-medium">User ID (Staff/Doctor)</label>
                <input type="text" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={userId} onChange={(e) => setUserId(e.target.value)} required placeholder="Enter User ID manually for MVP" />
              </div>
              <div>
                <label className="text-sm font-medium">Month (YYYY-MM)</label>
                <input type="month" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={month} onChange={(e) => setMonth(e.target.value)} required />
              </div>
              <div>
                <label className="text-sm font-medium">Base Salary (₹)</label>
                <input type="number" className="flex h-10 w-full rounded-md border border-input bg-background px-3" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} required />
              </div>
              
              <div className="p-3 bg-muted rounded-md text-sm text-muted-foreground">
                <strong>Note:</strong> If the user is a DOCTOR, the system will automatically calculate their commissions based on completed surgeries and OP consults for this month.
              </div>

              <div className="flex justify-end">
                <Button type="submit">Generate Payroll & Transfer Funds</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

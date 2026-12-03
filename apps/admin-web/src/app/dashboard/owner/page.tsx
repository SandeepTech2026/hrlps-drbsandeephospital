"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ShieldAlert, TrendingUp, TrendingDown, DollarSign, Download, PieChart } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function RevenueLeakageDashboard() {
  const [leakageData, setLeakageData] = useState<any>(null);
  const [analyticsData, setAnalyticsData] = useState<any>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [resLeakage, resAnalytics] = await Promise.all([
          api.get('/leakage/report'),
          api.get('/finance/analytics')
        ]);
        setLeakageData(resLeakage.data);
        setAnalyticsData(resAnalytics.data);
      } catch (error) {
        console.error("Failed to fetch dashboard data", error);
      }
    };
    fetchData();
  }, []);

  const handleExportTally = () => {
    // We can directly download via API endpoint
    window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'}/finance/export-ledger`, '_blank');
  };

  if (!leakageData) return <div>Analyzing Revenue...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-red-600 dark:text-red-500">Super Admin Dashboard</h1>
          <p className="text-muted-foreground">Owner Dashboard for tracking Revenue, Analytics, and Leakage.</p>
        </div>
        <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleExportTally}>
          <Download className="mr-2 h-4 w-4" /> Export Ledger to Tally (CSV)
        </Button>
      </div>

      <Card className="bg-red-500/10 border-red-500/50">
        <CardHeader className="pb-2">
          <CardTitle className="text-red-600 flex items-center gap-2">
            <ShieldAlert className="h-6 w-6" />
            Total Detected Leakage (Variance)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-4xl font-extrabold text-red-600">₹{leakageData.totalVariance.toLocaleString()}</div>
          <p className="text-sm text-red-500 mt-2">This is the difference between system-expected revenue and actual cash collected.</p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* OP Leakage */}
        <Card className="bg-card/50 backdrop-blur-sm border-orange-500/30">
          <CardHeader>
            <CardTitle>OP Consultation Leakage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
              <span>Expected Revenue (Patients x ₹300)</span>
              <span className="font-bold text-lg">₹{leakageData.op.expected.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
              <span>Actual Collected</span>
              <span className="font-bold text-lg text-green-600">₹{leakageData.op.actual.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-red-100 dark:bg-red-900/30 rounded-lg border border-red-200 dark:border-red-800">
              <span className="font-semibold text-red-700 dark:text-red-400">Missing Revenue</span>
              <span className="font-extrabold text-xl text-red-700 dark:text-red-400">₹{leakageData.op.variance.toLocaleString()}</span>
            </div>
          </CardContent>
        </Card>

        {/* Lab Leakage */}
        <Card className="bg-card/50 backdrop-blur-sm border-purple-500/30">
          <CardHeader>
            <CardTitle>Lab & Diagnostics Leakage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
              <span>Expected Revenue (Orders x Test Prices)</span>
              <span className="font-bold text-lg">₹{leakageData.lab.expected.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
              <span>Actual Collected</span>
              <span className="font-bold text-lg text-green-600">₹{leakageData.lab.actual.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-red-100 dark:bg-red-900/30 rounded-lg border border-red-200 dark:border-red-800">
              <span className="font-semibold text-red-700 dark:text-red-400">Missing Revenue</span>
              <span className="font-extrabold text-xl text-red-700 dark:text-red-400">₹{leakageData.lab.variance.toLocaleString()}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm mt-6">
        <CardHeader>
          <CardTitle>Algorithm Explanation</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground">
            <li><strong>OP Revenue:</strong> System counts all patients registered with status <code className="bg-muted px-1 rounded">NEW_OP_REQUIRED</code> and multiplies by the standard consultation fee (₹300). If the receptionist registers a patient but pockets the cash without logging the transaction, the variance captures it.</li>
            <li><strong>Lab Revenue:</strong> System scans all Lab Orders created by Doctors, maps them to standard service prices, and compares against actual bills generated by the Lab Technician. If tests are performed but not billed, leakage is caught immediately.</li>
          </ul>
        </CardContent>
      </Card>

      {/* Global Analytics Section */}
      {analyticsData && (
        <Card className="bg-card/50 backdrop-blur-sm mt-6 border-blue-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-600"><PieChart className="h-5 w-5" /> Revenue & Expense Analytics (All Time)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="font-bold text-green-600 mb-4 border-b pb-2">Revenue Breakdown</h3>
                <div className="space-y-3">
                  {Object.entries(analyticsData.revenue).map(([category, amount]: [string, any]) => (
                    <div key={category} className="flex justify-between items-center">
                      <span className="text-muted-foreground">{category}</span>
                      <span className="font-bold">₹{amount.toLocaleString()}</span>
                    </div>
                  ))}
                  {Object.keys(analyticsData.revenue).length === 0 && <span className="text-sm text-muted-foreground">No Revenue Logged</span>}
                </div>
              </div>
              <div>
                <h3 className="font-bold text-red-600 mb-4 border-b pb-2">Expense Breakdown</h3>
                <div className="space-y-3">
                  {Object.entries(analyticsData.expenses).map(([category, amount]: [string, any]) => (
                    <div key={category} className="flex justify-between items-center">
                      <span className="text-muted-foreground">{category}</span>
                      <span className="font-bold">₹{amount.toLocaleString()}</span>
                    </div>
                  ))}
                  {Object.keys(analyticsData.expenses).length === 0 && <span className="text-sm text-muted-foreground">No Expenses Logged</span>}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

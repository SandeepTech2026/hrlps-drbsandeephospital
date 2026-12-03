"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, FileText, FileSpreadsheet, Activity, TrendingUp, CalendarDays } from "lucide-react";
import { motion } from "framer-motion";

export default function ReportsPage() {
  const [dateRange, setDateRange] = useState("today");

  const revenueData = [
    { source: "OP Registrations", amount: 12600, percentage: 28 },
    { source: "Pharmacy Sales", amount: 24100, percentage: 53 },
    { source: "Lab Diagnostics", amount: 8500, percentage: 19 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Financial Reports</h2>
          <p className="text-muted-foreground text-sm mt-1">Super Admin Revenue Analytics & Exports</p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" className="gap-2 border-emerald-500/30 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10">
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel
          </Button>
          <Button className="gap-2">
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-card/50 backdrop-blur-sm border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
              Total Collections
              <CalendarDays className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-primary">₹45,200</div>
            <p className="text-xs text-emerald-500 flex items-center mt-1">
              <TrendingUp className="h-3 w-3 mr-1" /> +12.5% from yesterday
            </p>
          </CardContent>
        </Card>
        
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
              Pending Dues
              <Activity className="h-4 w-4 text-rose-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">₹3,450</div>
            <p className="text-xs text-muted-foreground mt-1">Across 12 unbilled invoices</p>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
              Total Patients Seen
              <FileText className="h-4 w-4 text-blue-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">142</div>
            <p className="text-xs text-muted-foreground mt-1">42 New • 100 Follow-ups</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Split */}
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Revenue Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {revenueData.map((data, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{data.source}</span>
                    <span className="font-bold">₹{data.amount}</span>
                  </div>
                  <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }} 
                      animate={{ width: `${data.percentage}%` }} 
                      transition={{ duration: 1, delay: idx * 0.2 }}
                      className={`h-full ${idx === 0 ? 'bg-blue-500' : idx === 1 ? 'bg-purple-500' : 'bg-orange-500'}`}
                    />
                  </div>
                  <div className="text-xs text-muted-foreground text-right">{data.percentage}% of total</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Audit Log Preview */}
        <Card className="bg-card/50 backdrop-blur-sm flex flex-col">
          <CardHeader>
            <CardTitle>Recent Audit Trail</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto">
            <div className="space-y-4">
              {[
                { action: "UPDATE_MEDICINE_PRICE", user: "SA-001", time: "10 mins ago", color: "text-rose-500", bg: "bg-rose-500/10" },
                { action: "PHARMACY_BILLING", user: "PH-012", time: "25 mins ago", color: "text-emerald-500", bg: "bg-emerald-500/10" },
                { action: "LAB_BILLING", user: "LT-005", time: "1 hour ago", color: "text-blue-500", bg: "bg-blue-500/10" },
                { action: "OP_REGISTRATION", user: "RE-002", time: "2 hours ago", color: "text-purple-500", bg: "bg-purple-500/10" },
              ].map((log, i) => (
                <div key={i} className="flex items-center justify-between p-3 border border-border rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center ${log.bg}`}>
                      <Activity className={`h-4 w-4 ${log.color}`} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{log.action}</p>
                      <p className="text-xs text-muted-foreground">User: {log.user}</p>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">{log.time}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

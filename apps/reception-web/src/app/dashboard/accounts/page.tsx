"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { DollarSign, ArrowUpRight, ArrowDownRight, Activity } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@hrlps/ui";
import { api } from "@/lib/api";

export default function AccountsDashboard() {
  const [closingData, setClosingData] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[] | null>(null);

  useEffect(() => {
    // Fetched independently — /finance/transactions is the global ledger and
    // is SUPER_ADMIN-only server-side. RECEPTIONIST only has daily-closing,
    // so that 403 must not block the summary this role IS allowed to see.
    api.get('/finance/daily-closing')
      .then((res) => setClosingData(res.data))
      .catch((error) => console.error("Failed to fetch daily closing", error));

    api.get('/finance/transactions')
      .then((res) => setTransactions(res.data))
      .catch(() => setTransactions(null));
  }, []);

  if (!closingData) return <div>Loading accounts...</div>;

  const { summary, totalCollections, totalExpenses, netCash } = closingData;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Accounts & Cash Management</h1>
        <p className="text-muted-foreground">Daily Cash Closing and Ledger Transactions.</p>
      </div>

      {/* Daily Closing Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-green-500/10 border-green-500/30">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-green-700 dark:text-green-400">Total Collections</CardTitle>
            <ArrowUpRight className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700 dark:text-green-400">₹{totalCollections.toLocaleString()}</div>
          </CardContent>
        </Card>
        
        <Card className="bg-red-500/10 border-red-500/30">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-red-700 dark:text-red-400">Total Expenses</CardTitle>
            <ArrowDownRight className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700 dark:text-red-400">₹{totalExpenses.toLocaleString()}</div>
          </CardContent>
        </Card>

        <Card className="bg-blue-500/10 border-blue-500/30">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-blue-700 dark:text-blue-400">Net Cash Balance</CardTitle>
            <DollarSign className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-700 dark:text-blue-400">₹{netCash.toLocaleString()}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Revenue Breakdown */}
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Collections Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between border-b pb-2"><span>OP Revenue</span> <span className="font-bold">₹{summary.opRevenue}</span></div>
            <div className="flex justify-between border-b pb-2"><span>Pharmacy Revenue</span> <span className="font-bold">₹{summary.pharmacyRevenue}</span></div>
            <div className="flex justify-between border-b pb-2"><span>Lab Revenue</span> <span className="font-bold">₹{summary.labRevenue}</span></div>
            <div className="flex justify-between border-b pb-2"><span>Admission Revenue</span> <span className="font-bold">₹{summary.admissionRevenue}</span></div>
            <div className="flex justify-between border-b pb-2"><span>Procedure Revenue</span> <span className="font-bold">₹{summary.procedureRevenue}</span></div>
          </CardContent>
        </Card>

        {/* Expenses Breakdown */}
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Expenses Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between border-b pb-2"><span>Purchase Expenses</span> <span className="font-bold text-red-500">₹{summary.purchaseExpense}</span></div>
            <div className="flex justify-between border-b pb-2"><span>Salary Expenses</span> <span className="font-bold text-red-500">₹{summary.salaryExpense}</span></div>
            <div className="flex justify-between border-b pb-2"><span>Other Expenses</span> <span className="font-bold text-red-500">₹{summary.otherExpense}</span></div>
          </CardContent>
        </Card>
      </div>

      {/* Transaction Ledger — hospital-wide, SUPER_ADMIN only; simply omitted
          for roles (like RECEPTIONIST) that only have daily-closing access. */}
      {transactions && (
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Global Ledger (Recent Transactions)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-muted text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Txn Number</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Module</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.slice(0, 50).map((txn: any) => (
                    <tr key={txn.id} className="border-b border-border hover:bg-muted/50">
                      <td className="px-4 py-3 font-medium">{txn.transactionNumber}</td>
                      <td className="px-4 py-3">{new Date(txn.createdAt).toLocaleString()}</td>
                      <td className="px-4 py-3">{txn.category}</td>
                      <td className="px-4 py-3">{txn.sourceModule}</td>
                      <td className="px-4 py-3">{txn.paymentMode}</td>
                      <td className={`px-4 py-3 text-right font-bold ${txn.category.includes('Expense') ? 'text-red-500' : 'text-green-500'}`}>
                        {txn.category.includes('Expense') ? '-' : '+'}₹{txn.amount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

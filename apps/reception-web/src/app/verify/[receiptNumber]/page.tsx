"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { ShieldCheck, Activity, XCircle, Clock } from "lucide-react";
import { Card, CardContent, formatDate, formatDateTime, formatRupees } from "@hrlps/ui";
import { api } from "@/lib/api";

interface ReceiptDetails {
  receiptNumber: string;
  hospitalName?: string | null;
  patientName: string;
  opNumber: string;
  visitDate: string;
  amountPaid: number;
  consultationValidUntil: string;
  paymentStatus: string;
}

export default function VerificationPage() {
  const params = useParams();
  const receiptNumber = params.receiptNumber as string;
  
  const [details, setDetails] = useState<ReceiptDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (receiptNumber) {
      api.get(`/op-visits/verify/${receiptNumber}`)
        .then(res => {
          setDetails(res.data);
          setLoading(false);
        })
        .catch(() => {
          setError(true);
          setLoading(false);
        });
    }
  }, [receiptNumber]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4 relative overflow-hidden">
      {/* Background aesthetic blobs */}
      <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-emerald-600/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        <Card className="backdrop-blur-xl bg-card/80 shadow-2xl border-border/50 overflow-hidden">
          <div className="bg-primary/5 py-8 border-b border-border flex flex-col items-center">
            <div className="h-16 w-16 bg-background rounded-full flex items-center justify-center border border-border mb-4 shadow-sm">
              <Activity className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-xl font-bold text-center px-4">{details?.hospitalName || "Receipt check"}</h1>
            <p className="text-sm text-muted-foreground mt-1">OP receipt check</p>
          </div>

          <CardContent className="p-8">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-10 space-y-4">
                <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                  <Clock className="h-8 w-8 text-primary" />
                </motion.div>
                <p className="text-muted-foreground animate-pulse">Checking the receipt...</p>
              </div>
            ) : error || !details ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <XCircle className="h-16 w-16 text-destructive mb-4" />
                <h2 className="text-2xl font-bold text-destructive">Receipt not found</h2>
                <p className="text-muted-foreground mt-2">
                  No receipt with this number is recorded at the hospital.
                </p>
              </div>
            ) : (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <div className="flex items-center justify-center gap-2 text-emerald-500 bg-emerald-500/10 py-3 rounded-lg border border-emerald-500/20">
                  <ShieldCheck className="h-5 w-5" />
                  <span className="font-semibold">This receipt is recorded at the hospital</span>
                </div>

                <div className="space-y-4 pt-4">
                  <div className="flex justify-between items-center border-b border-border pb-3">
                    <span className="text-muted-foreground">Patient Name</span>
                    <span className="font-semibold">{details.patientName}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-border pb-3">
                    <span className="text-muted-foreground">Receipt No.</span>
                    <span className="font-mono">{details.receiptNumber}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-border pb-3">
                    <span className="text-muted-foreground">OP Number</span>
                    <span className="font-mono">{details.opNumber}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-border pb-3">
                    <span className="text-muted-foreground">Visit Date</span>
                    <span>{formatDateTime(details.visitDate)}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-border pb-3">
                    <span className="text-muted-foreground">Amount Paid</span>
                    <span className="font-bold text-lg">{formatRupees(details.amountPaid)}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-border pb-3">
                    <span className="text-muted-foreground">Status</span>
                    <span className="text-emerald-500 font-semibold">{details.paymentStatus === "FREE_FOLLOW_UP" ? "Free follow-up" : "Paid"}</span>
                  </div>
                  <div className="flex justify-between items-center pt-2">
                    <span className="text-muted-foreground">Valid Until</span>
                    <span className="font-medium">{formatDate(details.consultationValidUntil)}</span>
                  </div>
                </div>
              </motion.div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

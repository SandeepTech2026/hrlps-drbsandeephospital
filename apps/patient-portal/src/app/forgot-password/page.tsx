"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Activity, Mail, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [username, setUsername] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await api.post("/request-password-reset", { username });
      console.log(res.data); // For demo, we can see the token here
      setSuccess(true);
    } catch (err) {
      setSuccess(true); // Always show success to prevent username enumeration
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-primary/20 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-purple-600/20 blur-[120px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md p-8 relative z-10"
      >
        <div className="backdrop-blur-xl bg-card/60 border border-border shadow-2xl rounded-2xl p-8">
          <div className="flex justify-center mb-6">
            <div className="h-16 w-16 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
              <Activity className="h-8 w-8 text-primary" />
            </div>
          </div>
          
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold tracking-tight">Forgot Password</h1>
            <p className="text-sm text-muted-foreground mt-2">Enter your username to receive a reset link</p>
          </div>

          {!success ? (
            <form onSubmit={handleRequest} className="space-y-4">
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 rounded-lg bg-input/50 border border-border focus:border-primary outline-none transition-all"
                  required
                />
              </div>
              <Button type="submit" className="w-full h-11 text-base font-semibold bg-primary hover:bg-primary/90 transition-all mt-4" disabled={isLoading}>
                {isLoading ? "Requesting..." : "Send Reset Link"}
              </Button>
            </form>
          ) : (
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center space-y-4">
               <div className="flex justify-center"><CheckCircle2 className="h-12 w-12 text-emerald-500" /></div>
               <p className="font-semibold text-emerald-500">Request Received</p>
               <p className="text-sm text-muted-foreground">If an account exists with that username, a secure reset link has been generated. (Check console for demo token).</p>
            </motion.div>
          )}

          <div className="mt-8 text-center">
            <Link href="/login" className="text-sm text-muted-foreground hover:text-primary flex items-center justify-center gap-2">
              <ArrowLeft className="h-4 w-4" />
              Back to Login
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

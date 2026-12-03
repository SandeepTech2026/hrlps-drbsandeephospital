"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse, KeyRound, Phone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function PortalLogin() {
  const router = useRouter();
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState(1); // 1: Request, 2: Verify

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/portal/request-otp', { mobile });
      alert("OTP sent successfully. (Mock OTP is 1234)");
      setStep(2);
    } catch (error: any) {
      alert(error.response?.data?.error || "Failed to send OTP");
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/portal/verify-otp', { mobile, otp });
      localStorage.setItem('patientToken', res.data.token);
      localStorage.setItem('patientData', JSON.stringify(res.data.patient));
      router.push('/portal/dashboard');
    } catch (error: any) {
      alert(error.response?.data?.error || "Invalid OTP");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-blue-50 dark:bg-slate-900 p-4">
      <Card className="w-full max-w-md shadow-xl border-blue-200 dark:border-blue-800">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto bg-blue-100 dark:bg-blue-900 w-16 h-16 rounded-full flex items-center justify-center mb-2">
            <HeartPulse className="h-8 w-8 text-blue-600 dark:text-blue-400" />
          </div>
          <CardTitle className="text-2xl font-bold">Patient Portal</CardTitle>
          <CardDescription>Access your medical records securely.</CardDescription>
        </CardHeader>
        <CardContent>
          {step === 1 ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Registered Mobile Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="tel"
                    className="flex h-10 w-full rounded-md border border-input bg-background pl-10 pr-3"
                    placeholder="e.g. 9876543210"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                Send OTP
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Enter OTP</label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    className="flex h-10 w-full rounded-md border border-input bg-background pl-10 pr-3"
                    placeholder="Enter 1234"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                Verify & Login
              </Button>
              <div className="text-center">
                <button type="button" onClick={() => setStep(1)} className="text-sm text-blue-600 hover:underline">Change Mobile Number</button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

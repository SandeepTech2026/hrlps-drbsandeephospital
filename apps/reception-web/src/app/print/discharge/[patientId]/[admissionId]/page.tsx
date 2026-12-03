"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Hospital, Phone, MapPin, Mail, Printer } from "lucide-react";
import { Button } from "@hrlps/ui";

export default function PrintDischargeBill() {
  const params = useParams();
  const router = useRouter();
  const { patientId, admissionId } = params as { patientId: string; admissionId: string };

  const { data: patient, isLoading, isError } = useQuery({
    queryKey: ["patient", patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}`)).data,
  });

  const [hasPrinted, setHasPrinted] = useState(false);

  useEffect(() => {
    if (patient && !hasPrinted) {
      setTimeout(() => {
        window.print();
        setHasPrinted(true);
      }, 500);
    }
  }, [patient, hasPrinted]);

  if (isLoading) return <div className="p-10">Loading bill data...</div>;
  if (isError || !patient) return <div className="p-10">Failed to load data.</div>;

  const admission = patient.admissions?.find((a: any) => a.id === admissionId);
  if (!admission || !admission.dischargeBill) return <div className="p-10">Discharge bill not found.</div>;

  const bill = admission.dischargeBill;

  return (
    <div className="bg-white min-h-screen text-black p-8 font-sans">
      <div className="max-w-4xl mx-auto border border-gray-200 p-10 shadow-sm relative bg-white">
        
        {/* Print Button (hidden when actually printing) */}
        <div className="absolute top-4 right-4 print:hidden">
          <Button onClick={() => window.print()} className="gap-2">
            <Printer className="h-4 w-4" /> Print
          </Button>
        </div>

        {/* Header */}
        <div className="flex justify-between items-start border-b-2 border-gray-800 pb-6 mb-6">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-3 rounded-lg">
              <Hospital className="h-10 w-10 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">HRLPS Hospital</h1>
              <p className="text-sm text-gray-500 mt-1">Excellence in Healthcare</p>
            </div>
          </div>
          <div className="text-right text-sm text-gray-600 space-y-1">
            <p className="flex items-center justify-end gap-2"><MapPin className="h-3 w-3" /> 123 Health Ave, Medical District</p>
            <p className="flex items-center justify-end gap-2"><Phone className="h-3 w-3" /> +1 (555) 123-4567</p>
            <p className="flex items-center justify-end gap-2"><Mail className="h-3 w-3" /> billing@hrlpshospital.com</p>
          </div>
        </div>

        {/* Title */}
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold uppercase tracking-wider text-gray-800">Discharge Bill & Summary</h2>
          <p className="text-sm text-gray-500">Bill No: {bill.billNumber}</p>
          <p className="text-sm text-gray-500">Date: {new Date(bill.createdAt).toLocaleDateString()}</p>
        </div>

        {/* Patient Details */}
        <div className="grid grid-cols-2 gap-8 mb-8 text-sm">
          <div>
            <h3 className="font-bold text-gray-800 border-b border-gray-200 pb-2 mb-3">Patient Details</h3>
            <div className="grid grid-cols-3 gap-2">
              <span className="text-gray-500 font-medium">Name:</span> <span className="col-span-2 font-bold">{patient.firstName} {patient.lastName}</span>
              <span className="text-gray-500 font-medium">Patient Code:</span> <span className="col-span-2">{patient.patientCode}</span>
              <span className="text-gray-500 font-medium">Gender/Age:</span> <span className="col-span-2">{patient.gender} / {Math.floor((Date.now() - new Date(patient.dateOfBirth).getTime()) / 31557600000)} yrs</span>
              <span className="text-gray-500 font-medium">Mobile:</span> <span className="col-span-2">{patient.mobile}</span>
            </div>
          </div>
          <div>
            <h3 className="font-bold text-gray-800 border-b border-gray-200 pb-2 mb-3">Admission Details</h3>
            <div className="grid grid-cols-3 gap-2">
              <span className="text-gray-500 font-medium">IP Number:</span> <span className="col-span-2 font-bold">{admission.admissionNumber}</span>
              <span className="text-gray-500 font-medium">Admitted On:</span> <span className="col-span-2">{new Date(admission.admissionDate).toLocaleString()}</span>
              <span className="text-gray-500 font-medium">Discharged On:</span> <span className="col-span-2">{new Date(admission.dischargeDate).toLocaleString()}</span>
              <span className="text-gray-500 font-medium">Bed/Room:</span> <span className="col-span-2">{admission.bed?.bedNumber} ({admission.bed?.room?.roomType})</span>
            </div>
          </div>
        </div>

        {/* Reason / Summary */}
        <div className="mb-8 text-sm">
          <h3 className="font-bold text-gray-800 border-b border-gray-200 pb-2 mb-3">Discharge Summary</h3>
          <p className="text-gray-700 whitespace-pre-wrap"><span className="font-medium text-gray-500">Reason for Admission:</span> {admission.reasonForAdmission}</p>
          <p className="text-gray-700 mt-2 italic text-gray-500">(Additional medical notes would be appended here by the attending physician.)</p>
        </div>

        {/* Bill Breakdown */}
        <div className="mb-8">
          <h3 className="font-bold text-gray-800 border-b border-gray-200 pb-2 mb-3">Charges Breakdown</h3>
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-gray-100 text-gray-700">
                <th className="py-2 px-4 font-bold">Description</th>
                <th className="py-2 px-4 font-bold text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-200">
                <td className="py-3 px-4">Room & Board Charges ({Math.max(1, Math.ceil((new Date(admission.dischargeDate).getTime() - new Date(admission.admissionDate).getTime()) / (1000 * 60 * 60 * 24)))} days)</td>
                <td className="py-3 px-4 text-right">₹{bill.totalAmount}</td>
              </tr>
              {/* Additional charges would be mapped here if the model supported them */}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end mb-12">
          <div className="w-64 space-y-2 text-sm">
            <div className="flex justify-between border-t border-gray-800 pt-2 font-bold text-lg">
              <span>Total Amount</span>
              <span>₹{bill.totalAmount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-gray-500">
              <span>Payment Mode</span>
              <span>{bill.paymentMode}</span>
            </div>
            <div className="flex justify-between text-green-600 font-medium">
              <span>Status</span>
              <span>{bill.status}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-8 border-t border-gray-200 text-sm text-center text-gray-500">
          <p>This is a computer-generated document and does not require a signature.</p>
          <p className="mt-1">Thank you for choosing HRLPS Hospital. Wishing you a speedy recovery!</p>
        </div>

      </div>
    </div>
  );
}

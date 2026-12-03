"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Card, CardContent, CardHeader, CardTitle, Button, Input, FormField,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Avatar, AvatarImage, AvatarFallback,
} from "@hrlps/ui";
import { UserPlus, Camera, CheckCircle2, AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { usePatientPhoto } from "@/lib/photo";

interface DuplicateMatch {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  mobile: string;
  aadhaar: string | null;
  photoUrl: string | null;
}

interface Branch {
  id: string;
  name: string;
}

const GENDERS = ["Male", "Female", "Other"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const MARITAL_STATUSES = ["Single", "Married", "Widowed", "Divorced"];
const LANGUAGES = ["English", "Hindi", "Kannada", "Tamil", "Telugu", "Malayalam", "Other"];

function calcAge(dob: string) {
  if (!dob) return "";
  const diff = Date.now() - new Date(dob).getTime();
  if (Number.isNaN(diff)) return "";
  return String(Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

export default function PatientRegisterPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    firstName: "", middleName: "", lastName: "", gender: "", dateOfBirth: "",
    bloodGroup: "", mobile: "", alternateMobile: "", email: "", occupation: "",
    maritalStatus: "", address: "", city: "", state: "", pincode: "",
    emergencyContact: "", emergencyRelation: "", aadhaar: "", nationalId: "",
    insuranceProvider: "", insurancePolicyNumber: "", existingDiseases: "",
    allergies: "", preferredLanguage: "", branchId: "", notes: "",
  });
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const photoSrc = usePatientPhoto(photoUrl);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [dupMatches, setDupMatches] = useState<DuplicateMatch[]>([]);
  const [dupDialogOpen, setDupDialogOpen] = useState(false);
  const [dupAcknowledged, setDupAcknowledged] = useState(false);

  const [branches, setBranches] = useState<Branch[]>([]);

  useEffect(() => {
    api.get("/lookups/branches").then((res) => {
      setBranches(res.data);
      if (res.data.length === 1) setForm((f) => ({ ...f, branchId: res.data[0].id }));
    }).catch(() => {});
  }, []);

  const set = (key: keyof typeof form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDupAcknowledged(false);
  };

  const runDuplicateCheck = useCallback(async () => {
    if (!form.mobile && !form.aadhaar && !(form.firstName && form.lastName && form.dateOfBirth)) return;
    try {
      const params = new URLSearchParams();
      if (form.mobile) params.set("mobile", form.mobile);
      if (form.aadhaar) params.set("aadhaar", form.aadhaar);
      if (form.firstName && form.lastName && form.dateOfBirth) {
        params.set("firstName", form.firstName);
        params.set("lastName", form.lastName);
        params.set("dateOfBirth", form.dateOfBirth);
      }
      const res = await api.get(`/patients/check-duplicate?${params.toString()}`);
      if (res.data.matches?.length > 0 && !dupAcknowledged) {
        setDupMatches(res.data.matches);
        setDupDialogOpen(true);
      }
    } catch {
      // advisory only — never block registration on a failed dedup check
    }
  }, [form.mobile, form.aadhaar, form.firstName, form.lastName, form.dateOfBirth, dupAcknowledged]);

  useEffect(() => {
    const t = setTimeout(runDuplicateCheck, 500);
    return () => clearTimeout(t);
  }, [runDuplicateCheck]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const res = await api.post("/patients/upload-photo", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setPhotoUrl(res.data.photoUrl);
    } catch {
      toast.error("Photo upload failed");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.firstName.trim()) next.firstName = "Required";
    if (!form.lastName.trim()) next.lastName = "Required";
    if (!form.gender) next.gender = "Required";
    if (!form.dateOfBirth) next.dateOfBirth = "Required";
    if (!form.mobile.trim() || form.mobile.trim().length < 10) next.mobile = "Valid mobile number required";
    if (!form.address.trim()) next.address = "Required";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await api.post("/patients", { ...form, photoUrl: photoUrl || undefined });
      toast.success(`Patient ${res.data.patientCode} registered successfully`);
      router.push(`/dashboard/patient/${res.data.id}`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to register patient");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <UserPlus className="h-6 w-6 text-primary" />
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Register New Patient</h2>
          <p className="text-muted-foreground text-sm mt-1">Every patient's hospital journey starts here</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader><CardTitle className="text-lg">Photo & Identity</CardTitle></CardHeader>
          <CardContent className="flex flex-col md:flex-row gap-6 items-start">
            <div className="flex flex-col items-center gap-2">
              <Avatar className="h-24 w-24 border border-border">
                {photoSrc && <AvatarImage src={photoSrc} alt="Patient photo" />}
                <AvatarFallback><Camera className="h-8 w-8 text-muted-foreground" /></AvatarFallback>
              </Avatar>
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
              <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingPhoto}>
                {uploadingPhoto ? "Uploading..." : "Upload Photo"}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 w-full">
              <FormField label="First Name" required error={errors.firstName}>
                <Input value={form.firstName} onChange={(e) => set("firstName")(e.target.value)} />
              </FormField>
              <FormField label="Middle Name">
                <Input value={form.middleName} onChange={(e) => set("middleName")(e.target.value)} />
              </FormField>
              <FormField label="Last Name" required error={errors.lastName}>
                <Input value={form.lastName} onChange={(e) => set("lastName")(e.target.value)} />
              </FormField>

              <FormField label="Gender" required error={errors.gender}>
                <Select value={form.gender} onValueChange={set("gender")}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{GENDERS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                </Select>
              </FormField>
              <FormField label="Date of Birth" required error={errors.dateOfBirth}>
                <Input type="date" value={form.dateOfBirth} onChange={(e) => set("dateOfBirth")(e.target.value)} />
              </FormField>
              <FormField label="Age" hint="Auto-calculated">
                <Input value={calcAge(form.dateOfBirth)} disabled />
              </FormField>

              <FormField label="Blood Group">
                <Select value={form.bloodGroup} onValueChange={set("bloodGroup")}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{BLOOD_GROUPS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                </Select>
              </FormField>
              <FormField label="Marital Status">
                <Select value={form.maritalStatus} onValueChange={set("maritalStatus")}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{MARITAL_STATUSES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                </Select>
              </FormField>
              <FormField label="Preferred Language">
                <Select value={form.preferredLanguage} onValueChange={set("preferredLanguage")}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{LANGUAGES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                </Select>
              </FormField>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader><CardTitle className="text-lg">Contact Details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Mobile Number" required error={errors.mobile}>
              <Input value={form.mobile} onChange={(e) => set("mobile")(e.target.value)} />
            </FormField>
            <FormField label="Alternative Number">
              <Input value={form.alternateMobile} onChange={(e) => set("alternateMobile")(e.target.value)} />
            </FormField>
            <FormField label="Email">
              <Input type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} />
            </FormField>
            <FormField label="Occupation">
              <Input value={form.occupation} onChange={(e) => set("occupation")(e.target.value)} />
            </FormField>
            <div className="sm:col-span-2" />

            <FormField label="Address" required error={errors.address} className="sm:col-span-3">
              <Input value={form.address} onChange={(e) => set("address")(e.target.value)} />
            </FormField>
            <FormField label="City">
              <Input value={form.city} onChange={(e) => set("city")(e.target.value)} />
            </FormField>
            <FormField label="State">
              <Input value={form.state} onChange={(e) => set("state")(e.target.value)} />
            </FormField>
            <FormField label="Pincode">
              <Input value={form.pincode} onChange={(e) => set("pincode")(e.target.value)} />
            </FormField>

            <FormField label="Emergency Contact">
              <Input value={form.emergencyContact} onChange={(e) => set("emergencyContact")(e.target.value)} />
            </FormField>
            <FormField label="Emergency Relation">
              <Input value={form.emergencyRelation} onChange={(e) => set("emergencyRelation")(e.target.value)} />
            </FormField>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader><CardTitle className="text-lg">Identification & Insurance</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Aadhaar Number">
              <Input value={form.aadhaar} onChange={(e) => set("aadhaar")(e.target.value)} />
            </FormField>
            <FormField label="National ID">
              <Input value={form.nationalId} onChange={(e) => set("nationalId")(e.target.value)} />
            </FormField>
            <FormField label="Branch">
              <Select value={form.branchId} onValueChange={set("branchId")}>
                <SelectTrigger>
                  {/* Radix only learns an item's label once its SelectItem has
                      mounted (i.e. the dropdown has been opened) — passing the
                      label explicitly avoids showing the placeholder for a
                      value set programmatically (e.g. the single-branch
                      auto-select above) before the user ever opens it. */}
                  <SelectValue placeholder="Select branch">
                    {branches.find((b) => b.id === form.branchId)?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
              </Select>
            </FormField>
            <FormField label="Insurance Provider">
              <Input value={form.insuranceProvider} onChange={(e) => set("insuranceProvider")(e.target.value)} />
            </FormField>
            <FormField label="Insurance Policy Number">
              <Input value={form.insurancePolicyNumber} onChange={(e) => set("insurancePolicyNumber")(e.target.value)} />
            </FormField>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-sm">
          <CardHeader><CardTitle className="text-lg">Medical Background</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Existing Diseases" className="sm:col-span-1">
              <Input value={form.existingDiseases} onChange={(e) => set("existingDiseases")(e.target.value)} />
            </FormField>
            <FormField label="Allergies">
              <Input value={form.allergies} onChange={(e) => set("allergies")(e.target.value)} />
            </FormField>
            <FormField label="Notes">
              <Input value={form.notes} onChange={(e) => set("notes")(e.target.value)} />
            </FormField>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Registering..." : "Register Patient"}
          </Button>
        </div>
      </form>

      <Dialog open={dupDialogOpen} onOpenChange={setDupDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Possible Existing Patient
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {dupMatches.map((m) => (
              <div key={m.id} className="p-3 border border-border rounded-lg flex items-center justify-between">
                <div>
                  <div className="font-semibold">{m.firstName} {m.lastName}</div>
                  <div className="text-xs text-muted-foreground">{m.patientCode} • {m.mobile} • {m.gender}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => router.push(`/dashboard/patient/${m.id}`)}>
                  Open Profile
                </Button>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => { setDupAcknowledged(true); setDupDialogOpen(false); }}
            >
              Continue Registering New Patient
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

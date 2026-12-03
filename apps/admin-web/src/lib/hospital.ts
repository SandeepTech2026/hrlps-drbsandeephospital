import { api } from "./api";
import type { HospitalDetails } from "@hrlps/ui";
import type { SessionUser } from "./auth";

export type { HospitalDetails };

/** The text fields the owner can edit. Empty text clears an optional field. */
export type HospitalPayload = Partial<Record<Exclude<keyof HospitalDetails, "id" | "opFee" | "followUpDays">, string>>;

/** What an OP visit costs and how long a paid visit covers follow-ups. */
export async function saveFeeSettings(payload: { opFee?: number; followUpDays?: number }): Promise<HospitalDetails> {
  return (await api.put<HospitalDetails>("/hospital", payload)).data;
}

export async function fetchHospital(): Promise<HospitalDetails> {
  return (await api.get<HospitalDetails>("/hospital")).data;
}

export async function saveHospital(payload: HospitalPayload): Promise<HospitalDetails> {
  return (await api.put<HospitalDetails>("/hospital", payload)).data;
}

/** The owner's own name, as printed after "Collected by" and shown in reports. */
export async function saveMyName(fullName: string): Promise<SessionUser> {
  return (await api.put<{ user: SessionUser }>("/auth/me/name", { fullName })).data.user;
}

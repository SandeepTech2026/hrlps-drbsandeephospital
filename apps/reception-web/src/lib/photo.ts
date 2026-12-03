import { useEffect, useState } from "react";
import { api } from "./api";

/**
 * A patient photo for an <img>. Photos are served only to signed-in staff,
 * so the picture is fetched with the session and handed to the page as a
 * temporary local address. `photoUrl` is the value stored on the patient
 * (for example "/uploads/patient-photo-123.jpg"). Null until loaded, and
 * when there is no photo or it cannot be read.
 */
export function usePatientPhoto(photoUrl: string | null | undefined): string | null {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    setSrc(null);
    const fileName = photoUrl?.split("/").pop();
    if (!fileName) return;

    let cancelled = false;
    let objectUrl: string | null = null;
    api
      .get(`/patients/photo/${encodeURIComponent(fileName)}`, { responseType: "blob" })
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoUrl]);

  return src;
}

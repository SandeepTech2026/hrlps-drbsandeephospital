import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { getAccessToken, getRefreshToken, setTokens, clearSession } from "./auth";

// The live address comes from NEXT_PUBLIC_API_URL (set when the app is built
// for the server). Without it the app talks to the API on this computer.
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5050/api";

export const api = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
});

// Attach the access token to every request.
api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ---- silent refresh (single-flight) --------------------------------------
// If many requests 401 at once, only one refresh call goes out; the rest await
// the same promise, then retry with the new token.
let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  try {
    // Bare axios (not `api`) so this call isn't itself intercepted.
    const res = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });
    setTokens({
      accessToken: res.data.accessToken,
      refreshToken: res.data.refreshToken,
      permissions: res.data.permissions,
    });
    return res.data.accessToken as string;
  } catch {
    return null;
  }
}

function redirectToLogin() {
  clearSession();
  if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    window.location.href = "/login";
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error.response?.status;
    const url = original?.url || "";

    // Only attempt a silent refresh on a 401 that isn't itself an auth call,
    // and only once per request.
    const isAuthCall = url.includes("/auth/login") || url.includes("/auth/refresh");
    if (status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;

      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const newToken = await refreshPromise;

      if (newToken) {
        original.headers = original.headers ?? {};
        (original.headers as Record<string, string>).Authorization = `Bearer ${newToken}`;
        return api(original);
      }
      redirectToLogin();
    }

    return Promise.reject(error);
  }
);

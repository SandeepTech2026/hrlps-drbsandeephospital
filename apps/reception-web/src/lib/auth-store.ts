import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface AuthUser {
  id: string;
  username: string;
  /** The name printed and shown; older saved sessions may not have it. */
  fullName?: string | null;
  role: string;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  permissions: string[];
  hasHydrated: boolean;
  setSession: (session: { user: AuthUser; accessToken: string; refreshToken: string; permissions: string[] }) => void;
  clearSession: () => void;
  hasPermission: (key: string) => boolean;
  setHasHydrated: (v: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      permissions: [],
      hasHydrated: false,
      setSession: ({ user, accessToken, refreshToken, permissions }) =>
        set({ user, accessToken, refreshToken, permissions }),
      clearSession: () => set({ user: null, accessToken: null, refreshToken: null, permissions: [] }),
      hasPermission: (key) => {
        const { permissions } = get();
        return permissions.includes('*') || permissions.includes(key);
      },
      setHasHydrated: (v) => set({ hasHydrated: v }),
    }),
    {
      name: 'hrlps-reception-auth',
      // Next.js SSR renders with the default (logged-out) state, then zustand
      // defers reading localStorage until just after mount to keep server and
      // first-client-render markup identical. Route guards must wait for this
      // flag before treating a null accessToken as "not logged in" — otherwise
      // every page load would bounce an already-logged-in user to /login.
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        permissions: state.permissions,
      }),
    }
  )
);

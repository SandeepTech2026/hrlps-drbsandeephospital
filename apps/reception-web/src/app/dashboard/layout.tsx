"use client";

import { ReactNode, useEffect } from "react";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  ListOrdered,
  Activity,
  Pill,
  FlaskConical,
  Receipt,
  LogOut,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";
import { isRouteAvailable, PageNotAvailable, personName, doctorName, initialsOf, roleLabel } from "@hrlps/ui";

// The screens that belong to the reception desk. Any other /dashboard address
// shows "not available".
const AVAILABLE_ROUTES = [
  "/dashboard",
  "/dashboard/patients",
  "/dashboard/patients/register",
  "/dashboard/patient",
  "/dashboard/patient/*",
  "/dashboard/op",
  "/dashboard/queue",
  "/dashboard/queue/tv",
  "/dashboard/pharmacy",
  "/dashboard/lab",
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, accessToken, refreshToken, clearSession, hasHydrated } = useAuthStore();

  // Route guard — every /dashboard/* page requires an active session. Waits
  // for the persisted store to rehydrate from localStorage before judging a
  // null accessToken as "logged out" (see auth-store.ts).
  useEffect(() => {
    if (hasHydrated && !accessToken) {
      router.replace("/login");
    }
  }, [hasHydrated, accessToken, router]);

  const navigation = [
    { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
    { name: "Patients", href: "/dashboard/patients", icon: Users },
    { name: "Register Patient", href: "/dashboard/patients/register", icon: UserPlus },
    { name: "OP Registration", href: "/dashboard/op", icon: Receipt },
    { name: "Live Queue", href: "/dashboard/queue", icon: ListOrdered },
    { name: "Queue Display", href: "/dashboard/queue/tv", icon: Activity },
    { name: "Pharmacy Status", href: "/dashboard/pharmacy", icon: Pill },
    { name: "Lab Status", href: "/dashboard/lab", icon: FlaskConical },
  ];

  // Header title: the menu name, or a plain name for pages opened from a list.
  const pageTitle =
    navigation.find((n) => n.href === pathname)?.name ??
    (pathname.startsWith("/dashboard/patient/") ? "Patient Profile" : "Reception");

  const handleLogout = async () => {
    try {
      if (refreshToken) await api.post("/auth/logout", { refreshToken });
    } catch {
      // best-effort — clear the local session regardless of API result
    } finally {
      clearSession();
      router.push("/login");
    }
  };

  if (!hasHydrated || !accessToken) return null;

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <motion.aside
        initial={{ x: -250 }}
        animate={{ x: 0 }}
        className="w-64 bg-card border-r border-border flex flex-col hidden md:flex"
      >
        <div className="h-16 flex items-center px-6 border-b border-border">
          <Activity className="h-6 w-6 text-primary mr-2" />
          <span className="font-bold text-lg tracking-tight">HRLPS Reception</span>
        </div>

        <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
          {navigation.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link key={item.name} href={item.href}>
                <div className={`flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'}`}>
                  <item.icon className={`h-5 w-5 mr-3 ${isActive ? 'text-primary' : 'text-muted-foreground'}`} />
                  {item.name}
                </div>
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-border">
          <div
            onClick={handleLogout}
            className="flex items-center px-3 py-2.5 text-sm font-medium rounded-lg text-destructive hover:bg-destructive/10 cursor-pointer transition-colors"
          >
            <LogOut className="h-5 w-5 mr-3" />
            Logout
          </div>
        </div>
      </motion.aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-border bg-card/50 backdrop-blur-sm flex items-center justify-between px-6 z-10 sticky top-0">
          <h2 className="text-xl font-semibold">{pageTitle}</h2>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-medium">{personName(user) || "—"}</div>
              <div className="text-xs text-muted-foreground">{roleLabel(user?.role)}</div>
            </div>
            <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm">
              {initialsOf(user)}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            {isRouteAvailable(pathname, AVAILABLE_ROUTES) ? children : <PageNotAvailable homeHref="/dashboard" />}
          </motion.div>
        </div>
      </main>
    </div>
  );
}

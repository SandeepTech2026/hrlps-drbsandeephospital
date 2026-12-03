"use client";

import { ReactNode, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { LayoutDashboard, Users, Activity, Pill, FlaskConical, Receipt, LogOut, UserCog, Contact, Library, CalendarDays, ShieldCheck, Building, ScrollText, Banknote, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { clearSession, getRefreshToken, getUser, SessionUser, USER_CHANGED_EVENT } from "@/lib/auth";
import { isRouteAvailable, PageNotAvailable, personName, doctorName, initialsOf, roleLabel } from "@hrlps/ui";

// The screens that are part of the released system. Any other /dashboard
// address shows "not available".
const AVAILABLE_ROUTES = [
  "/dashboard",
  "/dashboard/collections",
  "/dashboard/reports",
  "/dashboard/patients",
  "/dashboard/patient/*",
  "/dashboard/op",
  "/dashboard/appointments",
  "/dashboard/pharmacy",
  "/dashboard/lab",
  "/dashboard/catalogs",
  "/dashboard/staff",
  "/dashboard/roles",
  "/dashboard/branches",
  "/dashboard/audit",
  "/dashboard/settings",
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  // Read the session on the client only, after mount ?" localStorage doesn't
  // exist during SSR, so reading it during render would make the server and
  // first client render disagree (a hydration mismatch).
  const [user, setUser] = useState<SessionUser | null>(null);
  useEffect(() => {
    setUser(getUser());
    // The owner can change their own name in Settings; show it straight away.
    const onUserChanged = () => setUser(getUser());
    window.addEventListener(USER_CHANGED_EVENT, onUserChanged);
    return () => window.removeEventListener(USER_CHANGED_EVENT, onUserChanged);
  }, []);
  const initials = initialsOf(user);

  const handleLogout = async () => {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) await api.post("/auth/logout", { refreshToken });
    } catch {
      // best-effort revoke; clear locally regardless
    } finally {
      clearSession();
      router.push("/login");
    }
  };

  // Derives the header title from the path. Falls back to the parent segment
  // for dynamic routes (e.g. /dashboard/patient/<uuid>) instead of showing
  // the raw id.
  const pageTitle = () => {
    const fromMenu = navigation.find((item) => item.href === pathname)?.name;
    if (fromMenu) return fromMenu;
    const segments = pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (segments.length <= 1) return 'Overview';
    const looksLikeId = /^[0-9a-f-]{16,}$/i.test(last);
    if (looksLikeId) {
      const parent = segments[segments.length - 2];
      return parent === 'patient' ? 'Patient Profile' : parent;
    }
    return last;
  };

  const navigation = [
    { name: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Daily Collections', href: '/dashboard/collections', icon: Banknote },
    { name: 'Reports', href: '/dashboard/reports', icon: Receipt },
    { name: 'Patients', href: '/dashboard/patients', icon: Contact },
    { name: 'OP Registration', href: '/dashboard/op', icon: Users },
    { name: 'Appointments', href: '/dashboard/appointments', icon: CalendarDays },
    { name: 'Pharmacy Status', href: '/dashboard/pharmacy', icon: Pill },
    { name: 'Lab Status', href: '/dashboard/lab', icon: FlaskConical },
    { name: 'Catalogs', href: '/dashboard/catalogs', icon: Library },
    { name: 'Staff', href: '/dashboard/staff', icon: UserCog },
    { name: 'Roles & Permissions', href: '/dashboard/roles', icon: ShieldCheck },
    { name: 'Branches', href: '/dashboard/branches', icon: Building },
    { name: 'Audit Logs', href: '/dashboard/audit', icon: ScrollText },
    { name: 'Settings', href: '/dashboard/settings', icon: Settings },
  ];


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
          <span className="font-bold text-lg tracking-tight">HRLPS Admin</span>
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
          <h2 className="text-xl font-semibold capitalize">{pageTitle()}</h2>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-medium">{personName(user) || "—"}</div>
              <div className="text-xs text-muted-foreground">{roleLabel(user?.role)}</div>
            </div>
            <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm" title={user?.username}>
              {initials}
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

"use client";

import { ReactNode, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Pill, Boxes, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { isRouteAvailable, PageNotAvailable, personName, doctorName, initialsOf, roleLabel } from "@hrlps/ui";
import { api } from "@/lib/api";
import { clearSession, getAccessToken, getRefreshToken, getUser, SessionUser } from "@/lib/auth";

// The screens that belong to this desk. Any other /dashboard address shows
// "not available".
const AVAILABLE_ROUTES = ["/dashboard", "/dashboard/pharmacy", "/dashboard/inventory/advanced"];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  // The session lives in the browser, so it can only be read after the page
  // has loaded. Until then nothing is shown; without a session the user is
  // sent to the sign-in page.
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login");
      return;
    }
    setUser(getUser());
    setReady(true);
  }, [router]);

  const navigation = [
    { name: 'Pharmacy Billing', href: '/dashboard/pharmacy', icon: Pill },
    { name: 'Inventory & Suppliers', href: '/dashboard/inventory/advanced', icon: Boxes },
  ];

  // Signing out ends the session on the server and removes it from this
  // computer, so the next person at the desk cannot continue as this user.
  const handleLogout = async () => {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) await api.post("/auth/logout", { refreshToken });
    } catch {
      // The local session is cleared even if the server could not be reached.
    } finally {
      clearSession();
      router.push("/login");
    }
  };

  if (!ready) return null;

  const pageTitle = navigation.find((item) => item.href === pathname)?.name ?? "HRLPS Pharmacy";
  const initials = initialsOf(user);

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
          <span className="font-bold text-lg tracking-tight">HRLPS Pharmacy</span>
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
            {isRouteAvailable(pathname, AVAILABLE_ROUTES) ? children : <PageNotAvailable homeHref="/dashboard/pharmacy" />}
          </motion.div>
        </div>
      </main>
    </div>
  );
}

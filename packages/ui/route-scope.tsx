"use client";

import * as React from "react";

/**
 * Each role app lists the screens that are part of the released system. Any
 * other address under /dashboard shows "not available" instead of a
 * half-built or leftover screen.
 *
 * A route ending in "/*" also matches everything below it
 * ("/dashboard/patient/*" matches "/dashboard/patient/<id>").
 */
export function isRouteAvailable(pathname: string, routes: readonly string[]): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return routes.some((route) => {
    if (route.endsWith("/*")) {
      const base = route.slice(0, -2);
      return path.startsWith(`${base}/`) && path.length > base.length + 1;
    }
    return path === route;
  });
}

export function PageNotAvailable({ homeHref = "/dashboard" }: { homeHref?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <h2 className="text-2xl font-bold tracking-tight">This page is not available</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The address you opened is not part of this system. Use the menu on the left to continue.
      </p>
      <a
        href={homeHref}
        className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Go to the main screen
      </a>
    </div>
  );
}

"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Keying on pathname forces React to remount this div on every internal navigation, replaying
 * the fade-in -- without it, App Router keeps the shared layout's <main> mounted across route
 * changes and the animation would only ever play once, on first load. */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="animate-fade-in">
      {children}
    </div>
  );
}

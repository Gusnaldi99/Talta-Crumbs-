"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Polls server status while payment or production is still in progress.
export function PublicPoAutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      router.refresh();
    }, 8000);
    return () => clearInterval(timer);
  }, [active, router]);

  return null;
}

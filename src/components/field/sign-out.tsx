"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function FieldSignOut() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/login");
        router.refresh();
      }}
      className="rounded p-1.5 text-cmd-dim hover:text-status-crit"
      aria-label="Sign out"
    >
      <LogOut className="h-4 w-4" />
    </button>
  );
}

import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useSession } from "@/lib/session";

export function FieldSignOut() {
  const navigate = useNavigate();
  const { signOut } = useSession();
  return (
    <button
      onClick={async () => {
        await signOut();
        navigate("/login");
      }}
      className="rounded p-1.5 text-cmd-dim hover:text-status-crit"
      aria-label="Sign out"
    >
      <LogOut className="h-4 w-4" />
    </button>
  );
}

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSession } from "@/lib/session";
import { Button, Field, Input } from "@/components/ui";

const DEMO_ACCOUNTS = [
  {
    label: "Command Centre",
    email: "control@gpandal.gov.in",
    detail: "Full system access",
  },
  {
    label: "Police Station Officer",
    email: "psi.doddapet@gpandal.gov.in",
    detail: "Approvals, complaints, assignment",
  },
  {
    label: "Beat Officer",
    email: "beat.ramesh@gpandal.gov.in",
    detail: "Field inspection & response",
  },
  {
    label: "Traffic Officer",
    email: "traffic.kiran@gpandal.gov.in",
    detail: "Diversions, parking, immersion routes",
  },
  {
    label: "Fire Department",
    email: "fire.mahesh@gpandal.gov.in",
    detail: "Fire NOC approvals",
  },
  {
    label: "Organiser",
    email: "organiser.gandhibazaar@gmail.com",
    detail: "Own pandal application & immersion",
  },
];

const DEMO_PASSWORD = "Pandal@360";

export function LoginForm({ next }: { next?: string }) {
  const navigate = useNavigate();
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const session = await signIn(email, password);
      navigate(next || session.redirectTo, { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed");
      setPending(false);
    }
  }

  function applyDemoAccount(demoEmail: string) {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
  }

  return (
    <div className="w-full max-w-sm">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Official Email" required>
          <Input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="officer@gpandal.gov.in"
            required
          />
        </Field>

        <Field label="Password" required>
          <Input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />
        </Field>

        {error ? (
          <p
            role="alert"
            className="rounded-card border border-status-crit/40 bg-status-crit-soft px-3 py-2 text-xs text-status-crit"
          >
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={pending}
        >
          {pending ? "Verifying…" : "Sign In"}
        </Button>
      </form>

      <div className="mt-7 border-t border-cmd-border pt-4">
        <p className="label-caps mb-2">Demo Accounts · password {DEMO_PASSWORD}</p>
        <div className="grid gap-1.5">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => applyDemoAccount(account.email)}
              className="flex items-center justify-between gap-3 rounded-card border border-cmd-border bg-cmd-surface px-3 py-2 text-left transition-colors hover:border-brand/50 hover:bg-cmd-surface-2"
            >
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-cmd-text">
                  {account.label}
                </span>
                <span className="block truncate text-[11px] text-cmd-dim">
                  {account.detail}
                </span>
              </span>
              <span className="shrink-0 text-[10px] uppercase tracking-wider text-brand">
                Use
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

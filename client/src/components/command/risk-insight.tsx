import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui";
import { api } from "@/lib/api";

/**
 * Section 18 risk analytics, shown above the boards it reads.
 *
 * Fetched separately from the analytics payload so the numbers render at once
 * and this arrives when it arrives. If the model is unreachable or no key is
 * configured, the panel removes itself rather than showing an error: it is a
 * reading of figures already on screen, so its absence costs nothing.
 *
 * Labelled as machine-generated on purpose. An officer deciding a deployment
 * should know which line came from an aggregate and which from a model.
 */

type Insight = {
  headline: string;
  narrative: string;
  watchList: string[];
};

export function RiskInsightPanel() {
  const [insight, setInsight] = useState<Insight | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ insight: Insight | null }>("/command/insight")
      .then((data) => {
        if (cancelled) return;
        if (data.insight) setInsight(data.insight);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed && !loading) return null;

  return (
    <Card>
      <CardHeader
        title="What the numbers are showing"
        action={
          <span className="flex items-center gap-1.5 rounded-full border border-cmd-border px-2 py-0.5 text-[10px] uppercase tracking-wider text-cmd-dim">
            <Sparkles className="h-3 w-3 text-brand" />
            Machine generated
          </span>
        }
      />
      <CardBody>
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-cmd-dim">
            <Loader2 className="h-4 w-4 animate-spin" />
            Reading the season so far
          </p>
        ) : insight ? (
          <>
            <p className="text-base font-semibold leading-snug text-cmd-text">
              {insight.headline}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-cmd-muted">
              {insight.narrative}
            </p>

            {insight.watchList.length ? (
              <div className="mt-3 border-t border-cmd-border pt-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-cmd-dim">
                  Worth watching
                </div>
                <ul className="mt-1.5 space-y-1">
                  {insight.watchList.map((item, index) => (
                    <li key={index} className="flex gap-2 text-sm text-cmd-muted">
                      <span className="text-brand">·</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <p className="mt-3 text-[11px] leading-snug text-cmd-dim">
              Generated from district aggregates only. No complaint text, name,
              phone number or address leaves the district for this. Treat it as
              a prompt to look, not as a finding.
            </p>
          </>
        ) : null}
      </CardBody>
    </Card>
  );
}

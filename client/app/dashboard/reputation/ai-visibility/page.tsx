"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useBusiness } from "@/lib/business-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function ReputationPage() {
  const { currentBusiness, businesses, isLoading } = useBusiness();
  const [checks, setChecks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);

  const businessId = currentBusiness?.id;

  async function load() {
    if (!businessId) return;
    const res = await api.aiVisibility.list(businessId).catch(() => ({ checks: [] }));
    setChecks(res.checks);
    if (res.checks[0]) setSelected(res.checks[0]);
  }
  useEffect(() => { load(); }, [businessId]);

  async function runCheck() {
    if (!businessId) return toast.error("Select a business");
    if (!currentBusiness?.location) {
      return toast.error("Add a city to your business profile before running the estimate.");
    }
    setLoading(true);
    try {
      const res = await api.aiVisibility.runCheck({
        businessId,
        city: currentBusiness.location,
        website: currentBusiness.website || "",
      });
      toast.success("Estimate completed — " + res.check.score + "/100 (modeled)");
      load();
      setSelected(res.check);
    } catch (e: any) {
      toast.error(e.message || "Failed to run the estimate");
    }
    setLoading(false);
  }

  async function genFix(idx: number) {
    if (!selected) return;
    try {
      const res = await api.aiVisibility.fix(selected.id, idx);
      setSelected(res.check);
      toast.success("Draft generated — review before publishing.");
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading businesses…</div>;
  if (!businessId) {
    return (
      <div className="p-6">
        Create a business first. Found {businesses.length} businesses but none active — try refreshing
        or switching business from the sidebar.
      </div>
    );
  }

  const engineMentioned = selected
    ? (selected.engineResults as any[]).filter((r: any) => r.mentioned).length
    : 0;
  const engineTotal = selected ? (selected.engineResults as any[]).length : 0;
  const benchmarks = (selected?.competitors as any[]) || [];
  const loves = (selected?.customerTruth as any)?.loves || [];
  const complaints = (selected?.customerTruth as any)?.complaints || [];
  const lowestBenchmark = [...benchmarks].sort((a: any, b: any) => a.score - b.score)[0];

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      <Link
        href="/dashboard/reputation"
        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        ← Back to reputation
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">AI visibility estimate</h1>
          <p className="text-sm text-muted-foreground">
            Optional and secondary to your real review data. A modeled diagnostic for {currentBusiness?.name} — {currentBusiness?.location || "add a city to your profile"}.
            It estimates how AI assistants may describe your business; it is not a live query of
            ChatGPT, Perplexity or Google AI.
          </p>
        </div>
        <Button onClick={runCheck} disabled={loading}>
          {loading ? "Estimating…" : "Run estimate"}
        </Button>
      </div>

      {!selected && (
        <Card className="p-8 text-center text-muted-foreground">
          <p className="font-medium text-foreground">No estimate yet</p>
          <p className="mt-2 text-sm">
            Run a check to see how a configured AI model might answer common customer questions using
            your business profile, feedback and synced Google reviews.
          </p>
          <p className="mt-3 text-xs">
            Includes: industry queries, modeled engine answers, benchmark gaps, customer themes and
            AI-assisted action drafts.
          </p>
        </Card>
      )}

      {selected && (
        <>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-0 shadow-lg">
              <div className="flex items-center justify-between">
                <div className="text-[11px] uppercase tracking-widest text-slate-300">
                  AI visibility estimate
                </div>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                  Modeled
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <div className="text-5xl font-black tracking-tight">{selected.score}</div>
                <div className="text-xl font-medium text-slate-300">/100</div>
                <span
                  className={`ml-2 px-2 py-0.5 rounded-full text-xs font-semibold ${
                    selected.score >= 70
                      ? "bg-emerald-500 text-white"
                      : selected.score >= 40
                      ? "bg-amber-500 text-white"
                      : "bg-red-500 text-white"
                  }`}
                >
                  {selected.score >= 70 ? "Strong" : selected.score >= 40 ? "Needs work" : "At risk"}
                </span>
              </div>
              <div className="mt-3 h-2 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-white transition-all" style={{ width: `${selected.score}%` }} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded bg-white/10 px-2 py-1.5">
                  <div className="text-slate-300 text-[11px]">Customer reputation</div>
                  <div className="font-bold">{selected.customerReputation}/100</div>
                </div>
                <div className="rounded bg-amber-500/20 px-2 py-1.5 border border-amber-500/30">
                  <div className="text-amber-200 text-[11px]">Gap</div>
                  <div className="font-bold text-amber-300">{selected.gap} pts</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5 text-[11px]">
                <div className="text-center">
                  <div className="text-slate-400">Profile signals</div>
                  <div className="font-semibold">{(selected.subScores as any)?.consistency ?? "—"}</div>
                </div>
                <div className="text-center">
                  <div className="text-slate-400">Freshness</div>
                  <div className="font-semibold">{(selected.subScores as any)?.reviewFreshness ?? "—"}</div>
                </div>
                <div className="text-center">
                  <div className="text-slate-400">Coverage</div>
                  <div className="font-semibold">{(selected.subScores as any)?.coverage ?? "—"}</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-400 mt-2">
                Updated {new Date(selected.createdAt).toLocaleString()} — {selected.queries.length} queries ×{" "}
                {selected.queries.length ? engineTotal / selected.queries.length : 0} modeled engines
              </div>
              <div className="text-[10px] text-slate-400 mt-1">
                Profile signals use available fields only. Hours and photos are not fetched yet.
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold">Modeled answers — {selected.queries.length} queries</div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-900 text-white">
                  {engineMentioned}/{engineTotal} mentioned
                </span>
              </div>
              <div className="space-y-1.5 max-h-[220px] overflow-auto pr-1">
                {selected.queries.map((q: string, qi: number) => {
                  const rows = (selected.engineResults as any[]).filter((r: any) => r.query === q);
                  return (
                    <div key={qi} className="rounded-lg border px-2.5 py-2 bg-card">
                      <div className="text-xs font-medium leading-tight line-clamp-2">{q}</div>
                      <div className="flex gap-1.5 mt-1.5 flex-wrap">
                        {rows.map((r: any, ri: number) => (
                          <span
                            key={ri}
                            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border ${
                              r.mentioned
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                : "bg-slate-50 border-slate-200 text-slate-500"
                            }`}
                            title={r.snippet || r.engine}
                          >
                            {r.engine}: {r.mentioned ? "mentioned" : "not mentioned"}
                            {r.cited ? " · cited" : ""}
                          </span>
                        ))}
                      </div>
                      {rows[0]?.snippet && (
                        <div className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                          {rows.find((r: any) => r.snippet)?.snippet}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="text-[11px] text-muted-foreground mt-2">
                Modeled estimate: one configured LLM simulates each engine&apos;s answer. Not a live
                query. Results vary by model, prompt and profile data.
              </div>
            </Card>

            <Card className="p-5">
              <div className="text-xs font-semibold mb-2">What is limiting the estimate</div>
              {benchmarks.length === 0 ? (
                <div className="text-xs text-muted-foreground border rounded-lg p-3 bg-muted/30">
                  No review data yet. Collect at least one review so freshness and rating can be scored.
                </div>
              ) : (
                benchmarks.map((b: any, i: number) => (
                  <div key={i} className="rounded-lg border px-3 py-2.5 mb-2">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold">{b.name}</div>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-900 text-white">
                        {b.score}/100
                      </span>
                    </div>
                    <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground list-disc ml-4">
                      {(b.gapReasons || []).map((g: string, j: number) => (
                        <li key={j}>{g}</li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
              <div className="text-[11px] text-muted-foreground mt-2">
                Each row is one component of the modeled score, with the real review counts behind it.
                No competitor data is fetched or invented.
              </div>
            </Card>
          </div>

          <Card className="p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-semibold">Customer themes — from your feedback and synced reviews</h3>
              <span className="text-[11px] px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {loves.length} love{loves.length === 1 ? "" : "s"} · {complaints.length} complaint
                {complaints.length === 1 ? "" : "s"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              These are real themes from the data available to us. They are not an &ldquo;AI
              perception&rdquo; score, and we do not compare them to themes derived from the same
              phrases.
            </p>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border p-3">
                <div className="text-xs font-semibold text-emerald-700">What customers praise</div>
                {loves.length === 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">No themes yet.</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {loves.map((l: any, i: number) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span className="capitalize">{l.phrase}</span>
                        <span className="text-xs text-muted-foreground">
                          {l.count} mention{l.count === 1 ? "" : "s"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-xs font-semibold text-amber-700">What customers complain about</div>
                {complaints.length === 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">No recurring complaint detected yet.</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {complaints.map((c: any, i: number) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span className="capitalize">{c.phrase}</span>
                        <span className="text-xs text-muted-foreground">
                          {c.count} mention{c.count === 1 ? "" : "s"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="font-semibold mb-1">Recommended actions — AI-assisted drafts</h3>
            <p className="text-xs text-muted-foreground mb-3">
              Review and edit every draft before publishing. Each generation uses 1 AI credit. A draft
              is not proof that an action was taken.
            </p>
            {(selected.fixes as any[]).map((f: any, i: number) => (
              <div key={f.id} className="border rounded-lg p-3 mb-2">
                <div className="text-sm font-medium">{i + 1}. {f.title}</div>
                <div className="text-xs text-muted-foreground">{f.why}</div>
                {f.content && (
                  <pre className="mt-2 text-xs bg-muted p-2 rounded whitespace-pre-wrap">{f.content}</pre>
                )}
                <Button
                  size="sm"
                  variant={f.content ? "secondary" : "default"}
                  className="mt-2"
                  onClick={() => genFix(i)}
                >
                  {f.content ? "Regenerate draft" : "Generate draft"}
                </Button>
              </div>
            ))}
          </Card>

          <Card className="p-5 bg-gradient-to-br from-violet-600 via-indigo-600 to-slate-900 text-white border-0 shadow-lg" id="share-report">
            <div className="text-[11px] tracking-[0.2em] text-violet-200">
              MODELED AI VISIBILITY — SHAREABLE REPORT
            </div>
            <div className="text-lg font-bold mt-1">
              {currentBusiness?.name} — {currentBusiness?.location || "—"} — {selected.score}/100
            </div>
            <div className="text-sm text-violet-100">
              Modeled visibility: mentioned in {engineMentioned}/{engineTotal} simulated queries.
              Lowest score component: {lowestBenchmark?.name || "—"} — {lowestBenchmark?.score ?? "—"}/100.
            </div>
            <div className="text-xs text-violet-200 mt-1">
              See why → <span className="underline">{typeof window !== "undefined" ? `${location.origin}/c/${selected.shareSlug}` : `/c/${selected.shareSlug}`}</span>
            </div>
            <p className="mt-2 text-[11px] text-violet-200/80">
              This is a modeled estimate, not a live query of ChatGPT, Perplexity or Google AI. Results
              vary by model and prompt.
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const url = `${location.origin}/c/${selected.shareSlug}`;
                  try {
                    await navigator.clipboard.writeText(url);
                    toast.success("Link copied");
                  } catch {
                    const ta = document.createElement("textarea");
                    ta.value = url;
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand("copy");
                    ta.remove();
                    toast.success("Link copied");
                  }
                }}
              >
                Copy link
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="bg-white text-slate-900 hover:bg-white/90 border-0"
                onClick={() => {
                  const url = `${location.origin}/c/${selected.shareSlug}`;
                  const text = `Modeled AI visibility: ${currentBusiness?.name} ${selected.score}/100 — mentioned in ${engineMentioned}/${engineTotal} simulated queries. See why: ${url}`;
                  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
                }}
              >
                WhatsApp
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="bg-white/10 text-white hover:bg-white/20 border-white/30"
                onClick={() => {
                  const blob = new Blob(
                    [
                      `MODELED AI VISIBILITY ESTIMATE\n${currentBusiness?.name} — ${currentBusiness?.location}\nScore ${selected.score}/100  Gap ${selected.gap}  Customer ${selected.customerReputation}/100\n\nQueries:\n${selected.queries.join("\n")}\n\nModeled engine results:\n${(selected.engineResults as any[])
                        .map((r: any) => `${r.engine} | ${r.query} | ${r.mentioned ? "mentioned" : "—"} ${r.snippet}`)
                        .join("\n")}\n\nRecommended actions (drafts, review before publishing):\n${(selected.fixes as any[])
                        .map((f: any, i: number) => `${i + 1}. ${f.title}\n${f.content || f.why}`)
                        .join("\n\n")}\n\nThis is a modeled estimate, not a live query of ChatGPT, Perplexity or Google AI.\nShare: ${location.origin}/c/${selected.shareSlug}\nGenerated by BeyondVyu.`,
                    ],
                    { type: "text/plain" }
                  );
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `BeyondVyu-AI-Estimate-${currentBusiness?.slug || "report"}.txt`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success("Report downloaded");
                }}
              >
                Download report
              </Button>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="font-semibold text-sm">Methodology &amp; limits</h3>
            <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
              <li><strong className="text-foreground">Modeled, not live:</strong> one configured LLM simulates each engine. We do not poll ChatGPT, Perplexity or Google AI.</li>
              <li><strong className="text-foreground">Inputs:</strong> your business profile, feedback and synced Google reviews (when connected). Hours and photos are not fetched yet.</li>
              <li><strong className="text-foreground">Not a ranking:</strong> scores are directional and vary by model, prompt and data quality.</li>
              <li><strong className="text-foreground">No competitor data:</strong> score components use your own profile and review counts, not competitor claims.</li>
              <li><strong className="text-foreground">AI drafts:</strong> review and edit before publishing. AI can be wrong.</li>
            </ul>
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              <Link href="/trust" className="font-medium text-primary underline underline-offset-2">
                AI &amp; data trust
              </Link>
              <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">
                Privacy policy
              </Link>
            </div>
            <div className="mt-2 text-[11px] text-muted-foreground">
              {checks.length} estimate{checks.length === 1 ? "" : "s"} in history.
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

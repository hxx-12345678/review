"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, ApiError, type AiVisibilitySetup } from "@/lib/api";
import { useBusiness } from "@/lib/business-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

/*
 * AI visibility — live check.
 *
 * Built for a busy owner who opens it once a month, often on a phone:
 *  1. The answer first: "Named in X of Y AI answers", in plain words.
 *  2. The proof: the real answers, with their name highlighted, and sources.
 *  3. Who AI picks instead, and the few things that would change that.
 * Everything else (method, history, sharing) is one tap away, not in the way.
 */

type Check = any;

const ENGINE_DOT: Record<string, string> = {
  openai: "bg-emerald-500",
  perplexity: "bg-sky-500",
  gemini: "bg-violet-500",
};

function verdict(rate: number, named: number) {
  if (named === 0) return { label: "AI isn't recommending you yet", tone: "text-red-600 dark:text-red-400", chip: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900" };
  if (rate < 34) return { label: "AI sometimes recommends you", tone: "text-amber-600 dark:text-amber-400", chip: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900" };
  if (rate < 67) return { label: "AI often recommends you", tone: "text-emerald-600 dark:text-emerald-400", chip: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900" };
  return { label: "AI usually recommends you", tone: "text-emerald-600 dark:text-emerald-400", chip: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900" };
}

function ordinal(n: number) {
  const r = Math.round(n);
  const s = ["th", "st", "nd", "rd"];
  const v = r % 100;
  return r + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Markdown answer -> readable plain text (links keep their words, not URLs). */
function plainAnswer(md: string) {
  return (md || "")
    .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^()\s]*\))*\)/g, "$1")
    .replace(/\[\d+\]/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,4}\s*/gm, "")
    .replace(/^\s*[*-]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function nameVariants(name: string) {
  const base = name.replace(/,?\s+(LLC|Inc\.?|Ltd\.?|Limited|Co\.?)$/i, "").trim();
  const set = new Set([base, base.replace(/&/g, "and"), base.replace(/\band\b/gi, "&")]);
  return [...set].filter((v) => v.length > 2);
}

function Highlight({ text, name }: { text: string; name: string }) {
  const variants = nameVariants(name).map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]?"));
  if (!variants.length) return <>{text}</>;
  const re = new RegExp(`(${variants.join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded bg-yellow-200/80 px-0.5 font-semibold text-foreground dark:bg-yellow-500/30">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

function domainLabel(url: string) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (/google\./.test(host) && /\/maps|maps\./.test(url)) return "Google Maps";
    return host;
  } catch {
    return url;
  }
}

async function copyText(text: string, done = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast.success(done);
}

export default function AiVisibilityPage() {
  const { currentBusiness, businesses, isLoading } = useBusiness();
  const businessId = currentBusiness?.id;
  const [checks, setChecks] = useState<Check[]>([]);
  const [setup, setSetup] = useState<AiVisibilitySetup | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [city, setCity] = useState("");
  const [questions, setQuestions] = useState<string[]>([]);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!businessId) return;
    try {
      const res = await api.aiVisibility.list(businessId);
      setChecks(res.checks);
      if (res.setup) {
        setSetup(res.setup);
        setCity((c) => c || res.setup!.city);
        setQuestions((q) => (q.length ? q : res.setup!.questions));
      }
      setSelectedId((id) => {
        const running = res.checks.find((c: Check) => c.status === "running");
        if (running) return running.id;
        if (id && res.checks.some((c: Check) => c.id === id && c.status !== "running")) return id;
        return res.checks[0]?.id ?? null;
      });
    } catch {
      setChecks([]);
    } finally {
      setLoaded(true);
    }
  }, [businessId]);

  useEffect(() => {
    setLoaded(false);
    setChecks([]);
    setSetup(null);
    setSelectedId(null);
    setCity("");
    setQuestions([]);
    load();
  }, [businessId, load]);

  const running = checks.find((c) => c.status === "running");

  // Poll while a check is running; it updates its progress every ~2 seconds.
  useEffect(() => {
    if (!running) return;
    pollRef.current = setTimeout(async () => {
      await load();
    }, 2500);
    return () => {
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [running, checks, load]);

  // Tell the owner when it finishes (they may have scrolled away or switched tabs).
  const wasRunning = useRef<string | null>(null);
  useEffect(() => {
    if (running) wasRunning.current = running.id;
    else if (wasRunning.current) {
      const done = checks.find((c) => c.id === wasRunning.current);
      wasRunning.current = null;
      if (done?.status === "completed") {
        const s = done.subScores || {};
        toast.success(`Done — named in ${s.namedAnswers} of ${s.totalAnswers} AI answers`);
        setSelectedId(done.id);
        setEditing(false);
      } else if (done?.status === "failed") {
        toast.error(done.subScores?.error || "The check did not finish. No credits were used.");
      }
    }
  }, [running, checks]);

  async function start() {
    if (!businessId) return;
    const qs = questions.map((q) => q.trim()).filter(Boolean);
    if (!city.trim()) return toast.error("Add your town or city first.");
    if (!qs.length) return toast.error("Add at least one question.");
    if (qs.some((q) => q.length < 8)) return toast.error("Each question needs a few words.");
    setStarting(true);
    try {
      const res = await api.aiVisibility.runCheck({ businessId, city: city.trim(), questions: qs });
      setChecks((prev) => [res.check, ...prev]);
      setSelectedId(res.check.id);
      setEditing(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 409) await load();
      else if (e instanceof ApiError && e.code === "INSUFFICIENT_CREDITS") toast.error("Not enough credits. Top up in Billing to run another check.");
      else toast.error(e?.message || "Could not start the check");
    } finally {
      setStarting(false);
    }
  }

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (!businessId) {
    return (
      <div className="p-6 text-sm">
        Create a business first. Found {businesses.length} businesses but none active — try refreshing or switching business from the sidebar.
      </div>
    );
  }

  const completed = checks.filter((c) => c.status === "completed");
  const selected = checks.find((c) => c.id === selectedId) || null;
  const isLive = (c: Check) => c?.subScores?.method === "live";
  const showSetup = loaded && setup && (editing || completed.length === 0) && !running;
  const name = currentBusiness?.name || "";

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <Link href="/dashboard/reputation" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        ← Back to reputation
      </Link>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Does AI recommend {name}?</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            We ask ChatGPT, Perplexity and Gemini the questions your customers ask, read every answer, and show you who they
            recommend — and what to change.
          </p>
        </div>
        {completed.length > 0 && !running && !editing && (
          <Button onClick={() => setEditing(true)} className="shrink-0">
            Run a new check
          </Button>
        )}
      </header>

      {!loaded && <Card className="h-48 animate-pulse bg-muted/40" />}

      {running && <RunningCard check={running} />}

      {showSetup && setup && (
        <SetupCard
          setup={setup}
          city={city}
          setCity={setCity}
          questions={questions}
          setQuestions={setQuestions}
          starting={starting}
          onStart={start}
          onCancel={completed.length ? () => setEditing(false) : undefined}
          firstTime={completed.length === 0}
        />
      )}

      {selected && selected.status === "failed" && !running && (
        <Card className="border-red-200 p-5 dark:border-red-900">
          <div className="font-semibold">That check did not finish</div>
          <p className="mt-1 text-sm text-muted-foreground">{selected.subScores?.error || "Something went wrong. No credits were used."}</p>
          <Button className="mt-3" size="sm" onClick={() => setEditing(true)}>
            Try again
          </Button>
        </Card>
      )}

      {selected && selected.status === "completed" && !isLive(selected) && !running && (
        <Card className="p-5">
          <div className="font-semibold">This older result was an estimate, not real AI answers</div>
          <p className="mt-1 text-sm text-muted-foreground">
            Checks now ask the AI engines directly and show you their real answers. Run a new check to see where you stand.
          </p>
          {!editing && (
            <Button className="mt-3" size="sm" onClick={() => setEditing(true)}>
              Run a live check
            </Button>
          )}
        </Card>
      )}

      {selected && selected.status === "completed" && isLive(selected) && !running && !editing && (
        <Results
          check={selected}
          businessName={name}
          previous={completed.filter((c) => isLive(c) && new Date(c.createdAt) < new Date(selected.createdAt))[0]}
          onCheckUpdate={(c) => setChecks((prev) => prev.map((x) => (x.id === c.id ? c : x)))}
        />
      )}

      {completed.length > 1 && !running && (
        <History checks={completed} selectedId={selectedId} onSelect={(id) => { setSelectedId(id); setEditing(false); }} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function SetupCard(props: {
  setup: AiVisibilitySetup;
  city: string;
  setCity: (v: string) => void;
  questions: string[];
  setQuestions: (q: string[]) => void;
  starting: boolean;
  onStart: () => void;
  onCancel?: () => void;
  firstTime: boolean;
}) {
  const { setup, city, setCity, questions, setQuestions, starting, onStart, onCancel, firstTime } = props;
  const n = questions.filter((q) => q.trim()).length;
  const answers = n * setup.engines.length * setup.samplesPerQuestion;
  const cost = setup.nextCost;
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{firstTime ? "Run your first check" : "New check"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These are the questions we&apos;ll ask. Edit them to match what your customers really type — keeping them the same
            next month makes the results comparable.
          </p>
        </div>
      </div>

      <label className="mt-5 block text-xs font-semibold text-muted-foreground">Your town or city</label>
      <Input className="mt-1 max-w-sm" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Austin, TX" maxLength={80} />

      <div className="mt-5 flex items-center justify-between">
        <label className="text-xs font-semibold text-muted-foreground">
          Customer questions ({n}/{setup.maxQuestions})
        </label>
        <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setQuestions(setup.suggested)}>
          Reset to suggested
        </button>
      </div>
      <div className="mt-2 space-y-2">
        {questions.map((q, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-right text-xs text-muted-foreground">{i + 1}</span>
            <Input
              value={q}
              maxLength={160}
              onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? e.target.value : x)))}
              aria-label={`Question ${i + 1}`}
            />
            <button
              type="button"
              className="shrink-0 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setQuestions(questions.filter((_, j) => j !== i))}
              aria-label={`Remove question ${i + 1}`}
            >
              ✕
            </button>
          </div>
        ))}
        {questions.length < setup.maxQuestions && (
          <button type="button" className="ml-7 text-xs font-medium text-primary hover:underline" onClick={() => setQuestions([...questions, ""])}>
            + Add a question
          </button>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-3 rounded-xl bg-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            {setup.engines.map((e) => (
              <span key={e.id} className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                <span className={`size-1.5 rounded-full ${ENGINE_DOT[e.id] || "bg-slate-400"}`} />
                {e.label}
              </span>
            ))}
          </div>
          <div className="mt-2">
            Each question is asked {setup.samplesPerQuestion}× per engine, because AI answers change from one ask to the next ·{" "}
            <strong className="text-foreground">{answers} answers</strong> · about a minute ·{" "}
            <strong className="text-foreground">{cost === 0 ? "first check free" : `${cost} credits`}</strong>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button onClick={onStart} disabled={starting || !setup.available || n === 0}>
            {starting ? "Starting…" : cost === 0 ? "Run free check" : `Run check · ${cost} credits`}
          </Button>
        </div>
      </div>
      {!setup.available && <p className="mt-2 text-xs text-red-600">AI checks are unavailable right now. Please try again later.</p>}
    </Card>
  );
}

function RunningCard({ check }: { check: Check }) {
  const p = check.subScores?.progress || { done: 0, total: 30 };
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const [secs, setSecs] = useState(() => Math.max(0, Math.round((Date.now() - new Date(check.createdAt).getTime()) / 1000)));
  useEffect(() => {
    const t = setInterval(() => setSecs(Math.max(0, Math.round((Date.now() - new Date(check.createdAt).getTime()) / 1000))), 1000);
    return () => clearInterval(t);
  }, [check.createdAt]);
  const qs: string[] = check.queries || [];
  const current = qs.length ? qs[Math.min(qs.length - 1, Math.floor((p.done / Math.max(p.total, 1)) * qs.length))] : "";
  return (
    <Card className="p-5 sm:p-6" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-semibold">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
          </span>
          Asking AI about you…
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">{secs}s</span>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${Math.max(4, pct)}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>
          {p.done} of {p.total} answers in
        </span>
        <span>{pct}%</span>
      </div>
      {current && (
        <p className="mt-4 truncate text-sm">
          <span className="text-muted-foreground">Now asking: </span>“{current}”
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">You can leave this page — the check keeps running and the result will be here.</p>
    </Card>
  );
}

function Results({ check, businessName, previous, onCheckUpdate }: { check: Check; businessName: string; previous?: Check; onCheckUpdate: (c: Check) => void }) {
  const s = check.subScores || {};
  const rows: any[] = (check.engineResults || []).filter((r: any) => r.ok);
  const competitors: any[] = check.competitors || [];
  const sources: any[] = check.alignmentTable || [];
  const fixes: any[] = check.fixes || [];
  const v = verdict(s.mentionRate || 0, s.namedAnswers || 0);
  const sameQuestions = previous && JSON.stringify(previous.queries) === JSON.stringify(check.queries);
  const delta = sameQuestions ? (s.mentionRate ?? 0) - (previous.subScores?.mentionRate ?? 0) : null;
  const maxComp = Math.max(1, ...competitors.map((c) => c.answers), s.namedAnswers || 0);

  return (
    <div className="space-y-5">
      {/* 1. The answer */}
      <Card className="overflow-hidden p-0">
        <div className="p-5 sm:p-6">
          <div className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${v.chip}`}>{v.label}</div>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <div className="text-4xl font-black tracking-tight sm:text-5xl">
              {s.namedAnswers} <span className="text-2xl font-bold text-muted-foreground sm:text-3xl">of {s.totalAnswers}</span>
            </div>
            <div className="text-base font-medium">AI answers named {businessName}</div>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {s.avgPosition && <span>When named, usually {ordinal(s.avgPosition)} in the list</span>}
            {s.citedAnswers > 0 && <span>Your website was a source {s.citedAnswers}×</span>}
            {delta !== null && (
              <span className={delta > 0 ? "text-emerald-600" : delta < 0 ? "text-red-600" : ""}>
                {delta > 0 ? "▲" : delta < 0 ? "▼" : "•"} {delta === 0 ? "No change" : `${Math.abs(delta)} pts`} since {new Date(previous!.createdAt).toLocaleDateString()}
              </span>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x border-t">
          {(s.perEngine || []).map((e: any) => (
            <div key={e.engine} className="p-3 sm:p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground sm:text-xs">
                <span className={`size-1.5 shrink-0 rounded-full ${ENGINE_DOT[e.engine] || "bg-slate-400"}`} />
                <span className="truncate">{e.label}</span>
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums sm:text-xl">
                {e.total ? `${e.named}/${e.total}` : "—"}
              </div>
              <div className="text-[11px] text-muted-foreground">{e.total ? (e.failed ? `${e.failed} didn't answer` : "answers named you") : "didn't answer this time"}</div>
            </div>
          ))}
        </div>
        {(s.smallSample || s.failedAnswers > 0) && (
          <div className="border-t bg-muted/40 px-5 py-2.5 text-xs text-muted-foreground">
            {s.failedAnswers > 0 && <>Some engines didn&apos;t answer every question ({s.failedAnswers} missing). </>}
            {s.smallSample && <>Based on {s.totalAnswers} answers — treat it as a direction, not an exact number.</>}
          </div>
        )}
      </Card>

      {/* 2. Who AI picks instead */}
      <Card className="p-5 sm:p-6">
        <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Who AI recommends</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">How many of the {s.totalAnswers} answers named each business.</p>
        <div className="mt-4 space-y-2.5">
          {[{ name: businessName, answers: s.namedAnswers || 0, you: true }, ...competitors.map((c) => ({ ...c, you: false }))]
            .sort((a, b) => b.answers - a.answers)
            .map((c, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <div className="min-w-0">
                  <div className={`truncate text-sm ${c.you ? "font-semibold" : ""}`}>
                    {c.name} {c.you && <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">You</span>}
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${c.you ? "bg-primary" : "bg-slate-400 dark:bg-slate-500"}`} style={{ width: `${(c.answers / maxComp) * 100}%` }} />
                  </div>
                </div>
                <div className="w-10 text-right text-sm tabular-nums text-muted-foreground">{c.answers}</div>
              </div>
            ))}
          {competitors.length === 0 && <p className="text-sm text-muted-foreground">No other business was named more than once.</p>}
        </div>
      </Card>

      {/* 3. What to do */}
      {fixes.length > 0 && <NextSteps check={check} fixes={fixes} onCheckUpdate={onCheckUpdate} />}

      {/* 4. Proof: every question and answer */}
      <AnswersByQuestion check={check} rows={rows} businessName={businessName} />

      {/* 5. Sources */}
      {sources.length > 0 && (
        <Card className="p-5 sm:p-6">
          <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Where AI got its answers</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Websites the engines used as sources. Being listed — and well reviewed — on these is what gets you named.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {sources.map((src: any) => (
              <span
                key={src.source}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${src.own ? "border-primary bg-primary/10 font-semibold text-primary" : "bg-background"}`}
              >
                {src.source}
                <span className="tabular-nums text-muted-foreground">{src.answers}</span>
              </span>
            ))}
          </div>
        </Card>
      )}

      <ShareAndMethod check={check} businessName={businessName} />
    </div>
  );
}

function NextSteps({ check, fixes, onCheckUpdate }: { check: Check; fixes: any[]; onCheckUpdate: (c: Check) => void }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  async function draft(i: number) {
    setBusy(i);
    try {
      const res = await api.aiVisibility.fix(check.id, i);
      onCheckUpdate(res.check);
      toast.success("Draft ready — check it before you publish.");
    } catch (e: any) {
      toast.error(e?.code === "INSUFFICIENT_CREDITS" ? "Not enough credits for a draft." : e?.message || "Could not write the draft");
    } finally {
      setBusy(null);
    }
  }
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">What to do next</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">Ordered by impact. Each one comes from something the answers showed.</p>
      <ol className="mt-4 space-y-3">
        {fixes.map((f: any, i: number) => (
          <li key={f.id || i} className="rounded-xl border p-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{f.title}</div>
                <p className="mt-0.5 text-sm text-muted-foreground">{f.why}</p>
                {f.evidence && <p className="mt-2 rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">Seen in this check: {f.evidence}</p>}
                {Array.isArray(f.checklist) && f.checklist.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {f.checklist.map((item: string, j: number) => {
                      const key = `${f.id}-${j}`;
                      return (
                        <li key={key}>
                          <label className="flex cursor-pointer items-start gap-2 text-sm">
                            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={!!done[key]} onChange={(e) => setDone({ ...done, [key]: e.target.checked })} />
                            <span className={done[key] ? "text-muted-foreground line-through" : ""}>{item}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {f.content && (
                  <div className="mt-3">
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs leading-relaxed">{f.content}</pre>
                    <Button size="sm" variant="outline" className="mt-2" onClick={() => copyText(f.content, "Draft copied")}>
                      Copy draft
                    </Button>
                  </div>
                )}
                {!f.checklist && (
                  <Button size="sm" variant={f.content ? "ghost" : "secondary"} className="mt-3" disabled={busy !== null} onClick={() => draft(i)}>
                    {busy === i ? "Writing…" : f.content ? "Rewrite draft · 1 credit" : "Write it for me · 1 credit"}
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function AnswersByQuestion({ check, rows, businessName }: { check: Check; rows: any[]; businessName: string }) {
  const s = check.subScores || {};
  const [open, setOpen] = useState<string | null>(null);
  const perQ: any[] = s.perQuestion || [];
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">The real answers</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">Open a question to read exactly what each AI said. Your name is highlighted.</p>
      <div className="mt-4 divide-y rounded-xl border">
        {perQ.map((q) => {
          const isOpen = open === q.query;
          const these = rows.filter((r) => r.query === q.query);
          return (
            <div key={q.query}>
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
                onClick={() => setOpen(isOpen ? null : q.query)}
                aria-expanded={isOpen}
              >
                <span className="min-w-0 flex-1 text-sm">“{q.query}”</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                    q.named === 0 ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                  }`}
                >
                  {q.named}/{q.total}
                </span>
                <span className={`shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}>⌄</span>
              </button>
              {isOpen && (
                <div className="space-y-3 bg-muted/20 px-4 pb-4 pt-1">
                  {these.map((r, i) => (
                    <AnswerRow key={i} r={r} businessName={businessName} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function AnswerRow({ r, businessName }: { r: any; businessName: string }) {
  const [full, setFull] = useState(false);
  const text = useMemo(() => plainAnswer(r.answer || ""), [r.answer]);
  const short = r.snippet ? plainAnswer(r.snippet) : text.slice(0, 260);
  const domains = [...new Set((r.citations || []).map(domainLabel))].slice(0, 6) as string[];
  return (
    <div className="rounded-lg border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className={`size-1.5 rounded-full ${ENGINE_DOT[r.engine] || "bg-slate-400"}`} />
          {r.engineLabel}
        </span>
        <span className="text-muted-foreground">ask #{r.sample}</span>
        {r.mentioned ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            Named you{r.position ? ` · #${r.position} of ${r.listed}` : ""}
          </span>
        ) : (
          <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Not named{r.listed ? ` · listed ${r.listed} others` : ""}</span>
        )}
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
        <Highlight text={full ? text : short} name={businessName} />
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {text.length > short.length && (
          <button type="button" className="mr-2 text-xs font-medium text-primary hover:underline" onClick={() => setFull(!full)}>
            {full ? "Show less" : "Read full answer"}
          </button>
        )}
        {domains.map((d) => (
          <span key={d} className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {d}
          </span>
        ))}
      </div>
    </div>
  );
}

function ShareAndMethod({ check, businessName }: { check: Check; businessName: string }) {
  const s = check.subScores || {};
  const url = typeof window !== "undefined" ? `${location.origin}/c/${check.shareSlug}` : `/c/${check.shareSlug}`;
  function download() {
    const rows: any[] = (check.engineResults || []).filter((r: any) => r.ok);
    const lines = [
      `AI VISIBILITY CHECK — ${businessName} — ${s.city}`,
      `Run ${new Date(check.createdAt).toLocaleString()}`,
      `Named in ${s.namedAnswers} of ${s.totalAnswers} AI answers (${s.mentionRate}%)`,
      ...(s.perEngine || []).map((e: any) => `  ${e.label}: ${e.named}/${e.total}`),
      "",
      "Who AI recommends:",
      ...(check.competitors || []).map((c: any) => `  ${c.name} — ${c.answers} answers`),
      "",
      "What to do next:",
      ...(check.fixes || []).map((f: any, i: number) => `  ${i + 1}. ${f.title}\n     ${f.evidence || f.why}`),
      "",
      "Answers:",
      ...rows.map((r) => `\n[${r.engineLabel} · ask #${r.sample}] ${r.query}\n${r.mentioned ? "NAMED YOU" : "not named"}\n${plainAnswer(r.answer || "")}`),
      "",
      "Answers come from each engine's API with web search on. The ChatGPT, Perplexity and Gemini apps can answer differently.",
      "Generated by BeyondVyu.",
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ai-visibility-${new Date(check.createdAt).toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Share or keep a copy</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">The share link shows the summary only — not the full answers or your customer feedback.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => copyText(url, "Link copied")}>
            Copy share link
          </Button>
          <Button size="sm" variant="outline" onClick={download}>
            Download report
          </Button>
        </div>
      </div>
      <details className="mt-4 rounded-lg border p-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">How this check works</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-4">
          <li>
            We asked {(s.perEngine || []).map((e: any) => e.label).join(", ")} through their APIs with web search on, on{" "}
            {new Date(check.createdAt).toLocaleDateString()}. Each question was asked {s.samplesPerQuestion}× per engine.
          </li>
          <li>We send only the question. We don&apos;t tell the AI which business we&apos;re checking, and no customer data is sent.</li>
          <li>AI answers change from one ask to the next and differ by person and app. Treat the result as a direction; re-check monthly with the same questions to see the trend.</li>
          <li>The ChatGPT, Perplexity and Gemini apps can answer differently from their APIs (personalisation, location, app version).</li>
          <li>Business names are read from the answers automatically; an unusual name can occasionally be missed.</li>
        </ul>
        <div className="mt-3 flex gap-3">
          <Link href="/trust" className="font-medium text-primary underline underline-offset-2">AI &amp; data trust</Link>
          <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">Privacy</Link>
        </div>
      </details>
    </Card>
  );
}

function History({ checks, selectedId, onSelect }: { checks: Check[]; selectedId: string | null; onSelect: (id: string) => void }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Past checks</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {checks.map((c) => {
          const live = c.subScores?.method === "live";
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect(c.id)}
              className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${c.id === selectedId ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
            >
              <div className="font-medium">{new Date(c.createdAt).toLocaleDateString()}</div>
              <div className="text-muted-foreground">{live ? `${c.subScores.namedAnswers}/${c.subScores.totalAnswers} named` : "older estimate"}</div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

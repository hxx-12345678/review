"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertTriangle, Loader2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useBusiness } from "@/lib/business-context";
import { clearPendingInvite, readPendingInvite, savePendingInvite } from "@/lib/pending-invite";

type Preview = Awaited<ReturnType<typeof api.team.previewInvite>>;

const ROLE_TEXT: Record<string, string> = {
  manager: "work on guest feedback, tasks, replies and review requests",
  viewer: "see feedback, reviews and reports",
};

export default function AcceptInvitePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { refreshBusinesses, switchBusiness } = useBusiness();
  const [token, setToken] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [done, setDone] = useState<{ id: string; name: string } | null>(null);

  // The token travels in the URL fragment so it never hits server logs.
  useEffect(() => {
    const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
    const t = fromHash || readPendingInvite();
    if (fromHash) {
      savePendingInvite(fromHash);
      window.history.replaceState({}, "", window.location.pathname);
    }
    setToken(t);
    if (!t) {
      setError("This invite link is incomplete. Open the link from your invite email again.");
      return;
    }
    api.team
      .previewInvite(t)
      .then(setPreview)
      .catch(() => setError("This invite link is not valid. Ask the location owner to send a new one."));
  }, []);

  async function accept() {
    if (!token) return;
    setAccepting(true);
    setError("");
    try {
      const res = await api.team.acceptInvite(token);
      clearPendingInvite();
      await refreshBusinesses();
      switchBusiness(res.business.id);
      setDone(res.business);
    } catch (err: any) {
      setError(err?.message || "Could not accept the invite.");
    } finally {
      setAccepting(false);
    }
  }

  const stale = preview && preview.status !== "pending";

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-md space-y-6 rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        <Logo />

        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto size-10 text-primary" />
            <h1 className="text-xl font-semibold">You&apos;re in</h1>
            <p className="text-sm text-muted-foreground">You now have access to {done.name}.</p>
            <Button className="w-full" onClick={() => router.push("/dashboard")}>Go to dashboard</Button>
          </div>
        ) : error && !preview ? (
          <div className="space-y-3 text-center">
            <AlertTriangle className="mx-auto size-10 text-amber-500" />
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
        ) : !preview || authLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : stale ? (
          <div className="space-y-3 text-center">
            <AlertTriangle className="mx-auto size-10 text-amber-500" />
            <p className="text-sm text-muted-foreground">
              This invite has {preview.status === "accepted" ? "already been used" : preview.status === "expired" ? "expired" : "been cancelled"}.
              Ask the owner of {preview.businessName} to send a new one.
            </p>
            {user && (
              <Button variant="outline" className="w-full" onClick={() => router.push("/dashboard")}>Go to dashboard</Button>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Users className="size-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold">Join {preview.businessName}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  You&apos;re invited as a <span className="font-medium text-foreground">{preview.role}</span>: you&apos;ll be
                  able to {ROLE_TEXT[preview.role] ?? "view this location"} for this location only. Billing and account
                  connections stay with the owner.
                </p>
                <p className="mt-2 text-xs text-muted-foreground">Sent to {preview.email}</p>
              </div>
            </div>

            {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

            {user ? (
              <div className="space-y-2">
                <Button className="w-full" onClick={accept} disabled={accepting}>
                  {accepting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  Accept invite
                </Button>
                <p className="text-center text-xs text-muted-foreground">Signed in as {user.email}</p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Sign in or create a free account with the invited email to accept.</p>
                <Button render={<Link href="/signup" />} nativeButton={false} className="w-full">
                  Create account
                </Button>
                <Button render={<Link href="/login" />} nativeButton={false} variant="outline" className="w-full">
                  I already have an account
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

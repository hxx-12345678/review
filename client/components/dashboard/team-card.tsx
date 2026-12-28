"use client";

import { useCallback, useEffect, useState } from "react";
import { Users, Mail, Trash2, Copy, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { toast } from "sonner";

type Team = Awaited<ReturnType<typeof api.team.get>>;
type Role = "manager" | "viewer";

const ROLE_HELP: Record<Role, string> = {
  manager: "Feedback, tasks, replies, review requests and review-form settings for this location.",
  viewer: "Read-only: feedback, reviews and reports for this location.",
};

const selectClass =
  "h-9 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

/** Owner-only: invite staff to one location and manage their roles. */
export function TeamCard({ businessId, businessName }: { businessId: string; businessName: string }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [loadError, setLoadError] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("manager");
  const [sending, setSending] = useState(false);
  const [lastLink, setLastLink] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setTeam(await api.team.get(businessId));
    } catch (err: any) {
      setLoadError(err?.message || "Could not load the team");
    }
  }, [businessId]);

  useEffect(() => {
    setTeam(null);
    setLastLink(null);
    load();
  }, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    try {
      const res = await api.team.invite(businessId, { email: email.trim(), role });
      if (res.emailed) {
        toast.success(`Invite emailed to ${res.invite.email}`);
        setLastLink(null);
      } else {
        toast.message("Invite created. Email isn't set up, so copy the link and send it yourself.");
        setLastLink(res.acceptUrl);
      }
      setEmail("");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Could not send the invite");
    } finally {
      setSending(false);
    }
  }

  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      toast.success(ok);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Something went wrong");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="size-4" />
          Team for {businessName}
        </CardTitle>
        <CardDescription>
          Give a location manager their own login for this location only. Billing, deleting the location and
          Google or messaging connections always stay with you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {loadError ? (
          <p className="text-sm text-destructive">{loadError}</p>
        ) : !team ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {team.seats.used} of {team.seats.total} seat{team.seats.total === 1 ? "" : "s"} used (you included). Seats
              are shared across all your locations.
            </p>

            <ul className="divide-y rounded-lg border">
              <li className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{team.owner?.email}</span>
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">Owner</span>
              </li>
              {team.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2 px-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{m.user.name ? `${m.user.name} · ` : ""}{m.user.email}</span>
                  <select
                    aria-label={`Role for ${m.user.email}`}
                    className={selectClass}
                    value={m.role}
                    onChange={(e) => run(() => api.team.setRole(businessId, m.id, e.target.value as Role), "Role updated")}
                  >
                    <option value="manager">Manager</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${m.user.email}`}
                    className="text-destructive hover:text-destructive"
                    onClick={() => run(() => api.team.removeMember(businessId, m.id), "Access removed")}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
              {team.invites.map((i) => (
                <li key={i.id} className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground">
                  <Mail className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{i.email}</span>
                  <span className="text-[11px] capitalize">{i.role} · invited</span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Cancel invite for ${i.email}`}
                    onClick={() => run(() => api.team.revokeInvite(businessId, i.id), "Invite cancelled")}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>

            {team.seats.available > 0 ? (
              <form onSubmit={invite} className="space-y-2">
                <Label htmlFor="team-invite-email">Invite someone to this location</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="team-invite-email"
                    type="email"
                    placeholder="manager@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <select aria-label="Role" className={selectClass} value={role} onChange={(e) => setRole(e.target.value as Role)}>
                    <option value="manager">Manager</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <Button type="submit" disabled={sending}>
                    {sending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
                    Send invite
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">{ROLE_HELP[role]}</p>
              </form>
            ) : (
              <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                All seats on your plan are in use. Remove someone or upgrade your plan to invite more people.
              </p>
            )}

            {lastLink && (
              <div className="flex items-center gap-2 rounded-md border px-3 py-2 text-xs">
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{lastLink}</span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Copy invite link"
                  onClick={() => navigator.clipboard.writeText(lastLink).then(() => toast.success("Link copied"))}
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

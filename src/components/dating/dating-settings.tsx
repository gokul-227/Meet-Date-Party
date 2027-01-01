"use client";
// /dating/settings (and /dating/account, which opens it at "Your dating profile"): who sees you, what we tell you,
// the other dating pages, and deleting the dating profile. Each switch saves when tapped.
import { TitleBand } from "@/components/title-band/title-band";
import { useEffect, useState } from "react";
import { ChevronRight, ShieldCheck, SlidersHorizontal, Star, Trash2 } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import HostLink from "next/link";
import { useRouter } from "next/navigation";
import { Button, Input, Modal, Switch, useToast } from "@/components/ui";
import { patch, remove } from "./api";
import { useApp } from "./context";
import { Card, Note } from "./parts";
import "@/app/dating-settings.css";

const KINDS = [
  ["like", "New likes"],
  ["match", "New matches"],
  ["message", "New messages"],
  ["account", "Account updates", "Photo checks, verification and membership"],
] as const;

/** `at`: the section to open at (/dating/account opens at "Your dating profile"). */
export function DatingSettings({ at }: { at?: string }) {
  const { me, reload } = useApp();
  const toast = useToast();
  const router = useRouter();
  const loc = useLocation();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const target = loc.hash.slice(1) || at;
  useEffect(() => {
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [target]);
  const p = me!;
  async function update(key: string, d: Record<string, unknown>, said: string) {
    setBusy(key);
    setError("");
    try {
      await patch("/profile/me", d);
      await reload();
      toast(said, "success");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  const sw = (key: string, label: string, hint: string, on: boolean, d: (v: boolean) => Record<string, unknown>) => (
    <Switch
      label={label}
      hint={hint}
      checked={on}
      disabled={busy === key}
      onChange={(e) => update(key, d(e.target.checked), `${label}: ${e.target.checked ? "on" : "off"}`)}
    />
  );
  return (
    <div className="dst">
      <TitleBand title="Dating settings" tone="lagoon" art="dating" />
      {error && <Note tone="error">{error}</Note>}
      <Card title="Who sees you">
        <div className="dst-switches">
          {sw("visible", "Show me in Discover", "Off: nobody new sees you. Your matches and chats stay.", p.visible !== false, (v) => ({ visible: v }))}
          {sw("hide_distance", "Hide my distance", "People see your area, not how far away you are.", Boolean(p.hide_distance), (v) => ({ hide_distance: v }))}
          {sw(
            "message_first",
            "I message first",
            "When both people choose this, whoever liked first sends the opening message.",
            Boolean(p.message_first),
            (v) => ({ message_first: v }),
          )}
          {sw("location_consent", "Use my location", "Needed to show you people nearby. Your exact spot is never shown.", Boolean(p.location_consent), (v) => ({
            location_consent: v,
          }))}
        </div>
        <Link className="dst-link" to="/profile/edit#dps-where">
          Change your area and who you&apos;d like to meet <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </Card>
      <Card title="What we tell you">
        <p className="dt-muted dst-hint">
          Dating news appears in your <HostLink href="/notifications?filter=dating">notifications</HostLink>. Turn off what you don&apos;t want.
        </p>
        <div className="dst-switches">
          {KINDS.map(([k, label, hint]) => (
            <Switch
              key={k}
              label={label}
              hint={hint}
              checked={p.notification_preferences?.[k] !== false}
              disabled={busy === "n-" + k}
              onChange={(e) =>
                update("n-" + k, { notification_preferences: { ...p.notification_preferences, [k]: e.target.checked } }, `${label}: ${e.target.checked ? "on" : "off"}`)
              }
            />
          ))}
        </div>
      </Card>
      <nav className="dt-card dst-more" aria-label="More dating settings">
        <Link to="/preferences">
          <SlidersHorizontal size={20} aria-hidden="true" />
          <span>
            <b>Discovery preferences</b>
            <small>Ages, distance and who you see</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <Link to="/plans">
          <Star size={20} aria-hidden="true" />
          <span>
            <b>Membership</b>
            <small>Your plan and what it includes</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <Link to="/safety">
          <ShieldCheck size={20} aria-hidden="true" />
          <span>
            <b>Safety center</b>
            <small>Blocked people, reports and photo verification</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </nav>
      <Card title="Your dating profile" id="account" className="dst-danger">
        <p className="dst-hint">
          Signed in as <b>{p.email}</b>. Your Meet-Date-Party account, sign-in and data download are in{" "}
          <HostLink href="/settings#account">account settings</HostLink>.
        </p>
        <p className="dt-muted dst-hint">
          Only want a break? Turn off <b>Show me in Discover</b> above. Deleting hides your dating profile at once and erases it after 30 days; your
          Meet-Date-Party account stays.
        </p>
        <Button className="ui-btn--danger" icon={<Trash2 size={18} />} onClick={() => setOpen(true)}>
          Delete dating profile
        </Button>
      </Card>
      <Modal
        open={open}
        onClose={() => !deleting && setOpen(false)}
        title="Delete your dating profile?"
        footer={
          <>
            <Button onClick={() => setOpen(false)} disabled={deleting}>
              Keep it
            </Button>
            <Button
              variant="primary"
              className="ui-btn--danger"
              icon={<Trash2 size={18} />}
              loading={deleting}
              disabled={typed !== "DELETE"}
              onClick={async () => {
                setDeleting(true);
                try {
                  await remove("/account", { confirmation: "DELETE" });
                  router.push("/settings");
                } catch (e) {
                  setError((e as Error).message);
                  setDeleting(false);
                  setOpen(false);
                }
              }}
            >
              Delete dating profile
            </Button>
          </>
        }
      >
        <p>
          Your dating profile is hidden right away and permanently deleted after 30 days (photos, matches, likes, date of birth; messages you sent show as
          &quot;Message deleted&quot;). You can restore it from the dating page until then. Your Meet-Date-Party account remains available. Some
          records are kept for safety and billing obligations.
        </p>
        <Input label="Type DELETE to confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </Modal>
    </div>
  );
}

"use client";
// Opens (or starts) a direct chat with someone from a directory card.
import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { ErrorBox } from "./soc-ui";
import { api } from "@/lib/client";
import { useState } from "react";

export function MessageButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className="mdp-btn"
        disabled={busy}
        aria-label={`Message ${name}`}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const c = await api<{ id: string }>("conversations", { recipientId: userId });
            router.push(`/messages?conversation=${c.id}`);
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <MessageCircle size={16} aria-hidden="true" /> Message
      </button>
      <ErrorBox error={error} />
    </>
  );
}

"use client";
import { useState } from "react";
import { COMMUNITY_CATEGORIES } from "@/lib/discovery/taxonomy";
import { ErrorBox, label, useAction } from "../soc-ui";
import { type Community } from "./types";

/** Admins change the name, description, topic and who can see it. */
export function EditCommunity({ c, onDone }: { c: Community; onDone: (saved: boolean) => void }) {
  const act = useAction();
  const [f, setF] = useState({ name: c.name, description: c.description, category: c.category, kind: c.kind, visibility: c.visibility });
  return (
    <form
      className="mdp-form cmy-edit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await act.run(`communities/${c.slug}/update`, f)) onDone(true);
      }}
    >
      <label>
        Name
        <input name="name" required minLength={3} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </label>
      <label>
        Description
        <textarea name="description" rows={4} maxLength={4000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </label>
      <label>
        Topic
        <select name="category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {COMMUNITY_CATEGORIES.map((k) => (
            <option key={k} value={k}>
              {label(k)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Who can see it
        <select name="visibility" value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value })}>
          <option value="PUBLIC">Public: anyone can join</option>
          <option value="PRIVATE">Private: you approve members</option>
        </select>
      </label>
      <ErrorBox error={act.error} />
      <div className="mdp-actions">
        <button className="mdp-btn mdp-primary" disabled={act.busy}>
          Save
        </button>
        <button type="button" className="mdp-btn" onClick={() => onDone(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

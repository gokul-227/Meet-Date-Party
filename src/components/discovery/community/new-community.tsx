"use client";
import { useState } from "react";
import { COMMUNITY_CATEGORIES } from "@/lib/discovery/taxonomy";
import type { ModuleProps } from "../router";
import { useCity } from "../shell-widgets";
import { ErrorBox, SignInPrompt, label, useAction } from "../soc-ui";
import { type Community } from "./types";

export function NewCommunity({ me }: { me: ModuleProps["me"] }) {
  const city = useCity();
  const act = useAction();
  const [f, setF] = useState({
    name: "",
    description: "",
    category: "SOCIAL",
    kind: "GROUP",
    visibility: "PUBLIC",
    local: true,
  });
  if (!me) return <SignInPrompt what="create a community" headingLevel={1} />;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { local, ...rest } = f;
    const r = await act.run<{ slug: string }>("communities", {
      ...rest,
      citySlug: local && city ? city.slug : null,
    });
    if (r) window.location.href = `/communities/${r.slug}`;
  }
  return (
    <section className="mdp-card soc-narrow">
      <h1>Create a community</h1>
      <form className="mdp-form" onSubmit={submit}>
        <label>
          Name
          <input
            required
            minLength={3}
            maxLength={80}
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </label>
        <label>
          Description
          <textarea
            rows={4}
            maxLength={4000}
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </label>
        <div className="soc-two">
          <label>
            Category
            <select
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value })}
            >
              {COMMUNITY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {label(c)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value })}
            >
              <option value="GROUP">Group</option>
              <option value="COMMUNITY">Community</option>
              <option value="PROFESSIONAL">Professional network</option>
            </select>
          </label>
        </div>
        <fieldset className="soc-fieldset">
          <legend>Privacy</legend>
          <label className="soc-check">
            <input
              type="radio"
              name="v"
              checked={f.visibility === "PUBLIC"}
              onChange={() => setF({ ...f, visibility: "PUBLIC" })}
            />{" "}
            Public: anyone can see posts and join
          </label>
          <label className="soc-check">
            <input
              type="radio"
              name="v"
              checked={f.visibility === "PRIVATE"}
              onChange={() => setF({ ...f, visibility: "PRIVATE" })}
            />{" "}
            Private: only members see posts; admins approve requests
          </label>
        </fieldset>
        <label className="soc-check">
          <input
            type="checkbox"
            checked={f.local && !!city}
            disabled={!city}
            onChange={(e) => setF({ ...f, local: e.target.checked })}
          />{" "}
          Local to {city?.name ?? "a city (choose one with the city selector)"}
        </label>
        <ErrorBox error={act.error} />
        <button className="mdp-btn mdp-primary" disabled={act.busy}>
          {act.busy ? "Creating…" : "Create community"}
        </button>
      </form>
    </section>
  );
}

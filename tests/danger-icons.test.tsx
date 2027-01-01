// The accent is a pink-red, so danger must never be told by colour alone: icon plus words.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

it("gives a destructive confirm button a warning icon", () => {
  const src = readFileSync("src/components/ui/confirm-dialog.tsx", "utf8");
  expect(src).toContain("icon={danger ? <TriangleAlert");
  const html = renderToStaticMarkup(<ConfirmDialog open onConfirm={() => {}} onCancel={() => {}} title="Delete?" confirmLabel="Delete" danger />);
  expect(html).toMatch(/ui-btn--danger[^>]*>.*lucide-triangle-alert/s);
});

it("starts every inline error with a warning icon", () => {
  const css = readFileSync("src/components/ui/ui.css", "utf8");
  expect(css).toMatch(/:is\(\.mdp-error, \.acc-error, \.dating-error, \.dating-app \.error, \.ui-field__error\)::before \{[^}]*mask: var\(--icon-alert\)/);
  expect(readFileSync("src/app/tokens.css", "utf8")).toContain("--icon-alert: url(");
});

it("puts a trash icon on the account and dating-profile delete buttons", () => {
  expect(readFileSync("src/components/account/account-deletion.tsx", "utf8").match(/icon=\{<Trash2/g)).toHaveLength(2);
  expect(readFileSync("src/components/dating/dating-settings.tsx", "utf8").match(/icon=\{<Trash2/g)).toHaveLength(2);
  // The dating profile is deleted from Dating settings (one place for it).
  expect(readFileSync("src/components/dating/dating-settings.tsx", "utf8")).toMatch(/icon=\{<Trash2 size=\{18\} \/>\}[\s\S]{0,600}Delete dating profile/);
});

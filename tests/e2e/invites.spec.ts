// Invite loop in the browser: a member shares a link, a visitor browses on and signs up, the member sees who joined;
// and a visitor who switches the invite off is not reported. Needs the dev server and its database (docs/implementation).
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { seedCode } from "./code-login";

const db = new PrismaClient();
const TAG = "e2einv" + Date.now().toString(36);
test.afterAll(async () => {
  const users = await db.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

async function signUp(page: Page, who: string, opts: { tell?: boolean } = {}) {
  const email = `${TAG}_${who}@example.test`;
  await page.getByLabel("Email address").first().fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).first().click();
  await page.getByLabel("6-digit code").waitFor();
  await page.getByLabel("6-digit code").fill(await seedCode(email));
  await page.waitForURL((u) => u.pathname === "/complete-profile");
  await page.getByRole("textbox", { name: "Your name" }).fill(`${who} Example`);
  if (opts.tell === false) await page.getByLabel(/^Tell /).uncheck();
  await page.getByLabel(/I am 18 or older/).check();
  await page.getByRole("button", { name: /Finish sign-up|Continue/ }).click();
  await page.waitForURL((u) => u.pathname !== "/complete-profile");
}

test("a member sees who joined through the link, unless the new member opted out", async ({ browser }) => {
  const member = await (await browser.newContext()).newPage();
  await member.goto("/register");
  await signUp(member, "Anna");
  await member.goto("/invite");
  const link = await member.getByLabel("Link", { exact: true }).inputValue();
  expect(new URL(link).pathname).toBe("/join");
  const ref = new URL(link).searchParams.get("ref")!;

  // Lands on a public page with the code, moves on, and signs up from the top bar.
  const ben = await (await browser.newContext()).newPage();
  await ben.goto(`/things-to-do?ref=${ref}`);
  await expect(ben.getByText("Anna invited you.")).toBeVisible();
  await ben.getByRole("navigation", { name: "Event guides" }).getByRole("link", { name: "Date and outing ideas" }).click();
  await ben.waitForURL((u) => u.pathname === "/ideas");
  await ben.getByRole("banner").getByRole("link", { name: "Join free" }).click();
  await ben.waitForURL((u) => u.pathname === "/register");
  await signUp(ben, "Ben");

  const cleo = await (await browser.newContext()).newPage();
  await cleo.goto(link);
  await expect(cleo.getByRole("heading", { name: "Anna invited you to go out" })).toBeVisible();
  await signUp(cleo, "Cleo", { tell: false });

  await member.reload();
  await expect(member.getByText("Ben Example")).toBeVisible();
  await expect(member.getByText("Cleo Example")).toHaveCount(0);
});

test("a switched-off or unknown code never blocks joining", async ({ page }) => {
  await page.goto("/join?ref=zzzzzzzzzz&next=https://evil.example");
  await expect(page.getByText("This invite link is no longer active. You can still join.")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Join free" })).toHaveAttribute("href", /^\/register(\?next=%2Fhome)?$/);
});

import { beforeEach, describe, expect, it } from "vitest";
import { captureRef, carryRef, forgetRef, INVITE_ALPHABET, isInviteCode, joinHref, splitRef } from "@/lib/invites";

const CODE = "abcdefgh23";
describe("invite codes in links", () => {
  beforeEach(() => forgetRef());
  it("accepts only well-formed codes without look-alike characters", () => {
    expect(isInviteCode(CODE)).toBe(true);
    for (const bad of ["", "abc", CODE + "x", "abcdefgh2!", "ABCDEFGH23", "abcdefgh20", null, 5]) expect(isInviteCode(bad), String(bad)).toBe(false);
    for (const c of "01ilo") expect(INVITE_ALPHABET).not.toContain(c);
    for (const c of INVITE_ALPHABET) expect(isInviteCode(c.repeat(10)), c).toBe(true);
  });
  it("splits the code from the page to return to", () => {
    expect(splitRef(`/events/a?ref=${CODE}`)).toEqual({ path: "/events/a", ref: CODE });
    expect(splitRef(`/ideas/x?mood=cheap&ref=${CODE}&when=today#idea-a`)).toEqual({ path: "/ideas/x?mood=cheap&when=today#idea-a", ref: CODE });
    expect(splitRef("/events/a?ref=<script>")).toEqual({ path: "/events/a", ref: null });
    expect(splitRef("/events/a?x=1")).toEqual({ path: "/events/a?x=1", ref: null });
  });
  it("carries the code of this visit to sign-up until it is dropped", () => {
    expect(carryRef("/events/b")).toBe("/events/b");
    expect(captureRef(`?ref=${CODE}`)).toBe(CODE);
    expect(captureRef("")).toBe(CODE); // moved on to a page without the code
    expect(carryRef("/events/b")).toBe(`/events/b?ref=${CODE}`);
    expect(carryRef("/home?ref=zzzzzzzzzz")).toBe("/home?ref=zzzzzzzzzz");
    forgetRef();
    expect(carryRef("/events/b")).toBe("/events/b");
  });
  it("builds the personal link", () => {
    expect(joinHref(CODE)).toBe(`/join?ref=${CODE}`);
    expect(joinHref(CODE, "/events/a?x=1")).toBe(`/join?ref=${CODE}&next=%2Fevents%2Fa%3Fx%3D1`);
  });
});

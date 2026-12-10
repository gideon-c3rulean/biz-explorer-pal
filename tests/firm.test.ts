import { describe, expect, it } from "bun:test";
import {
  canManageFirm,
  canSeeSharedAssets,
  firmInviteLink,
  firmRoleLabel,
  isFirmInviteToken,
  isFirmRole,
} from "../src/lib/firm";

describe("firm roles", () => {
  it("lets only the owner and administrator manage members", () => {
    expect(canManageFirm("owner")).toBe(true);
    expect(canManageFirm("administrator")).toBe(true);
    expect(canManageFirm("agent")).toBe(false);
    expect(canManageFirm("analyst")).toBe(false);
    expect(canManageFirm("read_only")).toBe(false);
    expect(canManageFirm(null)).toBe(false);
    expect(canManageFirm(undefined)).toBe(false);
  });

  it("lets every firm member see the shared deals and buyer book", () => {
    for (const role of ["owner", "administrator", "agent", "analyst", "read_only"]) {
      expect(canSeeSharedAssets(role)).toBe(true);
    }
    expect(canSeeSharedAssets("stranger")).toBe(false);
    expect(canSeeSharedAssets(null)).toBe(false);
  });

  it("labels every known role and falls back safely", () => {
    expect(firmRoleLabel("owner")).toBe("Owner");
    expect(firmRoleLabel("read_only")).toBe("Read only");
    expect(firmRoleLabel("unknown")).toBe("Member");
  });

  it("recognises only the roles the database allows", () => {
    expect(isFirmRole("agent")).toBe(true);
    expect(isFirmRole("superadmin")).toBe(false);
  });
});

describe("firm invitations", () => {
  it("accepts only a 32 character hex token", () => {
    expect(isFirmInviteToken("a".repeat(32))).toBe(true);
    expect(isFirmInviteToken("A".repeat(32))).toBe(false);
    expect(isFirmInviteToken("a".repeat(31))).toBe(false);
    expect(isFirmInviteToken("a".repeat(33))).toBe(false);
    expect(isFirmInviteToken("")).toBe(false);
    expect(isFirmInviteToken("../../etc/passwd")).toBe(false);
  });

  it("builds a join link on the firm-join page without a trailing slash", () => {
    expect(firmInviteLink("https://utopia.broker/", "a".repeat(32))).toBe(
      `https://utopia.broker/firm-join?token=${"a".repeat(32)}`,
    );
    expect(firmInviteLink("https://utopia.broker", "b".repeat(32))).toBe(
      `https://utopia.broker/firm-join?token=${"b".repeat(32)}`,
    );
  });
});

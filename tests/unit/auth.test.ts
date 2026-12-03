import { describe, expect, it } from "vitest";
import { signAccessToken, verifyAccessToken } from "../../src/modules/auth/jwt.js";
import { hashPassword, verifyPassword } from "../../src/modules/auth/password.js";
import { normalizeVendorName } from "../../src/modules/vendors/vendor.service.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";

describe("password hashing", () => {
  it("hashes and verifies a valid password", async () => {
    const hash = await hashPassword("super-secret-password");
    expect(hash).toContain(":");
    expect(await verifyPassword("super-secret-password", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });
});

describe("JWT access tokens", () => {
  it("signs and verifies a valid token", () => {
    const token = signAccessToken(
      { userId: "11111111-1111-4111-8111-111111111111", email: "a@example.com" },
      TEST_SECRET,
    );
    const decoded = verifyAccessToken(token, TEST_SECRET);
    expect(decoded.userId).toBe("11111111-1111-4111-8111-111111111111");
    expect(decoded.email).toBe("a@example.com");
  });

  it("rejects a token signed with a different secret", () => {
    const token = signAccessToken(
      { userId: "11111111-1111-4111-8111-111111111111", email: "a@example.com" },
      TEST_SECRET,
    );
    expect(() =>
      verifyAccessToken(token, "different_secret_at_least_32_characters_long"),
    ).toThrow(/Invalid or expired access token/);
  });
});

describe("normalizeVendorName", () => {
  it("trims, collapses whitespace, and uppercases vendor names", () => {
    expect(normalizeVendorName("  abc   technologies  pvt ltd ")).toBe(
      "ABC TECHNOLOGIES PVT LTD",
    );
  });
});

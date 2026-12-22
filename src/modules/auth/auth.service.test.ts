import { describe, expect, it } from "vitest";

import { updateProfileSchema } from "./auth.service";

describe("updateProfileSchema", () => {
  it("accepts an empty avatar to clear it", () => {
    const result = updateProfileSchema.safeParse({ avatar: "" });
    expect(result.success).toBe(true);
  });

  it("accepts a valid avatar URL", () => {
    const result = updateProfileSchema.safeParse({ avatar: "https://example.com/avatar.png" });
    expect(result.success).toBe(true);
  });

  it("rejects a non-url avatar value", () => {
    const result = updateProfileSchema.safeParse({ avatar: "not-a-url" });
    expect(result.success).toBe(false);
  });
});

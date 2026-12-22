import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";

import { userIdFilter } from "./collections";

describe("userIdFilter", () => {
  it("converts a 24-char hex id to an ObjectId filter", () => {
    const id = "6b2797867082661b8a683afb";
    const filter = userIdFilter(id);

    expect(filter._id).toBeInstanceOf(ObjectId);
    expect(String(filter._id)).toBe(id);
  });

  it("keeps a non-ObjectId string id as a string filter", () => {
    const id = "not-an-object-id";
    const filter = userIdFilter(id);

    expect(filter._id).toBe(id);
  });

  it("does not mis-handle 12-char strings that ObjectId.isValid accepts", () => {
    const id = "abcdefghijkl";
    const filter = userIdFilter(id);

    // A 12-char string is not a canonical hex ObjectId representation.
    expect(typeof filter._id).toBe("string");
    expect(filter._id).toBe(id);
  });
});

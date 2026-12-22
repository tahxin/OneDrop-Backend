import { describe, expect, it } from "vitest";

import type { AuthUser } from "../auth/auth.types";
import {
  canEditOrDelete,
  canUpdateStatus,
  createRequestSchema,
  toPublicFromDTO,
} from "./donation.service";
import type { DonationRequestDTO } from "./donation.types";

function user(role: AuthUser["role"], id = "user-1"): AuthUser {
  return {
    id,
    name: "Test User",
    email: `${id}@example.com`,
    avatar: "",
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Dhaka Sadar",
    role,
    status: "active",
  };
}

describe("donation permissions", () => {
  it("lets owners and admins edit or delete", () => {
    expect(canEditOrDelete(user("donor"), "user-1")).toBe(true);
    expect(canEditOrDelete(user("admin", "admin-1"), "user-1")).toBe(true);
    expect(canEditOrDelete(user("volunteer", "vol-1"), "user-1")).toBe(false);
  });

  it("lets owners, admins and volunteers update status", () => {
    expect(canUpdateStatus(user("donor"), "user-1")).toBe(true);
    expect(canUpdateStatus(user("admin", "admin-1"), "user-1")).toBe(true);
    expect(canUpdateStatus(user("volunteer", "vol-1"), "user-1")).toBe(true);
    expect(canUpdateStatus(user("donor", "donor-2"), "user-1")).toBe(false);
  });
});

describe("public donation projection", () => {
  it("hides requester contact details", () => {
    const dto: DonationRequestDTO = {
      id: "request-1",
      requesterId: "user-1",
      requesterName: "Secret Requester",
      requesterEmail: "secret@example.com",
      recipientName: "Patient",
      recipientDistrict: "Dhaka",
      recipientUpazila: "Savar",
      hospitalName: "Dhaka Medical",
      fullAddress: "Secret address",
      bloodGroup: "A+",
      donationDate: "2026-12-20",
      donationTime: "10:00",
      requestMessage: "Urgent need",
      status: "pending",
      createdAt: "2026-12-18T00:00:00.000Z",
      updatedAt: "2026-12-18T00:00:00.000Z",
    };

    const publicRequest = toPublicFromDTO(dto);
    expect(publicRequest).toEqual({
      id: "request-1",
      recipientName: "Patient",
      district: "Dhaka",
      upazila: "Savar",
      bloodGroup: "A+",
      date: "2026-12-20",
      time: "10:00",
    });
    expect(JSON.stringify(publicRequest)).not.toContain("secret@example.com");
  });
});

describe("createRequestSchema", () => {
  const valid = {
    recipientName: "Patient",
    recipientDistrict: "Dhaka",
    recipientUpazila: "Savar",
    hospitalName: "Dhaka Medical College Hospital",
    fullAddress: "Secretariat Road, Dhaka",
    bloodGroup: "A+",
    donationDate: "2099-12-20",
    donationTime: "10:00",
    requestMessage: "Urgent blood needed for surgery.",
  };

  it("accepts a valid request", () => {
    expect(createRequestSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects invalid date and time formats", () => {
    expect(createRequestSchema.safeParse({ ...valid, donationDate: "20-12-2099" }).success).toBe(false);
    expect(createRequestSchema.safeParse({ ...valid, donationTime: "10:00 AM" }).success).toBe(false);
  });

  it("rejects missing location fields", () => {
    expect(createRequestSchema.safeParse({ ...valid, recipientDistrict: "" }).success).toBe(false);
    expect(createRequestSchema.safeParse({ ...valid, recipientUpazila: "" }).success).toBe(false);
  });
});

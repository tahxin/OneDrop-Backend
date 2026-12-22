import { z } from "zod";

import { userIdFilter, users } from "../../config/collections";

import type { AuthUser } from "./auth.types";

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  avatar: z.string().url().optional(),
  bloodGroup: z
    .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
    .optional(),
  district: z.string().min(1).max(80).optional(),
  upazila: z.string().min(1).max(80).optional(),
});

export function toAuthUser(doc: Record<string, unknown>): AuthUser {
  return {
    id: String(doc._id),
    name: String(doc.name ?? ""),
    email: String(doc.email ?? ""),
    avatar: String(doc.image ?? doc.avatar ?? ""),
    bloodGroup: String(doc.bloodGroup ?? "O+"),
    district: String(doc.district ?? ""),
    upazila: String(doc.upazila ?? ""),
    role: (doc.role ?? "donor") as AuthUser["role"],
    status: doc.status === "blocked" ? "blocked" : "active",
  };
}

export async function updateProfile(userId: string, input: z.infer<typeof updateProfileSchema>) {
  const set: Record<string, unknown> = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.avatar !== undefined) set.image = input.avatar;
  if (input.bloodGroup !== undefined) set.bloodGroup = input.bloodGroup;
  if (input.district !== undefined) set.district = input.district;
  if (input.upazila !== undefined) set.upazila = input.upazila;

  const result = await users().findOneAndUpdate(
    userIdFilter(userId),
    { $set: set },
    { returnDocument: "after" },
  );

  const doc = (result as { value?: unknown })?.value ?? result;
  return toAuthUser(doc as Record<string, unknown>);
}

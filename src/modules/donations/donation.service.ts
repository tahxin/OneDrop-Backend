import { ObjectId } from "mongodb";
import { z } from "zod";

import { requests, type DonationRequestDoc } from "../../config/collections";
import type { AuthUser } from "../auth/auth.types";
import type { DonationRequestDTO, DonationStatus, PublicDonationDTO } from "./donation.types";

export const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const donationStatuses = ["pending", "inprogress", "done", "canceled"] as const;

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine((value) => !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()), "Invalid date");

const notPastDate = (value: string) => {
  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  return new Date(`${value}T00:00:00Z`) >= todayUtc;
};

const requestFields = {
  recipientName: z.string().trim().min(2).max(100),
  recipientDistrict: z.string().trim().min(1, "District is required"),
  recipientUpazila: z.string().trim().min(1, "Upazila is required"),
  hospitalName: z.string().trim().min(2).max(150),
  fullAddress: z.string().trim().min(4).max(250),
  bloodGroup: z.enum(bloodGroups),
  donationDate: dateField,
  donationTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be HH:MM"),
  requestMessage: z.string().trim().min(10).max(2000),
};

export const createRequestSchema = z.object({
  ...requestFields,
  donationDate: dateField.refine(notPastDate, "Donation date cannot be in the past"),
});
export const updateRequestSchema = z.object(requestFields).partial();
export const statusSchema = z.object({
  status: z.enum(["inprogress", "done", "canceled"]),
});

export const listQuerySchema = z.object({
  status: z.enum(donationStatuses).optional(),
  district: z.string().min(1).optional(),
  upazila: z.string().min(1).optional(),
  bloodGroup: z.enum(bloodGroups).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
});

export const publicQuerySchema = z.object({
  district: z.string().min(1).optional(),
  upazila: z.string().min(1).optional(),
  bloodGroup: z.enum(bloodGroups).optional(),
  limit: z.coerce.number().int().positive().max(50).default(50),
});

export function applyLocationFilter(
  filter: Record<string, unknown>,
  query: { district?: string; upazila?: string; bloodGroup?: string },
): Record<string, unknown> {
  const result = { ...filter };
  if (query.district) result.recipientDistrict = query.district;
  if (query.upazila) result.recipientUpazila = query.upazila;
  if (query.bloodGroup) result.bloodGroup = query.bloodGroup;
  return result;
}

export function toDTO(doc: DonationRequestDoc): DonationRequestDTO {
  return {
    id: doc._id.toString(),
    requesterId: doc.requesterId,
    requesterName: doc.requesterName,
    requesterEmail: doc.requesterEmail,
    recipientName: doc.recipientName,
    recipientDistrict: doc.recipientDistrict,
    recipientUpazila: doc.recipientUpazila,
    hospitalName: doc.hospitalName,
    fullAddress: doc.fullAddress,
    bloodGroup: doc.bloodGroup,
    donationDate: doc.donationDate,
    donationTime: doc.donationTime,
    requestMessage: doc.requestMessage,
    status: doc.status as DonationStatus,
    donorId: doc.donorId,
    donorName: doc.donorName,
    donorEmail: doc.donorEmail,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toPublicFromDTO(dto: DonationRequestDTO): PublicDonationDTO {
  return {
    id: dto.id,
    recipientName: dto.recipientName,
    district: dto.recipientDistrict,
    upazila: dto.recipientUpazila,
    bloodGroup: dto.bloodGroup,
    date: dto.donationDate,
    time: dto.donationTime,
  };
}

export function toPublicDTO(doc: DonationRequestDoc): PublicDonationDTO {
  return {
    id: doc._id.toString(),
    recipientName: doc.recipientName,
    district: doc.recipientDistrict,
    upazila: doc.recipientUpazila,
    bloodGroup: doc.bloodGroup,
    date: doc.donationDate,
    time: doc.donationTime,
  };
}

export async function createRequest(
  input: z.infer<typeof createRequestSchema>,
  user: AuthUser,
): Promise<DonationRequestDTO> {
  const now = new Date();
  const doc: DonationRequestDoc = {
    _id: new ObjectId(),
    requesterId: user.id,
    requesterName: user.name,
    requesterEmail: user.email,
    ...input,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  await requests().insertOne(doc);
  return toDTO(doc);
}

export async function findById(id: string): Promise<DonationRequestDoc | null> {
  if (!ObjectId.isValid(id)) return null;
  return requests().findOne({ _id: new ObjectId(id) });
}

export async function listRequests(filter: Record<string, unknown>, page: number, limit: number) {
  const total = await requests().countDocuments(filter);
  const docs = await requests()
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    items: docs.map(toDTO),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function updateRequest(
  id: string,
  input: z.infer<typeof updateRequestSchema>,
): Promise<DonationRequestDTO | null> {
  const result = await requests().findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: { ...input, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  const doc = (result as { value?: DonationRequestDoc | null })?.value ?? result;
  return doc ? toDTO(doc as DonationRequestDoc) : null;
}

export async function setStatus(
  id: string,
  status: DonationStatus,
  options?: { donor?: AuthUser; expectedStatus?: DonationStatus },
): Promise<DonationRequestDTO | null> {
  if (!ObjectId.isValid(id)) return null;

  const filter: Record<string, unknown> = { _id: new ObjectId(id) };
  if (options?.expectedStatus) filter.status = options.expectedStatus;

  const set: Record<string, unknown> = { status, updatedAt: new Date() };
  if (status === "inprogress" && options?.donor) {
    set.donorId = options.donor.id;
    set.donorName = options.donor.name;
    set.donorEmail = options.donor.email;
  }

  const result = await requests().findOneAndUpdate(filter, { $set: set }, { returnDocument: "after" });
  const doc = (result as { value?: DonationRequestDoc | null })?.value ?? result;
  return doc ? toDTO(doc as DonationRequestDoc) : null;
}

export async function deleteRequest(id: string): Promise<boolean> {
  const result = await requests().deleteOne({ _id: new ObjectId(id) });
  return result.deletedCount > 0;
}

export function canEditOrDelete(user: AuthUser, requesterId: string): boolean {
  return user.role === "admin" || user.id === requesterId;
}

export function canUpdateStatus(user: AuthUser, requesterId: string): boolean {
  return user.role === "admin" || user.role === "volunteer" || user.id === requesterId;
}

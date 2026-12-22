import { Router } from "express";
import { z } from "zod";

import { userIdFilter, users, type UserDoc } from "../../config/collections";
import { requireAuth, requireRole } from "../auth/auth.middleware";
import type { Role } from "../auth/auth.types";

export const adminRouter = Router();

const listQuerySchema = z.object({
  status: z.enum(["active", "blocked"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
});

const statusSchema = z.object({ status: z.enum(["active", "blocked"]) });
const roleSchema = z.object({ role: z.enum(["donor", "volunteer", "admin"]) });

function toUserDTO(doc: UserDoc) {
  return {
    id: String(doc._id),
    name: String(doc.name ?? ""),
    email: String(doc.email ?? ""),
    avatar: String(doc.image ?? doc.avatar ?? ""),
    bloodGroup: String(doc.bloodGroup ?? "O+"),
    district: String(doc.district ?? ""),
    upazila: String(doc.upazila ?? ""),
    role: (doc.role ?? "donor") as Role,
    status: doc.status === "blocked" ? "blocked" : "active",
  };
}

adminRouter.use(requireAuth, requireRole("admin"));

adminRouter.get("/users", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid query parameters" });
  }

  const filter: Record<string, unknown> = {};
  if (parsed.data.status) filter.status = parsed.data.status;

  const total = await users().countDocuments(filter);
  const docs = await users()
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((parsed.data.page - 1) * parsed.data.limit)
    .limit(parsed.data.limit)
    .toArray();

  return res.status(200).json({
    success: true,
    items: docs.map(toUserDTO),
    total,
    page: parsed.data.page,
    limit: parsed.data.limit,
    totalPages: Math.max(1, Math.ceil(total / parsed.data.limit)),
  });
});

adminRouter.patch("/users/:id/status", async (req, res) => {
  const id = String(req.params.id);
  if (id === req.user!.id) {
    return res.status(400).json({ success: false, message: "You cannot change your own status" });
  }

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid status" });
  }

  const result = await users().findOneAndUpdate(
    userIdFilter(id),
    { $set: { status: parsed.data.status } },
    { returnDocument: "after" },
  );
  const doc = (result as { value?: UserDoc | null })?.value ?? result;
  if (!doc) return res.status(404).json({ success: false, message: "User not found" });

  return res.status(200).json({ success: true, data: toUserDTO(doc as UserDoc) });
});

adminRouter.patch("/users/:id/role", async (req, res) => {
  const id = String(req.params.id);
  if (id === req.user!.id) {
    return res.status(400).json({ success: false, message: "You cannot change your own role" });
  }

  const parsed = roleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid role" });
  }

  const result = await users().findOneAndUpdate(
    userIdFilter(id),
    { $set: { role: parsed.data.role } },
    { returnDocument: "after" },
  );
  const doc = (result as { value?: UserDoc | null })?.value ?? result;
  if (!doc) return res.status(404).json({ success: false, message: "User not found" });

  return res.status(200).json({ success: true, data: toUserDTO(doc as UserDoc) });
});

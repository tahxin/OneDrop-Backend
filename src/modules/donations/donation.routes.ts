import { Router, type Request, type Response } from "express";

import { requireAuth, requireRole } from "../auth/auth.middleware";
import {
  canEditOrDelete,
  canUpdateStatus,
  createRequest,
  applyLocationFilter,
  createRequestSchema,
  deleteRequest,
  donationStatuses,
  findById,
  listQuerySchema,
  publicQuerySchema,
  listRequests,
  setStatus,
  statusSchema,
  toDTO,
  toPublicFromDTO,
  updateRequest,
  updateRequestSchema,
} from "./donation.service";

export const donationRouter = Router();

function badRequest(res: Response, message: string) {
  return res.status(400).json({ success: false, message });
}

function notFound(res: Response) {
  return res.status(404).json({ success: false, message: "Donation request not found" });
}

donationRouter.get("/public", async (req, res) => {
  const parsed = publicQuerySchema.safeParse(req.query);
  if (!parsed.success) return badRequest(res, "Invalid search parameters");

  const filter = applyLocationFilter({ status: "pending" }, parsed.data);
  const result = await listRequests(filter, 1, parsed.data.limit);
  return res.status(200).json({
    success: true,
    data: result.items.map(toPublicFromDTO),
  });
});

donationRouter.post("/", requireAuth, async (req, res) => {
  const parsed = createRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid donation request",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const created = await createRequest(parsed.data, req.user!);
  return res.status(201).json({ success: true, data: created });
});

donationRouter.get("/mine", requireAuth, async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return badRequest(res, "Invalid query parameters");

  const filter = applyLocationFilter({ requesterId: req.user!.id }, parsed.data);
  if (parsed.data.status) filter.status = parsed.data.status;

  const result = await listRequests(filter, parsed.data.page, parsed.data.limit);
  return res.status(200).json({ success: true, ...result });
});

donationRouter.get("/donated-by-me", requireAuth, async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return badRequest(res, "Invalid query parameters");

  const filter = applyLocationFilter({ donorId: req.user!.id }, parsed.data);
  if (parsed.data.status) filter.status = parsed.data.status;

  const result = await listRequests(filter, parsed.data.page, parsed.data.limit);
  return res.status(200).json({ success: true, ...result });
});

donationRouter.get(
  "/all",
  requireAuth,
  requireRole("admin", "volunteer"),
  async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) return badRequest(res, "Invalid query parameters");

    const filter = applyLocationFilter({}, parsed.data);
    if (parsed.data.status) filter.status = parsed.data.status;

    const result = await listRequests(filter, parsed.data.page, parsed.data.limit);
    return res.status(200).json({ success: true, ...result });
  },
);

donationRouter.get("/:id", requireAuth, async (req: Request, res) => {
  const doc = await findById(String(req.params.id));
  if (!doc) return notFound(res);

  const user = req.user!;
  const canView =
    user.role === "admin" ||
    user.role === "volunteer" ||
    doc.requesterId === user.id ||
    doc.donorId === user.id;
  if (!canView) {
    return res.status(403).json({
      success: false,
      message: "You are not allowed to view this donation request",
    });
  }

  return res.status(200).json({ success: true, data: toDTO(doc) });
});

donationRouter.patch("/:id", requireAuth, async (req, res) => {
  const doc = await findById(String(req.params.id));
  if (!doc) return notFound(res);
  if (!canEditOrDelete(req.user!, doc.requesterId)) {
    return res.status(403).json({
      success: false,
      message: "You can only edit your own donation requests",
    });
  }
  if (["done", "canceled"].includes(doc.status)) {
    return badRequest(res, "This donation request is already closed");
  }

  const parsed = updateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid donation request",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const updated = await updateRequest(String(req.params.id), parsed.data);
  return res.status(200).json({ success: true, data: updated });
});

donationRouter.patch("/:id/status", requireAuth, async (req, res) => {
  const doc = await findById(String(req.params.id));
  if (!doc) return notFound(res);
  if (!canUpdateStatus(req.user!, doc.requesterId)) {
    return res.status(403).json({
      success: false,
      message: "You are not allowed to update this donation status",
    });
  }

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid status");

  const next = parsed.data.status;
  if (doc.status === "pending" && next !== "inprogress") {
    return badRequest(res, "A pending request can only move to inprogress");
  }
  if (doc.status === "inprogress" && !["done", "canceled"].includes(next)) {
    return badRequest(res, "An inprogress request can only be done or canceled");
  }
  if (["done", "canceled"].includes(doc.status)) {
    return badRequest(res, "This donation request is already closed");
  }

  const updated = await setStatus(String(req.params.id), next, {
    expectedStatus: doc.status as "pending" | "inprogress" | "done" | "canceled",
  });
  if (!updated) {
    return res.status(409).json({
      success: false,
      message: "This donation request changed before your update. Please refresh and try again.",
    });
  }
  return res.status(200).json({ success: true, data: updated });
});

donationRouter.post("/:id/donate", requireAuth, async (req, res) => {
  const doc = await findById(String(req.params.id));
  if (!doc) return notFound(res);
  if (doc.status !== "pending") {
    return badRequest(res, "This donation request is no longer pending");
  }
  if (doc.requesterId === req.user!.id) {
    return badRequest(res, "You cannot donate to your own request");
  }

  const updated = await setStatus(String(req.params.id), "inprogress", {
    donor: req.user!,
    expectedStatus: "pending",
  });
  if (!updated) {
    return res.status(409).json({
      success: false,
      message: "This donation request was already taken by another donor.",
    });
  }
  return res.status(200).json({ success: true, data: updated });
});

donationRouter.delete("/:id", requireAuth, async (req, res) => {
  const doc = await findById(String(req.params.id));
  if (!doc) return notFound(res);
  if (!canEditOrDelete(req.user!, doc.requesterId)) {
    return res.status(403).json({
      success: false,
      message: "You can only delete your own donation requests",
    });
  }

  const deleted = await deleteRequest(String(req.params.id));
  if (!deleted) return notFound(res);
  return res.status(200).json({ success: true, message: "Donation request deleted" });
});

export const validDonationStatuses = donationStatuses;

import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { contacts, siteContents, type ContactDoc } from "../../config/collections";
import { createRateLimit } from "../../middlewares/rate-limit.middleware";
import { requireAuth, requireRole } from "../auth/auth.middleware";

export const contentRouter = Router();

const defaults: Record<string, string | string[]> = {
  heroTitle: "Give blood. Give hope.",
  heroSubtitle: "OneDrop connects voluntary donors with people who need blood across Bangladesh.",
  featuredItems: [
    "Verified donors near you",
    "Fast emergency requests",
    "Simple donation tracking",
  ],
  contactPhone: "+880 1700 000000",
  contactEmail: "hello@onedrop.example",
  aboutText:
    "OneDrop is a community-powered platform making blood donation simpler, safer and more connected.",
};

const contactSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  message: z.string().min(5).max(2000),
});

const contentSchema = z.object({
  value: z.union([z.string(), z.array(z.string())]),
});

const contactRateLimit = createRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many messages. Please try again later.",
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
});

function toContactDTO(doc: ContactDoc) {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    message: doc.message,
    isRead: doc.isRead,
    createdAt: doc.createdAt.toISOString(),
  };
}

contentRouter.post("/contact", contactRateLimit, async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid contact form data",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  await contacts().insertOne({
    _id: new ObjectId(),
    ...parsed.data,
    isRead: false,
    createdAt: new Date(),
  });

  return res.status(201).json({ success: true, message: "Message received" });
});

contentRouter.get("/site-contents", async (_req, res) => {
  const docs = await siteContents().find({}).toArray();
  const result = { ...defaults };
  for (const doc of docs) result[doc.key] = doc.value;
  return res.status(200).json({ success: true, data: result });
});

contentRouter.get(
  "/admin/site-contents",
  requireAuth,
  requireRole("admin"),
  async (_req, res) => {
    const docs = await siteContents().find({}).toArray();
    const result = { ...defaults };
    for (const doc of docs) result[doc.key] = doc.value;
    return res.status(200).json({ success: true, data: result });
  },
);

contentRouter.patch(
  "/admin/site-contents/:key",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    const key = String(req.params.key);
    const parsed = contentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid content value" });
    }
    if (!(key in defaults)) {
      return res.status(404).json({ success: false, message: "Unknown content key" });
    }

    const { value } = parsed.data;
    if (key === "featuredItems") {
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !item.trim())) {
        return res.status(400).json({
          success: false,
          message: "Featured items must be a list of non-empty strings",
        });
      }
    } else {
      if (typeof value !== "string" || !value.trim()) {
        return res.status(400).json({ success: false, message: "Content value cannot be empty" });
      }
      if (value.length > 2000) {
        return res.status(400).json({ success: false, message: "Content value is too long" });
      }
      if (key === "contactEmail" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
        return res.status(400).json({ success: false, message: "Enter a valid contact email" });
      }
    }

    const update: Record<string, unknown> = {
      $set: {
        value: key === "featuredItems" ? (value as string[]).map((item) => item.trim()) : (value as string).trim(),
        updatedBy: req.user!.id,
        updatedAt: new Date(),
      },
      $setOnInsert: {
        _id: new ObjectId(),
        key,
      },
    };
    await siteContents().updateOne({ key }, update, { upsert: true });

    return res.status(200).json({ success: true, data: parsed.data.value });
  },
);

contentRouter.get(
  "/admin/contacts",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid query parameters" });
    }

    const total = await contacts().countDocuments({});
    const docs = await contacts()
      .find({})
      .sort({ createdAt: -1 })
      .skip((parsed.data.page - 1) * parsed.data.limit)
      .limit(parsed.data.limit)
      .toArray();

    return res.status(200).json({
      success: true,
      items: docs.map(toContactDTO),
      total,
      page: parsed.data.page,
      limit: parsed.data.limit,
      totalPages: Math.max(1, Math.ceil(total / parsed.data.limit)),
    });
  },
);

contentRouter.patch(
  "/admin/contacts/:id/read",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid message id" });
    }

    const result = await contacts().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { isRead: true } },
      { returnDocument: "after" },
    );
    const doc = (result as { value?: ContactDoc | null })?.value ?? result;
    if (!doc) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    return res.status(200).json({ success: true, data: toContactDTO(doc as ContactDoc) });
  },
);

contentRouter.delete(
  "/admin/contacts/:id",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid message id" });
    }

    const result = await contacts().deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    return res.status(200).json({ success: true, message: "Message deleted" });
  },
);

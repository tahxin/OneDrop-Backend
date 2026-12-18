import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { contacts, siteContents, type SiteContentDoc } from "../../config/collections";
import { requireAuth, requireRole } from "../auth/auth.middleware";

export const contentRouter = Router();

const defaults: Record<string, string | string[]> = {
  heroTitle: "Give blood. Give hope.",
  heroSubtitle: "LifeLink connects voluntary donors with people who need blood across Bangladesh.",
  featuredItems: [
    "Verified donors near you",
    "Fast emergency requests",
    "Simple donation tracking",
  ],
  contactPhone: "+880 1700 000000",
  contactEmail: "hello@lifelink.example",
  aboutText:
    "LifeLink Bangladesh is a community-powered platform making blood donation simpler, safer and more connected.",
};

const contactSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  message: z.string().min(5).max(2000),
});

const contentSchema = z.object({
  value: z.union([z.string(), z.array(z.string())]),
});

contentRouter.post("/contact", async (req, res) => {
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

    const doc: SiteContentDoc = {
      _id: new ObjectId(),
      key,
      value: parsed.data.value,
      updatedBy: req.user!.id,
      updatedAt: new Date(),
    };
    await siteContents().replaceOne({ key }, doc, { upsert: true });

    return res.status(200).json({ success: true, data: parsed.data.value });
  },
);

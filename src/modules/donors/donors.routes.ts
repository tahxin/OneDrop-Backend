import { Router, type Response } from "express";
import { z } from "zod";

import { users } from "../../config/collections";

export const donorsRouter = Router();

function badRequest(res: Response, message: string) {
  return res.status(400).json({ success: false, message });
}

const searchSchema = z.object({
  bloodGroup: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).optional(),
  district: z.string().trim().min(1).max(80).optional(),
  upazila: z.string().trim().min(1).max(80).optional(),
});

donorsRouter.get("/search", async (req, res, next) => {
  try {
    const parsed = searchSchema.safeParse(req.query);
    if (!parsed.success) return badRequest(res, "Invalid search parameters");

    const { bloodGroup, district, upazila } = parsed.data;
    const hasFilter = Boolean(bloodGroup || district || upazila);
    if (!hasFilter) {
      return res.json({ success: true, data: [] });
    }

    const filter: Record<string, unknown> = {
      role: "donor",
      status: "active",
    };
    if (bloodGroup) filter.bloodGroup = bloodGroup;
    if (district) filter.district = district;
    if (upazila) filter.upazila = upazila;

    const docs = await users()
      .find(filter, {
        projection: {
          _id: 1,
          name: 1,
          image: 1,
          avatar: 1,
          bloodGroup: 1,
          district: 1,
          upazila: 1,
        },
      })
      .sort({ name: 1 })
      .limit(50)
      .toArray();

    return res.json({
      success: true,
      data: docs.map((doc) => ({
        id: String(doc._id),
        name: String(doc.name ?? ""),
        avatar: String(doc.image ?? doc.avatar ?? ""),
        bloodGroup: String(doc.bloodGroup ?? ""),
        district: String(doc.district ?? ""),
        upazila: String(doc.upazila ?? ""),
      })),
    });
  } catch (error) {
    next(error);
  }
});

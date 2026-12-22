import { Router } from "express";
import { z } from "zod";

import { env } from "../../config/env";

export const uploadRouter = Router();

const schema = z.object({
  image: z.string().min(10),
  name: z.string().trim().min(1).max(80).optional(),
});

const dataUrlPattern = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i;
const MAX_DECODED_BYTES = 3 * 1024 * 1024;

function fallbackAvatarUrl(name: string | undefined): string {
  const seed = name?.trim() || `OneDrop-${Math.random().toString(36).slice(2, 8)}`;
  return `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(seed)}`;
}

uploadRouter.post("/avatar", async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Image is required" });
  }

  const image = parsed.data.image.trim();
  if (!dataUrlPattern.test(image)) {
    return res.status(400).json({
      success: false,
      message: "Image must be a PNG, JPG, WEBP or GIF data URL",
    });
  }

  const base64 = image.replace(dataUrlPattern, "");
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const decodedBytes = Math.floor((base64.length * 3) / 4) - padding;
  if (decodedBytes <= 0) {
    return res.status(400).json({ success: false, message: "Image data is invalid" });
  }
  if (decodedBytes > MAX_DECODED_BYTES) {
    return res.status(413).json({ success: false, message: "Image is too large (max 3 MB)" });
  }

  const seedName = parsed.data.name ?? req.user?.name;

  if (!env.IMAGEBB_API_KEY) {
    return res.status(200).json({
      success: true,
      data: { url: fallbackAvatarUrl(seedName) },
      message: "ImageBB key not configured; using fallback avatar",
    });
  }

  const body = new URLSearchParams({ key: env.IMAGEBB_API_KEY, image: base64 });

  const response = await fetch("https://api.imgbb.com/1/upload", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    success?: boolean;
    data?: { url?: string };
    error?: { message?: string };
  };

  if (!payload.success || !payload.data?.url) {
    return res.status(200).json({
      success: true,
      data: { url: fallbackAvatarUrl(seedName) },
      message: payload.error?.message ?? "Image upload unavailable; using fallback avatar",
    });
  }

  return res.status(200).json({ success: true, data: { url: payload.data.url } });
});

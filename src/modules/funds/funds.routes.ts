import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { env } from "../../config/env";
import { funds, type FundDoc } from "../../config/collections";
import { requireAuth } from "../auth/auth.middleware";

export const fundsRouter = Router();

const initSchema = z.object({ amount: z.number().positive().min(10) });
const validateSchema = z.object({
  tran_id: z.string().min(1),
  val_id: z.string().optional(),
});

const ipnSchema = z.object({
  tran_id: z.string().min(1),
  val_id: z.string().optional(),
  status: z.string().optional(),
});

function toDTO(doc: FundDoc) {
  return {
    id: doc._id.toString(),
    userName: doc.userName,
    amount: doc.amount,
    date: doc.date.toISOString(),
    paymentStatus: doc.paymentStatus,
    transactionId: doc.transactionId,
  };
}

fundsRouter.get("/", requireAuth, async (_req, res) => {
  const docs = await funds().find({}).sort({ date: -1 }).toArray();
  return res.status(200).json({ success: true, data: docs.map(toDTO) });
});

fundsRouter.post("/init", requireAuth, async (req, res) => {
  const parsed = initSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid amount" });
  }

  const tranId = `LL-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const fund: FundDoc = {
    _id: new ObjectId(),
    userId: req.user!.id,
    userName: req.user!.name,
    amount: parsed.data.amount,
    currency: "BDT",
    date: new Date(),
    transactionId: tranId,
    paymentStatus: "pending",
    gateway: "sslcommerz",
    createdAt: new Date(),
  };
  await funds().insertOne(fund);

  const hasKeys = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
  if (!hasKeys) {
    return res.status(200).json({
      success: true,
      data: {
        url: `${env.FRONTEND_URL}/payment/success?tran_id=${tranId}&mock=true`,
        transactionId: tranId,
        mocked: true,
      },
    });
  }

  const base = env.SSLCOMMERZ_IS_SANDBOX
    ? "https://sandbox.shop.upay.com.bd"
    : "https://securepay.sslcommerz.com";
  const body = new URLSearchParams({
    store_id: env.SSLCOMMERZ_STORE_ID,
    store_passwd: env.SSLCOMMERZ_STORE_PASSWORD,
    total_amount: String(parsed.data.amount),
    currency: "BDT",
    tran_id: tranId,
    success_url: `${env.FRONTEND_URL}/payment/success?tran_id=${tranId}`,
    fail_url: `${env.FRONTEND_URL}/payment/fail?tran_id=${tranId}`,
    cancel_url: `${env.FRONTEND_URL}/payment/fail?tran_id=${tranId}`,
    ipn_url: `${env.BETTER_AUTH_URL}/api/funds/ipn`,
    cus_name: req.user!.name,
    cus_email: req.user!.email,
    cus_add1: req.user!.district,
    cus_city: req.user!.district,
    cus_country: "Bangladesh",
    shipping_method: "NO",
    product_name: "Blood donation support fund",
    product_category: "Charity",
    product_profile: "general",
  });

  const response = await fetch(`${base}/gwprocess/v4/api.php`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    status?: string;
    GatewayPageURL?: string;
    failedreason?: string;
  };

  if (payload.status !== "SUCCESS" || !payload.GatewayPageURL) {
    return res.status(502).json({
      success: false,
      message: payload.failedreason ?? "Payment session could not be created",
    });
  }

  return res.status(200).json({
    success: true,
    data: { url: payload.GatewayPageURL, transactionId: tranId, mocked: false },
  });
});

fundsRouter.post("/ipn", async (req, res) => {
  const parsed = ipnSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid IPN payload" });
  }

  const hasKeys = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
  const failedStatus = ["FAILED", "CANCELED", "CANCELLED"].includes(
    (parsed.data.status ?? "").toUpperCase(),
  );
  let valid = !hasKeys && !failedStatus;

  if (hasKeys && parsed.data.val_id) {
    const base = env.SSLCOMMERZ_IS_SANDBOX
      ? "https://sandbox.shop.upay.com.bd"
      : "https://securepay.sslcommerz.com";
    const url = `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(parsed.data.val_id)}&store_id=${env.SSLCOMMERZ_STORE_ID}&store_passwd=${env.SSLCOMMERZ_STORE_PASSWORD}&format=json`;
    const response = await fetch(url);
    const payload = (await response.json()) as { status?: string };
    valid = payload.status === "VALID" || payload.status === "VALIDATED";
  }

  const result = await funds().findOneAndUpdate(
    { transactionId: parsed.data.tran_id },
    { $set: { paymentStatus: valid ? "success" : "failed" } },
    { returnDocument: "after" },
  );
  const doc = (result as { value?: FundDoc | null })?.value ?? result;
  if (!doc) return res.status(404).json({ success: false, message: "Transaction not found" });

  return res.status(200).json({
    success: true,
    data: { transactionId: doc.transactionId, paymentStatus: doc.paymentStatus },
  });
});

fundsRouter.post("/validate", async (req, res) => {
  const parsed = validateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid payment data" });
  }

  const hasKeys = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
  let valid = !hasKeys;

  if (hasKeys && parsed.data.val_id) {
    const base = env.SSLCOMMERZ_IS_SANDBOX
      ? "https://sandbox.shop.upay.com.bd"
      : "https://securepay.sslcommerz.com";
    const url = `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(parsed.data.val_id)}&store_id=${env.SSLCOMMERZ_STORE_ID}&store_passwd=${env.SSLCOMMERZ_STORE_PASSWORD}&format=json`;
    const response = await fetch(url);
    const payload = (await response.json()) as { status?: string };
    valid = payload.status === "VALID" || payload.status === "VALIDATED";
  }

  const result = await funds().findOneAndUpdate(
    { transactionId: parsed.data.tran_id },
    { $set: { paymentStatus: valid ? "success" : "failed" } },
    { returnDocument: "after" },
  );
  const doc = (result as { value?: FundDoc | null })?.value ?? result;
  if (!doc) return res.status(404).json({ success: false, message: "Transaction not found" });

  return res.status(200).json({
    success: valid,
    data: toDTO(doc as FundDoc),
    message: valid ? "Payment confirmed" : "Payment could not be verified",
  });
});

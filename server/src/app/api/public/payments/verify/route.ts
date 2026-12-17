import { NextRequest } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { json, preflight } from "@/lib/public/cors";

export const runtime = "nodejs";

const schema = z.object({
  invoiceId: z.string().uuid(),
  orderId: z.string().min(5),
  paymentId: z.string().min(5),
  signature: z.string().min(10),
});

export function OPTIONS(req: NextRequest) {
  return preflight(req.headers.get("origin"));
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(origin, { error: "Invalid request." }, 400);
  const { invoiceId, orderId, paymentId, signature } = parsed.data;

  if (process.env.PAYMENT_MODE === "demo") {
    // Demo mode: no Razorpay. Charge exactly the invoice total.
    if (!orderId.startsWith("demo_order_")) return json(origin, { error: "Invalid demo order." }, 400);
    const { data: inv } = await adminClient.from("invoices").select("total_amount, paid_amount").eq("id", invoiceId).maybeSingle();
    if (!inv) return json(origin, { error: "Invoice not found." }, 404);
    const { error } = await (adminClient as any).rpc("record_online_payment", {
      p_invoice_id: invoiceId,
      p_amount: Number(inv.total_amount) - Number(inv.paid_amount),
      p_order_id: orderId,
      p_payment_id: `demo_pay_${orderId.slice(11)}`,
      p_signature: "demo",
    });
    if (error) return json(origin, { error: "Could not record the demo payment." }, 500);
    return json(origin, { ok: true });
  }

  // Checkout callback signatures use the API key secret, not the webhook secret.
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return json(origin, { error: "Payment verification failed." }, 400);
  }

  // Amount comes from the order Razorpay holds, not from the client.
  const Razorpay = (await import("razorpay")).default;
  const rz = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID!, key_secret: process.env.RAZORPAY_KEY_SECRET! });
  const order = await rz.orders.fetch(orderId);
  if (order.notes?.invoice_id !== invoiceId) return json(origin, { error: "Order mismatch." }, 400);

  const { error } = await (adminClient as any).rpc("record_online_payment", {
    p_invoice_id: invoiceId,
    p_amount: Number(order.amount_paid ?? order.amount) / 100,
    p_order_id: orderId,
    p_payment_id: paymentId,
    p_signature: signature,
  });
  if (error) {
    console.error("record_online_payment failed", error);
    return json(origin, { error: "Payment received but booking update failed. We'll confirm shortly." }, 500);
  }
  return json(origin, { ok: true });
}

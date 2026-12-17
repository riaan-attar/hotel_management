import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { adminClient } from "@/lib/supabase/admin";

function verifyWebhookSignature(body: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET!;
  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("hex");
  return expectedSignature === signature;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") ?? "";

    const isValid = verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid signature" },
        { status: 400 }
      );
    }

    const payload = JSON.parse(rawBody) as {
      event: string;
      payload: {
        payment: {
          entity: {
            id: string;
            order_id: string;
            amount: number;
            notes?: {
              invoice_id?: string;
            };
          };
        };
      };
    };

    if (payload.event === "payment.captured") {
      const payment = payload.payload.payment.entity;
      const invoiceId = payment.notes?.invoice_id;

      if (!invoiceId) {
        return NextResponse.json(
          { error: "Invoice ID not found in payment notes" },
          { status: 400 }
        );
      }

      const { error } = await (adminClient as any).rpc("record_online_payment", {
        p_invoice_id: invoiceId,
        p_amount: payment.amount / 100,
        p_order_id: payment.order_id,
        p_payment_id: payment.id,
      });

      if (error) {
        console.error("Failed to record payment:", error);
        return NextResponse.json({ error: "Failed to record payment" }, { status: 500 });
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("Razorpay webhook error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

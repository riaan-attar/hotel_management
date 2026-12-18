import type { Metadata } from "next";
import { Legal } from "@/components/Legal";

export const metadata: Metadata = { title: "Terms of stay" };

// TODO(owner): review these terms, especially cancellations and refunds, before relying on them.
export default function Terms() {
  return (
    <Legal kicker="Legal" title="Terms of stay" updated="December 2026" sections={[
      { h: "Bookings", p: [
        "A booking is confirmed when payment succeeds and you receive a booking number. Dates are held for 15 minutes while you pay. If payment is not completed, the hold is released.",
        "The price shown includes the nightly rate and GST. The total is shown before you pay.",
      ] },
      { h: "Guests and capacity", p: [
        "Each cottage has a maximum number of guests. Please do not exceed it. We may refuse entry to extra guests.",
        "A government photo ID is required for every adult guest at check-in.",
      ] },
      { h: "Check-in and check-out", p: ["Check-in and check-out times are shown on the policies page and in your booking. Early check-in or late check-out depends on availability. Please ask us in advance."] },
      { h: "Changes and cancellations", p: [
        "To change or cancel a booking, call us with your booking number. We will tell you what can be changed or refunded for your dates.",
        "If we cannot provide your cottage for reasons within our control, we will offer an alternative or a refund.",
      ] },
      { h: "Care of the property", p: ["Please treat the cottages and grounds with care. You are responsible for damage caused by you or your guests. Open fires are allowed only in areas we point out."] },
      { h: "Contact", p: ["Questions about these terms? Use the contact page and we will reply."] },
    ]} />
  );
}

import type { Metadata } from "next";
import { Legal } from "@/components/Legal";

export const metadata: Metadata = { title: "Privacy" };

// TODO(owner): review this policy before relying on it.
export default function Privacy() {
  return (
    <Legal kicker="Legal" title="Privacy" updated="December 2026" sections={[
      { h: "What we collect", p: [
        "When you book, we collect your name, phone number, optional email, the dates and number of guests, and any request you type in.",
        "We do not collect your card, UPI or bank details. Payments are handled by our payment provider, Razorpay, who send us only the result and a payment reference.",
      ] },
      { h: "How we use it", p: ["We use your details to hold your cottage, take payment, contact you about your stay and look up your booking. We do not sell your information or use it for advertising."] },
      { h: "Who sees it", p: ["Our staff see your booking details to run your stay. Our database and hosting providers store the data for us. Razorpay processes your payment under its own privacy policy."] },
      { h: "How long we keep it", p: ["We keep booking records for as long as needed for accounts, tax and dealing with any questions about your stay."] },
      { h: "Your choices", p: ["You can ask us to correct or delete your details by contacting us. We may need to keep some records where the law requires it."] },
      { h: "Cookies", p: ["This site does not use advertising or tracking cookies."] },
    ]} />
  );
}

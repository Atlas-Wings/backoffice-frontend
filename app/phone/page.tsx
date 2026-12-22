import type { Metadata } from "next";
import { PhoneScreen } from "@/components/app/error-screens";

export const metadata: Metadata = {
  title: "Not available",
  robots: { index: false, follow: false },
};

// Owner: the back office is closed on phones. The error-page screen (components/app/error-screens), no button.
// proxy.ts shows this page (a rewrite, so the address
// stays) for every back-office route a phone opens; a computer or tablet that opens /phone goes to "/".
export default function PhonePage() {
  return (
    <div className="aw-phone-page">
      <PhoneScreen />
    </div>
  );
}

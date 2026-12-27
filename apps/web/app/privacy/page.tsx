import type { Metadata } from "next";
import { LegalPage } from "@/lib/legal/page";

export const metadata: Metadata = { title: "Privacy Policy · Dais" };

export default function PrivacyPage() {
  return <LegalPage file="privacy" />;
}

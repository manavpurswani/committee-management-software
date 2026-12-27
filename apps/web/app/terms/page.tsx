import type { Metadata } from "next";
import { LegalPage } from "@/lib/legal/page";

export const metadata: Metadata = { title: "Terms of Use · Dais" };

export default function TermsPage() {
  return <LegalPage file="terms" />;
}

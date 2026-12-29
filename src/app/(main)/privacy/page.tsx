import { pageTitle, BRAND_NAME } from "@/lib/brand";
import { PrivacyContent } from "@/components/info/PrivacyContent";

export const metadata = {
  title: pageTitle("Privacy"),
  description: `What ${BRAND_NAME} keeps, who can see it, and where it goes.`,
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}

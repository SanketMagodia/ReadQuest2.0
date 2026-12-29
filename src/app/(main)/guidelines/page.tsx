import { pageTitle, BRAND_NAME } from "@/lib/brand";
import { GuidelinesContent } from "@/components/info/GuidelinesContent";

export const metadata = {
  title: pageTitle("Guidelines"),
  description: `A few simple rules for profiles, chats and groups on ${BRAND_NAME}.`,
};

export default function GuidelinesPage() {
  return <GuidelinesContent />;
}

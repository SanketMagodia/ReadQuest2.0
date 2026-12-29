import { pageTitle, BRAND_NAME } from "@/lib/brand";
import { AboutContent } from "@/components/info/AboutContent";

export const metadata = {
  title: pageTitle("About"),
  description: `What ${BRAND_NAME} is, what you can do here, and how gists are made.`,
};

export default function AboutPage() {
  return <AboutContent />;
}

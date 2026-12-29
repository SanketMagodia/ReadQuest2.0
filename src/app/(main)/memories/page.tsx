import { redirect } from "next/navigation";
import { getAppSession } from "@/lib/session";
import { pageTitle } from "@/lib/brand";
import { MemoriesClient } from "./MemoriesClient";

export const metadata = {
  title: pageTitle("Memories"),
};

export default async function MemoriesPage() {
  const session = await getAppSession();
  if (!session?.user?.id) {
    redirect("/login?next=/memories");
  }
  return <MemoriesClient username={session.user.username ?? ""} />;
}

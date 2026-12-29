import { BirdLoader } from "@/components/ui/BirdLoader";

/** Shown while a page in the main shell is still arriving. */
export default function MainLoading() {
  return <BirdLoader label="Loading…" />;
}

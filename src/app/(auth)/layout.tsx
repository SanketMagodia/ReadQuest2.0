import type { ReactNode } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { readingSerif } from "@/lib/reading-font";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={readingSerif.variable}>
      <AuthFrame>{children}</AuthFrame>
    </div>
  );
}

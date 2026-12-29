import { googleEnabled } from "@/auth-options";
import { AuthForm } from "@/components/auth/AuthForm";
import { pageTitle } from "@/lib/brand";

export const metadata = { title: pageTitle("Sign in") };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { next, callbackUrl, error } = await searchParams;
  // NextAuth sends people here with `callbackUrl`; our own links use `next`.
  const to = next ?? callbackUrl;
  return (
    <AuthForm
      mode="login"
      next={typeof to === "string" ? to : ""}
      google={googleEnabled}
      failed={Boolean(error)}
    />
  );
}

import { googleEnabled } from "@/auth-options";
import { AuthForm } from "@/components/auth/AuthForm";
import { pageTitle } from "@/lib/brand";

export const metadata = { title: pageTitle("Create an account") };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthForm
      mode="register"
      next={typeof next === "string" ? next : ""}
      google={googleEnabled}
    />
  );
}

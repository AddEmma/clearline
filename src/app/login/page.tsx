import { redirect } from "next/navigation";
import { LoginView } from "@/components/LoginView";
import {
  getAllowedEmailDomain,
  getCurrentSession,
  isGoogleOAuthConfigured,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getCurrentSession();
  if (session) {
    redirect("/");
  }

  const params = await searchParams;
  return (
    <LoginView
      googleOAuthEnabled={isGoogleOAuthConfigured()}
      allowedDomain={getAllowedEmailDomain()}
      initialError={params.error}
    />
  );
}

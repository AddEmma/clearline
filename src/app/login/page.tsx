import { redirect } from "next/navigation";
import { LoginView } from "@/components/LoginView";
import {
  getAllowedEmailDomain,
  getCurrentSession,
  isGoogleOAuthConfigured,
  sanitizeRelativeNextPath,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const safeNext = sanitizeRelativeNextPath(params.next);
  const session = await getCurrentSession();
  if (session) {
    redirect(safeNext);
  }

  return (
    <LoginView
      googleOAuthEnabled={isGoogleOAuthConfigured()}
      allowedDomain={getAllowedEmailDomain()}
      initialError={params.error}
      nextPath={safeNext}
    />
  );
}

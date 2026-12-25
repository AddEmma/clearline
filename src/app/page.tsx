import { redirect } from "next/navigation";
import { RequestTrackerApp } from "@/components/RequestTrackerApp";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser } from "@/lib/db";
import { buildCounts, getAllRequestsData } from "@/lib/queries";
import { canViewAllTeams, isRequestVisibleToPersona } from "@/lib/rules";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ request?: string }>;
}) {
  const user = await getCurrentSession();
  if (!user) {
    const params = await searchParams;
    const reqId = typeof params.request === "string" ? params.request.trim() : "";
    if (reqId && /^[A-Za-z0-9_-]{1,20}$/.test(reqId)) {
      const next = `/?request=${encodeURIComponent(reqId)}`;
      redirect(`/login?next=${encodeURIComponent(next)}`);
    }
    redirect("/login");
  }

  const { requests, today } = await getAllRequestsData(await getDbForUser(user));
  const visibleRequests = canViewAllTeams(user.role)
    ? requests
    : requests.filter((r) => isRequestVisibleToPersona(r, user));

  return (
    <RequestTrackerApp
      currentUser={user}
      initialRequests={visibleRequests}
      initialCounts={buildCounts(visibleRequests)}
      initialToday={today}
    />
  );
}

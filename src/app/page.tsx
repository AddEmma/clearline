import { redirect } from "next/navigation";
import { RequestTrackerApp } from "@/components/RequestTrackerApp";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser } from "@/lib/db";
import { buildCounts, getAllRequestsData } from "@/lib/queries";
import { canViewAllTeams, isRequestVisibleToPersona } from "@/lib/rules";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentSession();
  if (!user) {
    redirect("/login");
  }

  const { requests, today } = getAllRequestsData(getDbForUser(user));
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

import { RequestTrackerApp } from "@/components/RequestTrackerApp";
import { getAllRequestsData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const { requests, counts, today } = getAllRequestsData();

  return (
    <RequestTrackerApp
      initialRequests={requests}
      initialCounts={counts}
      initialToday={today}
    />
  );
}

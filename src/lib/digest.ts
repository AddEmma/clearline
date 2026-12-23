import { formatShortDate, formatTimingSummary, isOpenStatus } from "./rules";
import type { RequestRecord, TeamName } from "./types";

export type DigestFormat = "email" | "markdown";
export type DigestWindowDays = 7 | 14 | 30 | 365;

export interface DigestStats {
  shipped: number;
  shifted: number;
  active: number;
  needsAttention: number;
  upcomingReviews: number;
}

export interface DigestResult {
  subject: string;
  body: string;
  stats: DigestStats;
}

function subtractDaysIso(todayIso: string, days: number): string {
  const m = todayIso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "1970-01-01";
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function buildRequestUrl(id: string, origin?: string): string | null {
  if (!origin) return null;
  return `${origin.replace(/\/+$/, "")}/?request=${encodeURIComponent(id)}`;
}

function formatId(id: string, format: DigestFormat, origin?: string): string {
  const url = buildRequestUrl(id, origin);
  if (format === "markdown" && url) return `[${id}](${url})`;
  return id;
}

function isShiftUpdate(fromRaw: string, toRaw: string): boolean {
  const from = fromRaw.trim();
  const to = toRaw.trim();
  if (!from || !to || from === to || from === "—" || to === "Delivered") {
    return false;
  }
  const fromEst = from.startsWith("Estimate:");
  const fromComm = from.startsWith("Committed:");
  const toEst = to.startsWith("Estimate:");
  const toComm = to.startsWith("Committed:");
  const toNotEst = to.toLowerCase() === "not estimated";
  if (fromEst && toComm) return false;
  return (fromEst || fromComm) && (toEst || toComm || toNotEst);
}

export function buildUpdateDigest(
  requests: RequestRecord[],
  options: {
    team: "All" | TeamName;
    windowDays: DigestWindowDays;
    fromDate?: string;
    toDate?: string;
    today: string;
    format: DigestFormat;
    origin?: string;
  }
): DigestResult {
  const { team, windowDays, fromDate, toDate, today, format, origin } = options;
  const scoped =
    team === "All" ? requests : requests.filter((r) => r.team === team);

  const hasCustomRange = Boolean(fromDate?.trim() || toDate?.trim());
  const cleanFrom = fromDate?.trim() || "";
  const cleanTo = toDate?.trim() || "";
  const startDate = hasCustomRange
    ? cleanFrom || "0000-01-01"
    : windowDays >= 365
      ? "0000-01-01"
      : subtractDaysIso(today, windowDays);
  const endDate = hasCustomRange ? cleanTo || "9999-12-31" : "9999-12-31";
  const inRange = (dateStr: string) => {
    const d = dateStr.slice(0, 10);
    return d >= startDate && d <= endDate;
  };

  const windowLabel = hasCustomRange
    ? cleanFrom && cleanTo
      ? cleanFrom === cleanTo
        ? formatShortDate(cleanFrom)
        : `${formatShortDate(cleanFrom)} – ${formatShortDate(cleanTo)}`
      : cleanFrom
        ? `Since ${formatShortDate(cleanFrom)}`
        : `Through ${formatShortDate(cleanTo)}`
    : windowDays >= 365
      ? "All time"
      : `Last ${windowDays} days`;
  const scopeLabel = team === "All" ? "All Teams" : `${team} Team`;

  const shipped = scoped
    .filter(
      (r) =>
        r.status === "Done" &&
        inRange(r.releasedAt ?? r.latestUpdateAt ?? r.updatedAt)
    )
    .sort((a, b) =>
      (b.releasedAt ?? b.latestUpdateAt).localeCompare(
        a.releasedAt ?? a.latestUpdateAt
      )
    );

  const shifted: Array<{
    req: RequestRecord;
    from: string;
    to: string;
    date: string;
    reason: string;
    displacedById: string | null;
  }> = [];

  for (const r of scoped) {
    const matchedUpdates = [...r.updates]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((u) => {
        if (u.actionType === "submitted" || !inRange(u.createdAt)) return false;
        const t = u.changes.find((c) => c.field === "Timing");
        const d = u.changes.find((c) => c.field === "Displaced by");
        return Boolean(
          (t && isShiftUpdate(t.from, t.to)) ||
            (d && d.to && d.to !== "None" && d.to !== "—")
        );
      });

    if (matchedUpdates.length > 0) {
      for (const matchedUpdate of matchedUpdates) {
        const t = matchedUpdate.changes.find((c) => c.field === "Timing");
        const d = matchedUpdate.changes.find((c) => c.field === "Displaced by");
        shifted.push({
          req: r,
          from: t?.from ?? "Previous priority",
          to: t?.to ?? r.status,
          date: matchedUpdate.createdAt,
          reason: matchedUpdate.reason,
          displacedById:
            d && d.to && d.to !== "None" && d.to !== "—"
              ? d.to.trim()
              : r.displacedById,
        });
      }
    } else if (r.displacedById && inRange(r.latestUpdateAt)) {
      shifted.push({
        req: r,
        from: "Previous schedule",
        to: formatTimingSummary(r),
        date: r.latestUpdateAt,
        reason: r.latestUpdateSummary,
        displacedById: r.displacedById,
      });
    }
  }

  const active = scoped
    .filter((r) => r.status === "In progress" || r.status === "Planned")
    .sort((a, b) => {
      const aComm = a.timingType === "committed" ? 0 : 1;
      const bComm = b.timingType === "committed" ? 0 : 1;
      if (aComm !== bComm) return aComm - bComm;
      return a.status === "In progress" ? -1 : b.status === "In progress" ? 1 : 0;
    });

  const attention = scoped.filter((r) => isOpenStatus(r.status) && r.needsUpdate);
  const upcomingReviews = scoped
    .filter(
      (r) =>
        isOpenStatus(r.status) &&
        r.timingType === "not_estimated" &&
        !r.needsUpdate &&
        Boolean(r.nextReviewDate) &&
        (r.nextReviewDate as string) >= today
    )
    .sort((a, b) =>
      (a.nextReviewDate as string).localeCompare(b.nextReviewDate as string)
    );

  const subject = `Vitara — Request Tracker Update (${scopeLabel}, ${formatShortDate(today)})`;

  const lines: string[] = [];
  const h = (title: string) => {
    if (format === "markdown") return `## ${title}`;
    return `${title}\n${"─".repeat(title.length)}`;
  };
  const bullet = (text: string) => `- ${text}`;

  if (format === "markdown") {
    lines.push(`# ${subject}`);
    lines.push(`_Timeframe: ${windowLabel} · Scope: ${scopeLabel}_`);
  } else {
    lines.push(`Subject: ${subject}`);
    lines.push(`Timeframe: ${windowLabel} | Scope: ${scopeLabel}`);
  }
  lines.push("");

  // Section 1: Shipped
  lines.push(h(`Shipped / Live (${shipped.length})`));
  if (shipped.length === 0) {
    lines.push(bullet(`No releases recorded for ${windowLabel}.`));
  } else {
    for (const r of shipped) {
      lines.push(
        bullet(
          `${formatId(r.id, format, origin)} — ${r.title} (${r.team}) · Live ${formatShortDate(r.releasedAt ?? r.latestUpdateAt)}`
        )
      );
    }
  }
  lines.push("");

  // Section 2: Shifts & Displacements
  lines.push(h(`Priority & Timing Shifts (${shifted.length})`));
  if (shifted.length === 0) {
    lines.push(bullet(`No timing or priority shifts recorded for ${windowLabel}.`));
  } else {
    for (const s of shifted) {
      const displacedNote = s.displacedById
        ? ` [Prioritized behind ${formatId(s.displacedById, format, origin)}]`
        : "";
      lines.push(
        bullet(
          `${formatId(s.req.id, format, origin)} — ${s.req.title}: ${s.from} → ${s.to}${displacedNote}`
        )
      );
      lines.push(`  Reason (${formatShortDate(s.date)}): ${s.reason}`);
    }
  }
  lines.push("");

  // Section 3: Committed & In Progress
  lines.push(h(`Committed & Active Work (${active.length})`));
  if (active.length === 0) {
    lines.push(bullet("No planned or in-progress requests in this scope."));
  } else {
    for (const r of active) {
      lines.push(
        bullet(
          `${formatId(r.id, format, origin)} — ${r.title} [${r.status}] · ${formatTimingSummary(r)}`
        )
      );
    }
  }
  lines.push("");

  // Section 4: Upcoming Reviews & Needs Attention
  lines.push(
    h(
      `Needs Attention (${attention.length}) & Upcoming Reviews (${upcomingReviews.length})`
    )
  );
  if (attention.length === 0 && upcomingReviews.length === 0) {
    lines.push(bullet("All open requests have current estimates or scheduled reviews."));
  } else {
    for (const r of attention) {
      lines.push(
        bullet(
          `[Needs update] ${formatId(r.id, format, origin)} — ${r.title}: ${r.needsUpdateReason ?? "Review required"}`
        )
      );
    }
    for (const r of upcomingReviews) {
      lines.push(
        bullet(
          `[Next review: ${r.nextReviewLabel}] ${formatId(r.id, format, origin)} — ${r.title}`
        )
      );
    }
  }

  lines.push("");
  if (format === "markdown") {
    lines.push("---");
    lines.push("_Generated by Vitara — Request Tracker — Committed dates are always labelled separately from provisional estimates._");
  } else {
    lines.push("Generated by Vitara — Request Tracker — Committed dates are always labelled separately from provisional estimates.");
  }

  return {
    subject,
    body: lines.join("\n"),
    stats: {
      shipped: shipped.length,
      shifted: shifted.length,
      active: active.length,
      needsAttention: attention.length,
      upcomingReviews: upcomingReviews.length,
    },
  };
}

export function formatRequestStatusCard(
  request: RequestRecord,
  origin?: string
): string {
  const url = buildRequestUrl(request.id, origin);
  const lines = [
    `${request.id} — ${request.title}`,
    `Team: ${request.team} · Status: ${request.status} · Priority: ${request.priority}`,
    `Timing: ${formatTimingSummary(request)}`,
  ];

  if (request.displacedById) {
    lines.push(`Prioritized behind: ${request.displacedById}`);
  }

  if (request.complianceStatus !== "none") {
    lines.push(`Compliance: ${request.complianceStatus}`);
  }

  lines.push(
    `Latest update (${formatShortDate(request.latestUpdateAt)}): ${request.latestUpdateSummary}`
  );

  if (url) {
    lines.push(`Link: ${url}`);
  }

  return lines.join("\n");
}

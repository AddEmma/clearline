import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_SUCCESS_TARGETS, type SuccessTargets } from "@/lib/analytics";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser, type DbClient } from "@/lib/db";

export const dynamic = "force-dynamic";

const META_KEY = "success_targets_v1";

const targetsSchema = z.object({
  timingCoverageTargetPct: z.number().int().min(50).max(100),
  reasonCoverageTargetPct: z.number().int().min(50).max(100),
  medianTriageTargetDays: z.number().int().min(1).max(60),
  weeklyFollowupsBaseline: z.number().int().min(0).max(500).nullable(),
  weeklyFollowupsTarget: z.number().int().min(0).max(500).nullable(),
});

async function readTargets(db: DbClient): Promise<SuccessTargets> {
  const row = await db.queryOne<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ? LIMIT 1",
    [META_KEY]
  );

  if (!row?.value) return { ...DEFAULT_SUCCESS_TARGETS };
  try {
    const parsed = JSON.parse(row.value) as Partial<SuccessTargets>;
    return {
      timingCoverageTargetPct:
        typeof parsed.timingCoverageTargetPct === "number"
          ? parsed.timingCoverageTargetPct
          : DEFAULT_SUCCESS_TARGETS.timingCoverageTargetPct,
      reasonCoverageTargetPct:
        typeof parsed.reasonCoverageTargetPct === "number"
          ? parsed.reasonCoverageTargetPct
          : DEFAULT_SUCCESS_TARGETS.reasonCoverageTargetPct,
      medianTriageTargetDays:
        typeof parsed.medianTriageTargetDays === "number"
          ? parsed.medianTriageTargetDays
          : DEFAULT_SUCCESS_TARGETS.medianTriageTargetDays,
      weeklyFollowupsBaseline:
        typeof parsed.weeklyFollowupsBaseline === "number"
          ? parsed.weeklyFollowupsBaseline
          : null,
      weeklyFollowupsTarget:
        typeof parsed.weeklyFollowupsTarget === "number"
          ? parsed.weeklyFollowupsTarget
          : null,
      updatedAt:
        typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
      updatedBy:
        typeof parsed.updatedBy === "string" ? parsed.updatedBy : null,
    };
  } catch {
    return { ...DEFAULT_SUCCESS_TARGETS };
  }
}

export async function GET() {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const targets = await readTargets(await getDbForUser(user));
    return NextResponse.json({ targets });
  } catch (err) {
    console.error("GET /api/analytics/targets failed:", err);
    return NextResponse.json(
      { error: "Failed to load success targets." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    if (user.role !== "product") {
      return NextResponse.json(
        { error: "Only Product Team members can update success targets." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = targetsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid success target values.",
        },
        { status: 400 }
      );
    }

    const nextTargets: SuccessTargets = {
      ...parsed.data,
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: user.name,
    };

    const db = await getDbForUser(user);
    await db.execute(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [META_KEY, JSON.stringify(nextTargets)]
    );

    return NextResponse.json({ targets: nextTargets });
  } catch (err) {
    console.error("PATCH /api/analytics/targets failed:", err);
    return NextResponse.json(
      { error: "Failed to save success targets." },
      { status: 500 }
    );
  }
}

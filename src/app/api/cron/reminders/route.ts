import { NextResponse } from "next/server";
import { env } from "@/server/env";
import { sendDailyDigests } from "@/server/reminders";

export const dynamic = "force-dynamic";

/** Täglicher Cron Job (vercel.json): Erinnerungen per E-Mail (R07, R08). */
export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await sendDailyDigests();
  return NextResponse.json({ ok: true, count: result.length, result });
}

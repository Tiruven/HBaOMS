// app/api/auto-close-trips/route.ts
// Automatically closes past scheduled/pending/in-progress excursion trips to Completed (v8).

import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/staffAuth";
import { runAutoCloseTrips } from "@/lib/tripLifecycle";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = getServiceSupabase();
  const result = await runAutoCloseTrips(supabase);
  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }
  return NextResponse.json(result);
}

export async function POST() {
  const supabase = getServiceSupabase();
  const result = await runAutoCloseTrips(supabase);
  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }
  return NextResponse.json(result);
}

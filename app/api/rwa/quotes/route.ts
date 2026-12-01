import { NextRequest, NextResponse } from "next/server";
import { isRwaId, loadRwaQuotes } from "@/lib/rwa";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ids = (request.nextUrl.searchParams.get("ids") || "")
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter(isRwaId)
    .slice(0, 24);
  if (!ids.length) return NextResponse.json({ quotes: [] });
  try {
    const quotes = await loadRwaQuotes(ids);
    return NextResponse.json({ quotes });
  } catch {
    return NextResponse.json({ quotes: [] });
  }
}

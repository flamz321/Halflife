import { NextRequest, NextResponse } from "next/server";
import { searchSolanaPools } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 80) return NextResponse.json({ pools: [] });
  try {
    const pools = await searchSolanaPools(q);
    return NextResponse.json({ pools });
  } catch {
    return NextResponse.json({ pools: [] });
  }
}

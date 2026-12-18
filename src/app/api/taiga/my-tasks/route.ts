import { NextResponse } from "next/server";
import { withTaigaSession } from "@/lib/route-helpers";

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  const includeClosed = url.searchParams.get("include_closed") === "true";

  return withTaigaSession(async ({ client, session }) => {
    const tasks = await client.listTasks({
      assigned_to: session.userId,
      status__is_closed: includeClosed ? undefined : false,
    });
    return NextResponse.json({ tasks });
  });
}

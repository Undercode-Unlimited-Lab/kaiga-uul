import { NextResponse } from "next/server";
import { withTaigaSession } from "@/lib/route-helpers";

export async function GET(
  _req: Request,
  context: { params: Promise<{ taskId: string }> }
): Promise<NextResponse> {
  const { taskId } = await context.params;
  const id = Number(taskId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "taskId tidak valid." }, { status: 400 });
  }

  return withTaigaSession(async ({ client }) => {
    const attrs = await client.getTaskCustomAttributes(id);
    return NextResponse.json(attrs);
  });
}

import { NextResponse } from "next/server";
import { withTaigaSession } from "@/lib/route-helpers";

export async function GET(
  _req: Request,
  context: { params: Promise<{ epicId: string }> }
): Promise<NextResponse> {
  const { epicId } = await context.params;
  const id = Number(epicId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "epicId tidak valid." }, { status: 400 });
  }

  return withTaigaSession(async ({ client }) => {
    const stories = await client.listUserStories({
      epic: id,
      include_tasks: true,
      order_by: "epic_order",
    });
    return NextResponse.json({ stories });
  });
}

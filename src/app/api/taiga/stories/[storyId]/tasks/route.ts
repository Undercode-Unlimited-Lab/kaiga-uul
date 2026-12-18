import { NextResponse } from "next/server";
import { withTaigaSession } from "@/lib/route-helpers";

export async function GET(
  req: Request,
  context: { params: Promise<{ storyId: string }> }
): Promise<NextResponse> {
  const { storyId } = await context.params;
  const id = Number(storyId);
  const projectId = Number(new URL(req.url).searchParams.get("project_id"));

  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(projectId) || projectId <= 0) {
    return NextResponse.json({ error: "storyId dan project_id wajib valid." }, { status: 400 });
  }

  return withTaigaSession(async ({ client }) => {
    const tasks = await client.listTasks({
      project: projectId,
      user_story: id,
      order_by: "us_order",
    });
    return NextResponse.json({ tasks });
  });
}

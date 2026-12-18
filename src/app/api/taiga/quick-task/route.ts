import { NextResponse } from "next/server";
import { cleanAttributes, withTaigaSession } from "@/lib/route-helpers";
import { quickTaskSchema } from "@/lib/schemas";

export async function POST(req: Request): Promise<NextResponse> {
  return withTaigaSession(async ({ client, session }) => {
    const body = quickTaskSchema.parse(await req.json());
    const created = await client.createTask({
      project: body.project,
      user_story: body.user_story,
      subject: body.subject,
      status: body.status,
      assigned_to: body.assign_to_me ? session.userId : null,
    });

    const attrs = cleanAttributes(body.attributes_values);
    let customAttributes = null;
    if (Object.keys(attrs).length > 0) {
      const current = await client.getTaskCustomAttributes(created.id);
      customAttributes = await client.updateTaskCustomAttributes(
        created.id,
        attrs,
        current.version ?? 1
      );
    }

    return NextResponse.json({ task: created, customAttributes }, { status: 201 });
  });
}

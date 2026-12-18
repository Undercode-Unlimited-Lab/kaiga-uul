import { NextResponse } from "next/server";
import { cleanAttributes, withTaigaSession } from "@/lib/route-helpers";
import { updateTaskSchema } from "@/lib/schemas";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ taskId: string }> }
): Promise<NextResponse> {
  const { taskId } = await context.params;
  const id = Number(taskId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "taskId tidak valid." }, { status: 400 });
  }

  return withTaigaSession(async ({ client }) => {
    const body = updateTaskSchema.parse(await req.json());
    const fields: { subject?: string; status?: number; assigned_to?: number | null } = {};
    if (body.subject !== undefined) fields.subject = body.subject;
    if (body.status !== undefined) fields.status = body.status;
    if (body.assigned_to !== undefined) fields.assigned_to = body.assigned_to;

    const updatedTask =
      Object.keys(fields).length > 0 ? await client.updateTask(id, body.version, fields) : null;

    let customAttributes = null;
    if (body.attributes_values !== undefined) {
      const attrs = cleanAttributes(body.attributes_values);
      let attrVersion = body.attributes_version;
      if (attrVersion === undefined) {
        const current = await client.getTaskCustomAttributes(id);
        attrVersion = current.version ?? 1;
      }
      customAttributes = await client.updateTaskCustomAttributes(id, attrs, attrVersion);
    }

    return NextResponse.json({ task: updatedTask, customAttributes });
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ taskId: string }> }
): Promise<NextResponse> {
  const { taskId } = await context.params;
  const id = Number(taskId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "taskId tidak valid." }, { status: 400 });
  }

  return withTaigaSession(async ({ client }) => {
    await client.deleteTask(id);
    return NextResponse.json({ deleted: true, id });
  });
}

import { NextResponse } from "next/server";
import { withTaigaSession } from "@/lib/route-helpers";

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  const projectId = Number(url.searchParams.get("project_id"));
  const q = (url.searchParams.get("q") || "").trim();

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return NextResponse.json({ error: "project_id wajib berupa angka positif." }, { status: 400 });
  }
  if (!q) {
    return NextResponse.json({ error: "Parameter pencarian q wajib diisi." }, { status: 400 });
  }

  return withTaigaSession(async ({ client }) => {
    const result = await client.search(projectId, q);
    return NextResponse.json(result);
  });
}

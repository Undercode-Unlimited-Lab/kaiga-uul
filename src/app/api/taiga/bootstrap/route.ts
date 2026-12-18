import { NextResponse } from "next/server";
import { withTaigaSession } from "@/lib/route-helpers";

export async function GET(): Promise<NextResponse> {
  return withTaigaSession(async ({ client, session }) => {
    const projects = await client.listProjects(session.userId);
    const detailed = await Promise.all(
      projects.map((p) => (p.slug ? client.getProjectBySlug(p.slug) : Promise.resolve(p)))
    );
    return NextResponse.json({ userId: session.userId, projects: detailed });
  });
}

import { NextResponse } from "next/server";
import { loginSchema } from "@/lib/schemas";
import { clearSessionCookie, getSession, setSessionCookie } from "@/lib/session";
import { handleRouteError } from "@/lib/route-helpers";
import { TaigaClient } from "@/lib/taiga-client";

export async function GET(): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }
  return NextResponse.json({ authenticated: true, userId: session.userId }, { status: 200 });
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const raw = await req.json();
    const { authToken, userId } = loginSchema.parse(raw);

    // Verify token and userId directly against Taiga before storing session cookie.
    const client = new TaigaClient(authToken);
    const projects = await client.listProjects(userId);

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      new URL(req.url).protocol === "https:";
    await setSessionCookie({ authToken, userId }, isHttps);
    return NextResponse.json({
      authenticated: true,
      userId,
      projectCount: projects.length,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(): Promise<NextResponse> {
  await clearSessionCookie();
  return NextResponse.json({ authenticated: false });
}

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { clearSessionCookie, getSession, type SessionData } from "./session";
import { TaigaApiError, TaigaClient } from "./taiga-client";
export { cleanAttributes } from "./utils";

export async function withTaigaSession(
  handler: (ctx: { client: TaigaClient; session: SessionData }) => Promise<NextResponse>
): Promise<NextResponse> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak ditemukan. Silakan login terlebih dahulu." }, { status: 401 });
  }
  const client = new TaigaClient(session.authToken);
  try {
    return await handler({ client, session });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function handleRouteError(err: unknown): Promise<NextResponse> {
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: err.issues[0]?.message || "Data input tidak valid." },
      { status: 400 }
    );
  }
  if (err instanceof TaigaApiError) {
    if (err.status === 401) {
      await clearSessionCookie();
    }
    const status = err.status >= 400 && err.status < 600 ? err.status : 502;
    return NextResponse.json({ error: err.message, details: err.payload }, { status });
  }
  const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
  return NextResponse.json({ error: message }, { status: 500 });
}

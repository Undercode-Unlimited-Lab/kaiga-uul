import { cookies } from "next/headers";
import { sealSession, unsealSession, type SessionData } from "./session-crypto";

export type { SessionData };

const COOKIE_NAME = "taiga_quick_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  return unsealSession(raw);
}

export async function setSessionCookie(data: SessionData, isSecure = false): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, sealSession(data), {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

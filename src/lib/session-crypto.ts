import crypto from "node:crypto";

export interface SessionData {
  authToken: string;
  userId: number;
}

function getEncryptionKey(): Buffer {
  // shortcut: falls back to a deterministic dev secret when SESSION_SECRET is unset; set SESSION_SECRET in .env.local for deployment.
  const secret = process.env.SESSION_SECRET || "dev-only-taiga-quick-session-secret";
  return crypto.createHash("sha256").update(secret).digest();
}

export function sealSession(data: SessionData): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(data), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function unsealSession(token: string): SessionData | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted) as Partial<SessionData>;
    if (typeof parsed.authToken !== "string" || !parsed.authToken || typeof parsed.userId !== "number") {
      return null;
    }
    return { authToken: parsed.authToken, userId: parsed.userId };
  } catch {
    return null;
  }
}

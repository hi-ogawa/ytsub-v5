import { sign, unsign } from "@orpc/server/helpers";
import { env } from "cloudflare:workers";

export async function createSessionToken(
  userId: number,
  expiresInDays = 30,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + expiresInDays * 86400;
  return sign(`${userId}:${exp}`, env.AUTH_SECRET);
}

/** Verify a signed session token, returning userId if valid */
export async function verifySessionToken(
  token: string,
): Promise<number | undefined> {
  const payload = await unsign(token, env.AUTH_SECRET);
  if (!payload) {
    return;
  }
  const [userIdStr, expStr] = payload.split(":");
  const userId = Number(userIdStr);
  const exp = Number(expStr);
  if (userId && exp >= Date.now() / 1000) {
    return userId;
  }
}

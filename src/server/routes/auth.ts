import { ORPCError } from "@orpc/server";
import { deleteCookie, getCookie, setCookie } from "@orpc/server/helpers";
import { eq } from "drizzle-orm";
import z from "zod";
import { isTimeZone } from "../../utils/time-zone.ts";
import {
  createSessionToken,
  hashPassword,
  pub,
  verifyPassword,
  verifySessionToken,
} from "../auth.ts";
import { db } from "../db.ts";
import { users } from "../schema.ts";

const SESSION_MAX_AGE = 30 * 86400;

/** The browser's IANA time zone, which places the user's study day for reviews */
const timeZoneSchema = z.string().refine(isTimeZone).optional();

// A well-formed "salt:hash" with real sizes, so verifyPassword runs the full PBKDF2
const DUMMY_PASSWORD_HASH = `${"0".repeat(32)}:${"0".repeat(64)}`;

export const authRouter = pub.router({
  register: pub
    .input(
      z.object({
        username: z.string().min(3).max(50),
        password: z.string().min(8).max(256),
        timeZone: timeZoneSchema,
      }),
    )
    .handler(async ({ input, context }) => {
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, input.username))
        .get();
      if (existing) {
        throw new ORPCError("CONFLICT", {
          message: "Username already taken",
        });
      }

      const passwordHash = await hashPassword(input.password);
      const [user] = await db
        .insert(users)
        .values({
          username: input.username,
          passwordHash,
          timeZone: input.timeZone,
        })
        .returning({ id: users.id });

      const token = await createSessionToken(user.id);
      setCookie(context.resHeaders, "session", token, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: SESSION_MAX_AGE,
      });
      return { ok: true, token };
    }),

  login: pub
    .input(
      z.object({
        username: z.string().max(50),
        password: z.string().max(256),
        timeZone: timeZoneSchema,
      }),
    )
    .handler(async ({ input, context }) => {
      const user = await db
        .select({ id: users.id, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.username, input.username))
        .get();

      // Always hash to prevent timing-based user enumeration
      const valid = await verifyPassword(
        input.password,
        user?.passwordHash ?? DUMMY_PASSWORD_HASH,
      );
      if (!user || !valid) {
        throw new ORPCError("UNAUTHORIZED");
      }

      if (input.timeZone) {
        await db
          .update(users)
          .set({ timeZone: input.timeZone })
          .where(eq(users.id, user.id));
      }

      const token = await createSessionToken(user.id);
      setCookie(context.resHeaders, "session", token, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: SESSION_MAX_AGE,
      });
      return { ok: true, token };
    }),

  logout: pub.handler(async ({ context }) => {
    deleteCookie(context.resHeaders, "session");
    return { ok: true };
  }),

  check: pub.handler(async ({ context }) => {
    if (!context.reqHeaders) {
      return { authenticated: false };
    }
    const cookie = getCookie(context.reqHeaders, "session");
    const auth = context.reqHeaders.get("authorization");
    const token =
      cookie ?? (auth?.startsWith("Bearer ") ? auth.slice(7) : undefined);
    if (!token) {
      return { authenticated: false };
    }
    const userId = await verifySessionToken(token);
    return { authenticated: !!userId };
  }),
});

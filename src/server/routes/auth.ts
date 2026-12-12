import { ORPCError } from "@orpc/server";
import { deleteCookie, getCookie, setCookie } from "@orpc/server/helpers";
import { eq } from "drizzle-orm";
import z from "zod";
import { hashPassword, verifyPassword } from "../../utils/password.ts";
import { createSessionToken, pub, verifySessionToken } from "../lib/auth.ts";
import { db } from "../lib/db.ts";
import { usersTable } from "../lib/schema.ts";

const SESSION_MAX_AGE = 30 * 86400;

// A well-formed "salt:hash" with real sizes, so verifyPassword runs the full PBKDF2
const DUMMY_PASSWORD_HASH = `${"0".repeat(32)}:${"0".repeat(64)}`;

export const authRouter = pub.router({
  register: pub
    .route({
      description:
        "Creates a user and logs in as them, returning `{ ok, token }` as `auth/login` does. A taken username gets `CONFLICT`.",
    })
    .input(
      z.object({
        username: z.string().min(3).max(50),
        password: z.string().min(8).max(256),
      }),
    )
    .handler(async ({ input, context }) => {
      const existing = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.username, input.username))
        .get();
      if (existing) {
        throw new ORPCError("CONFLICT", {
          message: "Username already taken",
        });
      }

      const passwordHash = await hashPassword(input.password);
      const [user] = await db
        .insert(usersTable)
        .values({ username: input.username, passwordHash })
        .returning({ id: usersTable.id });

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
    .route({
      description:
        "Returns `{ ok, token }`. Later calls send the token as `Authorization: Bearer <token>`, and it lasts 30 days. The response also sets a `session` cookie with the same token, URL-encoded.",
    })
    .input(
      z.object({
        username: z.string().max(50),
        password: z.string().max(256),
      }),
    )
    .handler(async ({ input, context }) => {
      const user = await db
        .select({ id: usersTable.id, passwordHash: usersTable.passwordHash })
        .from(usersTable)
        .where(eq(usersTable.username, input.username))
        .get();

      // Always hash to prevent timing-based user enumeration
      const valid = await verifyPassword(
        input.password,
        user?.passwordHash ?? DUMMY_PASSWORD_HASH,
      );
      if (!user || !valid) {
        throw new ORPCError("UNAUTHORIZED");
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

  logout: pub
    .route({
      description:
        "Clears the `session` cookie. A bearer token stays valid until it expires.",
    })
    .handler(async ({ context }) => {
      deleteCookie(context.resHeaders, "session");
      return { ok: true };
    }),

  check: pub
    .route({
      description:
        "Returns `{ authenticated }`, which says whether the request's session cookie or bearer token is valid.",
    })
    .handler(async ({ context }) => {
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

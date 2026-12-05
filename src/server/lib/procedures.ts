import { ORPCError, os } from "@orpc/server";
import { getCookie } from "@orpc/server/helpers";
import type {
  RequestHeadersPluginContext,
  ResponseHeadersPluginContext,
} from "@orpc/server/plugins";
import { verifySessionToken } from "./auth.ts";

interface AuthContext
  extends RequestHeadersPluginContext, ResponseHeadersPluginContext {}

/** Public base — has request/response headers from plugins but no auth check */
export const pub = os.$context<AuthContext>();

/** Auth middleware — verifies session cookie or bearer token, extracts userId */
const requireAuth = pub.middleware(async ({ context, next }) => {
  if (context.reqHeaders) {
    const token = getToken(context.reqHeaders);
    if (token) {
      const userId = await verifySessionToken(token);
      if (userId) {
        return next({ context: { userId } });
      }
    }
  }

  throw new ORPCError("UNAUTHORIZED");
});

/** Protected base — requires valid session, provides userId in context */
export const authed = pub.use(requireAuth);

/** Extract token from cookie or Authorization header */
function getToken(headers: Headers): string | undefined {
  const cookie = getCookie(headers, "session");
  if (cookie) {
    return cookie;
  }
  const auth = headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    return auth.slice(7);
  }
}

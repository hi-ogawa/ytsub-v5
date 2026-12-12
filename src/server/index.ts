import { RPCHandler } from "@orpc/server/fetch";
import {
  CORSPlugin,
  RequestHeadersPlugin,
  ResponseHeadersPlugin,
} from "@orpc/server/plugins";
import { formatApiReference } from "./lib/api-reference.ts";
import { router } from "./rpc.ts";

const handler = new RPCHandler(router, {
  plugins: [
    new RequestHeadersPlugin(),
    new ResponseHeadersPlugin(),
    new CORSPlugin({ origin: "*" }),
  ],
  interceptors: [
    async (options) => {
      try {
        return await options.next();
      } catch (error) {
        console.error(error);
        throw error;
      }
    },
  ],
});

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/_reference") {
      return new Response(formatApiReference(router), {
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    }

    if (url.pathname.startsWith("/api")) {
      const { response } = await handler.handle(request, {
        prefix: "/api",
        context: {},
      });
      if (response) {
        return response;
      }
    }

    return new Response("Not found", { status: 404 });
  },
};

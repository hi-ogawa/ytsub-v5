import { useQueryClient } from "@tanstack/react-query";
import { orpc } from "../../lib/rpc-client.ts";
import { serverDeckSource } from "../../lib/server-deck-source.ts";
import { chromeStorage } from "../lib/chrome-storage.ts";

/** Keeps the session token in `chrome.storage`, which the RPC client sends */
export function useAuth() {
  const queryClient = useQueryClient();

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.auth.check.key() }),
      queryClient.invalidateQueries({
        queryKey: chromeStorage.queryOptions("username").queryKey,
      }),
    ]);
  }

  return {
    async saveToken({ token, username }: { token: string; username: string }) {
      await chromeStorage.set({ "session-token": token, username });
      await refresh();
    },
    async logout() {
      await orpc.auth.logout.call({});
      await chromeStorage.remove(["session-token", "username"]);
      await refresh();
      // The deck pages' queries are keyed by their source's method names
      queryClient.removeQueries({
        predicate: ({ queryKey: [name] }) =>
          typeof name === "string" && name in serverDeckSource,
      });
    },
  };
}

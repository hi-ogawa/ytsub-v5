import { ORPCError } from "@orpc/client";
import {
  MutationCache,
  QueryClient,
  type QueryClientConfig,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { assertTypeEqual } from "../utils/type-assert.ts";

// https://tanstack.com/query/latest/docs/framework/react/typescript#registering-global-meta
declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      toastOnError?: boolean;
    };
  }
}

export function createAppQueryClient(options?: QueryClientConfig) {
  return new QueryClient({
    ...options,
    defaultOptions: {
      ...options?.defaultOptions,
      queries: {
        // A 4xx answer stays the same on a retry, so its error shows at once.
        // Other errors keep React Query's default of three retries.
        retry: (failureCount, error) =>
          !(error instanceof ORPCError && error.status < 500) &&
          failureCount < 3,
        ...options?.defaultOptions?.queries,
      },
    },
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        // verify the Register augmentation above is applied
        assertTypeEqual<
          typeof mutation.meta,
          { toastOnError?: boolean } | undefined
        >(true);

        if (mutation.meta?.toastOnError === false) {
          return;
        }
        toast.error(error.message || "Something went wrong");
      },
    }),
  });
}

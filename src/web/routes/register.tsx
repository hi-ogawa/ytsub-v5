import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router";
import { LoginForm } from "../../components/login-form.tsx";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import { orpc } from "../../lib/rpc-client.ts";
import { MarketingPanel } from "../components/marketing-panel.tsx";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function RegisterPage({ storage }: { storage: CaptionStorage }) {
  const mutation = useMutation(
    orpc.auth.register.mutationOptions({
      onSuccess: () => {
        window.location.href = "/";
      },
      meta: { toastOnError: false },
    }),
  );

  return (
    <>
      <WebAppHeader homeHref="/" storage={storage} authenticated={false} />
      <main className="flex flex-1 overflow-auto">
        <MarketingPanel />
        <div className="flex flex-1 items-center justify-center px-6">
          <div className="w-full max-w-xs space-y-4">
            <div>
              <h1 className="text-xl font-bold">Sign up</h1>
              <p className="mt-1 text-sm text-muted-foreground lg:hidden">
                Zamak — YouTube dual subs for language learners
              </p>
            </div>
            <LoginForm
              mutation={mutation}
              submitLabel="Sign up"
              errorMessage="Registration failed — username may already be taken"
              footer={
                <p className="text-center text-sm text-muted-foreground">
                  Have an account?{" "}
                  <Link to="/login" className="text-primary underline">
                    Login
                  </Link>
                </p>
              }
            />
          </div>
        </div>
      </main>
    </>
  );
}

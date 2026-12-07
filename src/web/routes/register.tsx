import { AuthPage } from "../../components/auth-page.tsx";
import { orpc } from "../../lib/rpc-client.ts";
import { MarketingPanel } from "../components/marketing-panel.tsx";
import { WebAppHeader } from "../components/web-app-header.tsx";

export function RegisterPage() {
  return (
    <>
      <WebAppHeader homeHref="/" authenticated={false} />
      <AuthPage
        mode="register"
        aside={<MarketingPanel />}
        signIn={async (credentials, { returnPath }) => {
          await orpc.auth.register.call(credentials);
          // A full load runs the root loader again with the new session
          window.location.href = returnPath;
        }}
      />
    </>
  );
}

import { useNavigate } from "react-router";
import { AuthPage } from "../../components/auth-page.tsx";
import { orpc } from "../../lib/rpc-client.ts";
import { ExtensionAppHeader } from "./app-header.tsx";
import { useSession } from "./use-session.ts";

export function ExtensionAuthPage({
  mode,
  serverUrl,
}: {
  mode: "login" | "register";
  serverUrl: string;
}) {
  const navigate = useNavigate();
  const session = useSession();

  return (
    <>
      <ExtensionAppHeader serverUrl={serverUrl} />
      <AuthPage
        mode={mode}
        signIn={async (credentials, { returnPath }) => {
          const { token } = await orpc.auth[mode].call(credentials);
          await session.save({ token, username: credentials.username });
          navigate(returnPath, { replace: true });
        }}
      />
    </>
  );
}

import { useNavigate } from "react-router";
import { AuthPage } from "../../components/auth-page.tsx";
import { orpc } from "../../lib/rpc-client.ts";
import { ExtensionAppHeader } from "../components/app-header.tsx";
import { useSession } from "../components/use-session.ts";

export function RegisterPage({ serverUrl }: { serverUrl: string }) {
  const navigate = useNavigate();
  const session = useSession();

  return (
    <>
      <ExtensionAppHeader serverUrl={serverUrl} />
      <AuthPage
        mode="register"
        onSubmit={async (credentials) => {
          const { token } = await orpc.auth.register.call(credentials);
          await session.save({ token, username: credentials.username });
          navigate("/", { replace: true });
        }}
      />
    </>
  );
}

import { useNavigate } from "react-router";
import { AuthPage } from "../../components/auth-page.tsx";
import { orpc } from "../../lib/rpc-client.ts";
import { ExtensionAppHeader } from "../components/app-header.tsx";
import { useAuth } from "../components/use-auth.ts";

export function RegisterPage({ serverUrl }: { serverUrl: string }) {
  const navigate = useNavigate();
  const auth = useAuth();

  return (
    <>
      <ExtensionAppHeader serverUrl={serverUrl} />
      <AuthPage
        mode="register"
        onSubmit={async (credentials) => {
          const { token } = await orpc.auth.register.call(credentials);
          await auth.saveToken({ token, username: credentials.username });
          navigate("/", { replace: true });
        }}
      />
    </>
  );
}

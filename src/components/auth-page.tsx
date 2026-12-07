import { useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "react-router";
import { LoginForm } from "./login-form.tsx";
import { useReturnPath } from "./require-sign-in.tsx";

interface Credentials {
  username: string;
  password: string;
}

const MODES = {
  login: {
    title: "Log in",
    submitLabel: "Login",
    errorMessage: "Invalid username or password",
    switchPrompt: "No account?",
    switchLabel: "Sign up",
    switchPath: "/register",
  },
  register: {
    title: "Sign up",
    submitLabel: "Sign up",
    errorMessage: "Registration failed — username may already be taken",
    switchPrompt: "Have an account?",
    switchLabel: "Login",
    switchPath: "/login",
  },
};

/** The `/login` and `/register` pages, which sign in with the host's action */
export function AuthPage({
  mode,
  signIn,
  aside,
}: {
  mode: keyof typeof MODES;
  /** Logs in or registers with the credentials, then goes to `returnPath` */
  signIn: (
    credentials: Credentials,
    options: { returnPath: string },
  ) => Promise<void>;
  /** A panel beside the form, which shows only on a wide screen */
  aside?: React.ReactNode;
}) {
  const text = MODES[mode];
  const returnPath = useReturnPath();
  const { search } = useLocation();
  const mutation = useMutation({
    mutationFn: (credentials: Credentials) =>
      signIn(credentials, { returnPath }),
    meta: { toastOnError: false },
  });

  return (
    <main className="flex flex-1 overflow-auto">
      {aside}
      <div className="flex flex-1 items-center justify-center px-6">
        <div className="w-full max-w-xs space-y-4">
          <div>
            <h1 className="text-xl font-bold">{text.title}</h1>
            <p
              className={`mt-1 text-sm text-muted-foreground ${aside ? "lg:hidden" : ""}`}
            >
              Zamak — YouTube dual subs for language learners
            </p>
          </div>
          <LoginForm
            mutation={mutation}
            submitLabel={text.submitLabel}
            errorMessage={text.errorMessage}
            footer={
              <p className="text-center text-sm text-muted-foreground">
                {text.switchPrompt}{" "}
                <Link
                  to={{ pathname: text.switchPath, search }}
                  className="text-primary underline"
                >
                  {text.switchLabel}
                </Link>
              </p>
            }
          />
        </div>
      </div>
    </main>
  );
}

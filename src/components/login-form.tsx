import type { UseMutationResult } from "@tanstack/react-query";
import type { SubmitEvent } from "react";

export function LoginForm({
  mutation,
  submitLabel,
  errorMessage,
  footer,
}: {
  mutation: UseMutationResult<
    unknown,
    Error,
    { username: string; password: string; timeZone?: string }
  >;
  submitLabel: string;
  errorMessage?: string;
  footer?: React.ReactNode;
}) {
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutation.mutate({
      username: form.get("username") as string,
      password: form.get("password") as string,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input
        name="username"
        type="text"
        placeholder="Username"
        autoFocus
        required
        className="w-full rounded border px-3 py-2 text-sm"
      />
      <input
        name="password"
        type="password"
        placeholder="Password"
        required
        className="w-full rounded border px-3 py-2 text-sm"
      />
      <button
        type="submit"
        data-testid="login-submit"
        disabled={mutation.isPending}
        className="w-full rounded bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
      >
        {mutation.isPending ? "..." : submitLabel}
      </button>
      {mutation.isError && (
        <p data-testid="login-error" className="text-sm text-destructive">
          {errorMessage ?? mutation.error.message ?? "Something went wrong"}
        </p>
      )}
      {footer}
    </form>
  );
}

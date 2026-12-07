import { Outlet } from "react-router";

/** Each page renders the app's header and its own `<main>` in this column */
export function RootLayout() {
  return (
    <div className="flex h-dvh flex-col">
      <Outlet />
    </div>
  );
}

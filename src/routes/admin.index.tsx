import { createFileRoute, redirect } from "@tanstack/react-router";

// `/admin` has no page of its own: send the visitor to the overview.
export const Route = createFileRoute("/admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/overview", replace: true });
  },
});

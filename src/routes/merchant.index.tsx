import { createFileRoute, redirect } from "@tanstack/react-router";

// `/merchant` has no page of its own: send the visitor to the overview.
export const Route = createFileRoute("/merchant/")({
  beforeLoad: () => {
    throw redirect({ to: "/merchant/overview", replace: true });
  },
});

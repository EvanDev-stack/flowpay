import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { routeTree } from "@/routeTree.gen";

// The production root renders a full <html>/<body> document shell. Inside a jsdom test container
// that makes React claim document singletons across tests (and repeated Radix modals then hang),
// so tests render the same route components inside a plain fragment instead.
(
  routeTree.options as { shellComponent?: (props: { children: ReactNode }) => ReactNode }
).shellComponent = ({ children }) => <>{children}</>;

/**
 * Renders the real route tree (root layout, shells, pages) in memory at `initialPath`.
 * API traffic goes to the SIMULATED MSW node server started by the calling test file.
 */
export function renderApp(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
  const utils = render(<RouterProvider router={router} />);
  return { router, queryClient, ...utils };
}

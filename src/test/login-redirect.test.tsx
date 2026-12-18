import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SIMULATED_PASSWORD } from "@/mocks/fixtures";
import { resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { ACCOUNTS, signInAs } from "@/test/helpers";
import { renderApp } from "@/test/render-app";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

async function submitLogin(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Kata sandi"), password);
  await user.click(screen.getByRole("button", { name: "Masuk" }));
}

describe("login redirect follows the role of the session the backend issued", () => {
  it("sends a merchant to the merchant overview", async () => {
    const { router } = renderApp("/login");
    await submitLogin(ACCOUNTS.merchant, SIMULATED_PASSWORD);
    await waitFor(() => expect(router.state.location.pathname).toBe("/merchant/overview"));
    expect(await screen.findByRole("heading", { name: "Ringkasan" })).toBeInTheDocument();
  });

  it("sends an admin to the admin overview, not the merchant area", async () => {
    const { router } = renderApp("/login");
    await submitLogin(ACCOUNTS.admin, SIMULATED_PASSWORD);
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/overview"));
    expect(await screen.findByRole("heading", { name: "Ringkasan sistem" })).toBeInTheDocument();
  });

  it("sends a read-only admin operator to the admin area too", async () => {
    const { router } = renderApp("/login");
    await submitLogin(ACCOUNTS.auditor, SIMULATED_PASSWORD);
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/overview"));
  });

  it("stays on the login page and shows the backend error for bad credentials", async () => {
    const { router } = renderApp("/login");
    await submitLogin(ACCOUNTS.admin, "wrong-password-123");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "SIMULATED credentials are not valid.",
    );
    expect(router.state.location.pathname).toBe("/login");
  });

  it("validates fields before any request is sent and labels the error on the field", async () => {
    const user = userEvent.setup();
    const { router } = renderApp("/login");
    await user.type(await screen.findByLabelText("Email"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Masuk" }));
    expect(await screen.findByText("Masukkan email yang valid.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(router.state.location.pathname).toBe("/login");
  });

  it("redirects an already signed-in visitor from /login to the area of their role", async () => {
    await signInAs(ACCOUNTS.admin);
    const { router } = renderApp("/login");
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/overview"));
  });

  it("does not show an admin the merchant dashboard and offers their own instead", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/merchant/overview");
    expect(await screen.findByText("Peran akun tidak sesuai")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Buka dashboard Anda" })).toHaveAttribute(
      "href",
      "/admin/overview",
    );
  });
});

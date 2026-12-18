import { screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MERCHANT_NAV, ADMIN_NAV } from "@/config/navigation";
import { ApiError } from "@/lib/api/errors";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { proposedProfileSchema as profileSchema } from "@/schemas/api";
import {
  buildResourcePayload,
  isHttpUrl,
  isSecureWebhookUrl,
  validateResourceFields,
} from "@/schemas/forms";
import { routeTree } from "@/routeTree.gen";
import { ACCOUNTS, signInAs } from "@/test/helpers";
import { click, typeInto } from "@/test/interact";
import { renderApp } from "@/test/render-app";
import { ErrorState } from "@/components/states/states";
import { render } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

describe("resource field validation", () => {
  const amount = { name: "amount", label: "Jumlah", type: "number", required: true };

  it("rejects non-numeric, zero, negative and empty amounts", () => {
    for (const bad of ["", "abc", "0", "-5", "1e999"]) {
      expect(validateResourceFields([amount], { amount: bad }).success, bad).toBe(false);
    }
    expect(validateResourceFields([amount], { amount: "150000" }).success).toBe(true);
  });

  it("supports integer ranges such as a routing weight of 0-100", () => {
    const weight = {
      ...amount,
      name: "w",
      label: "Bobot",
      integer: true,
      minValue: 0,
      maxValue: 100,
    };
    for (const bad of ["-1", "101", "1.5", ""]) {
      expect(validateResourceFields([weight], { w: bad }).success, bad).toBe(false);
    }
    for (const good of ["0", "100", "55"]) {
      expect(validateResourceFields([weight], { w: good }).success, good).toBe(true);
    }
  });

  it("treats an untouched optional field (absent from the values) as empty", () => {
    const optional = { name: "description", label: "Deskripsi", type: "text", max: 500 };
    expect(validateResourceFields([optional], {}).success).toBe(true);
  });

  it("does not fail an optional field that is left empty, but still checks it when filled", () => {
    const email = { name: "cc", label: "CC", type: "email" };
    expect(validateResourceFields([email], { cc: "" }).success).toBe(true);
    expect(validateResourceFields([email], { cc: "bukan-email" }).success).toBe(false);
  });

  it("limits URLs to http(s) and webhooks to https (localhost excepted)", () => {
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("data:text/html,x")).toBe(false);
    expect(isHttpUrl("https://example.test/a.png")).toBe(true);
    expect(isSecureWebhookUrl("http://example.test/hook")).toBe(false);
    expect(isSecureWebhookUrl("https://example.test/hook")).toBe(true);
    expect(isSecureWebhookUrl("http://localhost:3000/hook")).toBe(true);
    expect(isSecureWebhookUrl("ftp://example.test")).toBe(false);
    const webhook = { name: "u", label: "URL", type: "url", required: true, httpsOnly: true };
    expect(validateResourceFields([webhook], { u: "http://example.test" }).success).toBe(false);
  });

  it("validates role patterns and builds numeric payloads without empty optionals", () => {
    const role = {
      name: "role",
      label: "Peran",
      type: "text",
      required: true,
      pattern: "^[A-Za-z][A-Za-z0-9_-]{1,31}$",
    };
    expect(validateResourceFields([role], { role: "ops team!" }).success).toBe(false);
    expect(validateResourceFields([role], { role: "ops_team" }).success).toBe(true);
    const payload = buildResourcePayload(
      [amount, { name: "description", label: "D", type: "text" }, role],
      { amount: " 150000 ", description: "  ", role: "ops_team" },
    );
    expect(payload).toEqual({ amount: 150000, role: "ops_team" });
  });

  it("refuses a javascript: avatar in the profile schema", () => {
    const base = { display_name: "A", preferences: {} };
    expect(profileSchema.safeParse({ ...base, avatar_url: "javascript:alert(1)" }).success).toBe(
      false,
    );
    expect(
      profileSchema.safeParse({ ...base, avatar_url: "https://example.test/a.png" }).success,
    ).toBe(true);
    expect(profileSchema.safeParse({ ...base, avatar_url: null }).success).toBe(true);
  });
});

describe("generic create form", () => {
  it("shows per-field errors, then sends numbers as numbers with an Idempotency-Key", async () => {
    await signInAs(ACCOUNTS.merchant);
    const seen: Array<{ key: string | null; body: unknown }> = [];
    testServer.events.on("request:start", async ({ request }) => {
      if (request.method === "POST" && request.url.endsWith("/v1/payment-links")) {
        seen.push({
          key: request.headers.get("idempotency-key"),
          body: await request.clone().json(),
        });
      }
    });
    renderApp("/merchant/payment-links");
    await click(await screen.findByRole("button", { name: /Terbitkan tautan/ }));
    await click(await screen.findByRole("button", { name: "Terbitkan" }));
    const nameInput = await screen.findByLabelText("Nama tautan");
    expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
    expect(nameInput).toHaveAttribute("aria-invalid", "true");

    await typeInto(nameInput, "Tagihan Desember");
    await typeInto(screen.getByLabelText("Jumlah (IDR)"), "-10");
    await click(screen.getByRole("button", { name: "Terbitkan" }));
    expect(await screen.findByText(/Jumlah harus lebih dari 0/)).toBeInTheDocument();

    await typeInto(screen.getByLabelText("Jumlah (IDR)"), "250000");
    await click(screen.getByRole("button", { name: "Terbitkan" }));
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]?.body).toEqual({ name: "Tagihan Desember", amount: 250000 });
    expect(seen[0]?.key).toMatch(/\S{8,}/);
    expect(getStore().generic["paymentLinks"]?.[0]).toMatchObject({ amount: 250000 });
  });

  it("rejects an insecure webhook URL before any request", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/webhooks");
    await typeInto(await screen.findByLabelText(/URL webhook/), "http://example.test/hook");
    await click(screen.getByRole("button", { name: "Simpan konfigurasi" }));
    expect(await screen.findByText(/harus memakai https/)).toBeInTheDocument();
  });
});

describe("profile and contact forms", () => {
  it("refuses a javascript: avatar URL in the settings form", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/settings");
    await typeInto(await screen.findByLabelText("URL avatar"), "javascript:alert(1)");
    await click(screen.getByRole("button", { name: /Simpan/ }));
    expect(await screen.findByText(/URL avatar http\(s\)/)).toBeInTheDocument();
  });

  it("validates the contact form per field and delivers a valid message", async () => {
    renderApp("/contact");
    await click(await screen.findByRole("button", { name: "Kirim pesan" }));
    expect(await screen.findByLabelText("Nama")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Masukkan email yang valid.")).toBeInTheDocument();
    expect(screen.getByText("Pesan minimal 12 karakter.")).toBeInTheDocument();
    expect(getStore().contactMessages).toHaveLength(0);

    await typeInto(screen.getByLabelText("Nama"), "Rina");
    await typeInto(screen.getByLabelText("Email"), "rina@example.test");
    await typeInto(screen.getByLabelText("Pesan"), "Saya ingin menanyakan biaya settlement.");
    await click(screen.getByRole("button", { name: "Kirim pesan" }));
    expect(await screen.findByText("Pesan berhasil dikirim.")).toBeInTheDocument();
    expect(getStore().contactMessages).toHaveLength(1);
    expect(getStore().contactMessages[0]).toMatchObject({ email: "rina@example.test" });
  });
});

describe("error states", () => {
  it("shows a distinct heading for a 403", () => {
    render(
      <ErrorState
        error={new ApiError(403, { code: "FORBIDDEN", message: "Tidak diizinkan" }, "Ditolak")}
      />,
    );
    expect(screen.getByRole("heading", { name: "Akses ditolak" })).toBeInTheDocument();
  });
});

describe("routes and navigation", () => {
  it("has a route for every navigation link in both areas", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const link of [...MERCHANT_NAV, ...ADMIN_NAV]) {
      const last = router.matchRoutes(link.href).at(-1)?.routeId;
      expect(last, link.href).not.toBe("__root__");
    }
  });

  it("sends /merchant and /admin to their overview", async () => {
    await signInAs(ACCOUNTS.merchant);
    const merchant = renderApp("/merchant");
    await waitFor(() => expect(merchant.router.state.location.pathname).toBe("/merchant/overview"));
    merchant.unmount();
    await signInAs(ACCOUNTS.admin);
    const admin = renderApp("/admin");
    await waitFor(() => expect(admin.router.state.location.pathname).toBe("/admin/overview"));
  });

  it("offers the mobile navigation as a labelled menu limited to permitted pages", async () => {
    await signInAs(ACCOUNTS.staff);
    renderApp("/merchant/overview");
    await click(await screen.findByRole("button", { name: "Buka navigasi" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelector('a[href="/merchant/transactions"]')).not.toBeNull();
    expect(dialog.querySelector('a[href="/merchant/team"]')).toBeNull();
    expect(dialog.querySelector('a[href="/admin/overview"]')).toBeNull();
  });
});

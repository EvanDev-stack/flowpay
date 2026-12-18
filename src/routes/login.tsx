import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/features/auth/auth-pages";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/login")({
  head: () =>
    pageMeta("Masuk", "Masuk ke dashboard NusaPay menggunakan sesi aman yang dikelola backend."),
  component: LoginPage,
});

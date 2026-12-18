import { createFileRoute } from "@tanstack/react-router";
import { RegisterPage } from "@/features/auth/auth-pages";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/register")({
  head: () =>
    pageMeta("Daftar merchant", "Daftarkan akun merchant NusaPay melalui layanan backend."),
  component: RegisterPage,
});

import { createFileRoute } from "@tanstack/react-router";
import { DocumentationPage } from "@/features/public/pages";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/documentation")({
  head: () =>
    pageMeta(
      "Dokumentasi API",
      "Kontrak pembayaran NusaPay yang disetujui dan proposal endpoint dashboard untuk tinjauan backend.",
    ),
  component: DocumentationPage,
});

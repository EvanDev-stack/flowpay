import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/features/public/pages";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "Pembayaran digital, satu integrasi",
      "Orkestrasi pembayaran untuk bisnis Indonesia dengan API terpadu dan operasional yang dapat ditinjau.",
    ),
  component: HomePage,
});

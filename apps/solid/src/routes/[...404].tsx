import NotFound from "~/components/NotFound";

// どのルートにも合わない URL（matchFilters で弾いた /projects/abc も含む）
export default function NotFoundPage() {
  return (
    <main class="mx-auto max-w-2xl p-6">
      <NotFound />
    </main>
  );
}

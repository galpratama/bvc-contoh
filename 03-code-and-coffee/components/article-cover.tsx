import type { Article } from "@/lib/types";
import { categorySlug } from "@/lib/format";
import { CategoryIcon } from "./category-icon";

// Gradient cover per kategori, dipakai saat artikel belum punya cover_image.
const gradients: Record<string, string> = {
  tutorial: "from-[#ff6b35] via-[#f7894f] to-[#ffc078]",
  opinion: "from-[#3b2a20] via-[#6b4430] to-[#c0703f]",
  review: "from-[#7a2e14] via-[#c2502a] to-[#ff9a62]",
  career: "from-[#2a2420] via-[#4a3a2e] to-[#ff6b35]",
};

/**
 * Gambar cover artikel. Mengisi penuh kontainernya dan sedikit membesar saat
 * elemen induk dengan class `group` di-hover.
 */
export function ArticleCover({ article }: { article: Article }) {
  const zoom =
    "absolute inset-0 h-full w-full transition-transform duration-700 ease-out group-hover:scale-105";

  if (article.cover_image) {
    return (
      // URL cover bebas dari mana saja (SPEC: cover cukup URL), jadi pakai <img>
      // biasa daripada next/image yang butuh daftar domain.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={article.cover_image}
        alt=""
        className={`${zoom} object-cover`}
      />
    );
  }

  const slug = categorySlug(article.category);
  return (
    <div
      aria-hidden="true"
      className={`${zoom} bg-linear-to-br ${gradients[slug] ?? gradients.career}`}
    >
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.18)_1px,transparent_1px)] [background-size:22px_22px]" />
      <CategoryIcon
        slug={slug}
        className="absolute -top-6 -right-6 h-64 w-64 text-white/15 sm:h-80 sm:w-80"
      />
    </div>
  );
}

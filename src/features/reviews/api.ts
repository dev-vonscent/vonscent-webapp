import "server-only";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createPublicClient } from "@/lib/supabase/public";
import {
  PROFILE_GENDERS,
  REVIEW_AGE_GROUPS,
  REVIEWS_PAGE_SIZE,
} from "@/lib/constants";
import { getTiersForUsers } from "@/features/tiers/server";
import {
  targetColumn,
  type RecentReview,
  type Review,
  type ReviewPage,
  type ReviewTarget,
} from "./types";

export type { RecentReview, Review, ReviewPage, ReviewTarget } from "./types";

/**
 * Review data access.
 *
 * Everything here reads the `public_reviews` view (0071), which already joins
 * the reviewer's display name and the product blurb. That view runs with owner
 * rights so the anon key can resolve names without the service-role client —
 * previously this module reached for service role on a *public* page just to
 * read two columns out of `profiles`, and silently degraded every name to a
 * generic label when the key was absent.
 */

interface PublicReviewRow {
  id: string;
  product_id: string | null;
  user_id: string;
  rating: number;
  body: string | null;
  created_at: string;
  updated_at: string;
  author_name: string | null;
  author_avatar: string | null;
  author_verified?: boolean | null;
  author_gender?: string | null;
  author_age_group?: string | null;
  product_name?: string | null;
  product_slug?: string | null;
  product_brand?: string | null;
  product_image?: string | null;
  /** 0207 — туг `packshot_cutout` нээлттэй үед `product_image`-ийн оронд. */
  product_cutout?: string | null;
}

const REVIEW_COLUMNS =
  "id, product_id, user_id, rating, body, created_at, updated_at, author_name, author_avatar, author_verified, author_gender, author_age_group";

/** Shown when the reviewer never set a display name. */
const ANONYMOUS_AUTHOR = "Хэрэглэгч";

/** Хаалттай жагсаалтын утга эсэх — үгүй бол null. */
function oneOf<T extends string>(
  list: readonly T[],
  value: string | null | undefined,
): T | null {
  return (list as readonly string[]).includes(value ?? "")
    ? (value as T)
    : null;
}

function mapReview(r: PublicReviewRow): Review {
  return {
    id: r.id,
    productId: r.product_id,
    userId: r.user_id,
    rating: r.rating,
    body: r.body ?? "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    authorName: r.author_name ?? ANONYMOUS_AUTHOR,
    authorAvatar: r.author_avatar ?? null,
    authorVerified: Boolean(r.author_verified),
    authorGender: oneOf(PROFILE_GENDERS, r.author_gender),
    authorAgeGroup: oneOf(REVIEW_AGE_GROUPS, r.author_age_group),
  };
}

/** Зохиогч бүрийн түвшинг нэг хүсэлтээр нэмнэ (туг хаалттай бол өөрчлөхгүй). */
async function withTiers<T extends Review>(reviews: T[]): Promise<T[]> {
  const tiers = await getTiersForUsers(reviews.map((r) => r.userId));
  return reviews.map((r) => ({ ...r, authorTier: tiers[r.userId] ?? null }));
}

/**
 * One page of a product's (or bundle's, 0107) reviews, newest first. `total`
 * comes back from the same query as the rows, so the header count can never
 * disagree with the list.
 */
export async function getReviewPage(
  target: ReviewTarget,
  offset = 0,
  limit: number = REVIEWS_PAGE_SIZE,
): Promise<ReviewPage> {
  const supabase = createPublicClient();
  if (!supabase) return { reviews: [], total: 0 };
  const { data, count } = await supabase
    .from("public_reviews")
    .select(REVIEW_COLUMNS, { count: "exact" })
    .eq(targetColumn(target), target.id)
    .order("created_at", { ascending: false })
    // Tiebreaker: without it, two reviews sharing a timestamp can swap between
    // page requests and the "Цааш үзэх" window would skip or repeat a row.
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);
  const rows = (data as unknown as PublicReviewRow[] | null) ?? [];
  return { reviews: await withTiers(rows.map(mapReview)), total: count ?? 0 };
}

/**
 * One review by id — the POST handler hands the saved row back so the page
 * can show it at once instead of waiting on the ISR purge to land.
 */
export async function getReviewById(id: string): Promise<Review | null> {
  const supabase = createPublicClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("public_reviews")
    .select(REVIEW_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const [review] = await withTiers([
    mapReview(data as unknown as PublicReviewRow),
  ]);
  return review;
}

/**
 * How many of those reviews actually carry text. A rating-only review is a
 * valid review but not a "сэтгэгдэл", and the header states both separately.
 */
export async function getCommentCount(target: ReviewTarget): Promise<number> {
  const supabase = createPublicClient();
  if (!supabase) return 0;
  const { count } = await supabase
    .from("public_reviews")
    .select("id", { count: "exact", head: true })
    .eq(targetColumn(target), target.id)
    .neq("body", "");
  return count ?? 0;
}

/**
 * Newest reviews with text, for the home page strip. Active products only.
 * `featuredOnly` — туг `review_moderation` (0162): админы сонгосон нь л.
 */
export async function getRecentReviews(
  limit = 6,
  { featuredOnly = false }: { featuredOnly?: boolean } = {},
): Promise<RecentReview[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];
  let query = supabase
    .from("public_reviews")
    .select(
      `${REVIEW_COLUMNS}, product_name, product_slug, product_brand, product_image, product_cutout`,
    )
    .neq("body", "")
    .eq("product_is_active", true);
  if (featuredOnly) query = query.eq("is_featured", true);
  const { data } = await query
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = (data as unknown as PublicReviewRow[] | null) ?? [];
  const cutoutOn = await isFeatureEnabled("packshot_cutout");
  return withTiers(
    rows.map((r) => ({
      ...mapReview(r),
      productName: r.product_name ?? "",
      productSlug: r.product_slug ?? "",
      brand: r.product_brand ?? "",
      productImage: (cutoutOn && r.product_cutout) || (r.product_image ?? null),
    })),
  );
}

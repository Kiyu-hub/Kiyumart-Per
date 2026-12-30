import { db } from "../db";
import { sql } from "drizzle-orm";
import { deleteFromCloudinary } from "./cloudinary";
import { parseCloudinaryAssetUrl } from "./cloudinaryAsset";

export async function deleteCloudinaryAssetIfUnreferenced(
  url: string,
  ignoredMediaLibraryId?: string,
): Promise<boolean> {
  const asset = parseCloudinaryAssetUrl(url);
  if (!asset) return false;

  const search = `%${asset.publicId}%`;
  const result: any = await db.execute(sql`
    SELECT EXISTS (
      SELECT 1 FROM products
      WHERE images::text LIKE ${search}
        OR video LIKE ${search}
        OR model_url LIKE ${search}
        OR model_url_ios LIKE ${search}
        OR model_poster LIKE ${search}
        OR dynamic_fields::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM product_variants
      WHERE images::text LIKE ${search} OR image LIKE ${search}
      UNION ALL
      SELECT 1 FROM product_media WHERE media_url LIKE ${search}
      UNION ALL
      SELECT 1 FROM media_library
      WHERE url LIKE ${search}
        AND (${ignoredMediaLibraryId ?? null}::text IS NULL OR id <> ${ignoredMediaLibraryId ?? null})
      UNION ALL
      SELECT 1 FROM categories WHERE image LIKE ${search}
      UNION ALL
      SELECT 1 FROM hero_banners WHERE image LIKE ${search}
      UNION ALL
      SELECT 1 FROM marketplace_banners
      WHERE image_url LIKE ${search} OR metadata::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM stores
      WHERE logo LIKE ${search}
        OR banner LIKE ${search}
        OR branding_config::text LIKE ${search}
        OR verification_doc_front LIKE ${search}
        OR verification_doc_back LIKE ${search}
        OR verification_selfie LIKE ${search}
        OR custom_order_settings::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM users
      WHERE profile_image LIKE ${search}
        OR store_banner LIKE ${search}
        OR ghana_card_front LIKE ${search}
        OR ghana_card_back LIKE ${search}
        OR national_id_card LIKE ${search}
        OR seller_application::text LIKE ${search}
        OR store_type_metadata::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM platform_settings
      WHERE logo LIKE ${search}
        OR logo_light LIKE ${search}
        OR logo_dark LIKE ${search}
        OR favicon LIKE ${search}
        OR onboarding_images::text LIKE ${search}
        OR store_category_overrides::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM reviews WHERE images::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM custom_order_requests WHERE photos::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM cart_links WHERE items::text LIKE ${search}
      UNION ALL
      SELECT 1 FROM product_image_separator_jobs
      WHERE source_image_url LIKE ${search}
      UNION ALL
      SELECT 1 FROM product_image_separator_items
      WHERE main_image_url LIKE ${search}
        OR main_image_asset_url LIKE ${search}
        OR detail_image_urls::text LIKE ${search}
        OR detail_image_asset_urls::text LIKE ${search}
    ) AS referenced
  `);

  const referenced = Boolean((result?.rows ?? result)?.[0]?.referenced);
  if (referenced) return false;

  await deleteFromCloudinary(asset.publicId, asset.cloudName, asset.resourceType);
  return true;
}

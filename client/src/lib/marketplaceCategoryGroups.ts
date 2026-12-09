export interface MarketplaceCategoryLike {
  id: string;
  name: string;
  slug?: string | null;
  image?: string | null;
  storeTypes?: string[] | null;
}

export interface MarketplaceCategoryCollection<T extends MarketplaceCategoryLike> {
  key: string;
  slug: string;
  name: string;
  image: string;
  categories: T[];
  productCount: number;
  categoryCount: number;
  isMajor: boolean;
  isFashion: boolean;
  isBeauty: boolean;
}

const MAJOR_GROUPS = [
  {
    key: "women-fashion",
    name: "Women’s Fashion",
    image: "/attached_assets/stock_images/Evening_wear_category_image_455c3389.png",
    match: /\b(women'?s?|ladies|dresses?|gowns?|skirts?|blouses?|maternity|lingerie|swimwear|jumpsuits?)\b/i,
  },
  {
    key: "men-fashion",
    name: "Men’s Fashion",
    image: "/attached_assets/stock_images/Men's_fashion_category_image_d439510a.png",
    match: /\bmen'?s?\b/i,
  },
  {
    key: "modest-traditional",
    name: "Modest & Traditional",
    image: "/attached_assets/stock_images/Abayas_category_collection_image_cbf9978c.png",
    match: /\b(modest|traditional|african|kente|smocks?|abayas?|hijabs?|kaftans?|islamic|fabrics?|tailoring)\b/i,
  },
  {
    key: "kids-baby",
    name: "Kids & Baby",
    image: "/attached_assets/stock_images/back_to_school_banne_01b85ba3.jpg",
    match: /\b(kids?|children|baby|babies|toddler|school uniforms?)\b/i,
  },
  {
    key: "shoes-footwear",
    name: "Shoes & Footwear",
    image: "/attached_assets/stock_images/Footwear_category_image_9d3587fc.png",
    match: /\b(shoes?|footwear|sneakers?|trainers|sandals|heels?|boots?)\b/i,
  },
  {
    key: "bags-accessories",
    name: "Bags & Accessories",
    image: "/attached_assets/stock_images/Women's_accessories_category_image_091f4ac1.png",
    match: /\b(bags?|handbags?|accessories|jewell?ery|watches|belts|caps|headwear|sunglasses|eyewear|wallets?|ties|purses?|hair accessories)\b/i,
  },
  {
    key: "beauty-cosmetics",
    name: "Beauty & Cosmetics",
    image: "/assets/category-groups/beauty-cosmetics.svg",
    match: /\b(beauty|cosmetics?|skincare|makeup|haircare|fragrances?|nail care|beauty tools)\b/i,
    beauty: true,
  },
] as const;

const BEAUTY_NAMES = /\b(beauty|cosmetics?|skincare|makeup|haircare|fragrances?|nail care|beauty tools)\b/i;
const FASHION_NAMES = /\b(fashion|clothing|apparel|dress|gown|abaya|hijab|kaftan|footwear|shoes?|sneakers?|bags?|accessories|kids?|baby|men'?s?|women'?s?)\b/i;

function categoryText(category: MarketplaceCategoryLike): string {
  return `${category.name} ${category.slug || ""}`.replace(/[’‘]/g, "'").replace(/[_-]+/g, " ");
}

function majorGroupFor(category: MarketplaceCategoryLike): (typeof MAJOR_GROUPS)[number] | null {
  const types = Array.isArray(category.storeTypes) ? category.storeTypes : [];
  const text = categoryText(category);
  const hasBeautyType = types.includes("beauty_cosmetics");
  const isBeauty = hasBeautyType || (types.includes("clothing") && BEAUTY_NAMES.test(text)) ||
    (types.length === 0 && BEAUTY_NAMES.test(text));

  if (isBeauty) return MAJOR_GROUPS.find((group) => group.key === "beauty-cosmetics") || null;

  const isFashion = types.includes("clothing") || (types.length === 0 && FASHION_NAMES.test(text));
  if (!isFashion) return null;

  const matchPriority = [
    "modest-traditional",
    "kids-baby",
    "shoes-footwear",
    "bags-accessories",
    "men-fashion",
    "women-fashion",
  ];
  return matchPriority
    .map((key) => MAJOR_GROUPS.find((group) => group.key === key))
    .find((group) => group?.match.test(text)) || MAJOR_GROUPS[0];
}

export function buildMarketplaceCategoryCollections<T extends MarketplaceCategoryLike>(
  categories: readonly T[],
  getProductCount: (category: T) => number,
): MarketplaceCategoryCollection<T>[] {
  const grouped = new Map<string, T[]>();
  const standalone: T[] = [];

  for (const category of categories) {
    const group = majorGroupFor(category);
    if (!group) {
      standalone.push(category);
      continue;
    }

    const items = grouped.get(group.key) || [];
    items.push(category);
    grouped.set(group.key, items);
  }

  const collections: MarketplaceCategoryCollection<T>[] = [];
  for (const definition of MAJOR_GROUPS) {
    const categoriesInGroup = grouped.get(definition.key) || [];
    if (categoriesInGroup.length === 0) continue;

    const availableCategories = "beauty" in definition
      ? categoriesInGroup.filter((category) => getProductCount(category) > 0)
      : categoriesInGroup;
    if (availableCategories.length === 0) continue;

    collections.push({
      key: definition.key,
      slug: definition.key,
      name: definition.name,
      image: definition.image,
      categories: availableCategories,
      productCount: availableCategories.reduce((total, category) => total + Math.max(0, getProductCount(category)), 0),
      categoryCount: availableCategories.length,
      isMajor: true,
      isFashion: !("beauty" in definition),
      isBeauty: "beauty" in definition,
    });
  }

  for (const category of standalone) {
    const count = Math.max(0, getProductCount(category));
    collections.push({
      key: `category-${category.id}`,
      slug: String(category.slug || category.id),
      name: category.name,
      image: category.image || "",
      categories: [category],
      productCount: count,
      categoryCount: 1,
      isMajor: false,
      isFashion: false,
      isBeauty: false,
    });
  }

  return collections;
}

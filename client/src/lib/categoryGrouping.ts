import { STORE_TYPE_CONFIG, STORE_TYPES, isFoodStoreType, type StoreType } from "@shared/storeTypes";

export interface CategoryStoreTypeLike {
  storeTypes?: string[] | null;
}

export interface CategoryStoreTypeGroup<T> {
  key: string;
  label: string;
  categories: T[];
}

export function groupCategoriesByStoreType<T extends CategoryStoreTypeLike>(
  categories: readonly T[],
): CategoryStoreTypeGroup<T>[] {
  const groups = new Map<string, { label: string; order: number; categories: T[] }>();

  for (const category of categories) {
    const rawTypes = Array.isArray(category.storeTypes) ? category.storeTypes : [];
    if (rawTypes.some(isFoodStoreType)) continue;

    const types = Array.from(new Set(rawTypes))
      .filter((type): type is StoreType => (STORE_TYPES as readonly string[]).includes(type))
      .filter((type) => !isFoodStoreType(type))
      .sort((a, b) => STORE_TYPES.indexOf(a) - STORE_TYPES.indexOf(b));
    const key = types.length === 0 ? (rawTypes.length === 0 ? "all-stores" : "other-stores") : types.join("+");
    const label = types.length === 0
      ? rawTypes.length === 0 ? "All store types" : "Other store types"
      : `${types.length > 1 ? "Shared · " : ""}${types.map((type) => STORE_TYPE_CONFIG[type].label).join(" + ")}`;
    const order = types.length > 0 ? STORE_TYPES.indexOf(types[0]) : STORE_TYPES.length;
    const group = groups.get(key) || { label, order, categories: [] };
    group.categories.push(category);
    groups.set(key, group);
  }

  return Array.from(groups, ([key, group]) => ({ key, ...group }))
    .sort((a, b) => a.order - b.order)
    .map(({ key, label, categories: groupedCategories }) => ({
      key,
      label,
      categories: groupedCategories,
    }));
}

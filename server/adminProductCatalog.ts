export interface AdminProductCatalogSource {
  id: string;
  name: string;
  description: string | null;
  video: string | null;
  price: string;
  category: string | null;
  categoryName?: string | null;
  stock: number;
  images: string[];
  isActive: boolean;
  sellerId: string;
  storeId: string | null;
  dynamicFields?: { archived?: unknown } | null;
}

export function toAdminProductCatalog(products: AdminProductCatalogSource[]) {
  return products
    .filter((product) => product.dynamicFields?.archived !== true)
    .map((product) => ({
      id: product.id,
      name: product.name,
      description: product.description,
      video: product.video,
      price: product.price,
      category: product.category,
      categoryName: product.categoryName || null,
      stock: product.stock,
      images: product.images,
      isActive: product.isActive,
      sellerId: product.sellerId,
      storeId: product.storeId,
    }));
}

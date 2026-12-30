process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'testsecret';

import express from 'express';
import cookieParser from 'cookie-parser';
import { registerRoutes } from '../routes';
import * as storageModule from '../storage';
import { generateToken, invalidateAccountStatus } from '../auth';

console.log('running products.test');

async function run() {
  // Mock storage to return a product that includes seller-only pricing.
  const product = {
    id: 'prod-1',
    name: 'Test Product',
    description: 'A product for testing',
    categoryId: 'cat-1',
    category: 'legacy-category',
    price: '10.00',
    costPrice: '15.00',
    images: [],
    discount: 0,
    stock: 5,
    isActive: true,
    sellerId: 'seller-1',
    storeId: 'store-1',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    dynamicFields: {
      homepageFeatured: true,
      internalSupplierNotes: 'private',
      storeSpecific: { material: 'Cotton', sku: 'INTERNAL-1' },
    },
  } as any;

  let capturedFilters: any = null;
  let productRows: any[] = [product];
  let storeRows: any[] = [
    { id: 'store-1', primarySellerId: 'seller-1', name: 'Primary Store', isActive: true, isApproved: true },
  ];
  let sellerRows: any[] = [{ id: 'seller-1', isActive: true, isApproved: true }];
  let platformSettings: any = {
    isMultiVendor: false,
    primaryStoreId: 'store-1',
    isMaintenanceMode: false,
  };

  storageModule.storage.getProducts = async (filters?: any) => {
    capturedFilters = filters;
    return productRows;
  };
  storageModule.storage.getProduct = async (id: string) => id === product.id ? product : undefined;
  storageModule.storage.getProductVariants = async (productId: string) => [] as any[];
  storageModule.storage.getCategory = async (id: string) => id === 'cat-1'
    ? ({ id: 'cat-1', name: 'Electronics', slug: 'electronics', isActive: true } as any)
    : undefined;
  storageModule.storage.getCategories = async (filters?: any) => ([
    { id: 'cat-1', name: 'Electronics', slug: 'electronics', isActive: true },
  ] as any);
  storageModule.storage.getStores = async (filters?: any) => storeRows as any;
  storageModule.storage.getUsersByRole = async (role: string) => role === 'seller'
    ? sellerRows as any[]
    : [] as any[];
  storageModule.storage.getPlatformSettings = async () => platformSettings as any;
  storageModule.storage.getStore = async (id?: string) =>
    storeRows.find((store) => store.id === id) as any;

  const app = express();
  app.use(express.json({ verify: (req: any, _res: any, buf: any) => { req.rawBody = buf; } }));
  app.use(cookieParser());

  const server = await registerRoutes(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  // @ts-ignore
  const port = (server.address() as any).port;

  // Fetch list endpoint
  const listResp = await fetch(`http://localhost:${port}/api/products`);
  const listJson = await listResp.json();
  if (!Array.isArray(listJson) || listJson.length === 0) {
    throw new Error('GET /api/products did not return expected array');
  }
  if (listJson[0].costPrice !== '15.00') {
    throw new Error('GET /api/products did not expose costPrice for the product card');
  }
  if ('internalSupplierNotes' in listJson[0].dynamicFields || 'sku' in listJson[0].dynamicFields.storeSpecific) {
    throw new Error('GET /api/products exposed seller-only dynamic fields');
  }
  if (listJson[0].category !== 'electronics' || listJson[0].categoryName !== 'Electronics') {
    throw new Error('GET /api/products did not hydrate category slug/name');
  }
  if (!capturedFilters || capturedFilters.storeId !== 'store-1') {
    throw new Error('GET /api/products did not enforce primary store scope');
  }

  const cappedListResp = await fetch(`http://localhost:${port}/api/products?isActive=true&limit=125`);
  if (!cappedListResp.headers.get('cache-control')?.includes('s-maxage=60')) {
    throw new Error('Public active product list did not receive shared-cache headers');
  }
  await cappedListResp.json();
  if (capturedFilters.limit !== 100) {
    throw new Error('GET /api/products did not cap explicit list limits at 100');
  }

  const smallerListResp = await fetch(`http://localhost:${port}/api/products?isActive=true&limit=50`);
  await smallerListResp.json();
  if (capturedFilters.limit !== 50) {
    throw new Error('GET /api/products reused a cached list with a different limit');
  }

  const filteredListResp = await fetch(`http://localhost:${port}/api/products?isActive=true&categoryId=cat-1&q=Test&limit=25`);
  await filteredListResp.json();
  if (capturedFilters.categoryId !== 'cat-1' || capturedFilters.search !== 'Test' || capturedFilters.limit !== 25) {
    throw new Error('GET /api/products did not apply categoryId, q, and limit filters');
  }

  const storeListResp = await fetch(`http://localhost:${port}/api/products?storeId=store-1&isActive=true&limit=12`);
  await storeListResp.json();
  if (capturedFilters.storeId !== 'store-1' || capturedFilters.limit !== 12) {
    throw new Error('GET /api/products did not apply storeId and limit filters');
  }

  const multiShopStores = Array.from({ length: 7 }, (_, index) => ({
    id: `featured-store-${index + 1}`,
    primarySellerId: `featured-seller-${index + 1}`,
    name: `Featured Store ${index + 1}`,
    isActive: true,
    isApproved: true,
    isListed: index !== 6,
  }));
  const multiShopProducts = multiShopStores.flatMap((store, index) => {
    const base = {
      ...product,
      sellerId: store.primarySellerId,
      storeId: store.id,
      dynamicFields: { ...product.dynamicFields, homepageFeatured: false },
      totalRatings: 1,
    };
    if (index === 0) {
      return [
        {
          ...base,
          id: 'admin-featured',
          ratings: '1',
          dynamicFields: { ...base.dynamicFields, adminHomepageFeatured: true, adminHomepageFeaturedAt: 123 },
        },
        { ...base, id: 'manual-featured', ratings: '3', dynamicFields: { ...base.dynamicFields, homepageFeatured: true } },
        { ...base, id: 'higher-rated-auto', ratings: '5' },
      ];
    }
    if (index === 1) {
      return [
        { ...base, id: 'best-rated-store-two', ratings: '4' },
        { ...base, id: 'lower-rated-store-two', ratings: '2' },
      ];
    }
    if (index === 2) {
      return [
        { ...base, id: 'manual-featured-store-three', ratings: '1', dynamicFields: { ...base.dynamicFields, homepageFeatured: true } },
        { ...base, id: 'higher-rated-auto-store-three', ratings: '5' },
      ];
    }
    return [{ ...base, id: `auto-featured-${index + 1}`, ratings: '0' }];
  });
  platformSettings = { isMultiVendor: true, showHomepageFeaturedSection: true };
  storeRows = multiShopStores;
  sellerRows = multiShopStores.map((store) => ({ id: store.primarySellerId, isActive: true, isApproved: true }));
  productRows = multiShopProducts;

  const featuredResp = await fetch(`http://localhost:${port}/api/homepage/featured-products`);
  const featuredJson = await featuredResp.json();
  const listedStores = multiShopStores.filter((store) => store.isListed);
  if (featuredJson.length !== listedStores.length) {
    throw new Error(`Homepage featured feed should return one item from each listed shop; got ${featuredJson.length}`);
  }
  if (new Set(featuredJson.map((item: any) => item.storeId)).size !== listedStores.length) {
    throw new Error('Homepage featured feed returned multiple products from a shop or included an unlisted shop');
  }
  if (featuredJson.some((item: any) => item.storeId === 'featured-store-7')) {
    throw new Error('Homepage featured feed included a store hidden by an admin');
  }
  if (!featuredJson.some((item: any) => item.id === 'admin-featured')) {
    throw new Error('Homepage featured feed did not prioritize an admin-selected product');
  }
  if (!featuredJson.some((item: any) => item.id === 'manual-featured-store-three')) {
    throw new Error('Homepage featured feed did not prioritize a seller-selected product when no admin choice exists');
  }
  if (!featuredJson.some((item: any) => item.id === 'best-rated-store-two')) {
    throw new Error('Homepage featured feed did not automatically select the best-rated product for a shop');
  }

  const limitedFeaturedResp = await fetch(`http://localhost:${port}/api/homepage/featured-products?limit=3`);
  const limitedFeaturedJson = await limitedFeaturedResp.json();
  if (limitedFeaturedJson.length !== 3) {
    throw new Error('Homepage featured feed did not respect an explicit result limit');
  }

  productRows = [product];
  storeRows = [{ id: 'store-1', primarySellerId: 'seller-1', name: 'Primary Store', isActive: true, isApproved: true }];
  sellerRows = [{ id: 'seller-1', isActive: true, isApproved: true }];
  platformSettings = { isMultiVendor: false, primaryStoreId: 'store-1', isMaintenanceMode: false };

  const sellerListResp = await fetch(`http://localhost:${port}/api/products?sellerId=seller-1&isActive=true`);
  await sellerListResp.json();
  if (sellerListResp.headers.get('cache-control') !== 'private, no-store') {
    throw new Error('Seller-scoped product list was not marked private');
  }

  // Fetch single endpoint
  const singleResp = await fetch(`http://localhost:${port}/api/products/${product.id}`);
  const singleJson = await singleResp.json();
  if (!singleJson || singleJson.costPrice !== '15.00') {
    throw new Error('GET /api/products/:id did not expose costPrice for the product card');
  }
  if (singleJson.category !== 'electronics' || singleJson.categoryName !== 'Electronics') {
    throw new Error('GET /api/products/:id did not hydrate category slug/name');
  }

  const seller = {
    id: 'seller-1',
    email: 'seller@example.test',
    role: 'seller',
    isActive: true,
    emailVerified: true,
    isApproved: true,
  } as any;
  const destinationSeller = {
    id: 'seller-2',
    email: 'destination@example.test',
    role: 'seller',
    isActive: true,
    emailVerified: true,
    isApproved: true,
  } as any;
  const superAdmin = {
    id: 'super-admin-1',
    email: 'admin@example.test',
    role: 'super_admin',
    isActive: true,
    emailVerified: true,
    isApproved: true,
  } as any;
  storageModule.storage.getUser = async (id: string) =>
    [seller, destinationSeller, superAdmin].find((user) => user.id === id);
  invalidateAccountStatus(seller.id);
  invalidateAccountStatus(superAdmin.id);
  storeRows = [
    { id: 'store-1', primarySellerId: seller.id, name: 'Primary Store', isActive: true, isApproved: true },
    { id: 'store-2', primarySellerId: destinationSeller.id, name: 'Destination Store', isActive: true, isApproved: true },
  ];
  let savedVariant: any = null;
  storageModule.storage.createProductVariant = async (data: any) => {
    savedVariant = { id: 'variant-blue', ...data };
    return savedVariant;
  };
  storageModule.storage.updateProductVariant = async (_id: string, data: any) => {
    savedVariant = { ...savedVariant, ...data };
    return savedVariant;
  };
  storageModule.storage.getProductVariants = async () => savedVariant ? [savedVariant] : [];
  let lastProductUpdate: any = null;
  storageModule.storage.updateProduct = async (_id: string, data: any) => {
    lastProductUpdate = data;
    return { ...product, ...data };
  };
  const sellerToken = generateToken(seller);
  const superAdminToken = generateToken(superAdmin);
  const sellerFeatureResponse = await fetch(`http://localhost:${port}/api/admin/products/${product.id}/homepage-featured`, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${sellerToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ featured: true }),
  });
  if (sellerFeatureResponse.status !== 403) {
    throw new Error('Seller was allowed to change the admin homepage feature selection');
  }
  const adminFeatureResponse = await fetch(`http://localhost:${port}/api/admin/products/${product.id}/homepage-featured`, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${superAdminToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ featured: true }),
  });
  const adminFeatureJson = await adminFeatureResponse.json();
  if (
    !adminFeatureResponse.ok ||
    !adminFeatureJson.dynamicFields?.adminHomepageFeatured ||
    lastProductUpdate?.dynamicFields?.homepageFeatured !== true ||
    lastProductUpdate?.dynamicFields?.internalSupplierNotes !== 'private'
  ) {
    throw new Error(`Admin could not feature a product without losing existing product metadata: ${JSON.stringify(adminFeatureJson)}`);
  }
  savedVariant = {
    id: 'variant-green',
    productId: product.id,
    color: 'Forest Green',
    size: null,
    images: ['https://example.com/green.jpg'],
    stock: 4,
    originalStock: 4,
  };
  for (const { path: variantPath, token } of [
    { path: `/api/admin/products/${product.id}/variants`, token: superAdminToken },
    { path: `/api/seller/products/${product.id}/variants`, token: sellerToken },
  ]) {
    const variantsResponse = await fetch(`http://localhost:${port}${variantPath}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const variants = await variantsResponse.json();
    if (!variantsResponse.ok || variants[0]?.color !== 'Forest Green' || variants[0]?.stock !== 4) {
      throw new Error(`Admin could not reload saved product color options from ${variantPath}: ${JSON.stringify(variants)}`);
    }
  }
  const sellerAdminVariantResponse = await fetch(`http://localhost:${port}/api/admin/products/${product.id}/variants`, {
    headers: { authorization: `Bearer ${sellerToken}` },
  });
  if (sellerAdminVariantResponse.status !== 403) {
    throw new Error('A seller could access the admin product variant endpoint');
  }
  const separatorAnonymousResponse = await fetch(`http://localhost:${port}/api/admin/product-image-separator/collections`);
  if (separatorAnonymousResponse.status !== 401) {
    throw new Error('Unauthenticated users could access product image separator APIs');
  }
  const separatorSellerResponse = await fetch(`http://localhost:${port}/api/admin/product-image-separator/collections`, {
    headers: { authorization: `Bearer ${sellerToken}` },
  });
  if (separatorSellerResponse.status !== 403) {
    throw new Error('A seller could access product image separator APIs');
  }
  const staleSummaryProduct = {
    ...product,
    stock: 8,
    dynamicFields: {
      ...product.dynamicFields,
      variantSummary: [{ id: 'variant-blue', color: 'Blue', stock: 8, originalStock: 10 }],
    },
  };
  productRows = [staleSummaryProduct];
  savedVariant = {
    id: 'variant-blue',
    productId: product.id,
    color: 'Blue',
    images: [],
    stock: 10,
    originalStock: 10,
  };
  const adminProductsResponse = await fetch(`http://localhost:${port}/api/admin/products`, {
    headers: { authorization: `Bearer ${superAdminToken}` },
  });
  const adminProductsJson = await adminProductsResponse.json();
  if (!adminProductsResponse.ok || adminProductsJson[0]?.stock !== 10) {
    throw new Error(`Admin catalog did not use live variant stock: ${JSON.stringify(adminProductsJson)}`);
  }
  if (lastProductUpdate?.stock !== 10) {
    throw new Error('Admin catalog did not persist the corrected product stock');
  }
  productRows = [product];

  const sellerMoveResponse = await fetch(`http://localhost:${port}/api/admin/products/${product.id}/move`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${sellerToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ storeId: 'store-2' }),
  });
  if (sellerMoveResponse.status !== 403) {
    throw new Error('Seller was allowed to move a product to another store');
  }

  const moveResponse = await fetch(`http://localhost:${port}/api/admin/products/${product.id}/move`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${superAdminToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ storeId: 'store-2' }),
  });
  const moveJson = await moveResponse.json();
  if (!moveResponse.ok || moveJson.product?.sellerId !== destinationSeller.id || moveJson.product?.storeId !== 'store-2') {
    throw new Error(`Admin could not move product to the destination store: ${JSON.stringify(moveJson)}`);
  }
  if (JSON.stringify(lastProductUpdate) !== JSON.stringify({ sellerId: destinationSeller.id, storeId: 'store-2' })) {
    throw new Error('Product move changed fields beyond store and seller ownership');
  }

  const ownershipEditResponse = await fetch(`http://localhost:${port}/api/products/${product.id}`, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${sellerToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ sellerId: destinationSeller.id, storeId: 'store-2' }),
  });
  if (ownershipEditResponse.status !== 400) {
    throw new Error('Product edit endpoint allowed ownership changes outside the admin move action');
  }

  const imageLessVariant = await fetch(`http://localhost:${port}/api/products/${product.id}/variants`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${sellerToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ color: 'Blue', size: 'One size', images: [], stock: 5 }),
  });
  if (!imageLessVariant.ok) {
    throw new Error(`POST /api/products/:id/variants rejected a color without photos: ${await imageLessVariant.text()}`);
  }
  const updateImageLessVariant = await fetch(`http://localhost:${port}/api/products/${product.id}/variants/${savedVariant.id}`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${sellerToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ color: 'Blue', size: 'One size', images: [], stock: 5 }),
  });
  if (!updateImageLessVariant.ok) {
    throw new Error(`PUT /api/products/:id/variants/:variantId rejected a color without photos: ${await updateImageLessVariant.text()}`);
  }

  storageModule.storage.getProduct = async (id: string) => id === 'wrong-store'
    ? ({ ...product, id: 'wrong-store', storeId: 'store-2' } as any)
    : undefined;
  const wrongStoreResp = await fetch(`http://localhost:${port}/api/products/wrong-store`);
  if (wrongStoreResp.status !== 404) {
    throw new Error('GET /api/products/:id allowed a product outside the selected single store');
  }

  console.log('✅ products.test passed');
  server.close(() => process.exit(0));
}

run().catch(err => { console.error('❌ products.test failed', err); throw err; });

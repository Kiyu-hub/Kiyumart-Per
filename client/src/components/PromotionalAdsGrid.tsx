import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import ProductCard from '@/components/ProductCard';
import { Card } from '@/components/ui/card';

/**
 * Desktop "Sponsored" row (homepage promotions). Matches the phone home:
 * promoted products use the normal product card, promoted shops use a card of
 * the same size (owner, 7 Dec 2026), in the same grid as Featured Products.
 */
export default function PromotionalAdsGrid() {
  const { data: promos = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/homepage/promotional', 'homepage'],
    queryFn: async () => {
      const res = await fetch('/api/homepage/promotional?section=homepage');
      return res.json();
    },
    staleTime: 55000,
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
  });

  const now = Date.now();
  const visible = (Array.isArray(promos) ? promos : []).filter((p) => (!p.endAt || new Date(p.endAt).getTime() > now) && (p.product || p.store));
  if (isLoading || visible.length === 0) return null;

  return (
    <section className="rounded-2xl border bg-card p-6 shadow-sm mb-8" data-testid="section-sponsored">
      <h2 className="mb-6 text-2xl font-bold tracking-tight">Sponsored</h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {visible.slice(0, 10).map((p) => p.type === 'product' && p.product ? (
          <ProductCard
            key={p.id}
            id={p.product.id}
            name={p.product.name}
            price={p.product.price}
            costPrice={p.product.costPrice || undefined}
            image={p.imageUrl || p.product.images?.[0] || ''}
            imageFit="contain"
            dynamicFields={p.product.dynamicFields}
            rating={p.product.ratings || '0'}
            reviewCount={p.product.totalRatings || 0}
            inStock={(p.product.stock ?? 1) > 0}
          />
        ) : p.store ? (
          <ShopCard key={p.id} promo={p} />
        ) : null)}
      </div>
    </section>
  );
}

/** A promoted shop, the same size as a product card. */
function ShopCard({ promo }: { promo: any }) {
  const store = promo.store;
  const image = promo.imageUrl || store.banner || store.logo || null;
  const link = promo.ctaUrl || `/sellers/${store.primarySellerId || store.sellerId || store.id}`;
  return (
    <Link href={link} data-testid={`card-sponsored-shop-${store.id}`}>
      <Card className="group h-full cursor-pointer overflow-hidden hover-elevate transition-all duration-300">
        <div className="relative aspect-square overflow-hidden bg-muted">
          {image ? (
            <img src={image} alt={store.name} className="h-full w-full object-contain object-center" />
          ) : (
            <div className="grid h-full w-full place-items-center text-4xl font-semibold text-muted-foreground">{String(store.name || '?').slice(0, 1)}</div>
          )}
          {store.logo && image !== store.logo && (
            <img src={store.logo} alt="" className="absolute bottom-2 left-2 h-9 w-9 rounded-full border-2 border-white object-cover" />
          )}
        </div>
        <div className="space-y-0.5 p-3">
          <p className="truncate text-sm font-semibold">{promo.title || store.name}</p>
          <p className="truncate text-xs text-muted-foreground">{promo.description || 'Visit the shop'}</p>
          <p className="text-[11px] font-medium text-muted-foreground">Sponsored</p>
        </div>
      </Card>
    </Link>
  );
}

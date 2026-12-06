import { useState, useEffect, useMemo } from 'react';
import collapseVariants from '../utils/collapseVariants';
import { Link } from 'react-router-dom';
import { ArrowRight, Truck, Banknote, Leaf, RefreshCw, Gift, BadgePercent, LayoutGrid } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import SEOHead from '../components/SEOHead';
import HeroCarousel from '../components/HeroCarousel';
import useStoreSettings from '../hooks/useStoreSettings';
import { getProducts } from '../utils/api.js';
import { formatINR, discountPercent } from '../utils/format';
import { imgSrc, imgProps } from '../utils/img';
import { MithilaSun, MithilaFishPair } from '../components/mithila/Mithila';

const CATEGORIES = [
  { to: '/products?category=makhana', label: 'Makhana', img: '/packaging/makhana-card.jpg' },
  { to: '/products?category=thekua', label: 'Thekua', img: '/packaging/real-thekua-basket.jpg' },
  { to: '/products?category=sattu', label: 'Sattu', img: '/packaging/sattu-card.jpg' },
  { to: '/products?sort=discount', label: 'Offers', icon: BadgePercent },
  { to: '/products', label: 'Shop all', icon: LayoutGrid },
];

// Every row uses the same card size (4 across on desktop). A row with fewer
// than 4 products is centred instead of stretching or leaving a gap.
const Row = ({ title, note, to, products }) => {
  if (!products.length) return null;
  const shown = products.slice(0, 4);
  return (
    <section className="container-page py-5 md:py-8">
      <div className="flex items-center justify-between gap-4 mb-3 md:mb-5">
        <div>
          <h2 className="font-display font-semibold text-2xl md:text-[34px] md:leading-[40px] text-ink tracking-[-0.01em]">{title}</h2>
          {note && <p className="mt-0.5 text-sm md:text-[15px] text-ink-soft">{note}</p>}
        </div>
        <Link to={to} className="inline-flex items-center gap-1 h-11 text-sm font-semibold text-action hover:underline underline-offset-4">
          View all <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="flex gap-3 overflow-x-auto snap-x scroll-pl-4 scrollbar-none -mx-4 px-4 pb-2 md:mx-0 md:px-0 md:gap-5 md:overflow-visible md:justify-center">
        {shown.map((product) => (
          <div key={product._id} className="flex-none w-[44%] sm:w-[30%] snap-start md:w-[calc((100%-3.75rem)/4)]">
            <ProductCard product={product} />
          </div>
        ))}
        {/* Mobile-only: scroll further for the rest */}
        {products.slice(4, 8).map((product) => (
          <div key={product._id} className="flex-none w-[44%] sm:w-[30%] snap-start md:hidden">
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
};

const Home = () => {
  const [products, setProducts] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const { settings, freeShippingThreshold } = useStoreSettings();

  useEffect(() => {
    let alive = true;
    getProducts()
      .then((data) => { if (alive) setProducts(Array.isArray(data) ? data : data.products || []); })
      .catch((error) => console.error('Error fetching products:', error))
      .finally(() => alive && setLoaded(true));
    return () => { alive = false; };
  }, []);

  const byOrder = (a, b) => (a.packOrder || 0) - (b.packOrder || 0);
  const thekua = useMemo(() => products.filter((p) => p.category === 'thekua').sort(byOrder), [products]);
  // Row 1: the three thekua sizes + the best-value pack
  const thekuaRow = useMemo(() => {
    const allSizes = thekua.filter((p) => !p.isBundle);
    // one card per type (Shuddh / Regular), then the other Shuddh gud sizes
    const reps = collapseVariants(allSizes);
    const sizes = [...reps, ...allSizes.filter((p) => !reps.includes(p) && (!p.variant || (/gud|jaggery/i.test(p.sweetener || '') && p.variant === reps[0]?.variant)))];
    const packs = thekua.filter((p) => p.isBundle && !/makhana/i.test(p.name) && !/gift/i.test(p.name));
    return [...sizes, ...packs, ...thekua.filter((p) => p.isBundle)].filter((p, i, a) => a.indexOf(p) === i).slice(0, 4);
  }, [thekua]);
  // Row 2: makhana and sattu, topped up with the thekua + makhana combo
  const pantryRow = useMemo(() => {
    const items = products.filter((p) => p.category === 'makhana' || p.category === 'sattu');
    const combo = thekua.find((p) => p.isBundle && /makhana/i.test(p.name));
    return [...items, ...(combo ? [combo] : [])].slice(0, 4);
  }, [products, thekua]);

  const trust = [
    { icon: Truck, text: freeShippingThreshold ? `Free delivery ${formatINR(freeShippingThreshold)}+` : 'Delivery across India' },
    { icon: Leaf, text: 'Natural · no preservatives' },
    { icon: Banknote, text: 'Secure UPI payment' },
    { icon: RefreshCw, text: '7-day replacement guarantee' },
  ];

  return (
    <div>
      <SEOHead
        title="Buy Bihari Thekua Online – Desi Ghee & Gud, from Munger"
        description="Authentic Bihari thekua made in Munger with whole-wheat atta, gud and desi ghee. No maida, no preservatives. Order thekua online, delivered across India. Also makhana and sattu."
        keywords="thekua online, Bihari thekua, makhana online, phool makhana, roasted makhana, sattu online, Chhath prasad, natural snacks, no preservatives"
        url="/"
        type="website"
      />
      <h1 className="sr-only">VillageCrunch: buy Bihari thekua online, made in Munger</h1>

      <HeroCarousel products={products} freeShippingThreshold={freeShippingThreshold} ready />

      {/* Category circles */}
      <nav aria-label="Shop by category" className="bg-white border-b border-line">
        <ul className="container-page py-4 md:py-6 flex gap-4 sm:gap-8 overflow-x-auto scrollbar-none md:justify-center">
          {CATEGORIES.map(({ to, label, img, icon: Icon }) => (
            <li key={label} className="flex-none">
              <Link to={to} className="group flex flex-col items-center gap-2 w-[72px] md:w-[104px]">
                <span className="w-[68px] h-[68px] md:w-24 md:h-24 rounded-full overflow-hidden bg-cream border-2 border-line group-hover:border-action transition-colors inline-flex items-center justify-center">
                  {img ? (
                    <img src={imgSrc(img, 400)} alt="" width="96" height="96" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  ) : (
                    <Icon className="w-7 h-7 md:w-9 md:h-9 text-action" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </span>
                <span className="text-[13px] md:text-sm font-medium text-ink text-center leading-tight">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {!loaded ? (
        <div className="container-page py-6 grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5" aria-busy="true">
          {[...Array(4)].map((_, i) => <div key={i} className="aspect-[3/4] skeleton" />)}
        </div>
      ) : (
        <>
          {/* Packaging showcase */}
          <section aria-labelledby="pack-title" className="container-page py-6 md:py-10">
            <div className="rounded-xl bg-paper border border-sand/60 overflow-hidden md:grid md:grid-cols-[1.1fr_1fr] md:items-center">
              <img
                {...imgProps('/packaging/thekua-sizes.jpg', '(min-width: 768px) 55vw, 100vw')}
                alt="VillageCrunch Thekua pouches in 200 g, 400 g and 800 g"
                width="2000" height="1500" loading="lazy" decoding="async"
                className="w-full h-auto"
              />
              <div className="p-5 md:p-10">
                <p className="text-xs font-semibold tracking-[0.14em] uppercase text-brand">Jaggery &amp; desi ghee · no maida</p>
                <h2 id="pack-title" className="font-display font-semibold text-2xl md:text-4xl text-ink mt-2">Gaon ka swad, shehar ke liye</h2>
                <p className="text-ink/75 mt-3 max-w-md">Bihar&apos;s traditional thekua, the kind families make at home for Chhath. Whole wheat atta, jaggery and desi ghee. Natural ingredients, no preservatives, direct to your home.</p>
                <ul className="mt-5 grid grid-cols-3 gap-3 max-w-md">
                  {[['200 g', 'thekua-200', '697a51ed6d805b30e09a52e1', '₹299'], ['400 g', 'thekua-400', '697a51ed6d805b30e09a52dc', '₹449'], ['800 g', 'thekua-800', '697a51ed6d805b30e09a52e2', '₹799']].map(([n, k, id, pr]) => (
                    <li key={k}>
                      <Link to={`/product/${id}`} className="block text-center group">
                        <img src={`/packaging/${k}-front.webp`} alt="" width="300" height="400" loading="lazy" decoding="async" className="w-full h-auto drop-shadow-md group-hover:-translate-y-1 transition-transform" />
                        <span className="mt-2 block text-sm font-semibold text-ink">{n}</span>
                        <span className="block text-sm text-ink-soft">{pr}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <Row title="Thekua" note="Fried fresh in our kitchen after you order" to="/products?category=thekua" products={thekuaRow} />

          <Row title="Makhana & Sattu" note="Roasted in desi ghee, or ground from roasted chana" to="/products" products={pantryRow} />

          {/* Story */}
          <section aria-labelledby="story-title" className="container-page py-10 md:py-16">
            <div className="rounded-2xl bg-[#F6EAD4] border border-sand/60 px-5 py-10 md:px-14 md:py-14 grid md:grid-cols-[0.9fr_1.1fr] gap-10 md:gap-14 items-center">
              <div className="relative max-w-[360px] w-full mx-auto">
                <figure className="bg-white p-2.5 pb-3 shadow-[0_12px_30px_-12px_rgba(34,22,15,0.45)] -rotate-2 w-[86%]">
                  <img {...imgProps('/packaging/real-thekua-basket.jpg', '(min-width: 768px) 30vw, 80vw')} alt="Fresh thekua in a basket" width="600" height="600" loading="lazy" decoding="async" className="w-full aspect-square object-cover" />
                  <figcaption className="pt-2 text-center text-[13px] text-ink-soft">Today's batch</figcaption>
                </figure>
                <MithilaSun className="absolute -top-8 -right-2 w-32 md:w-40 h-auto" id="home-sun" />
                <MithilaFishPair className="absolute -bottom-8 right-0 w-24 md:w-28 h-auto" id="home-fish" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-desi-terracotta mb-3">Our kitchen</p>
                <h2 id="story-title" className="font-display font-bold text-[30px] leading-[36px] md:text-[44px] md:leading-[50px] text-ink tracking-[-0.01em]">Made in a village kitchen in Bihar</h2>
                <p className="mt-4 text-[17px] leading-[1.7] text-ink-soft max-w-xl">
                  Every pack starts after you order. The dough is kneaded with gud and desi ghee, pressed in a wooden
                  saancha and fried on a low flame, the same way it is made at home for Chhath.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link to="/what-is-thekua" className="inline-flex items-center h-12 px-6 rounded-md bg-ink text-white font-semibold">What is thekua?</Link>
                  <Link to="/about" className="inline-flex items-center h-12 px-6 rounded-md border border-ink text-ink font-semibold">Our story</Link>
                </div>
              </div>
            </div>
          </section>

        </>
      )}

      {/* Trust strip: icons and a few words only */}
      <section aria-label="Our promises" className="mt-6 bg-white border-y border-line">
        <ul className="container-page py-5 grid grid-cols-2 md:grid-cols-4 gap-y-4 gap-x-3">
          {trust.map(({ icon: Icon, text }) => (
            <li key={text} className="flex flex-col md:flex-row items-center justify-center gap-2 md:gap-3 text-center text-sm font-medium text-ink">
              <span className="w-11 h-11 rounded-full bg-cream inline-flex items-center justify-center flex-shrink-0">
                <Icon className="w-5 h-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

export default Home;

import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import SEOHead from '../components/SEOHead';
import { imgProps } from '../utils/img';
import {
  M, MithilaBorder, MithilaSun, MithilaFishPair, MithilaLotus, MithilaPeacock,
  MithilaChhath, MithilaSaancha,
} from '../components/mithila/Mithila';

const FAQ = [
  ['What is thekua?', 'Thekua is a traditional sweet from Bihar and Jharkhand, made from whole wheat atta, jaggery and ghee, pressed in a wooden mould and fried until crisp. It is best known as the main offering of Chhath Puja.'],
  ['Why is thekua made for Chhath?', 'Chhath is the festival of the sun. Families prepare thekua at home with care and offer it to the setting and rising sun in a bamboo soop, along with fruits and sugarcane.'],
  ['What does thekua taste like?', 'Crunchy outside, slightly dense inside, with the sweetness of jaggery and the aroma of ghee, fennel and cardamom. Somewhere between a biscuit and a sweet.'],
  ['Is thekua only eaten during Chhath?', 'No. Thekua keeps well because it has very little moisture, so homes in Bihar make it through the year, pack it for journeys and send it to family living away from home.'],
];

const INK = '#22160F';
const SOFT = '#5A4434';
// Faint paper grain so the page feels printed, not flat.
const PAPER = `#F6EAD4 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='p'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.35 0 0 0 0 0.25 0 0 0 0 0.15 0 0 0 0.09 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23p)'/%3E%3C/svg%3E")`;

const Label = ({ children }) => (
  <p className="text-[13px] font-semibold tracking-wide mb-3" style={{ color: M.red }}>{children}</p>
);
const H2 = ({ children }) => (
  <h2 className="font-display font-bold text-[30px] leading-[36px] md:text-[44px] md:leading-[50px] tracking-[-0.01em]" style={{ color: INK }}>{children}</h2>
);
const P = ({ children, className = '' }) => (
  <p className={`text-[17px] md:text-lg leading-[1.75] ${className}`} style={{ color: SOFT }}>{children}</p>
);
const Photo = ({ src, alt, tilt = 0, caption, className = '' }) => (
  <figure className={`bg-white p-2.5 pb-3 shadow-[0_12px_30px_-12px_rgba(34,22,15,0.45)] ${className}`} style={{ transform: `rotate(${tilt}deg)` }}>
    <img {...imgProps(src, '(min-width: 768px) 40vw, 90vw')} alt={alt} width="600" height="600" loading="lazy" decoding="async" className="w-full aspect-square object-cover" />
    {caption && <figcaption className="pt-2 text-center text-[13px]" style={{ color: SOFT }}>{caption}</figcaption>}
  </figure>
);

const WhatIsThekua = () => {
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };

  return (
    <div style={{ background: PAPER }}>
      <SEOHead
        title="What is Thekua? The Sweet of Bihar and Chhath Puja"
        description="Thekua is Bihar's traditional sweet of wheat, jaggery and desi ghee, pressed in a wooden saancha and fried. Learn its story, how it is made and why it is offered at Chhath."
        keywords="what is thekua, thekua meaning, thekua chhath, bihari thekua, thekua ingredients, how thekua is made, khajuria"
        url="/what-is-thekua"
        canonical="https://villagecrunch.in/what-is-thekua"
        breadcrumbs={[{ name: 'Home', url: '/' }, { name: 'What is Thekua', url: '/what-is-thekua' }]}
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(faqLd)}</script>
      </Helmet>

      <MithilaBorder className="w-full h-7 md:h-9 block" id="bd1" />

      {/* Opening */}
      <section className="max-w-[1120px] mx-auto px-4 sm:px-6 pt-12 md:pt-20 pb-14 md:pb-24 grid md:grid-cols-[1.05fr_0.95fr] gap-12 md:gap-10 items-center">
        <div>
          <Label>From Bihar</Label>
          <h1 className="font-display font-black text-[46px] leading-[48px] md:text-[78px] md:leading-[78px] tracking-[-0.02em]" style={{ color: INK }}>
            What is thekua?
          </h1>
          <P className="mt-6 max-w-[34rem]">
            If you grew up in Bihar, you already know. For everyone else: thekua is a crisp, slightly dense sweet made
            from wheat flour, jaggery and ghee, pressed into a carved wooden mould and fried until it turns deep golden.
          </P>
          <P className="mt-4 max-w-[34rem]">
            It is what every home makes for Chhath, what goes into the bag when someone leaves for another city, and
            what turns up on the plate when guests drop in.
          </P>
          <Link to="/thekua" className="mt-8 inline-flex items-center h-12 px-6 rounded-md font-semibold text-white" style={{ background: INK }}>
            See our thekua
          </Link>
        </div>
        <div className="relative max-w-[440px] w-full mx-auto">
          <Photo src="/packaging/real-thekua-basket.jpg" alt="Fresh thekua in a basket" tilt={-3} caption="A fresh batch from our kitchen" className="w-[82%]" />
          <MithilaSun className="absolute -top-10 -right-4 w-40 md:w-48 h-auto" id="hero-sun" />
          <MithilaFishPair className="absolute -bottom-10 right-2 w-28 md:w-32 h-auto" id="hero-fish" />
        </div>
      </section>

      {/* Chhath */}
      <section id="story" className="border-y-2" style={{ borderColor: INK, background: '#FFF7EA' }}>
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-14 md:py-20 grid md:grid-cols-2 gap-10 md:gap-14 items-center">
          <div className="border-2" style={{ borderColor: INK }}>
            <MithilaChhath className="w-full h-auto block" id="story-ch" />
          </div>
          <div>
            <Label>Chhath Puja</Label>
            <H2>Made for the sun</H2>
            <P className="mt-5">
              Chhath is the festival of the sun, and thekua is at the heart of it. In the days before, the house is
              cleaned top to bottom and the kitchen is kept separate. Thekua is made by hand with fresh atta, gud and ghee.
            </P>
            <P className="mt-4">
              At the ghat, it is offered to the setting sun and again at sunrise, in a bamboo soop with fruits,
              sugarcane and a diya. Then it is shared with everyone who comes home.
            </P>
          </div>
        </div>
      </section>

      {/* What goes in */}
      <section className="max-w-[1120px] mx-auto px-4 sm:px-6 py-14 md:py-24 grid md:grid-cols-[0.95fr_1.05fr] gap-12 md:gap-16 items-start">
        <div className="md:order-2">
          <Label>What goes in</Label>
          <H2>Nothing you wouldn't find at home</H2>
          <ul className="mt-6">
            {[
              ['Whole wheat atta', 'no maida'],
              ['Gud (jaggery)', 'the traditional sweetener for Chhath'],
              ['Desi ghee', 'in the dough, and in our Shuddh thekua, for frying too'],
              ['Dry coconut', 'grated in'],
              ['Saunf and elaichi', 'for the smell everyone remembers'],
            ].map(([a, b]) => (
              <li key={a} className="py-3.5 flex flex-wrap items-baseline gap-x-3 border-b border-dashed" style={{ borderColor: 'rgba(34,22,15,0.25)' }}>
                <span className="font-display font-bold text-xl" style={{ color: INK }}>{a}</span>
                <span className="text-[16px]" style={{ color: SOFT }}>{b}</span>
              </li>
            ))}
          </ul>
          <P className="mt-5 text-[15px]">No preservatives, no colours, no flavouring. That is also why it keeps: there is almost no moisture in it.</P>
        </div>
        <div className="relative md:order-1 max-w-[420px] w-full mx-auto">
          <Photo src="/packaging/real-thekua-mould.jpg" alt="Thekua next to a carved wooden saancha" tilt={2} caption="The saancha leaves the pattern on top" />
          <MithilaLotus className="absolute -bottom-8 -left-6 w-28 md:w-32 h-auto" id="in-lotus" />
        </div>
      </section>

      {/* The saancha */}
      <section style={{ background: '#FBE2BE' }}>
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-14 md:py-20 grid md:grid-cols-[1.1fr_0.9fr] gap-10 md:gap-14 items-center">
          <div>
            <Label>The saancha</Label>
            <H2>Why every piece has a pattern</H2>
            <P className="mt-5">
              The design on a thekua comes from the saancha, a small carved wooden mould. Many families keep the same
              one for years. If there is no saancha at home, people press the dough with a fork, or simply with their palm.
            </P>
            <P className="mt-4">
              The dough is mixed with melted gud, kneaded with ghee until it is firm, pressed piece by piece, and fried
              slowly on a low flame. Rush it, and the outside burns before the inside cooks.
            </P>
          </div>
          <MithilaSaancha className="w-full max-w-[400px] mx-auto h-auto" id="mk-sc" />
        </div>
      </section>

      {/* Why it travels */}
      <section className="max-w-[1120px] mx-auto px-4 sm:px-6 py-14 md:py-24 grid md:grid-cols-[0.8fr_1.2fr] gap-10 md:gap-16 items-center">
        <MithilaPeacock className="w-full max-w-[320px] mx-auto h-auto" id="pk" />
        <div>
          <Label>Beyond the festival</Label>
          <H2>The sweet that travels</H2>
          <P className="mt-5">
            Because it stays good for weeks, thekua goes everywhere. Into suitcases for hostels and first jobs, into
            parcels for children in Delhi, Bengaluru or Mumbai, and into the dabba for a long train journey.
          </P>
          <blockquote className="mt-7 pl-5 border-l-4 font-display italic text-[22px] md:text-[26px] leading-snug" style={{ borderColor: M.red, color: INK }}>
            Ask anyone from Bihar living away from home what the first bite reminds them of.
          </blockquote>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t-2" style={{ borderColor: INK, background: '#FFF7EA' }}>
        <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-14 md:py-20">
          <H2>Questions people ask us</H2>
          <div className="mt-6">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-4 border-b" style={{ borderColor: 'rgba(34,22,15,0.2)' }}>
                <summary className="cursor-pointer font-semibold text-lg list-none flex justify-between gap-4" style={{ color: INK }}>
                  {q}<span className="group-open:rotate-45 transition-transform text-2xl leading-none" style={{ color: M.red }} aria-hidden="true">+</span>
                </summary>
                <P className="mt-2">{a}</P>
              </details>
            ))}
          </div>
          <p className="mt-8 text-sm" style={{ color: SOFT }}>The drawings on this page are in the style of Mithila (Madhubani) painting, the folk art of Bihar.</p>
        </div>
      </section>

      {/* Close */}
      <section className="text-center" style={{ background: M.red }}>
        <MithilaBorder className="w-full h-7 md:h-9 block" colors={[M.indigo, M.yellow, M.green]} id="bd2" />
        <div className="max-w-2xl mx-auto px-4 py-14 md:py-16">
          <h2 className="font-display font-bold text-[32px] leading-[38px] md:text-[46px] md:leading-[52px] text-white">Try it the way Bihar makes it</h2>
          <p className="mt-3 text-lg text-white/90">We make each order fresh in our kitchen in Bihar, after you place it.</p>
          <Link to="/thekua" className="mt-7 inline-flex items-center h-12 px-7 rounded-md font-bold" style={{ background: '#FFF7EA', color: INK }}>
            Shop thekua
          </Link>
        </div>
      </section>
    </div>
  );
};

export default WhatIsThekua;

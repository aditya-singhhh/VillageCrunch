import { ChefHat, Leaf, MapPin, MessageCircle, ShoppingBag, Flame, Package, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import VillageKitchenArt from '../components/VillageKitchenArt';

const steps = [
  { icon: ShoppingBag, title: 'You place an order', text: 'Pick your thekua, nimki or makhana. Cash on Delivery is available.' },
  { icon: Flame, title: 'We make it fresh', text: 'Your batch is made after you order: dough kneaded, pressed in the saancha and fried.' },
  { icon: Package, title: 'Packed and sealed', text: 'Cooled and packed in sealed pouches so it stays crisp on the way.' },
  { icon: Truck, title: 'From Bihar to your door', text: 'Shipped from our kitchen in Bihar, with a tracking link on WhatsApp.' },
];

const values = [
  { icon: ChefHat, title: 'Made after you order', text: 'No warehouse stock. Every pack starts in our kitchen once your order comes in.' },
  { icon: Leaf, title: 'Simple ingredients', text: 'Wheat flour, jaggery and desi ghee in our Shuddh thekua. No maida, no refined sugar, no preservatives.' },
  { icon: MapPin, title: "Bihar's own recipes", text: 'Thekua, nimki and makhana made the way they are made at home in Bihar.' },
  { icon: MessageCircle, title: 'A real person on WhatsApp', text: 'Questions about your order? Message us and the kitchen team replies.' },
];

const About = () => {
  return (
    <div className="bg-paper">
      <SEOHead
        title="About VillageCrunch – Thekua from a Village Kitchen in Bihar"
        description="VillageCrunch makes Bihar's thekua, nimki and ghee roasted makhana in a village kitchen in Bihar. Made fresh after you order, with wheat flour, jaggery and desi ghee."
        keywords="VillageCrunch story, Bihar thekua, village kitchen Bihar, desi ghee thekua, homemade thekua online, Bihar snacks"
        url="/about"
        breadcrumbs={[
          { name: 'Home', url: '/' },
          { name: 'About Us', url: '/about' },
        ]}
      />

      {/* Hero */}
      <section className="bg-brand text-white py-12 md:py-20">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-10 text-center">
          <p className="uppercase tracking-[0.2em] text-sm font-semibold text-[#F2C14E] mb-4">Our story</p>
          <h1 className="text-[34px] leading-[40px] md:text-[52px] md:leading-[58px] font-display font-bold mb-6">
            From a village kitchen in Bihar
          </h1>
          <p className="text-lg md:text-xl max-w-3xl mx-auto opacity-90">
            Thekua, nimki and ghee roasted makhana, made the way Bihar has always made them, and sent fresh to your home.
          </p>
        </div>
      </section>

      {/* Story + illustration */}
      <section className="py-12 md:py-20">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid md:grid-cols-2 gap-10 md:gap-16 items-center">
            <div className="order-2 md:order-1">
              <h2 className="text-2xl md:text-[36px] md:leading-[42px] font-display font-semibold text-desi-brown mb-6">
                Where every pack begins
              </h2>
              <p className="text-ink-soft mb-4 leading-relaxed text-lg">
                VillageCrunch started in a home kitchen in a village in Bihar, with the thekua we grew up eating
                at every Chhath and every family gathering.
              </p>
              <p className="text-ink-soft mb-4 leading-relaxed text-lg">
                It is still made there today. Wheat flour, jaggery and desi ghee are kneaded by hand, pressed in a
                wooden saancha and fried on the chulha, one batch at a time.
              </p>
              <p className="text-ink-soft leading-relaxed text-lg">
                We make your order only after you place it, so what reaches you tastes like it came from home,
                not from a shop shelf.
              </p>
            </div>
            <div className="order-1 md:order-2">
              <VillageKitchenArt className="w-full h-auto drop-shadow-xl" />
            </div>
          </div>
        </div>
      </section>

      {/* How it's made */}
      <section className="py-12 md:py-20 bg-desi-cream">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-10">
          <h2 className="text-2xl md:text-[36px] md:leading-[42px] font-display font-semibold text-desi-brown mb-10 md:mb-14 text-center">
            From our chulha to your door
          </h2>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="bg-white rounded-2xl p-6 shadow-card relative">
                <span className="absolute top-5 right-6 font-display italic text-4xl text-desi-gold/25">0{i + 1}</span>
                <div className="w-12 h-12 rounded-full bg-desi-brown flex items-center justify-center mb-5">
                  <Icon className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-lg font-bold mb-2 text-desi-brown">{title}</h3>
                <p className="text-ink-soft leading-relaxed">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Values */}
      <section className="py-12 md:py-20">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-10">
          <h2 className="text-2xl md:text-[36px] md:leading-[42px] font-display font-semibold text-desi-brown mb-10 md:mb-14 text-center">
            What we stand by
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {values.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-[#EADFCF] bg-white p-6">
                <Icon className="w-8 h-8 text-desi-gold mb-4" />
                <h3 className="text-lg font-bold mb-2 text-desi-brown">{title}</h3>
                <p className="text-ink-soft leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section className="py-12 md:py-20 bg-brand text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl md:text-[36px] md:leading-[42px] font-display font-semibold mb-4">Taste Bihar at home</h2>
          <p className="text-lg md:text-xl mb-8 opacity-90">Made fresh in our village kitchen after you order.</p>
          <Link
            to="/products"
            className="inline-block bg-white text-desi-brown font-bold px-8 py-4 rounded-lg hover:bg-desi-cream transition text-lg"
          >
            Shop now
          </Link>
        </div>
      </section>
    </div>
  );
};

export default About;

// Illustration of a village kitchen in Bihar: mud house, clay chulha with kadhai,
// wooden thekua saancha and a plate of thekua. Pure SVG so it stays sharp and light.
const VillageKitchenArt = ({ className = '' }) => (
  <svg
    viewBox="0 0 600 520"
    className={className}
    role="img"
    aria-label="Illustration of a village kitchen in Bihar with a clay chulha, kadhai and fresh thekua"
  >
    <defs>
      <linearGradient id="vk-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F6D9A8" />
        <stop offset="1" stopColor="#FBEBD0" />
      </linearGradient>
      <linearGradient id="vk-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#C98A55" />
        <stop offset="1" stopColor="#B4723F" />
      </linearGradient>
      <linearGradient id="vk-ghee" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F2C14E" />
        <stop offset="1" stopColor="#D99A2B" />
      </linearGradient>
    </defs>

    {/* sky + sun */}
    <rect width="600" height="520" rx="28" fill="url(#vk-sky)" />
    <circle cx="470" cy="110" r="54" fill="#F2B45A" opacity="0.85" />
    <circle cx="470" cy="110" r="78" fill="#F2B45A" opacity="0.18" />

    {/* distant fields */}
    <path d="M0 300 C120 270 220 290 320 278 S520 262 600 280 V360 H0Z" fill="#9DB36B" opacity="0.55" />
    <path d="M0 320 C140 300 260 318 380 306 S540 296 600 306 V380 H0Z" fill="#7E9A4E" opacity="0.6" />

    {/* palm tree */}
    <rect x="520" y="170" width="10" height="150" rx="5" fill="#7A4B2A" />
    <path d="M525 172 C495 150 470 156 455 170 C480 160 500 166 525 176Z" fill="#4F7A3A" />
    <path d="M525 172 C555 148 582 154 596 170 C572 160 550 166 525 176Z" fill="#4F7A3A" />
    <path d="M525 170 C512 140 490 128 470 130 C492 140 508 152 523 176Z" fill="#5E8C45" />
    <path d="M525 170 C540 138 562 126 584 128 C562 140 544 152 527 176Z" fill="#5E8C45" />

    {/* mud house */}
    <rect x="70" y="190" width="250" height="160" fill="url(#vk-wall)" />
    <path d="M50 198 L195 112 L340 198 Z" fill="#8A5A2B" />
    <path d="M50 198 L195 112 L340 198" fill="none" stroke="#6E431E" strokeWidth="6" strokeLinejoin="round" />
    {/* thatch lines */}
    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
      <path key={i} d={`M${78 + i * 34} ${182 - (i < 4 ? i * 14 : (7 - i) * 14)} l10 18`} stroke="#6E431E" strokeWidth="3" strokeLinecap="round" />
    ))}
    {/* door + window */}
    <path d="M168 350 V268 a28 28 0 0 1 56 0 V350Z" fill="#5A3417" />
    <rect x="98" y="232" width="44" height="40" rx="4" fill="#5A3417" />
    <path d="M120 232 V272 M98 252 H142" stroke="#C98A55" strokeWidth="3" />
    {/* wall motif (madhubani-style dots) */}
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
      <circle key={i} cx={88 + i * 24} cy="206" r="4" fill="#F3E0BE" />
    ))}
    <path d="M250 236 l16 -16 l16 16 l-16 16z" fill="none" stroke="#F3E0BE" strokeWidth="3" />
    <circle cx="266" cy="236" r="4" fill="#F3E0BE" />

    {/* tulsi chaura */}
    <rect x="356" y="300" width="44" height="50" rx="4" fill="#D9A06A" />
    <rect x="350" y="294" width="56" height="10" rx="3" fill="#B4723F" />
    <path d="M378 294 C370 270 362 262 356 258 M378 294 C380 266 386 256 394 250 M378 294 C378 272 378 262 378 246" stroke="#4F7A3A" strokeWidth="4" strokeLinecap="round" fill="none" />
    <circle cx="356" cy="258" r="6" fill="#5E8C45" />
    <circle cx="394" cy="250" r="6" fill="#5E8C45" />
    <circle cx="378" cy="244" r="6" fill="#5E8C45" />

    {/* ground / aangan */}
    <path d="M0 350 H600 V492 a28 28 0 0 1 -28 28 H28 a28 28 0 0 1 -28 -28Z" fill="#E7C79A" />
    <path d="M0 350 H600" stroke="#C9A06E" strokeWidth="3" />

    {/* chulha (clay stove) */}
    <path d="M60 470 V418 a62 30 0 0 1 124 0 V470Z" fill="#B4723F" />
    <ellipse cx="122" cy="418" rx="62" ry="16" fill="#9C5F33" />
    <path d="M100 470 V446 a22 22 0 0 1 44 0 V470Z" fill="#3A1E0F" />
    {/* fire */}
    <path d="M110 470 C108 456 116 452 118 444 C122 454 128 456 126 470Z" fill="#F08A2E" />
    <path d="M116 470 C116 462 120 460 121 454 C124 460 126 464 124 470Z" fill="#F7C64B" />
    {/* kadhai with ghee */}
    <path d="M58 404 a64 30 0 0 0 128 0Z" fill="#3B3B3B" />
    <ellipse cx="122" cy="404" rx="64" ry="12" fill="url(#vk-ghee)" />
    <path d="M54 402 h-12 M190 402 h12" stroke="#3B3B3B" strokeWidth="6" strokeLinecap="round" />
    {/* thekua frying */}
    <ellipse cx="104" cy="404" rx="14" ry="6" fill="#B5652A" />
    <ellipse cx="134" cy="402" rx="14" ry="6" fill="#C2732F" />
    {/* steam */}
    <path d="M100 386 c-8 -12 8 -18 0 -30 M124 384 c-8 -12 8 -18 0 -30 M148 386 c-8 -12 8 -18 0 -30" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.7" />

    {/* wooden saancha (thekua mould) */}
    <g transform="translate(230 420) rotate(-8)">
      <rect x="0" y="0" width="92" height="56" rx="10" fill="#8A5A2B" />
      <rect x="92" y="18" width="40" height="20" rx="8" fill="#7A4B2A" />
      <circle cx="46" cy="28" r="20" fill="#A8703D" />
      {[0, 45, 90, 135].map((a) => (
        <path key={a} d="M46 10 V46" stroke="#7A4B2A" strokeWidth="2.5" transform={`rotate(${a} 46 28)`} />
      ))}
    </g>

    {/* brass plate of thekua */}
    <ellipse cx="460" cy="452" rx="104" ry="30" fill="#C99A3B" />
    <ellipse cx="460" cy="446" rx="94" ry="24" fill="#E2B85A" />
    {[
      [412, 440], [448, 434], [486, 438], [430, 454], [470, 452], [506, 452], [460, 444],
    ].map(([x, y], i) => (
      <g key={i}>
        <ellipse cx={x} cy={y} rx="22" ry="11" fill={i % 2 ? '#B5652A' : '#C27434'} />
        <path d={`M${x - 12} ${y} H${x + 12} M${x} ${y - 7} V${y + 7}`} stroke="#8E4A1C" strokeWidth="2" strokeLinecap="round" />
      </g>
    ))}

    {/* jaggery + ghee jar */}
    <path d="M540 392 h36 l-4 44 h-28z" fill="#F3E0BE" stroke="#C99A3B" strokeWidth="3" />
    <rect x="536" y="384" width="44" height="10" rx="4" fill="#C99A3B" />
    <rect x="544" y="408" width="28" height="14" rx="3" fill="url(#vk-ghee)" />
    <path d="M520 470 l14 -18 l20 6 l-6 18z" fill="#8E4A1C" />
  </svg>
);

export default VillageKitchenArt;

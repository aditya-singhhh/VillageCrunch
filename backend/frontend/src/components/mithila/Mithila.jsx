// Mithila (Madhubani) style motifs, drawn as SVG: bold black outlines, double lines,
// flat bharni colours and fine kachni hatching. Shared palette so every piece matches.
export const M = {
  ink: '#1E1410',
  paper: '#F7EBD3',
  red: '#C8352B',
  yellow: '#F2B01E',
  orange: '#E06A22',
  green: '#2F8A57',
  indigo: '#2D4A9A',
  pink: '#E0708F',
  brown: '#8A4A22',
};

const S = { stroke: M.ink, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' };

// Reusable defs: hatching patterns used inside double outlines.
export const MithilaDefs = ({ id = 'm' }) => (
  <defs>
    <filter id={`${id}-rough`} x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G" />
    </filter>
    <pattern id={`${id}-hatch`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="8" stroke={M.ink} strokeWidth="1.6" />
    </pattern>
    <pattern id={`${id}-dots`} width="10" height="10" patternUnits="userSpaceOnUse">
      <circle cx="5" cy="5" r="1.8" fill={M.ink} />
    </pattern>
  </defs>
);

/** Horizontal border band: triangles, dots and a petal row, repeated. */
export const MithilaBorder = ({ className = '', colors = [M.red, M.yellow, M.green], id = 'bd' }) => (
  <svg viewBox="0 0 400 40" preserveAspectRatio="none" className={className} aria-hidden="true">
    <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
    <rect width="400" height="40" fill={M.paper} />
    <line x1="0" y1="3" x2="400" y2="3" {...S} />
    <line x1="0" y1="37" x2="400" y2="37" {...S} />
    {Array.from({ length: 20 }).map((_, i) => (
      <g key={i} transform={`translate(${i * 20} 0)`}>
        <path d="M0 37 L10 10 L20 37 Z" fill={colors[i % colors.length]} {...S} strokeWidth="2.2" />
        <circle cx="10" cy="27" r="2.6" fill={M.paper} stroke={M.ink} strokeWidth="1.5" />
        <circle cx="20" cy="8" r="2.2" fill={M.ink} />
      </g>
    ))}
    </g>
  </svg>
);

/** Vertical-friendly fish-scale border used around frames. */
export const MithilaFrame = ({ children, className = '' }) => (
  <div className={`relative p-3 md:p-4 bg-[#F7EBD3] ${className}`} style={{ border: `3px solid ${M.ink}` }}>
    <div
      className="absolute inset-1.5 pointer-events-none"
      style={{
        border: `6px solid transparent`,
        borderImage: `repeating-linear-gradient(45deg, ${M.red} 0 8px, ${M.paper} 8px 12px, ${M.yellow} 12px 20px, ${M.paper} 20px 24px) 6`,
      }}
    />
    <div className="relative" style={{ border: `2px solid ${M.ink}` }}>{children}</div>
  </div>
);

/** Sun with a face, petal rays and double-ring outline: the Chhath sun. */
export const MithilaSun = ({ className = '', id = 'sun' }) => (
  <svg viewBox="0 0 240 240" className={className} role="img" aria-label="Mithila style sun">
    <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
    {Array.from({ length: 16 }).map((_, i) => (
      <path
        key={i}
        d="M120 8 C132 30 132 44 120 60 C108 44 108 30 120 8Z"
        fill={i % 2 ? M.orange : M.red}
        {...S}
        transform={`rotate(${i * 22.5} 120 120)`}
      />
    ))}
    <circle cx="120" cy="120" r="62" fill={`url(#${id}-hatch)`} {...S} />
    <circle cx="120" cy="120" r="52" fill={M.yellow} {...S} />
    {/* face */}
    <path d="M92 108 C98 100 110 100 114 108 C108 114 98 114 92 108Z" fill={M.paper} {...S} strokeWidth="2.4" />
    <path d="M126 108 C130 100 142 100 148 108 C142 114 132 114 126 108Z" fill={M.paper} {...S} strokeWidth="2.4" />
    <circle cx="104" cy="108" r="3.4" fill={M.ink} />
    <circle cx="136" cy="108" r="3.4" fill={M.ink} />
    <path d="M88 98 C96 90 108 90 114 96 M126 96 C132 90 144 90 152 98" fill="none" {...S} strokeWidth="2.4" />
    <path d="M120 112 C118 122 116 126 122 128" fill="none" {...S} strokeWidth="2.4" />
    <path d="M106 140 C114 146 126 146 134 140" fill={M.red} {...S} strokeWidth="2.4" />
    <circle cx="120" cy="88" r="4" fill={M.red} stroke={M.ink} strokeWidth="2" />
      </g>
  </svg>
);

/** A pair of fish: the Mithila sign of abundance and good luck. */
export const MithilaFishPair = ({ className = '', id = 'fish' }) => {
  const Fish = ({ flip, color }) => (
    <g transform={flip ? 'translate(260 0) scale(-1 1)' : undefined}>
      <path d="M30 70 C70 20 150 20 190 70 C150 120 70 120 30 70Z" fill={color} {...S} />
      <path d="M190 70 L235 38 C228 58 228 82 235 102 Z" fill={M.yellow} {...S} />
      <path d="M44 70 C74 40 140 40 170 70 C140 100 74 100 44 70Z" fill={`url(#${id}-hatch)`} {...S} strokeWidth="2" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${86 + i * 20} 54 C${96 + i * 20} 62 ${96 + i * 20} 78 ${86 + i * 20} 86`} fill="none" {...S} strokeWidth="2" />
      ))}
      <circle cx="62" cy="64" r="9" fill={M.paper} {...S} strokeWidth="2.4" />
      <circle cx="62" cy="64" r="3.6" fill={M.ink} />
      <path d="M100 30 C110 14 132 14 140 28" fill={M.green} {...S} strokeWidth="2.4" />
      <path d="M100 110 C110 126 132 126 140 112" fill={M.green} {...S} strokeWidth="2.4" />
    </g>
  );
  return (
    <svg viewBox="0 0 260 260" className={className} role="img" aria-label="Pair of fish in Mithila style">
      <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
      <g transform="translate(0 10)"><Fish color={M.indigo} /></g>
      <g transform="translate(0 120)"><Fish flip color={M.red} /></g>
        </g>
  </svg>
  );
};

/** Lotus with layered petals. */
export const MithilaLotus = ({ className = '', id = 'lotus' }) => (
  <svg viewBox="0 0 240 180" className={className} role="img" aria-label="Lotus in Mithila style">
    <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
    <path d="M30 150 C70 170 170 170 210 150" fill="none" {...S} />
    {[-60, -30, 30, 60].map((a, i) => (
      <path key={a} d="M120 150 C100 110 104 80 120 56 C136 80 140 110 120 150Z" fill={i % 2 ? M.pink : M.red} {...S} transform={`rotate(${a} 120 150)`} />
    ))}
    <path d="M120 150 C96 104 100 64 120 30 C140 64 144 104 120 150Z" fill={M.pink} {...S} />
    <path d="M120 140 C106 108 108 78 120 52 C132 78 134 108 120 140Z" fill={`url(#${id}-hatch)`} {...S} strokeWidth="2" />
    <ellipse cx="120" cy="152" rx="34" ry="10" fill={M.yellow} {...S} />
    {[96, 108, 120, 132, 144].map((x) => (
      <circle key={x} cx={x} cy="152" r="2.4" fill={M.ink} />
    ))}
      </g>
  </svg>
);

/** Peacock in profile with a fanned tail. */
export const MithilaPeacock = ({ className = '', id = 'pea' }) => (
  <svg viewBox="0 0 300 260" className={className} role="img" aria-label="Peacock in Mithila style">
    <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
    {Array.from({ length: 7 }).map((_, i) => {
      const a = -70 + i * 22;
      return (
        <g key={i} transform={`rotate(${a} 170 170)`}>
          <path d="M170 170 C160 120 160 80 170 40 C180 80 180 120 170 170Z" fill={M.green} {...S} strokeWidth="2.4" />
          <ellipse cx="170" cy="58" rx="12" ry="16" fill={M.indigo} {...S} strokeWidth="2.4" />
          <circle cx="170" cy="58" r="5" fill={M.yellow} stroke={M.ink} strokeWidth="2" />
        </g>
      );
    })}
    <path d="M80 200 C90 150 140 140 170 170 C150 200 120 214 80 200Z" fill={M.indigo} {...S} />
    <path d="M94 196 C104 166 136 158 156 174 C140 194 120 202 94 196Z" fill={`url(#${id}-hatch)`} {...S} strokeWidth="2" />
    <path d="M96 182 C84 150 78 120 92 96 C104 92 112 100 108 112 C100 130 104 160 116 176" fill={M.indigo} {...S} />
    <circle cx="96" cy="104" r="4" fill={M.paper} stroke={M.ink} strokeWidth="2" />
    <path d="M86 100 L68 106 L86 110Z" fill={M.yellow} {...S} strokeWidth="2.2" />
    <path d="M94 94 L88 72 M98 92 L98 70 M102 94 L108 72" {...S} strokeWidth="2.2" />
    <circle cx="88" cy="70" r="3.4" fill={M.red} stroke={M.ink} strokeWidth="1.6" />
    <circle cx="98" cy="68" r="3.4" fill={M.red} stroke={M.ink} strokeWidth="1.6" />
    <circle cx="108" cy="70" r="3.4" fill={M.red} stroke={M.ink} strokeWidth="1.6" />
    <path d="M110 208 L104 238 M130 208 L132 238" {...S} />
    <path d="M94 238 H114 M122 238 H142" {...S} />
      </g>
  </svg>
);

/** One thekua with its saancha pattern, used as a motif and in lists. */
export const MithilaThekua = ({ className = '', id = 'tk' }) => (
  <svg viewBox="0 0 120 90" className={className} role="img" aria-label="Thekua">
    <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
    <ellipse cx="60" cy="45" rx="52" ry="36" fill={M.brown} {...S} />
    <ellipse cx="60" cy="45" rx="42" ry="27" fill={M.orange} {...S} strokeWidth="2.2" />
    <g transform="translate(60 45) scale(1 0.66)">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => (
        <path key={a} d="M0 -36 C6 -24 6 -16 0 -8 C-6 -16 -6 -24 0 -36Z" fill={i % 2 ? M.yellow : M.red} stroke={M.ink} strokeWidth="2" transform={`rotate(${a})`} />
      ))}
      <circle r="7" fill={M.paper} stroke={M.ink} strokeWidth="2" />
    </g>
      </g>
  </svg>
);

/** Chhath scene: setting sun over the river, a soop (bamboo basket) of thekua, diyas and sugarcane. */
export const MithilaChhath = ({ className = '', id = 'ch' }) => (
  <svg viewBox="0 0 600 420" className={className} role="img" aria-label="Chhath scene in Mithila style: sun over the river and a basket of thekua">
    <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
    <rect width="600" height="420" fill={M.paper} />
    {/* sun */}
    <g transform="translate(300 40) scale(0.62)">
      {Array.from({ length: 16 }).map((_, i) => (
        <path key={i} d="M120 8 C132 30 132 44 120 60 C108 44 108 30 120 8Z" fill={i % 2 ? M.orange : M.red} {...S} transform={`rotate(${i * 22.5} 120 120)`} />
      ))}
      <circle cx="120" cy="120" r="62" fill={`url(#${id}-hatch)`} {...S} />
      <circle cx="120" cy="120" r="52" fill={M.yellow} {...S} />
      <circle cx="104" cy="112" r="4" fill={M.ink} /><circle cx="136" cy="112" r="4" fill={M.ink} />
      <path d="M104 138 C114 146 126 146 136 138" fill="none" {...S} />
    </g>
    {/* river with waves */}
    <rect x="0" y="230" width="600" height="190" fill={M.indigo} />
    {Array.from({ length: 5 }).map((_, r) => (
      <path
        key={r}
        d={`M0 ${250 + r * 34} ${Array.from({ length: 13 }).map((_, i) => `q 25 -14 50 0`).join(' ')}`}
        fill="none"
        stroke={M.paper}
        strokeWidth="3"
        strokeLinecap="round"
        transform={`translate(${r % 2 ? -25 : 0} 0)`}
      />
    ))}
    {/* fish in river */}
    <g transform="translate(70 330) scale(0.5)">
      <path d="M30 70 C70 20 150 20 190 70 C150 120 70 120 30 70Z" fill={M.red} {...S} />
      <path d="M190 70 L235 38 C228 58 228 82 235 102 Z" fill={M.yellow} {...S} />
      <circle cx="62" cy="64" r="9" fill={M.paper} {...S} /><circle cx="62" cy="64" r="3.6" fill={M.ink} />
    </g>
    <g transform="translate(420 360) scale(-0.42 0.42)">
      <path d="M30 70 C70 20 150 20 190 70 C150 120 70 120 30 70Z" fill={M.yellow} {...S} />
      <path d="M190 70 L235 38 C228 58 228 82 235 102 Z" fill={M.red} {...S} />
      <circle cx="62" cy="64" r="9" fill={M.paper} {...S} /><circle cx="62" cy="64" r="3.6" fill={M.ink} />
    </g>
    {/* ghat steps */}
    <path d="M0 230 H600" {...S} strokeWidth="4" />
    {/* sugarcane */}
    {[60, 86].map((x, k) => (
      <g key={x}>
        <path d={`M${x} 228 L${x + 10} 60`} stroke={M.green} strokeWidth="9" strokeLinecap="round" />
        <path d={`M${x} 228 L${x + 10} 60`} fill="none" {...S} strokeWidth="2" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${x - 3 + i * 2} ${200 - i * 32} h10`} {...S} strokeWidth="2.4" />
        ))}
        <path d={`M${x + 10} 64 C${x - 20 + k * 10} 40 ${x - 40} 50 ${x - 48} 60 M${x + 10} 64 C${x + 30} 36 ${x + 56} 40 ${x + 66} 52`} fill="none" stroke={M.green} strokeWidth="5" strokeLinecap="round" />
      </g>
    ))}
    {/* soop basket with thekua */}
    <g transform="translate(200 150)">
      <path d="M0 70 C20 10 180 10 200 70 C140 92 60 92 0 70Z" fill={M.yellow} {...S} />
      <path d="M14 66 C34 24 166 24 186 66" fill={`url(#${id}-hatch)`} {...S} strokeWidth="2" />
      {[[56, 44], [92, 34], [128, 36], [160, 48], [74, 62], [112, 58], [146, 64]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x - 22} ${y - 14}) scale(0.38)`}>
          <ellipse cx="60" cy="45" rx="52" ry="36" fill={M.brown} {...S} strokeWidth="5" />
          <ellipse cx="60" cy="45" rx="40" ry="26" fill={M.orange} {...S} strokeWidth="4" />
          <path d="M20 45 H100 M60 20 V70" stroke={M.ink} strokeWidth="4" />
        </g>
      ))}
      <path d="M100 10 C96 -4 104 -4 100 -16" fill="none" {...S} />
    </g>
    {/* diyas */}
    {[440, 490, 540].map((x) => (
      <g key={x} transform={`translate(${x} 190)`}>
        <path d="M-22 20 C-16 36 16 36 22 20 Z" fill={M.red} {...S} />
        <path d="M0 18 C-8 6 -2 -6 0 -14 C2 -6 8 6 0 18Z" fill={M.yellow} {...S} strokeWidth="2.4" />
      </g>
    ))}
    {/* frame */}
    <rect x="6" y="6" width="588" height="408" fill="none" {...S} strokeWidth="5" />
      </g>
  </svg>
);

/** Wooden saancha (mould) with carved pattern. */
export const MithilaSaancha = ({ className = '', id = 'sc' }) => (
  <svg viewBox="0 0 300 200" className={className} role="img" aria-label="Wooden thekua saancha (mould)">
    <MithilaDefs id={id} />
    <g filter={`url(#${id}-rough)`}>
    <rect x="20" y="40" width="190" height="120" rx="18" fill={M.brown} {...S} />
    <rect x="34" y="54" width="162" height="92" rx="12" fill={`url(#${id}-hatch)`} {...S} strokeWidth="2" />
    <rect x="210" y="80" width="70" height="40" rx="14" fill={M.brown} {...S} />
    <circle cx="115" cy="100" r="40" fill={M.orange} {...S} />
    {Array.from({ length: 8 }).map((_, i) => (
      <path key={i} d="M115 64 C122 80 122 88 115 100 C108 88 108 80 115 64Z" fill={i % 2 ? M.yellow : M.red} {...S} strokeWidth="2" transform={`rotate(${i * 45} 115 100)`} />
    ))}
    <circle cx="115" cy="100" r="7" fill={M.paper} {...S} strokeWidth="2" />
      </g>
  </svg>
);

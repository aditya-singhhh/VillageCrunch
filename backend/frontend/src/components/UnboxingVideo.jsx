import { useState } from 'react';
import { Play } from 'lucide-react';

/** Real customer unboxing: loads nothing heavy until tapped, then plays with sound. */
const UnboxingVideo = ({ className = '' }) => {
  const [play, setPlay] = useState(false);
  return (
    <div className={`rounded-lg border border-line bg-white p-3 ${className}`}>
      <p className="text-sm font-semibold text-ink">Real customer unboxing</p>
      <p className="text-xs text-ink-soft">See it opened and tasted, 31 seconds</p>
      <div className="mt-2 mx-auto w-full max-w-[260px] aspect-[9/16] rounded-md overflow-hidden bg-black relative">
        {play ? (
          <video src="/packaging/unboxing-31s.mp4" poster="/packaging/unboxing-poster.jpg" className="w-full h-full object-cover" controls autoPlay playsInline />
        ) : (
          <button type="button" onClick={() => setPlay(true)} className="group w-full h-full" aria-label="Play customer unboxing video">
            <img src="/packaging/unboxing-poster.jpg" alt="Customer opening a VillageCrunch thekua pack" width="540" height="960" loading="lazy" decoding="async" className="w-full h-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="w-16 h-16 rounded-full bg-white/90 shadow-raised inline-flex items-center justify-center group-hover:scale-105 transition-transform">
                <Play className="w-7 h-7 text-brand ml-1" fill="currentColor" aria-hidden="true" />
              </span>
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

export default UnboxingVideo;

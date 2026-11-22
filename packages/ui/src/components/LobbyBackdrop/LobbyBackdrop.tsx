export interface LobbyBackdropProps {
  className?: string;
}

/**
 * Latar dekoratif layar lobi: bintang statis + dua lapis ombak laut lembut (docs/05 §1 & prototype.html).
 * Hanya dipasang di layar lobi (Onboarding, Beranda, Pustaka, Galeri Tema, Paket); Studio harus tetap tenang.
 * Disembunyikan otomatis pada tema kontras tinggi (`hc`) dan `forced-colors`.
 */
export function LobbyBackdrop({ className }: LobbyBackdropProps) {
  return (
    <div
      aria-hidden="true"
      data-gk-lobby-backdrop=""
      className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden${className ? ` ${className}` : ''}`}
    >
      <svg
        data-gk-lobby-stars=""
        viewBox="0 0 1200 600"
        preserveAspectRatio="xMidYMin slice"
        aria-hidden="true"
        focusable="false"
        className="absolute left-0 top-0 h-[min(100%,720px)] w-full"
        style={{ color: 'var(--lobby-star)' }}
      >
        <g fill="currentColor">
          <circle cx="543" cy="313" r="1.6" opacity="0.8" />
          <circle cx="609" cy="329" r="1" opacity="0.8" />
          <circle cx="756" cy="444" r="1" opacity="0.8" />
          <circle cx="364" cy="51" r="1" opacity="0.8" />
          <circle cx="1158" cy="366" r="2" opacity="0.5" />
          <circle cx="748" cy="466" r="1" opacity="0.35" />
          <circle cx="43" cy="493" r="2" opacity="0.35" />
          <circle cx="934" cy="183" r="2" opacity="0.5" />
          <circle cx="623" cy="359" r="1.6" opacity="0.35" />
          <circle cx="795" cy="256" r="1.3" opacity="0.8" />
          <circle cx="1197" cy="558" r="1" opacity="0.65" />
          <circle cx="378" cy="129" r="1.3" opacity="0.35" />
          <circle cx="84" cy="429" r="1.6" opacity="0.35" />
          <circle cx="1016" cy="216" r="1" opacity="0.35" />
          <circle cx="256" cy="519" r="1" opacity="0.8" />
          <circle cx="451" cy="397" r="1.6" opacity="0.35" />
          <circle cx="679" cy="111" r="1.3" opacity="0.65" />
          <circle cx="105" cy="186" r="1.6" opacity="0.35" />
          <circle cx="162" cy="396" r="1" opacity="0.35" />
          <circle cx="558" cy="273" r="2" opacity="0.5" />
          <circle cx="537" cy="107" r="1" opacity="0.8" />
          <circle cx="772" cy="65" r="1.6" opacity="0.5" />
          <circle cx="1" cy="484" r="2" opacity="0.65" />
          <circle cx="1197" cy="11" r="1" opacity="0.8" />
          <circle cx="1195" cy="337" r="2" opacity="0.35" />
          <circle cx="51" cy="82" r="1.6" opacity="0.65" />
          <circle cx="11" cy="342" r="1.3" opacity="0.8" />
          <circle cx="88" cy="50" r="2" opacity="0.5" />
          <circle cx="19" cy="206" r="2" opacity="0.8" />
          <circle cx="153" cy="329" r="2" opacity="0.5" />
          <circle cx="1040" cy="102" r="1" opacity="0.65" />
          <circle cx="1090" cy="458" r="1" opacity="0.5" />
          <circle cx="190" cy="352" r="2" opacity="0.5" />
          <circle cx="824" cy="217" r="1.6" opacity="0.35" />
          <circle cx="506" cy="58" r="1" opacity="0.65" />
          <circle cx="286" cy="395" r="1.3" opacity="0.8" />
          <circle cx="988" cy="334" r="1.3" opacity="0.5" />
          <circle cx="1115" cy="547" r="1" opacity="0.5" />
          <circle cx="575" cy="366" r="2" opacity="0.35" />
          <circle cx="336" cy="514" r="1" opacity="0.35" />
          <circle cx="83" cy="230" r="1" opacity="0.35" />
          <circle cx="56" cy="158" r="2" opacity="0.5" />
          <circle cx="111" cy="78" r="1.6" opacity="0.65" />
          <circle cx="788" cy="387" r="2" opacity="0.5" />
          <circle cx="708" cy="517" r="1.6" opacity="0.65" />
          <circle cx="841" cy="539" r="1" opacity="0.35" />
          <path opacity=".8" d="M580 351.1Q580 359 587.7 359Q580 359 580 366.3Q580 359 572.5 359Q580 359 580 351.1Z" />
          <path opacity=".8" d="M1159 55.1Q1159 64 1168.0 64Q1159 64 1159 72.6Q1159 64 1150.6 64Q1159 64 1159 55.1Z" />
          <path opacity=".8" d="M865 425.4Q865 435 875.1 435Q865 435 865 444.8Q865 435 855.8 435Q865 435 865 425.4Z" />
          <path opacity=".8" d="M828 376.4Q828 387 838.7 387Q828 387 828 397.5Q828 387 817.6 387Q828 387 828 376.4Z" />
          <path opacity=".8" d="M434 327.8Q434 338 444.6 338Q434 338 434 348.8Q434 338 423.6 338Q434 338 434 327.8Z" />
          <path opacity=".8" d="M1016 207.8Q1016 218 1025.6 218Q1016 218 1016 227.7Q1016 218 1005.7 218Q1016 218 1016 207.8Z" />
          <path opacity=".8" d="M1007 278.6Q1007 288 1016.2 288Q1007 288 1007 296.9Q1007 288 998.0 288Q1007 288 1007 278.6Z" />
        </g>
      </svg>
      <svg
        data-gk-lobby-waves=""
        viewBox="0 0 1200 140"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
        className="absolute bottom-0 left-0 right-0 h-[140px] w-full"
      >
        <path d="M0 60 C150 30 300 90 450 62 S750 30 900 58 S1100 86 1200 54 V140 H0Z" fill="var(--lobby-wave-1)" />
        <path d="M0 96 C180 72 320 118 520 96 S860 70 1020 94 S1160 112 1200 100 V140 H0Z" fill="var(--lobby-wave-2)" />
      </svg>
    </div>
  );
}

// Message catalog for the market surface (the /$locale pages).
//
// Locales are language+market pairs: all English markets share the "en"
// catalog (parameterised by market name), Indonesia uses "id". Keep the two
// catalogs structurally identical — the Messages type enforces it — and keep
// FAQ/JSON-LD copy in sync with what the pages visibly render.

export type Lang = "en" | "id";

export type Messages = {
  home: {
    title: (market: string) => string;
    description: (market: string) => string;
    heroKicker: string;
    heroTitle: (market: string) => string;
    heroSub: string;
    searchPlaceholder: string;
    searchButton: string;
    featured: (market: string) => string;
    browseAll: (market: string) => string;
    noListingsYet: (market: string) => string;
    beFirst: string;
    valueProps: { title: string; body: string }[];
    sellTitle: string;
    sellSub: (market: string) => string;
    sellCta: string;
    valuationCta: string;
  };
  listings: {
    title: (market: string) => string;
    description: (market: string) => string;
    h1: (market: string) => string;
    results: (n: number) => string;
    allIndustries: string;
    allRegions: (regionLabel: string) => string;
    sortNewest: string;
    sortPriceAsc: string;
    sortPriceDesc: string;
    empty: string;
    emptySell: string;
    advancedSearch: string;
    marketHome: (market: string) => string;
  };
};

const en: Messages = {
  home: {
    title: (m) => `Businesses for sale in ${m} — Utopia.Broker`,
    description: (m) =>
      `Browse businesses and franchises for sale in ${m}. Filter by industry, region and price — or list your business in minutes.`,
    heroKicker: "Utopia.Broker",
    heroTitle: (m) => `Buy & sell a business in ${m}, the smarter way`,
    heroSub:
      "Verified listings, brokers with real track records, confidential deal rooms and free valuation tools — all in one marketplace.",
    searchPlaceholder: "Search businesses, industries or locations…",
    searchButton: "FIND",
    featured: (m) => `Latest listings in ${m}`,
    browseAll: (m) => `See all businesses for sale in ${m}`,
    noListingsYet: (m) => `We're opening up in ${m} — new listings land here first.`,
    beFirst: "List your business and be one of the first in this market.",
    valueProps: [
      {
        title: "Verified brokers",
        body: "Every broker gets a branded profile with their live listings and track record — see who you're dealing with before you reach out.",
      },
      {
        title: "Confidential deals",
        body: "Confidential listings with built-in NDA approvals keep your business identity protected until a buyer is verified.",
      },
      {
        title: "Free valuation",
        body: "Value a business in 30 seconds with our free calculator, built on real earnings multiples.",
      },
    ],
    sellTitle: "Selling a business?",
    sellSub: (m) => `List in minutes and reach serious buyers across ${m}.`,
    sellCta: "Sell your business",
    valuationCta: "Value your business free",
  },
  listings: {
    title: (m) => `Businesses for sale in ${m} — Utopia.Broker`,
    description: (m) =>
      `Browse businesses and franchises for sale in ${m}. Filter by industry, region and price to find your next opportunity.`,
    h1: (m) => `Businesses for sale in ${m}`,
    results: (n) => `${n} result${n === 1 ? "" : "s"}`,
    allIndustries: "All industries",
    allRegions: (label) => `All ${label.toLowerCase()}s`,
    sortNewest: "Newest first",
    sortPriceAsc: "Price: low to high",
    sortPriceDesc: "Price: high to low",
    empty: "No listings match your search in this market yet.",
    emptySell: "List a business",
    advancedSearch: "Advanced search",
    marketHome: (m) => `${m} home`,
  },
};

const id: Messages = {
  home: {
    title: () => "Bisnis Dijual di Indonesia — Utopia.Broker",
    description: () =>
      "Jelajahi bisnis dan franchise yang dijual di Indonesia. Filter berdasarkan industri, provinsi dan harga — atau pasang iklan bisnis Anda dalam hitungan menit.",
    heroKicker: "Utopia.Broker",
    heroTitle: () => "Beli & jual bisnis di Indonesia, dengan cara yang lebih cerdas",
    heroSub:
      "Listing terverifikasi, broker dengan rekam jejak nyata, ruang transaksi rahasia dan alat valuasi gratis — semuanya dalam satu marketplace.",
    searchPlaceholder: "Cari bisnis, industri atau lokasi…",
    searchButton: "CARI",
    featured: () => "Listing terbaru di Indonesia",
    browseAll: () => "Lihat semua bisnis dijual di Indonesia",
    noListingsYet: () => "Kami baru hadir di Indonesia — listing baru akan tampil di sini lebih dulu.",
    beFirst: "Pasang iklan bisnis Anda dan jadilah yang pertama di pasar ini.",
    valueProps: [
      {
        title: "Broker terverifikasi",
        body: "Setiap broker memiliki profil bermerek dengan listing aktif dan rekam jejaknya — kenali siapa yang Anda hadapi sebelum menghubungi.",
      },
      {
        title: "Transaksi rahasia",
        body: "Listing rahasia dengan persetujuan NDA bawaan menjaga identitas bisnis Anda sampai pembeli terverifikasi.",
      },
      {
        title: "Valuasi gratis",
        body: "Hitung nilai bisnis dalam 30 detik dengan kalkulator gratis kami, berdasarkan multiple pendapatan riil.",
      },
    ],
    sellTitle: "Ingin menjual bisnis?",
    sellSub: () => "Pasang iklan dalam hitungan menit dan jangkau pembeli serius di seluruh Indonesia.",
    sellCta: "Jual bisnis Anda",
    valuationCta: "Nilai bisnis Anda gratis",
  },
  listings: {
    title: () => "Bisnis Dijual di Indonesia — Utopia.Broker",
    description: () =>
      "Jelajahi bisnis dan franchise yang dijual di Indonesia. Filter berdasarkan industri, provinsi dan harga untuk menemukan peluang Anda berikutnya.",
    h1: () => "Bisnis dijual di Indonesia",
    results: (n) => `${n} hasil`,
    allIndustries: "Semua industri",
    allRegions: () => "Semua provinsi",
    sortNewest: "Terbaru",
    sortPriceAsc: "Harga: terendah",
    sortPriceDesc: "Harga: tertinggi",
    empty: "Belum ada listing yang cocok dengan pencarian Anda di pasar ini.",
    emptySell: "Pasang iklan bisnis",
    advancedSearch: "Pencarian lanjutan",
    marketHome: () => "Beranda Indonesia",
  },
};

const CATALOGS: Record<Lang, Messages> = { en, id };

export function t(lang: Lang): Messages {
  return CATALOGS[lang];
}

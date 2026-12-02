// Pattern lists used by parked-page detection and the monetization profile.

/** Hosts that only serve parking / for-sale pages. A redirect to any of these means parked. */
export const PARKING_HOSTS = [
  "sedo.com",
  "sedoparking.com",
  "afternic.com",
  "dan.com",
  "undeveloped.com",
  "parkingcrew.net",
  "bodis.com",
  "above.com",
  "hugedomains.com",
  "sav.com",
  "porkbun.com",
  "namecheap.com",
  "godaddy.com",
  "parklogic.com",
  "domainmarket.com",
  "atom.com",
  "spaceship.com",
];

/** Case-insensitive patterns in a page's visible text that mean "parked". */
export const PARKING_TEXT = [
  "this domain (name )?(may be|is) for sale",
  "buy this domain",
  "the domain name .{0,60} is for sale",
  "domain is parked",
  "parked free(, courtesy of| by)",
  "this domain has (recently been registered|been registered) (with|at)",
  "is parked at",
  "make an offer on this domain",
  "inquire about this domain",
  "related searches",
  "this web page is parked",
  "coming soon.{0,40}(registered|registrar)",
];

/** Ad networks, matched against request hosts and outbound link hosts. */
export const AD_NETWORKS: Record<string, string[]> = {
  "Google AdSense": ["googlesyndication.com", "adservice.google.com", "pagead2.googlesyndication.com"],
  DoubleClick: ["doubleclick.net", "googletagservices.com"],
  Adsterra: ["adsterra.com", "adsterratech.com", "highperformanceformat.com", "profitablecpmrate.com"],
  PropellerAds: ["propellerads.com", "propellerclick.com", "onclickads.net", "pushmonetize.com"],
  // Direct-link ad domains seen on watcher sites, named after their domain when the network is unclear.
  "araplhn.org (direct-link ads)": ["araplhn.org"],
  Ezoic: ["ezoic.net", "ezojs.com", "ezodn.com"],
  Mediavine: ["mediavine.com", "scrippsdigital.com"],
  "Carbon Ads": ["carbonads.com", "carbonads.net", "buysellads.com"],
  "Monetag": ["monetag.com", "alwingulla.com"],
  "Media.net": ["media.net"],
  Taboola: ["taboola.com"],
  Outbrain: ["outbrain.com"],
  "Amazon Ads": ["amazon-adsystem.com"],
  PopAds: ["popads.net"],
  "A-Ads": ["a-ads.com"],
};

/** Donation links (free, no penalty). Matched against outbound link URLs. */
export const DONATION_PATTERNS = [
  "ko-fi\\.com/",
  "patreon\\.com/",
  "buymeacoffee\\.com/",
  "paypal\\.me/",
  "paypal\\.com/donate",
  "github\\.com/sponsors/",
  "streamlabs\\.com/",
  "liberapay\\.com/",
  "opencollective\\.com/",
];

/** Affiliate links. Matched against outbound link URLs. Links with rel="sponsored" also count. */
export const AFFILIATE_PATTERNS = [
  "amazon\\.[a-z.]+/.*[?&]tag=",
  "amzn\\.to/",
  "g2a\\.com/",
  "eneba\\.com/",
  "instant-gaming\\.com/",
  "cdkeys\\.com/",
  "kinguin\\.net/",
  "gamivo\\.com/",
  "fanatical\\.com/.*[?&]ref=",
  "[?&](ref|aff|affiliate|aff_id|igr)=",
];

/** Framework markers searched in HTML (script URLs, attributes, inline globals). */
export const FRAMEWORK_MARKERS: Record<string, string[]> = {
  "Next.js": ["__NEXT_DATA__", "/_next/static/", "self.__next_f"],
  React: ["data-reactroot", "react-dom", "__REACT_DEVTOOLS_GLOBAL_HOOK__", "react.production"],
  Vue: ["__VUE__", "data-v-app", "vue.global", "vue.runtime"],
  Nuxt: ["__NUXT__", "/_nuxt/"],
  jQuery: ["jquery.min.js", "jquery.js", "jquery-3", "window.jQuery"],
  SvelteKit: ["__sveltekit", "/_app/immutable/"],
  Astro: ["astro-island", "/_astro/"],
  WordPress: ["/wp-content/", "/wp-includes/"],
  Hugo: ["content=\"Hugo"],
  Jekyll: ["content=\"Jekyll"],
  Tailwind: ["tailwindcss", "cdn.tailwindcss.com"],
};

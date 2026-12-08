import {useEffect} from 'react';

const SITE_CANONICAL_ORIGIN = 'https://option-chalisa-frontend-web.vercel.app';
const DEFAULT_TITLE =
  'Option Chalisa — Live NSE Option Chain, NIFTY, BANKNIFTY & F&O Analytics';
const DEFAULT_DESCRIPTION =
  'Track live NSE Option Chain for NIFTY, BANKNIFTY & F&O stocks on Option Chalisa. Analyze Open Interest (OI), IV, Put-Call Ratio (PCR) & Greeks.';

export function getSymbolSeoMetadata(symbol?: string): {
  symbol: string;
  title: string;
  description: string;
} {
  const clean = (symbol || '').trim().toUpperCase();
  if (!clean) {
    return {
      symbol: 'NIFTY',
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
    };
  }

  const title =
    clean === 'NIFTY'
      ? 'NIFTY Option Chain Live — Option Chalisa'
      : `${clean} Option Chain — Option Chalisa`;

  const description = `Analyze live ${clean} NSE Option Chain on Option Chalisa with strike-wise Call & Put prices, Open Interest (OI), Change in OI, IV & PCR.`;

  return {symbol: clean, title, description};
}

function upsertMetaTag(
  selectorAttr: 'name' | 'property',
  attrValue: string,
  content: string,
) {
  if (typeof document === 'undefined') return;
  let tag = document.head.querySelector<HTMLMetaElement>(
    `meta[${selectorAttr}="${attrValue}"]`,
  );
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(selectorAttr, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertCanonical(url: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function useOptionChainSeo(selectedSymbol?: string) {
  useEffect(() => {
    const {title, description} = getSymbolSeoMetadata(selectedSymbol);
    document.title = title;

    upsertMetaTag('name', 'description', description);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);

    const canonicalUrl =
      typeof window !== 'undefined' &&
      window.location.hostname.includes('option-chalisa-frontend-web.vercel.app')
        ? `${window.location.origin}${window.location.pathname}`
        : `${SITE_CANONICAL_ORIGIN}/`;
    upsertCanonical(canonicalUrl);
    upsertMetaTag('property', 'og:url', canonicalUrl);
  }, [selectedSymbol]);
}

export function OptionChainSeo({symbol}: {symbol?: string}) {
  useOptionChainSeo(symbol);
  return null;
}

export function OptionChainSemanticSummary({
  selectedSymbol = 'NIFTY',
}: {
  selectedSymbol?: string;
}) {
  const clean = (selectedSymbol || 'NIFTY').trim().toUpperCase();

  return (
    <footer
      aria-label="Option Chalisa NSE Option Chain & F&O Analytics Overview"
      className="rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="mx-auto max-w-6xl space-y-5 px-6 py-6">
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Option Chalisa — {clean} NSE Option Chain &amp; Derivatives Analytics
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Option Chalisa provides real-time and end-of-day NSE Option Chain
            analytics for NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, and active
            NSE F&amp;O stocks. Monitor strike-by-strike Call (CE) and Put (PE)
            LTP, Open Interest (OI), Change in OI buildup, Implied Volatility
            (IV), Put-Call Ratio (PCR), and Option Greeks to evaluate support,
            resistance, and derivatives positioning across expiries.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-6 md:grid-cols-3">
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
              Open Interest &amp; PCR Tracking
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Track cumulative Call and Put Open Interest (OI), intraday OI
              changes, and live Put-Call Ratio (PCR) shifts to spot institutional
              writing zones and trend reversals.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
              Implied Volatility &amp; Option Greeks
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Evaluate strike-wise Implied Volatility (IV) alongside Delta,
              Theta, Gamma, and Vega to measure premium decay and volatility
              skew across weekly and monthly contracts.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
              NSE Index &amp; Stock F&amp;O Coverage
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Switch seamlessly across NIFTY, BANKNIFTY, ICICIBANK, RELIANCE,
              HDFCBANK, and 180+ NSE F&amp;O underlyings with NSE F&amp;O
              Bhavcopy settlement pricing fallback after market hours.
            </p>
          </section>
        </div>
      </div>
    </footer>
  );
}

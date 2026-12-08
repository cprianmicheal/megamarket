import React, { useEffect } from 'react';
import { MarketingIntegrationConfig } from '../types/store';

interface AdsAnalyticsLoaderProps {
  config: MarketingIntegrationConfig;
}

const GA4_RE = /^G-[A-Z0-9]{6,15}$/;
const GTM_RE = /^GTM-[A-Z0-9]{5,12}$/;
const META_RE = /^\d{8,20}$/;
const ADSENSE_RE = /^ca-pub-\d{10,20}$/;

export const AdsAnalyticsLoader: React.FC<AdsAnalyticsLoaderProps> = ({ config }) => {
  useEffect(() => {
    const addedElements: HTMLElement[] = [];

    if (config.ga4Id && GA4_RE.test(config.ga4Id.trim())) {
      const gaId = config.ga4Id.trim();
      if (!document.getElementById('ms-ga4-src')) {
        const s = document.createElement('script');
        s.id = 'ms-ga4-src';
        s.async = true;
        s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
        document.head.appendChild(s);
        addedElements.push(s);

        const cfg = document.createElement('script');
        cfg.id = 'ms-ga4-init';
        cfg.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(gaId)});`;
        document.head.appendChild(cfg);
        addedElements.push(cfg);
      }
    }

    if (config.gtmId && GTM_RE.test(config.gtmId.trim())) {
      const gtmId = config.gtmId.trim();
      if (!document.getElementById('ms-gtm-init')) {
        const gtm = document.createElement('script');
        gtm.id = 'ms-gtm-init';
        gtm.async = true;
        gtm.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
        document.head.appendChild(gtm);
        addedElements.push(gtm);
      }
    }

    if (config.metaPixelId && META_RE.test(config.metaPixelId.trim())) {
      const pid = config.metaPixelId.trim();
      if (!document.getElementById('ms-meta-pixel')) {
        const fb = document.createElement('script');
        fb.id = 'ms-meta-pixel';
        fb.textContent = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(pid)});fbq('track','PageView');`;
        document.head.appendChild(fb);
        addedElements.push(fb);
      }
    }

    if (config.adsenseApproved && config.adsensePubId && ADSENSE_RE.test(config.adsensePubId.trim())) {
      const pubId = config.adsensePubId.trim();
      if (!document.getElementById('ms-adsense-script')) {
        const ad = document.createElement('script');
        ad.id = 'ms-adsense-script';
        ad.async = true;
        ad.crossOrigin = 'anonymous';
        ad.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(pubId)}`;
        document.head.appendChild(ad);
        addedElements.push(ad);
      }
    }

    return () => {
      addedElements.forEach((el) => {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
    };
  }, [config.ga4Id, config.gtmId, config.metaPixelId, config.adsensePubId, config.adsenseApproved]);

  return null;
};

export const AdsensePlacementBox: React.FC<{
  config: MarketingIntegrationConfig;
  slotId?: string;
}> = ({ config, slotId }) => {
  if (!config.adsenseApproved || !config.adsensePubId || !ADSENSE_RE.test(config.adsensePubId.trim())) {
    return null;
  }

  return (
    <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-3 text-center">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
        Sponsored Advertisement
      </div>
      <ins
        className="adsbygoogle block min-h-[90px]"
        data-ad-client={config.adsensePubId.trim()}
        data-ad-slot={slotId || 'auto'}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};

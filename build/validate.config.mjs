/* =========================================================================
   Post-launch validation: the pages to check and what to expect.

   Used by build/validate.mjs (`npm run validate`).

   site
     origin        the live site
     gtm           the Tag Manager container every page should load
     ga4           the GA4 property page views should be sent to
     ignoreErrors  script errors that show on every page and are not a
                   fault of the page being checked

   pages (one entry per launched page)
     id            short name, used for the result file
     name          the name shown in the report
     path          the page address, from the site root
     redirects     addresses that should land on this page:
                     { from: '/outlook' }
                   Leave the list empty and set redirectsNote when the
                   page never moved.
     redirectsNote why there is nothing to check (shown as Not applicable)
     clicks        things to click for the analytics check:
                     { label: 'Request a demo', selector: 'a[href="#request-demo"]' }
                   The first element that matches the selector is clicked.
     expectIndex   false for a page that should stay out of search
                   (default true)
     notes         extra lines for the report, each { label, text }
   ========================================================================= */

export const site = {
  origin: 'https://www.rbccm.com',
  gtm: 'GTM-TBZPN2Z',
  ga4: 'G-8T1KTFCKR2',
  ignoreErrors: ['MktoForms2 is not defined']
};

export const pages = [
  {
    id: 'outlook-2027',
    name: '2027 Outlook',
    path: '/en/insights/outlook-2027',
    redirects: [{ from: '/outlook' }],
    clicks: [
      { label: 'First insight tile', selector: '.rbccm-insight-cards a[href]:not([href="#"])' }
    ]
  },
  {
    id: 'maas-mata',
    name: 'MAAS/MATA',
    path: '/en/expertise/global-markets/electronic-trading/multi-asset-agency-solutions',
    redirects: [],
    redirectsNote: 'The page has always been at this address.',
    clicks: [
      { label: 'Request a demo', selector: 'a[href="#request-demo"]' }
    ],
    notes: [
      { label: 'Prototype page', text: 'Not applicable. There was no prototype page for this launch.' }
    ]
  }
];

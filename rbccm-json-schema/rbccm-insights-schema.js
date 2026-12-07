/* =========================================================================
   RBCCM Insights schema - structured data (JSON-LD) for insight articles
   Deploy path: /assets/rbccm/js/components/rbccm-insights-schema.js
   =========================================================================
   Runs only on pages whose <html> tag carries
     data-rbc-schema="published-insight"
   Reads the headline, summary, dates, breadcrumb, byline, expert cards
   and podcast player already on the page. An optional
     <script id="rbccm-article-fields" type="application/json">
   block from the article template overrides what is read from the page.
   ========================================================================= */
(() => {
    'use strict';
    const site = 'https://www.rbccm.com/';
    const homepage = 'https://www.rbccm.com/en/';
    const org = site + '#organization', website = site + '#website';
    const parent = 'https://www.rbc.com/#organization';
    const publisherName = 'RBC Capital Markets';
    const outputId = 'rbccm-insights-jsonld';
    const S = {
        live: 'html[data-rbc-schema="published-insight"]',
        canonical: 'head link[rel~="canonical"]',
        title: '.page-banner .header--story h1',
        lead: ':scope > h1 + p.lead',
        image: ':scope > img[src]',
        trail: 'nav .story-breadcrumb',
        story: '#content .story-main',
        credit: ':scope > .article-attribution',
        date: 'time[datetime]',
        cards: '#content .experts .expert-card',
        name: '.expert-name', job: '.expert-title', photo: 'img.img-circle',
        profile: '.expert-name a[href]',
        player: '.podcast-playing iframe[src]',
        transcript: 'a[href*="/insights/transcript/"]',
        data: 'script#rbccm-article-fields[type="application/json"]'
    };
    const one = (root, selector) => root?.querySelector(selector);
    const all = (root, selector) => Array.from(root?.querySelectorAll(selector) || []);
    const clean = value => typeof value === 'string' && value.trim() || undefined;
    const label = el => clean(el?.textContent?.replace(/\s+/g, ' '));
    const ref = id => ({ '@id': id });
    const meta = key => clean(one(document.head,
        `meta[property="${key}"],meta[name="${key}"]`)?.content);
    function url(value) {
        if (!clean(value) || value.trim().startsWith('#')) return;
        try {
            const u = new URL(value, document.baseURI);
            if (/^https?:$/.test(u.protocol) && !u.username && !u.password) return u.href;
        } catch { /* Missing or unusable source. */ }
    }
    function iso(value) {
        const s = clean(value);
        if (!s || !/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/.test(s)) return;
        const day = new Date(s.slice(0, 10) + 'T00:00:00Z');
        if (Number.isFinite(day.valueOf()) && day.toISOString().startsWith(s.slice(0, 10))) return s;
    }
    function breadcrumbs(hero, canonical) {
        for (const trail of all(hero, S.trail)) {
            const rows = all(trail, ':scope > li');
            const items = rows.map((row, i) => {
                const a = one(row, 'a[href]');
                const name = label(a || row);
                const item = a ? url(a.getAttribute('href')) : i === rows.length - 1 && canonical;
                if (name && item) return { '@type': 'ListItem', position: i + 1, name, item };
            });
            if (items.length >= 2 && items.every(Boolean)) return items;
        }
    }
    function readCredits(story, cards) {
        const box = one(story, S.credit);
        if (!box) return [];
        const lines = [document.createElement('div')];
        for (const child of box.childNodes) {
            if (child.nodeName === 'TIME') break;
            if (child.nodeName === 'BR') lines.push(document.createElement('div'));
            else lines.at(-1).append(child.cloneNode(true));
        }
        const credits = [];
        for (const line of lines) {
            const prefix = clean(line.firstChild?.nodeValue)?.replace(/\s*:\s*$/, '');
            const role = /^(by|par)$/i.test(prefix) ? 'author' :
                /^(featuring|hosted by|avec|avec la participation de|anim\u00e9 par|anim\u00e9e par)$/i.test(prefix)
                    ? 'contributor' : undefined;
            if (!role) continue;
            for (const el of all(line, 'strong,b,a')) {
                if (el.parentElement.closest('strong,b,a')) continue;
                const name = label(el);
                const type = name === publisherName ? 'Organization' :
                    cards.some(c => label(one(c, S.name)) === name) ? 'Person' : undefined;
                credits.push({ role, name, type });
            }
        }
        return credits;
    }
    function addCredits(article, nodes, credits, cards, canonical) {
        for (const c of credits) {
            const name = clean(c?.name), type = c?.type, role = c?.role;
            if (!name || !['Organization', 'Person'].includes(type) ||
                !['author', 'contributor'].includes(role)) continue;
            const matches = cards.filter(card => label(one(card, S.name)) === name);
            const card = matches.length === 1 && type === 'Person' ? matches[0] : null;
            const profile = url(c.url) || url(one(card, S.profile)?.getAttribute('href'));
            const id = url(c.id) || (type === 'Organization' && name === publisherName ? org :
                profile ? profile.split('#')[0] + (type === 'Person' ? '#person' : '#organization') :
                    canonical + '#' + type.toLowerCase() + '-' + encodeURIComponent(name));
            const entity = nodes.get(id) || { '@id': id, '@type': type, name };
            if (entity['@type'] !== type) continue;
            if (id !== org) {
                entity.url ||= profile;
                if (type === 'Person') {
                    entity.jobTitle ||= clean(c.jobTitle) || label(one(card, S.job));
                    entity.image ||= url(c.image) || url(one(card, S.photo)?.getAttribute('src'));
                }
            }
            nodes.set(id, entity);
            article[role] ||= [];
            if (!article[role].some(x => x['@id'] === id)) article[role].push(ref(id));
        }
    }
    function mediaFromPage(heading, story) {
        const component = heading?.closest('.iw_component');
        const players = all(component, S.player).map(el => ({
            embedUrl: url(el.getAttribute('src')), name: clean(el.title), type: 'AudioObject'
        })).filter(m => m.embedUrl && new URL(m.embedUrl).origin === 'https://player.captivate.fm' &&
            new URL(m.embedUrl).pathname.startsWith('/episode/'));
        const links = all(story, S.transcript).filter(el =>
            /^(view audio transcript|transcription audio|voir la transcription audio)$/i.test(label(el)));
        if (players.length === 1 && links.length === 1)
            players[0].transcriptUrl = links[0].getAttribute('href');
        return players;
    }
    function build() {
        if (!one(document, S.live) || location.origin !== new URL(site).origin) return;
        const links = all(document, S.canonical);
        const canonical = links.length === 1 && url(links[0].getAttribute('href'));
        if (!canonical) return;
        const u = new URL(canonical);
        if (u.origin !== location.origin || u.search || u.hash || u.pathname !== location.pathname) return;
        let cms = {};
        const payload = one(document, S.data);
        if (payload) {
            try { cms = JSON.parse(payload.textContent); }
            catch { console.warn('Invalid TeamSite article fields'); return; }
            if (!cms || typeof cms !== 'object' || Array.isArray(cms)) return;
        }
        const heading = one(document, S.title), hero = heading?.parentElement;
        const story = one(document, S.story);
        const headline = clean(cms.headline) || label(heading);
        if (!headline) return;
        const assets = all(hero, S.image).filter(img => img.nextElementSibling === heading);
        const image = url(cms.image) || url(assets[0]?.getAttribute('src')) || url(meta('og:image'));
        const keywords = (Array.isArray(cms.keywords) ? cms.keywords :
            (meta('keywords') || '').split(',')).map(clean).filter(Boolean);
        const pageId = canonical + '#webpage', articleId = canonical + '#article';
        const article = {
            '@type': 'Article', '@id': articleId, headline, url: canonical,
            mainEntityOfPage: ref(pageId), publisher: ref(org), image,
            description: clean(cms.description) || label(one(hero, S.lead)) || meta('description') || meta('og:description'),
            inLanguage: clean(document.documentElement.lang),
            datePublished: iso(cms.datePublished) || iso(one(one(story, S.credit), S.date)?.getAttribute('datetime')) ||
                iso(meta('article:published_time')),
            dateModified: iso(cms.dateModified) || iso(meta('article:modified_time')),
            articleSection: clean(cms.section) || meta('article:section'),
            keywords: keywords.length ? [...new Set(keywords)] : undefined, abstract: clean(cms.abstract)
        };
        const page = {
            '@type': 'WebPage', '@id': pageId, url: canonical, name: headline,
            inLanguage: article.inLanguage, mainEntity: ref(articleId), isPartOf: ref(website)
        };
        const nodes = new Map();
        for (const n of [article, page,
            {
                '@type': 'Organization', '@id': org, name: publisherName, url: homepage,
                logo: site + 'assets/rbccm/images/rbccm_logo.svg', parentOrganization: ref(parent)
            },
            { '@type': 'Organization', '@id': parent, name: 'Royal Bank of Canada', url: 'https://www.rbc.com/about-rbc.html' },
            { '@type': 'WebSite', '@id': website, name: publisherName, url: homepage, publisher: ref(org) }])
            nodes.set(n['@id'], n);
        const items = breadcrumbs(hero, canonical);
        if (items) {
            const id = canonical + '#breadcrumb';
            nodes.set(id, { '@type': 'BreadcrumbList', '@id': id, itemListElement: items });
            page.breadcrumb = ref(id);
        }
        const cards = all(document, S.cards);
        addCredits(article, nodes, Array.isArray(cms.credits) ? cms.credits : readCredits(story, cards), cards, canonical);
        const media = Array.isArray(cms.media) ? cms.media : mediaFromPage(heading, story);
        for (const m of media) {
            if (!['AudioObject', 'VideoObject'].includes(m?.type)) continue;
            const embedUrl = url(m.embedUrl), contentUrl = url(m.contentUrl);
            if (!embedUrl && !contentUrl) continue;
            const id = canonical + '#media-' + encodeURIComponent(clean(m.key) || embedUrl || contentUrl);
            if (nodes.has(id)) continue;
            const transcriptUrl = url(m.transcriptUrl);
            nodes.set(id, {
                '@type': m.type, '@id': id, name: clean(m.name), embedUrl, contentUrl,
                thumbnailUrl: url(m.thumbnailUrl), uploadDate: iso(m.uploadDate),
                subjectOf: transcriptUrl ? { '@type': 'WebPage', url: transcriptUrl } : undefined,
                transcript: clean(m.transcriptText)
            });
            const field = m.type === 'AudioObject' ? 'audio' : 'video';
            (article[field] ||= []).push(ref(id));
        }
        return { '@context': 'https://schema.org', '@graph': [...nodes.values()] };
    }
    function refresh() {
        const old = document.getElementById(outputId);
        if (old && !old.matches('script[type="application/ld+json"][data-rbc-generated]')) return;
        const graph = build();
        if (!graph) { old?.remove(); return; }
        const script = old || document.createElement('script');
        script.id = outputId;
        script.type = 'application/ld+json';
        script.setAttribute('data-rbc-generated', '');
        script.textContent = JSON.stringify(graph).replace(/</g, '\\u003c');
        if (!old) document.head.append(script);
    }
    if (!window.RBCInsightsSchema) {
        window.RBCInsightsSchema = { refresh };
        document.addEventListener('rbc:article-ready', refresh);
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh, { once: true });
    }
    window.RBCInsightsSchema.refresh();
})();

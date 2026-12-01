# RBCCM Numbered Features

Heading + intro line, then 3 or 4 numbered features (/01 /02 /03, and /04 when filled in) separated by thin grey rules. Extracted 1:1 from the MAAS+MATA "Innovation for the next execution era" section (`.rbccm-maas-mata__innovation-era`), including the page's font overrides.

## For editors and BAs

### Purpose
A heading and an intro line, then three or four numbered features (/01, /02, /03 and an optional /04), each with a number, a title and a short body. Used on MAAS+MATA (live) for the "Innovation for the next execution era" section. It has one skin.

### What the editor can change
- The heading and the intro line under it.
- For each feature (three, plus an optional fourth): the number, the title and the body, and an optional blue button under the body (a label and a link, for example "Download the report" and a PDF).
- Appearance: the background colour (blank = light blue-grey #F1F5FB), the heading tag (h1, h2, h3, p or div), an optional section ID for anchor links and an optional section aria-label.
- Technical fields exist and are set at deploy: CSS path and "Last updated" (cache version).

### What it does not do
- It takes three or four features. Fewer than three, or more than four, is not possible.
- It has no icon or image fields, and one button per feature at most. The button is always a blue pill, styled by this component's own stylesheet.
- It does not turn into a carousel on phones. The features stack.
- The heading and the feature titles are plain text. HTML typed there shows as typed. The intro line and the bodies are output as entered.
- It does not change its text colours for a dark background. The text is black and dark grey.
- It has no script of its own. The fade-in on scroll comes from the shared rbccm-animate script.

### Limits
- Three features, or four when the Feature 4 title is filled in. One skin.
- Below 992px the features stack, with a thin rule above each and below the last. From 992px they sit in one row of three columns (367px each at most) with vertical rules between them. With four features: two rows of two from 992px, one row of four from 1200px.
- Content width is 1100px at most, or the number typed in "Content width" (for example 1140).
- Text length: No enforced character limit.

### Empty and edge cases
- Any one of the first three feature titles blank: the whole row of features is left out. The heading and intro line still show.
- Feature number blank: 01, 02 or 03 is filled in by position. The slash is added automatically; slashes and spaces typed in the field are removed.
- Feature body blank: that feature shows its number and title only.
- Feature button: shows only when both its label and its link are filled in. A link ending in .pdf opens in a new tab; any other link opens in the same tab. The buttons sit at the foot of their features, so they line up across the row.
- Heading blank: not shown. Intro line blank (or only the editor's empty placeholder): not shown. Both blank: the header block is left out.
- Section aria-label blank: the heading is used. With no heading either, the section has no label.
- Heading tag blank or not one of the five allowed values: h2.
- Background colour blank: #F1F5FB.
- Scripts off: all content shows; there is just no fade-in.

### Accessibility
- The section heading is h2 by default and the editor can change it with "Heading tag". The feature titles are always h3 and cannot be changed, so they stay h3 even if the heading tag is changed.
- The features are a list, so screen readers announce how many there are. The /01 numbers are decorative and hidden from screen readers.
- The section is labelled with the section aria-label, or the heading when that is blank.
- Each button is a link. Its screen reader name adds the feature it belongs to ("Download the report: FX outlook"), and for a PDF that it is a PDF and opens in a new tab. There are no images, so no alt text.
- Reduced motion: the fade-in on scroll is turned off; content shows straight away.

### Open questions
- The stylesheet notes say "up to 3" features while the skin requires exactly three. Confirm that fewer than three is not needed.

## TeamSite locations

| What | Where |
|---|---|
| CSS | `/default/main/internet/rbccm/WORKAREA/shared/assets/rbccm/css/components/rbccm-numbered-features.css` |
| Component (skins and properties) | `/iwadmin/main/livesite/component/WORKAREA/shared/WWW/RBCCM.com/Components` |

On the site this loads from `/assets/rbccm/css/components/rbccm-numbered-features.css`.

## Files

| File | What it is |
|---|---|
| `rbccm-numbered-features.xsl` | TeamSite skin |
| `rbccm-numbered-features-properties.xml` | Fields |
| `rbccm-numbered-features.css` | Ships to `/assets/rbccm/css/components/rbccm-numbered-features.css` |
| `local-test.html` | Local preview |

No JS (scroll reveal uses the shared rbccm-animate attributes).

## Fields

- **Content:** HeadingText, IntroText, Feature1-3 Number / Title / Body / ButtonLabel / ButtonLink.
- **Appearance:** CssPath, CacheVersion, SectionID, SectionAriaLabel (blank = heading), SectionBgColor (blank = #F1F5FB), ContentWidth (blank = 1100; 1140 lines the section up with a hero above), PaddingTopDesktop / PaddingBottomDesktop (blank = 80), PaddingTopMobile / PaddingBottomMobile (blank = 60), HeadingTag (h2 default).

3 or 4 features: the row only renders when the first 3 titles are filled in; filling in the Feature 4 title adds a fourth (one row of four from 1200px, two rows of two from 992px, stacked below that). A blank number is filled in as 01, 02, 03, 04. The heading and the intro line (subheader) each render only when they have text; a field left with only the editor's empty placeholder counts as blank.

## Layout

Below 992: features stack, a rule above each and below the last. 992+: a row of 367px columns with vertical rules between. Content rail 1100px; padding 60/23 mobile, 80/23 desktop.

Features are a list (`ul` / `li`) so screen readers announce the count; the /01 numbers are decorative (`aria-hidden`). Titles are `h3` under the `h2` heading.

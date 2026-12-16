# Case Studies Carousel

Signature case studies presented as one large horizontal card at a
time, with a slick carousel driving prev/next arrows and dot
pagination. Optional H2 + intro paragraph above; optional "View
all" outlined CTA below.

## Anatomy

- **Section header** — H2 (RBCDisplay, dark blue, left-aligned).
  Optional intro paragraph below.
- **Carousel track** — one slide visible at a time on desktop,
  each slide is a horizontal card:
    - **Left (~2/3)** — image, fills the card height.
    - **Right (~1/3)** — white panel with:
      - Uppercase eyebrow (e.g. "EXPERTISE")
      - Short yellow divider
      - Title (bold, black)
      - Description (muted grey, 2-3 line clamp)
      - "X min read" link with chevron
- **Prev / next arrows** — positioned outside the card, vertically
  centred, bright blue chevrons.
- **Dot pagination** — bottom-centre.
- **View all button** — outlined pill, below dots.

## Responsive behaviour

The carousel runs at every width, one card at a time, with arrows and
dots. Below 768px the image sits above the text. Below 1300px the
arrows are plain chevrons under the card, either side of the dots;
from 1300px they are circled and sit outside the card.

## Slides: pick or URL

Each slide is filled one of two ways:

- **Pick the case study.** The server prints the whole card into the
  page from the picked record: title, description, image, link and
  read time are in the page's HTML without scripts. A pick is a copy
  taken when it is picked, so after the case study is edited, clear
  the pick, pick it again and save.
- **Case Study URL.** Paste the case study's address. The script
  fills the card from the case-studies feed. A URL that is not in
  the feed is dropped.

A pick wins over a URL on the same slide, and the two kinds can be
mixed in one carousel. Fewer than three filled slides prints nothing.

Per slide, "Eyebrow Override", "Read Time Override" and "Title
Override" replace what the case study supplies.

## Section settings

- **Background colour.** Blank is white. Type `grey` for the pale
  band (`#E7EEF1`) or a hex colour. Anything else is ignored.
- **Description length.** Blank cuts the description at about 100
  characters. Type `full` for the whole description, or a number.
- **Last updated.** Bump it after every CSS or JS upload, on every
  copy of the component (format YYYY-MM-DD-HHMM). It is added to the
  CSS and JS addresses so browsers fetch the new files; without it
  the server keeps serving the previous files for about a day.
- **Locale.** Type `fr` on French pages so read times are left as
  written.

## Slick init

- Init selector is the wrapper `.rbccm-case-studies__track` inside
  each `#rbccm-case-studies` root, so the same component can appear
  more than once on a page and each instance stays isolated.
- Uses accessible-slick (loaded elsewhere on the site; the local
  test.html pulls it from CDN).
- `variableWidth: false`, `slidesToShow: 1`, `slidesToScroll: 1`,
  `infinite: true`, `arrows: true`, `dots: true`.

## Files

- `test.html` — local preview with 4 case study slides and the
  slick config above, wired to CDN slick for demo.

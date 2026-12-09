# RBCCM Hero Slider

A full-width banner of one to five slides for the top of a page. Each slide is a background photo with a title, a short paragraph and one button, left aligned over the photo. Built to replace the home page banner carousel, and sized to match it.

## For editors and BAs

### Purpose
The rotating banner at the top of the home page: a few featured stories or pages, each with its own photo, headline and "Learn more" button.

### What the editor can change
- Up to five slides ("Slide 1" to "Slide 5"). For each: a desktop photo and an optional mobile photo (picked from the DAM), a title, a paragraph (HTML allowed), a button label and a button URL.
- The photo's focal point per slide, for photos whose subject is cropped out on some screens.
- Whether the banner moves to the next slide automatically, and how many seconds it stays on each slide (3 to 30; 6 if left blank).
- The yellow line under the banner (On or Off).
- "Last updated": bump it each time content is saved (format YYYY-MM-DD-HHMM). The Section ID, Section ARIA label and the CSS and JS paths are technical fields set once at deploy.

### What it does not do
- It does not take a sixth slide.
- It does not show a slide with a blank title. Blank the title to take a slide out without losing its other fields.
- It does not show a button unless the slide has both a button label and a button URL.
- It does not take a second button, an eyebrow or a video on a slide.
- It does not darken the photo. The copy is white, so the left side of each photo needs to be dark enough to read against.
- With automatic movement on, it does not move while the pointer is over the banner, while keyboard focus is inside it, after the visitor presses pause, or for visitors whose device asks for reduced motion.

### Limits
- Titles: the first slide's title is the page's h1 and the others are h2, so the page keeps a single h1. Keep titles to about 60 characters; longer ones run to four or five lines on a phone.
- Paragraph: one or two sentences. On desktop it takes up to 60% of the content width.
- Desktop photo: a wide banner, at least 1920 x 400. Mobile photo: a tall crop, about 780 x 1260. With no mobile photo the desktop photo is used and cropped.
- Banner height: 400px on desktop, 490px on tablets, 630px on phones. A slide with more copy than fits makes the whole banner taller.

## For developers

### Files
| File | What it is |
|---|---|
| `rbccm-hero-slider.xsl` | The skin. |
| `rbccm-hero-slider-properties.xml` | Fields. |
| `rbccm-hero-slider.css` | Styles. Ships to `/assets/rbccm/css/components/`. |
| `rbccm-hero-slider.js` | Dots, swipe, keys, autoplay. Ships to `/assets/rbccm/js/components/`. No jQuery or Slick. |
| `rbccm-hero-slider.html` | Static preview: three slides, three slides with autoplay, one slide. |
| `upload/` | Minified copies of the CSS and JS, made by `npm run minify -- rbccm-hero-slider`. |

### Notes
- The script builds the dots and the pause button. Without it the first slide shows and there are no controls.
- Slides that are off screen are `inert` and `aria-hidden`, and their links are out of the tab order.
- Left and right arrow keys move between slides from anywhere inside the banner. A swipe of more than 40px moves one slide.
- The banner sits under the site's fixed header: `--rbccm-hero-slider-nav-offset` is 65px under 768 and 95px from 768, matching the home page. Override the property where the header differs.
- Content width is 1186px (1140 plus the two 23px gutters).
- The photo URLs are set per slide as `--rbccm-hero-slider-bg-desktop` and `--rbccm-hero-slider-bg-mobile`; the mobile one is used under 992px.
- The old home page carousel put an h1 on every slide and overflowed the page by 15px each side; neither carries over.

# RBCCM Structured Data

TeamSite component named **Structured Data**. It prints a JSON-LD block (machine-readable facts about the page, read by search engines) into the page. Nothing is shown to visitors.

## For editors and BAs

### What the editor can change

- One field on the Appearance tab, **JSON-LD Content (paste full JSON, no script tags)**: the whole JSON object for the page.

### How to use it

1. Add the **Structured Data** component anywhere on the page. Its position makes no difference.
2. Paste the page's JSON into the field: everything from the opening `{` to its matching closing `}`. No `<script>` tags, and nothing wrapped round it.
3. Publish, then check the live page.

The JSON for each page is kept in `rbccm-json-schema/pages/` (one file per page).

### Limits and edge cases

- One block per page.
- Field left empty: nothing is printed.
- The JSON is printed exactly as pasted. One wrong character makes the whole block invalid, and search engines then ignore all of it. Replace the whole field each time.
- Write an ampersand inside a name as `\u0026` (for example `Mergers \u0026 Acquisitions`).
- It does not update itself. When the page's title, links or people change, the block has to be updated to match.

### Which component to use

Use this one for a new block. On 2026-12-14 three new instances of the RBCCM JSON Schema component on the Global Markets page published with their square brackets rewritten, which made the block invalid; the same JSON pasted into this component published correctly. Blocks already on other pages through the JSON Schema component are valid and can stay.

## Files

| File | Purpose |
|---|---|
| `rbccm-structured-data.xsl` | Prints `<script type="application/ld+json">` with the field's contents when the field is not empty |
| `rbccm-structured-data-properties.xml` | The single `JsonLdContent` field |

## TeamSite locations

| What | Where |
|---|---|
| Component (skin and properties) | `/iwadmin/main/livesite/component/WORKAREA/shared/WWW/RBCCM.com/Components` |

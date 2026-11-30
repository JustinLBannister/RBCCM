<?xml version="1.0" encoding="UTF-8"?>
<!--
  RBCCM Hero :: plain (single-skin build)
  ==============================================================
  Standalone XSL skin for TeamSite's Skin dropdown. Renders ONLY
  the plain variant of rbccm-hero: text on a white background, with
  no image, video or decoration. For simple pages that only need a
  page title, such as a page of downloads.

  Top to bottom, each part showing only when it has text:
    - breadcrumbs (HeroBreadcrumbs)
    - the title, on one line or two (title lines 1 and 2); the h1
      unless the title tag field says otherwise
    - a paragraph under it (SubtitleText)
    - one blue button (the button 1 fields); a blank label = none

  Nothing else in the Properties file is read: backgrounds, videos,
  the eyebrow, the year roll and the second button are ignored.

  Companion skins: rbccm-hero (double-dash) maas-mata.xsl,
                   rbccm-hero (double-dash) strategy-and-economics.xsl,
                   rbccm-hero (double-dash) us-credentials.xsl,
                   rbccm-hero (double-dash) etf-innovators.xsl,
                   rbccm-hero (double-dash) outlook-2027.xsl
  Fields: see rbccm-hero-properties.xml (shared by all the skins).
-->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">

  <xsl:output method="html" indent="no" omit-xml-declaration="yes"/>

  <!-- Tag allow-list guard. -->
  <!-- Rich text output. Text pasted into the editor straight from Figma
       carries two hidden spans (data-metadata="(figmeta)..." and
       data-buffer="(figma)...") holding the Figma file key and a base64
       copy of the design, often tens of KB per field. They are invisible
       but bloat the page and expose internal file details, so they are
       removed here; all other HTML is output as entered. -->
  <xsl:template name="rbccmRich">
    <xsl:param name="s"/>
    <xsl:variable name="clean"><xsl:call-template name="rbccmStripFigma"><xsl:with-param name="s" select="string($s)"/></xsl:call-template></xsl:variable>
    <xsl:value-of select="$clean" disable-output-escaping="yes"/>
  </xsl:template>

  <xsl:template name="rbccmStripFigma">
    <xsl:param name="s"/>
    <xsl:choose>
      <xsl:when test="contains($s, '&lt;span data-metadata=') and contains(substring-after($s, '&lt;span data-metadata='), '&lt;/span&gt;')">
        <xsl:call-template name="rbccmStripFigma">
          <xsl:with-param name="s" select="concat(substring-before($s, '&lt;span data-metadata='), substring-after(substring-after($s, '&lt;span data-metadata='), '&lt;/span&gt;'))"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:when test="contains($s, '&lt;span data-buffer=') and contains(substring-after($s, '&lt;span data-buffer='), '&lt;/span&gt;')">
        <xsl:call-template name="rbccmStripFigma">
          <xsl:with-param name="s" select="concat(substring-before($s, '&lt;span data-buffer='), substring-after(substring-after($s, '&lt;span data-buffer='), '&lt;/span&gt;'))"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise><xsl:value-of select="$s"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template name="pickTag">
    <xsl:param name="raw"/>
    <xsl:param name="default"/>
    <xsl:choose>
      <xsl:when test="$raw = 'h1' or $raw = 'h2' or $raw = 'h3' or $raw = 'h4' or $raw = 'h5' or $raw = 'h6' or $raw = 'p' or $raw = 'div' or $raw = 'span'">
        <xsl:value-of select="$raw"/>
      </xsl:when>
      <xsl:otherwise><xsl:value-of select="$default"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>


  <!-- Datum lookup with legacy fallback (2026-09 Properties cleanup).
       Reads the new shared ID; if it's blank (or a tag picker is on
       "auto"), falls back to the pre-cleanup per-variant ID so pages
       saved before the cleanup keep rendering. raw=true keeps the
       full un-normalized value (HTML textareas). -->
  <xsl:template name="datumValue">
    <xsl:param name="n"/>
    <xsl:param name="raw" select="false()"/>
    <xsl:variable name="t" select="normalize-space(($n[1]/Option[@Selected='true']/Value | $n[1]/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:choose>
      <xsl:when test="$raw"><xsl:value-of select="$n[1]"/></xsl:when>
      <xsl:when test="$t != ''"><xsl:value-of select="$t"/></xsl:when>
      <xsl:otherwise><xsl:value-of select="normalize-space($n[1]/Option[@Selected='true'][1]/Value)"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template name="datum">
    <xsl:param name="id"/>
    <xsl:param name="legacy" select="''"/>
    <xsl:param name="raw" select="false()"/>
    <xsl:variable name="v">
      <xsl:call-template name="datumValue">
        <xsl:with-param name="n" select="//Datum[@ID=$id]"/>
        <xsl:with-param name="raw" select="$raw"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:choose>
      <xsl:when test="$legacy = '' or (normalize-space($v) != '' and normalize-space($v) != 'auto')">
        <xsl:value-of select="$v"/>
      </xsl:when>
      <xsl:otherwise>
        <xsl:call-template name="datumValue">
          <xsl:with-param name="n" select="//Datum[@ID=$legacy]"/>
          <xsl:with-param name="raw" select="$raw"/>
        </xsl:call-template>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>


  <!-- Breadcrumbs (US Creds, S+E, ETF): one Textarea on the Content tab
       (HeroBreadcrumbs) holding just the list items, e.g.
         <li><a href="/en/">Home</a></li><li><a href="/en/insights">Insights</a></li>
       The skin wraps them in the breadcrumb nav + list; separators are
       drawn in CSS. Blank = no breadcrumbs. Figma spans are stripped like
       the other rich-text fields. -->
  <xsl:template name="heroBreadcrumbs">
    <xsl:variable name="CRUMBS_HTML" select="//Datum[@ID='HeroBreadcrumbs']"/>
    <xsl:if test="normalize-space($CRUMBS_HTML) != ''">
      <!-- The field's rich-text editor wraps the items in its own list
           (<ul><li>...</li></ul>) and adds data-mce-* attributes. The
           skin supplies the <ul>, so the editor's wrapper is unwrapped
           (a <ul> directly inside a <ul> isn't valid) and the editor
           attributes are dropped: only the <li> items go in the list. -->
      <xsl:variable name="CRUMBS_ITEMS">
        <xsl:call-template name="heroCrumbsUnwrap">
          <xsl:with-param name="s" select="normalize-space($CRUMBS_HTML)"/>
        </xsl:call-template>
      </xsl:variable>
      <xsl:variable name="CRUMBS_CLEAN">
        <xsl:call-template name="heroCrumbsStripMce">
          <xsl:with-param name="s" select="string($CRUMBS_ITEMS)"/>
        </xsl:call-template>
      </xsl:variable>
      <nav class="rbccm-hero__breadcrumbs" aria-label="Breadcrumb">
        <ul class="rbccm-hero__breadcrumb-list">
          <xsl:call-template name="rbccmRich"><xsl:with-param name="s" select="string($CRUMBS_CLEAN)"/></xsl:call-template>
        </ul>
      </nav>
    </xsl:if>
  </xsl:template>

  <!-- Breadcrumbs: if the field starts with an opening <ul ...> or
       <ol ...>, return just what's inside it (up to its closing tag);
       otherwise return the field as entered. -->
  <xsl:template name="heroCrumbsUnwrap">
    <xsl:param name="s"/>
    <xsl:variable name="head" select="translate(substring($s, 1, 3), 'ULO', 'ulo')"/>
    <xsl:choose>
      <xsl:when test="($head = '&lt;ul' or $head = '&lt;ol') and contains($s, '&gt;')">
        <xsl:variable name="inner" select="substring-after($s, '&gt;')"/>
        <xsl:variable name="innerLc" select="translate($inner, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz')"/>
        <xsl:choose>
          <xsl:when test="contains($innerLc, '&lt;/ul&gt;')"><xsl:value-of select="substring($inner, 1, string-length(substring-before($innerLc, '&lt;/ul&gt;')))"/></xsl:when>
          <xsl:when test="contains($innerLc, '&lt;/ol&gt;')"><xsl:value-of select="substring($inner, 1, string-length(substring-before($innerLc, '&lt;/ol&gt;')))"/></xsl:when>
          <xsl:otherwise><xsl:value-of select="$inner"/></xsl:otherwise>
        </xsl:choose>
      </xsl:when>
      <xsl:otherwise><xsl:value-of select="$s"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- Breadcrumbs: drop every data-mce-* attribute (name="value") the
       editor adds, e.g. data-mce-href="/en/". -->
  <xsl:template name="heroCrumbsStripMce">
    <xsl:param name="s"/>
    <xsl:choose>
      <xsl:when test="contains($s, ' data-mce-')">
        <xsl:variable name="rest" select="substring-after($s, ' data-mce-')"/>
        <xsl:value-of select="substring-before($s, ' data-mce-')"/>
        <xsl:call-template name="heroCrumbsStripMce">
          <xsl:with-param name="s" select="substring-after(substring-after($rest, '&quot;'), '&quot;')"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise><xsl:value-of select="$s"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>


  <xsl:template match="/">

    <xsl:variable name="SECTION_ID"     select="normalize-space((//Datum[@ID='SectionID']/Option[@Selected='true']/Value | //Datum[@ID='SectionID']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="SECTION_ARIA"   select="normalize-space((//Datum[@ID='SectionAriaLabel']/Option[@Selected='true']/Value | //Datum[@ID='SectionAriaLabel']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="CSS_PATH"       select="normalize-space((//Datum[@ID='CssPath']/Option[@Selected='true']/Value | //Datum[@ID='CssPath']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="CACHE_VERSION"  select="normalize-space((//Datum[@ID='CacheVersion']/Option[@Selected='true']/Value | //Datum[@ID='CacheVersion']/text()[last()][not(../Option[@Selected='true'])])[1])"/>

    <!-- Content Datums (shared IDs) -->
    <xsl:variable name="PL_LINE1">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'TitleLine1Text'"/></xsl:call-template>
    </xsl:variable>
    <xsl:variable name="PL_LINE2">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'TitleLine2Text'"/></xsl:call-template>
    </xsl:variable>
    <xsl:variable name="PL_TITLE_TAG_RAW">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'TitleTag'"/></xsl:call-template>
    </xsl:variable>
    <xsl:variable name="PL_SUBTITLE_TEXT">
      <xsl:call-template name="datum">
        <xsl:with-param name="id" select="'SubtitleText'"/>
        <xsl:with-param name="raw" select="true()"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="PL_SUBTITLE_TAG_RAW">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'SubtitleTag'"/></xsl:call-template>
    </xsl:variable>

    <!-- Button: the button 1 fields. Blank label = no button. -->
    <xsl:variable name="PL_CTA_LABEL" select="normalize-space((//Datum[@ID='MmCta1Label']/Option[@Selected='true']/Value | //Datum[@ID='MmCta1Label']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="PL_CTA_HREF"  select="normalize-space((//Datum[@ID='MmCta1Href']/Option[@Selected='true']/Value | //Datum[@ID='MmCta1Href']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="PL_CTA_ARIA"  select="normalize-space((//Datum[@ID='MmCta1AriaLabel']/Option[@Selected='true']/Value | //Datum[@ID='MmCta1AriaLabel']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="PL_CTA_TITLE" select="normalize-space((//Datum[@ID='MmCta1Title']/Option[@Selected='true']/Value | //Datum[@ID='MmCta1Title']/text()[last()][not(../Option[@Selected='true'])])[1])"/>

    <!-- Tag guards: the title is the h1 unless the field says otherwise. -->
    <xsl:variable name="PL_TITLE_TAG">
      <xsl:call-template name="pickTag">
        <xsl:with-param name="raw" select="$PL_TITLE_TAG_RAW"/>
        <xsl:with-param name="default" select="'h1'"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="PL_SUBTITLE_TAG">
      <xsl:call-template name="pickTag">
        <xsl:with-param name="raw" select="$PL_SUBTITLE_TAG_RAW"/>
        <xsl:with-param name="default" select="'p'"/>
      </xsl:call-template>
    </xsl:variable>

    <!-- Stylesheet hoist -->
    <xsl:if test="$CSS_PATH != ''">
      <link rel="stylesheet" type="text/css">
        <xsl:attribute name="href">
          <xsl:value-of select="$CSS_PATH"/>
          <xsl:if test="$CACHE_VERSION != ''">?v=<xsl:value-of select="$CACHE_VERSION"/></xsl:if>
        </xsl:attribute>
      </link>
    </xsl:if>

    <section>
      <xsl:attribute name="class">rbccm-hero rbccm-hero--plain<xsl:if test="normalize-space(//Datum[@ID='HeroBreadcrumbs']) != ''"> rbccm-hero--has-breadcrumbs</xsl:if></xsl:attribute>
      <xsl:if test="$SECTION_ID != ''">
        <xsl:attribute name="id"><xsl:value-of select="$SECTION_ID"/></xsl:attribute>
      </xsl:if>
      <xsl:if test="$SECTION_ARIA != ''">
        <xsl:attribute name="aria-label"><xsl:value-of select="$SECTION_ARIA"/></xsl:attribute>
      </xsl:if>

      <div class="rbccm-hero__container">

        <xsl:call-template name="heroBreadcrumbs"/>

        <xsl:if test="$PL_LINE1 != '' or $PL_LINE2 != ''">
          <xsl:element name="{$PL_TITLE_TAG}">
            <xsl:attribute name="class">rbccm-hero__title</xsl:attribute>
            <xsl:if test="$PL_LINE1 != ''">
              <span class="rbccm-hero__title-line"><xsl:value-of select="$PL_LINE1"/></span>
              <xsl:if test="$PL_LINE2 != ''"><xsl:text> </xsl:text></xsl:if>
            </xsl:if>
            <xsl:if test="$PL_LINE2 != ''">
              <span class="rbccm-hero__title-line"><xsl:value-of select="$PL_LINE2"/></span>
            </xsl:if>
          </xsl:element>
        </xsl:if>

        <xsl:if test="normalize-space($PL_SUBTITLE_TEXT) != ''">
          <xsl:element name="{$PL_SUBTITLE_TAG}">
            <xsl:attribute name="class">rbccm-hero__subtitle</xsl:attribute>
            <xsl:call-template name="rbccmRich"><xsl:with-param name="s" select="$PL_SUBTITLE_TEXT"/></xsl:call-template>
          </xsl:element>
        </xsl:if>

        <xsl:if test="$PL_CTA_LABEL != ''">
          <div class="rbccm-hero__actions">
            <a class="rbccm-button rbccm-button--primary">
              <xsl:attribute name="href"><xsl:value-of select="$PL_CTA_HREF"/></xsl:attribute>
              <xsl:if test="$PL_CTA_ARIA != ''">
                <xsl:attribute name="aria-label"><xsl:value-of select="$PL_CTA_ARIA"/></xsl:attribute>
              </xsl:if>
              <xsl:if test="$PL_CTA_TITLE != ''">
                <xsl:attribute name="title"><xsl:value-of select="$PL_CTA_TITLE"/></xsl:attribute>
              </xsl:if>
              <span class="rbccm-button__label"><xsl:value-of select="$PL_CTA_LABEL"/></span>
              <svg class="rbccm-button__icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13.293 5.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L17.586 13H4a1 1 0 110-2h13.586l-4.293-4.293a1 1 0 010-1.414z"></path></svg>
            </a>
          </div>
        </xsl:if>

      </div>
    </section>

  </xsl:template>

</xsl:stylesheet>

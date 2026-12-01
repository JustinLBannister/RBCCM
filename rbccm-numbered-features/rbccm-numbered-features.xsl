<?xml version="1.0" encoding="UTF-8"?>
<!--
  RBCCM Numbered Features
  ============================================================
  Heading + intro line, then exactly 3 numbered features (/01 /02
  /03), each a number, title and body. Extracted from the
  MAAS+MATA "Innovation for the next execution era" section.

  The row is designed for 3 columns, so the features only render
  when all 3 have a title (min and max are both 3); otherwise the
  whole row is left out. A blank number is filled in as 01, 02, 03.
  The heading and the intro line (subheader) each render only when
  they have text.

  Each feature can carry a blue button under its body (label + link,
  both needed), for example a report to download. A link that ends in
  .pdf opens in a new tab. The button carries the rbccm-button class
  names and is styled by this component's own stylesheet, so no other
  file is needed.

  Fields: rbccm-numbered-features-properties.xml
  ============================================================ -->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">

  <xsl:output method="html" indent="no" omit-xml-declaration="yes"/>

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

  <xsl:template name="datum">
    <xsl:param name="id"/>
    <xsl:value-of select="normalize-space(//Datum[@ID=$id]/text()[last()])"/>
  </xsl:template>

  <!-- Visible text of a rich-text value (tags stripped). -->
  <xsl:template name="stripTags">
    <xsl:param name="s"/>
    <xsl:choose>
      <xsl:when test="contains($s, '&lt;') and contains(substring-after($s, '&lt;'), '&gt;')">
        <xsl:value-of select="substring-before($s, '&lt;')"/>
        <xsl:call-template name="stripTags">
          <xsl:with-param name="s" select="substring-after(substring-after($s, '&lt;'), '&gt;')"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise><xsl:value-of select="$s"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template name="feature">
    <xsl:param name="n"/>
    <xsl:param name="pos"/>
    <xsl:variable name="num"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Feature', $n, 'Number')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="title"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Feature', $n, 'Title')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="body"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Feature', $n, 'Body')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="bodyText"><xsl:call-template name="stripTags"><xsl:with-param name="s" select="$body"/></xsl:call-template></xsl:variable>
    <xsl:variable name="digits">
      <xsl:choose>
        <xsl:when test="translate($num, '/ ', '') != ''"><xsl:value-of select="translate($num, '/ ', '')"/></xsl:when>
        <xsl:otherwise><xsl:value-of select="format-number($pos, '00')"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="btnLabel"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Feature', $n, 'ButtonLabel')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="btnLink"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Feature', $n, 'ButtonLink')"/></xsl:call-template></xsl:variable>
    <!-- A PDF opens in a new tab: the link's last four characters,
         query string and anchor aside, are ".pdf" in any case. -->
    <xsl:variable name="btnPath">
      <xsl:choose>
        <xsl:when test="contains($btnLink, '?')"><xsl:value-of select="substring-before($btnLink, '?')"/></xsl:when>
        <xsl:when test="contains($btnLink, '#')"><xsl:value-of select="substring-before($btnLink, '#')"/></xsl:when>
        <xsl:otherwise><xsl:value-of select="$btnLink"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="isPdf" select="translate(substring($btnPath, string-length($btnPath) - 3), 'PDF', 'pdf') = '.pdf'"/>
    <li class="rbccm-numbered-features__item">
      <!-- The number is decorative; the list gives screen readers the count. -->
      <p class="rbccm-numbered-features__number" aria-hidden="true">/<xsl:value-of select="$digits"/></p>
      <h3 class="rbccm-numbered-features__title"><xsl:value-of select="$title"/></h3>
      <xsl:if test="normalize-space(translate($bodyText, '&#160;&amp;nbsp;', '')) != ''">
        <p class="rbccm-numbered-features__body"><xsl:call-template name="rbccmRich"><xsl:with-param name="s" select="$body"/></xsl:call-template></p>
      </xsl:if>
      <!-- Optional button. Screen readers hear which feature it belongs
           to: "Download the report: {title}", and for a PDF that it is
           one and opens in a new tab. -->
      <xsl:if test="$btnLabel != '' and $btnLink != ''">
        <p class="rbccm-numbered-features__action">
          <a class="rbccm-button rbccm-button--primary">
            <xsl:attribute name="href"><xsl:value-of select="$btnLink"/></xsl:attribute>
            <xsl:attribute name="aria-label">
              <xsl:value-of select="concat($btnLabel, ': ', $title)"/>
              <xsl:if test="$isPdf"> (PDF, opens in a new tab)</xsl:if>
            </xsl:attribute>
            <xsl:if test="$isPdf">
              <xsl:attribute name="target">_blank</xsl:attribute>
              <xsl:attribute name="rel">noopener</xsl:attribute>
            </xsl:if>
            <span class="rbccm-button__label"><xsl:value-of select="$btnLabel"/></span>
            <svg xmlns="http://www.w3.org/2000/svg" class="rbccm-button__icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M13.293 5.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L17.586 13H4a1 1 0 110-2h13.586l-4.293-4.293a1 1 0 010-1.414z"></path></svg>
          </a>
        </p>
      </xsl:if>
    </li>
  </xsl:template>

  <xsl:template match="/">
    <xsl:variable name="CSS_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'CssPath'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="CACHE"><xsl:call-template name="datum"><xsl:with-param name="id" select="'CacheVersion'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="SECTION_ID"><xsl:call-template name="datum"><xsl:with-param name="id" select="'SectionID'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="ARIA"><xsl:call-template name="datum"><xsl:with-param name="id" select="'SectionAriaLabel'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="BG"><xsl:call-template name="datum"><xsl:with-param name="id" select="'SectionBgColor'"/></xsl:call-template></xsl:variable>
    <!-- Content width in pixels, digits only (blank = the default 1100). -->
    <xsl:variable name="WIDTH_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'ContentWidth'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="WIDTH" select="translate($WIDTH_RAW, translate($WIDTH_RAW, '0123456789', ''), '')"/>
    <!-- Space above and below the section, in pixels, digits only.
         Phones and tablets (below 992px wide) and desktop are set
         separately; blank keeps the default (60 and 80). -->
    <xsl:variable name="PT_M_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PaddingTopMobile'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="PB_M_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PaddingBottomMobile'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="PT_D_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PaddingTopDesktop'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="PB_D_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PaddingBottomDesktop'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="PT_M" select="translate($PT_M_RAW, translate($PT_M_RAW, '0123456789', ''), '')"/>
    <xsl:variable name="PB_M" select="translate($PB_M_RAW, translate($PB_M_RAW, '0123456789', ''), '')"/>
    <xsl:variable name="PT_D" select="translate($PT_D_RAW, translate($PT_D_RAW, '0123456789', ''), '')"/>
    <xsl:variable name="PB_D" select="translate($PB_D_RAW, translate($PB_D_RAW, '0123456789', ''), '')"/>
    <xsl:variable name="TAG_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'HeadingTag'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="HEADING"><xsl:call-template name="datum"><xsl:with-param name="id" select="'HeadingText'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="INTRO"><xsl:call-template name="datum"><xsl:with-param name="id" select="'IntroText'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="INTRO_TEXT"><xsl:call-template name="stripTags"><xsl:with-param name="s" select="$INTRO"/></xsl:call-template></xsl:variable>
    <xsl:variable name="HAS_INTRO" select="normalize-space(translate($INTRO_TEXT, '&#160;&amp;nbsp;', '')) != ''"/>

    <xsl:variable name="T1"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Feature1Title'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T2"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Feature2Title'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T3"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Feature3Title'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T4"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Feature4Title'"/></xsl:call-template></xsl:variable>

    <xsl:variable name="CSS">
      <xsl:choose>
        <xsl:when test="$CSS_RAW != ''"><xsl:value-of select="$CSS_RAW"/></xsl:when>
        <xsl:otherwise>/assets/rbccm/css/components/rbccm-numbered-features.css</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="TAG">
      <xsl:choose>
        <xsl:when test="$TAG_RAW = 'h1' or $TAG_RAW = 'h2' or $TAG_RAW = 'h3' or $TAG_RAW = 'p' or $TAG_RAW = 'div'"><xsl:value-of select="$TAG_RAW"/></xsl:when>
        <xsl:otherwise>h2</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>

    <link rel="stylesheet" type="text/css">
      <xsl:attribute name="href">
        <xsl:value-of select="$CSS"/>
        <xsl:if test="$CACHE != ''">?v=<xsl:value-of select="$CACHE"/></xsl:if>
      </xsl:attribute>
    </link>
    <section class="rbccm-numbered-features">
      <xsl:if test="$SECTION_ID != ''">
        <xsl:attribute name="id"><xsl:value-of select="$SECTION_ID"/></xsl:attribute>
      </xsl:if>
      <xsl:choose>
        <xsl:when test="$ARIA != ''"><xsl:attribute name="aria-label"><xsl:value-of select="$ARIA"/></xsl:attribute></xsl:when>
        <xsl:when test="$HEADING != ''"><xsl:attribute name="aria-label"><xsl:value-of select="$HEADING"/></xsl:attribute></xsl:when>
      </xsl:choose>
      <xsl:variable name="STYLE">
        <xsl:if test="$BG != ''">--rbccm-nf-bg: <xsl:value-of select="$BG"/>; </xsl:if>
        <xsl:if test="$WIDTH != ''">--rbccm-nf-max: <xsl:value-of select="$WIDTH"/>px; </xsl:if>
        <xsl:if test="$PT_M != ''">--rbccm-nf-pt-m: <xsl:value-of select="$PT_M"/>px; </xsl:if>
        <xsl:if test="$PB_M != ''">--rbccm-nf-pb-m: <xsl:value-of select="$PB_M"/>px; </xsl:if>
        <xsl:if test="$PT_D != ''">--rbccm-nf-pt-d: <xsl:value-of select="$PT_D"/>px; </xsl:if>
        <xsl:if test="$PB_D != ''">--rbccm-nf-pb-d: <xsl:value-of select="$PB_D"/>px; </xsl:if>
      </xsl:variable>
      <xsl:if test="normalize-space($STYLE) != ''">
        <xsl:attribute name="style"><xsl:value-of select="normalize-space($STYLE)"/></xsl:attribute>
      </xsl:if>

      <div class="rbccm-numbered-features__inner">

        <xsl:if test="$HEADING != '' or $HAS_INTRO">
          <div class="rbccm-numbered-features__header" data-animate="fadeInUp">
            <xsl:if test="$HEADING != ''">
              <xsl:element name="{$TAG}">
                <xsl:attribute name="class">rbccm-numbered-features__heading</xsl:attribute>
                <xsl:value-of select="$HEADING"/>
              </xsl:element>
            </xsl:if>
            <xsl:if test="$HAS_INTRO">
              <p class="rbccm-numbered-features__intro"><xsl:call-template name="rbccmRich"><xsl:with-param name="s" select="$INTRO"/></xsl:call-template></p>
            </xsl:if>
          </div>
        </xsl:if>

        <!-- 3 or 4: the row renders when the first three have a title;
             a fourth joins it when its title is filled in. -->
        <xsl:if test="$T1 != '' and $T2 != '' and $T3 != ''">
          <ul data-stagger-parent="fadeInUp" data-stagger-step="120">
            <xsl:attribute name="class">
              <xsl:text>rbccm-numbered-features__grid</xsl:text>
              <xsl:if test="normalize-space($T4) != ''"> rbccm-numbered-features__grid--4</xsl:if>
            </xsl:attribute>
            <xsl:call-template name="feature"><xsl:with-param name="n" select="1"/><xsl:with-param name="pos" select="1"/></xsl:call-template>
            <xsl:call-template name="feature"><xsl:with-param name="n" select="2"/><xsl:with-param name="pos" select="2"/></xsl:call-template>
            <xsl:call-template name="feature"><xsl:with-param name="n" select="3"/><xsl:with-param name="pos" select="3"/></xsl:call-template>
            <xsl:if test="normalize-space($T4) != ''">
              <xsl:call-template name="feature"><xsl:with-param name="n" select="4"/><xsl:with-param name="pos" select="4"/></xsl:call-template>
            </xsl:if>
          </ul>
        </xsl:if>

      </div>
    </section>
  </xsl:template>

</xsl:stylesheet>

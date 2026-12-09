<?xml version="1.0" encoding="UTF-8"?>
<!--
  RBCCM Hero Slider
  ==============================================================
  A full-width banner of one to five slides. Each slide is a
  background photo with a title, a short paragraph and one button,
  left aligned over the photo. Dots under the copy move between
  slides; the visitor can also swipe or use the arrow keys.

  The first slide's title is the page h1; the others are h2, so
  the page has one h1 however many slides there are.

  A slide with a blank title is left out. With one slide there are
  no dots and nothing moves.

  Fields: rbccm-hero-slider-properties.xml.
-->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">

  <xsl:output method="html" indent="no" omit-xml-declaration="yes"/>

  <!-- Rich text output, with the hidden spans Figma adds on paste
       removed. -->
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

  <!-- One slide. $first is true for the first slide that has a
       title: it gets the h1 and its photo is not lazy. -->
  <xsl:template name="renderSlide">
    <xsl:param name="n"/>
    <xsl:variable name="title"  select="normalize-space(//Datum[@ID=concat('Slide', $n, 'TitleText')]/text()[last()])"/>
    <xsl:if test="$title != ''">
      <xsl:variable name="first"   select="count(//Datum[starts-with(@ID, 'Slide') and substring(@ID, 7) = 'TitleText' and number(substring(@ID, 6, 1)) &lt; $n][normalize-space(text()[last()]) != '']) = 0"/>
      <xsl:variable name="body"    select="//Datum[@ID=concat('Slide', $n, 'BodyText')]"/>
      <xsl:variable name="ctaText" select="normalize-space(//Datum[@ID=concat('Slide', $n, 'CtaText')]/text()[last()])"/>
      <xsl:variable name="ctaHref" select="normalize-space(//Datum[@ID=concat('Slide', $n, 'CtaHref')]/text()[last()])"/>
      <xsl:variable name="imgD"    select="normalize-space(//Datum[@ID=concat('Slide', $n, 'PhotoDesktop')]/Image/Path)"/>
      <xsl:variable name="imgMraw" select="normalize-space(//Datum[@ID=concat('Slide', $n, 'PhotoMobile')]/Image/Path)"/>
      <xsl:variable name="imgM">
        <xsl:choose>
          <xsl:when test="$imgMraw != ''"><xsl:value-of select="$imgMraw"/></xsl:when>
          <xsl:otherwise><xsl:value-of select="$imgD"/></xsl:otherwise>
        </xsl:choose>
      </xsl:variable>
      <xsl:variable name="focal"   select="normalize-space(//Datum[@ID=concat('Slide', $n, 'FocalPoint')]/text()[last()])"/>

      <div class="rbccm-hero-slider__slide" role="group" aria-roledescription="slide">
        <xsl:attribute name="aria-labelledby">rbccm-hero-slider-title-<xsl:value-of select="$n"/></xsl:attribute>
        <xsl:if test="$imgD != '' or $focal != ''">
          <xsl:attribute name="style">
            <xsl:if test="$imgD != ''">--rbccm-hero-slider-bg-desktop: url('<xsl:value-of select="$imgD"/>'); --rbccm-hero-slider-bg-mobile: url('<xsl:value-of select="$imgM"/>');</xsl:if>
            <xsl:if test="$focal != ''"> --rbccm-hero-slider-focal: <xsl:value-of select="$focal"/>;</xsl:if>
          </xsl:attribute>
        </xsl:if>
        <div class="rbccm-hero-slider__bg" aria-hidden="true"></div>
        <div class="rbccm-hero-slider__container">
          <xsl:choose>
            <xsl:when test="$first">
              <h1 class="rbccm-hero-slider__title">
                <xsl:attribute name="id">rbccm-hero-slider-title-<xsl:value-of select="$n"/></xsl:attribute>
                <xsl:value-of select="$title"/>
              </h1>
            </xsl:when>
            <xsl:otherwise>
              <h2 class="rbccm-hero-slider__title">
                <xsl:attribute name="id">rbccm-hero-slider-title-<xsl:value-of select="$n"/></xsl:attribute>
                <xsl:value-of select="$title"/>
              </h2>
            </xsl:otherwise>
          </xsl:choose>
          <xsl:if test="normalize-space($body) != ''">
            <div class="rbccm-hero-slider__body">
              <xsl:call-template name="rbccmRich"><xsl:with-param name="s" select="$body"/></xsl:call-template>
            </div>
          </xsl:if>
          <xsl:if test="$ctaText != '' and $ctaHref != ''">
            <a class="rbccm-hero-slider__cta">
              <xsl:attribute name="href"><xsl:value-of select="$ctaHref"/></xsl:attribute>
              <xsl:attribute name="aria-describedby">rbccm-hero-slider-title-<xsl:value-of select="$n"/></xsl:attribute>
              <span class="rbccm-hero-slider__cta-label"><xsl:value-of select="$ctaText"/></span>
              <svg class="rbccm-hero-slider__cta-icon" xmlns="http://www.w3.org/2000/svg" width="17" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true" focusable="false"><path d="M0.75 6H15.25M15.25 6L10.25 1M15.25 6L10.25 11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </a>
          </xsl:if>
        </div>
      </div>
    </xsl:if>
  </xsl:template>

  <xsl:template match="/">

    <xsl:variable name="SECTION_ID"    select="normalize-space((//Datum[@ID='SectionID']/Option[@Selected='true']/Value | //Datum[@ID='SectionID']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="SECTION_ARIA"  select="normalize-space((//Datum[@ID='SectionAriaLabel']/Option[@Selected='true']/Value | //Datum[@ID='SectionAriaLabel']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="CSS_PATH"      select="normalize-space((//Datum[@ID='CssPath']/Option[@Selected='true']/Value | //Datum[@ID='CssPath']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="JS_PATH"       select="normalize-space((//Datum[@ID='JsPath']/Option[@Selected='true']/Value | //Datum[@ID='JsPath']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="CACHE_VERSION" select="normalize-space((//Datum[@ID='CacheVersion']/Option[@Selected='true']/Value | //Datum[@ID='CacheVersion']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="AUTOPLAY"      select="normalize-space((//Datum[@ID='Autoplay']/Option[@Selected='true']/Value | //Datum[@ID='Autoplay']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="BOTTOM_LINE"   select="normalize-space((//Datum[@ID='BottomLine']/Option[@Selected='true']/Value | //Datum[@ID='BottomLine']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="SECONDS_RAW"   select="normalize-space((//Datum[@ID='AutoplaySeconds']/Option[@Selected='true']/Value | //Datum[@ID='AutoplaySeconds']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="SECONDS">
      <xsl:choose>
        <xsl:when test="$SECONDS_RAW != '' and translate($SECONDS_RAW, '0123456789', '') = '' and number($SECONDS_RAW) &gt;= 3 and number($SECONDS_RAW) &lt;= 30"><xsl:value-of select="$SECONDS_RAW"/></xsl:when>
        <xsl:otherwise>6</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="SLIDE_COUNT" select="count(//Datum[starts-with(@ID, 'Slide') and substring(@ID, 7) = 'TitleText'][normalize-space(text()[last()]) != ''])"/>

    <xsl:if test="$SLIDE_COUNT &gt; 0">

      <xsl:if test="$CSS_PATH != ''">
        <link rel="stylesheet" type="text/css">
          <xsl:attribute name="href">
            <xsl:value-of select="$CSS_PATH"/>
            <xsl:if test="$CACHE_VERSION != ''">?v=<xsl:value-of select="$CACHE_VERSION"/></xsl:if>
          </xsl:attribute>
        </link>
      </xsl:if>

      <section data-rbccm-hero-slider="" aria-roledescription="carousel">
        <xsl:attribute name="class">rbccm-hero-slider rbccm-hero-slider--count-<xsl:value-of select="$SLIDE_COUNT"/><xsl:if test="$SLIDE_COUNT = 1"> rbccm-hero-slider--single</xsl:if><xsl:if test="$BOTTOM_LINE != 'off'"> rbccm-hero-slider--line</xsl:if></xsl:attribute>
        <xsl:if test="$SECTION_ID != ''">
          <xsl:attribute name="id"><xsl:value-of select="$SECTION_ID"/></xsl:attribute>
        </xsl:if>
        <xsl:attribute name="aria-label">
          <xsl:choose>
            <xsl:when test="$SECTION_ARIA != ''"><xsl:value-of select="$SECTION_ARIA"/></xsl:when>
            <xsl:otherwise>Featured</xsl:otherwise>
          </xsl:choose>
        </xsl:attribute>
        <xsl:if test="$AUTOPLAY = 'on' and $SLIDE_COUNT &gt; 1">
          <xsl:attribute name="data-autoplay-seconds"><xsl:value-of select="$SECONDS"/></xsl:attribute>
        </xsl:if>

        <div class="rbccm-hero-slider__viewport">
          <div class="rbccm-hero-slider__track">
            <xsl:call-template name="renderSlide"><xsl:with-param name="n" select="1"/></xsl:call-template>
            <xsl:call-template name="renderSlide"><xsl:with-param name="n" select="2"/></xsl:call-template>
            <xsl:call-template name="renderSlide"><xsl:with-param name="n" select="3"/></xsl:call-template>
            <xsl:call-template name="renderSlide"><xsl:with-param name="n" select="4"/></xsl:call-template>
            <xsl:call-template name="renderSlide"><xsl:with-param name="n" select="5"/></xsl:call-template>
          </div>
        </div>

        <!-- The dots and the pause button are added by the script, so
             a page without it shows the first slide and no dead
             controls. -->
        <xsl:if test="$SLIDE_COUNT &gt; 1">
          <div class="rbccm-hero-slider__controls"></div>
        </xsl:if>
      </section>

      <xsl:if test="$JS_PATH != '' and $SLIDE_COUNT &gt; 1">
        <script defer="defer">
          <xsl:attribute name="src">
            <xsl:value-of select="$JS_PATH"/>
            <xsl:if test="$CACHE_VERSION != ''">?v=<xsl:value-of select="$CACHE_VERSION"/></xsl:if>
          </xsl:attribute>
        </script>
      </xsl:if>

    </xsl:if>

  </xsl:template>

</xsl:stylesheet>

<?xml version="1.0" encoding="UTF-8"?>
<!--
  RBCCM Hero :: rbc-clear (single-skin build)
  ==============================================================
  Standalone XSL skin for TeamSite's Skin dropdown. Renders ONLY
  the RBC Clear variant of rbccm-hero.

  A product logo, a one or two-line title (line 2 in yellow) and a
  paragraph, left aligned at every width, over a wide background
  photo with a navy shade behind the copy. The hero is as tall as
  its copy, with equal space above and below it. No buttons, no
  breadcrumbs, no eyebrow.

  Fields: see rbccm-hero-properties.xml (shared by all the skins).
  This skin reads the title lines, title tag, subtitle, subtitle
  tag and the six "RBC Clear" fields; every other field is ignored.
-->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">

  <xsl:output method="html" indent="no" omit-xml-declaration="yes"/>

  <!-- Rich text output, with the hidden spans Figma adds on paste
       removed (see the other hero skins). -->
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

  <!-- Whole number check for the logo's width and height. -->
  <xsl:template name="rcWholeNumber">
    <xsl:param name="s"/>
    <xsl:if test="$s != '' and translate($s, '0123456789', '') = ''"><xsl:value-of select="$s"/></xsl:if>
  </xsl:template>

  <xsl:template match="/">

    <xsl:variable name="SECTION_ID"     select="normalize-space((//Datum[@ID='SectionID']/Option[@Selected='true']/Value | //Datum[@ID='SectionID']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="SECTION_ARIA"   select="normalize-space((//Datum[@ID='SectionAriaLabel']/Option[@Selected='true']/Value | //Datum[@ID='SectionAriaLabel']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="CSS_PATH"       select="normalize-space((//Datum[@ID='CssPath']/Option[@Selected='true']/Value | //Datum[@ID='CssPath']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="CACHE_VERSION"  select="normalize-space((//Datum[@ID='CacheVersion']/Option[@Selected='true']/Value | //Datum[@ID='CacheVersion']/text()[last()][not(../Option[@Selected='true'])])[1])"/>

    <!-- Copy (shared fields) -->
    <xsl:variable name="RC_TITLE_L1">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'TitleLine1Text'"/></xsl:call-template>
    </xsl:variable>
    <xsl:variable name="RC_TITLE_L2">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'TitleLine2Text'"/></xsl:call-template>
    </xsl:variable>
    <xsl:variable name="RC_TITLE_TAG_RAW">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'TitleTag'"/></xsl:call-template>
    </xsl:variable>
    <xsl:variable name="RC_SUBTITLE_TEXT">
      <xsl:call-template name="datum">
        <xsl:with-param name="id" select="'SubtitleText'"/>
        <xsl:with-param name="raw" select="true()"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="RC_SUBTITLE_TAG_RAW">
      <xsl:call-template name="datum"><xsl:with-param name="id" select="'SubtitleTag'"/></xsl:call-template>
    </xsl:variable>

    <!-- Logo above the title. Blank path = no logo. -->
    <xsl:variable name="RC_LOGO"     select="normalize-space((//Datum[@ID='RcLogoImage']/Option[@Selected='true']/Value | //Datum[@ID='RcLogoImage']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="RC_LOGO_ALT" select="normalize-space((//Datum[@ID='RcLogoAlt']/Option[@Selected='true']/Value | //Datum[@ID='RcLogoAlt']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="RC_LOGO_W">
      <xsl:call-template name="rcWholeNumber"><xsl:with-param name="s" select="normalize-space((//Datum[@ID='RcLogoWidth']/Option[@Selected='true']/Value | //Datum[@ID='RcLogoWidth']/text()[last()][not(../Option[@Selected='true'])])[1])"/></xsl:call-template>
    </xsl:variable>
    <xsl:variable name="RC_LOGO_H">
      <xsl:call-template name="rcWholeNumber"><xsl:with-param name="s" select="normalize-space((//Datum[@ID='RcLogoHeight']/Option[@Selected='true']/Value | //Datum[@ID='RcLogoHeight']/text()[last()][not(../Option[@Selected='true'])])[1])"/></xsl:call-template>
    </xsl:variable>

    <!-- Background photo: desktop (992px+) and mobile. A blank one
         uses the other; both blank = solid navy. -->
    <xsl:variable name="RC_BG_D_RAW" select="normalize-space((//Datum[@ID='RcBgImageDesktop']/Option[@Selected='true']/Value | //Datum[@ID='RcBgImageDesktop']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="RC_BG_M_RAW" select="normalize-space((//Datum[@ID='RcBgImageMobile']/Option[@Selected='true']/Value | //Datum[@ID='RcBgImageMobile']/text()[last()][not(../Option[@Selected='true'])])[1])"/>
    <xsl:variable name="RC_BG_D">
      <xsl:choose>
        <xsl:when test="$RC_BG_D_RAW != ''"><xsl:value-of select="$RC_BG_D_RAW"/></xsl:when>
        <xsl:otherwise><xsl:value-of select="$RC_BG_M_RAW"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="RC_BG_M">
      <xsl:choose>
        <xsl:when test="$RC_BG_M_RAW != ''"><xsl:value-of select="$RC_BG_M_RAW"/></xsl:when>
        <xsl:otherwise><xsl:value-of select="$RC_BG_D_RAW"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="RC_HAS_BG" select="$RC_BG_D != ''"/>

    <!-- Tag guards. Title on Auto is the h1: this hero has no eyebrow. -->
    <xsl:variable name="RC_TITLE_TAG">
      <xsl:call-template name="pickTag">
        <xsl:with-param name="raw" select="$RC_TITLE_TAG_RAW"/>
        <xsl:with-param name="default" select="'h1'"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="RC_SUBTITLE_TAG_PICK">
      <xsl:call-template name="pickTag">
        <xsl:with-param name="raw" select="$RC_SUBTITLE_TAG_RAW"/>
        <xsl:with-param name="default" select="'p'"/>
      </xsl:call-template>
    </xsl:variable>
    <!-- The paragraph is never the page's h1. -->
    <xsl:variable name="RC_SUBTITLE_TAG">
      <xsl:choose>
        <xsl:when test="$RC_SUBTITLE_TAG_PICK = 'h1'">p</xsl:when>
        <xsl:otherwise><xsl:value-of select="$RC_SUBTITLE_TAG_PICK"/></xsl:otherwise>
      </xsl:choose>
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
      <xsl:attribute name="class">rbccm-hero rbccm-hero--rbc-clear<xsl:if test="$RC_HAS_BG"> rbccm-hero--has-bg-image</xsl:if></xsl:attribute>
      <xsl:if test="$SECTION_ID != ''">
        <xsl:attribute name="id"><xsl:value-of select="$SECTION_ID"/></xsl:attribute>
      </xsl:if>
      <xsl:if test="$SECTION_ARIA != ''">
        <xsl:attribute name="aria-label"><xsl:value-of select="$SECTION_ARIA"/></xsl:attribute>
      </xsl:if>
      <!-- The two photo URLs ride on custom properties; the CSS applies
           one per breakpoint, so only the photo in use downloads. -->
      <xsl:if test="$RC_HAS_BG">
        <xsl:attribute name="style">--rbccm-hero-bg-desktop: url('<xsl:value-of select="$RC_BG_D"/>'); --rbccm-hero-bg-mobile: url('<xsl:value-of select="$RC_BG_M"/>');</xsl:attribute>
        <div class="rbccm-hero__bg-image" aria-hidden="true"></div>
      </xsl:if>

      <div class="rbccm-hero__container">

        <xsl:if test="$RC_LOGO != ''">
          <img class="rbccm-hero__logo" data-hero-rise="rise" data-animate-delay="0">
            <xsl:attribute name="src"><xsl:value-of select="$RC_LOGO"/></xsl:attribute>
            <xsl:attribute name="alt"><xsl:value-of select="$RC_LOGO_ALT"/></xsl:attribute>
            <xsl:if test="$RC_LOGO_W != '' and $RC_LOGO_H != ''">
              <xsl:attribute name="width"><xsl:value-of select="$RC_LOGO_W"/></xsl:attribute>
              <xsl:attribute name="height"><xsl:value-of select="$RC_LOGO_H"/></xsl:attribute>
            </xsl:if>
          </img>
        </xsl:if>

        <xsl:if test="$RC_TITLE_L1 != '' or $RC_TITLE_L2 != ''">
          <xsl:element name="{$RC_TITLE_TAG}">
            <xsl:attribute name="class">rbccm-hero__title</xsl:attribute>
            <xsl:attribute name="data-hero-rise">rise</xsl:attribute>
            <xsl:attribute name="data-animate-delay">150</xsl:attribute>
            <xsl:if test="$RC_TITLE_L1 != ''">
              <span class="rbccm-hero__title-line"><xsl:value-of select="$RC_TITLE_L1"/></span>
            </xsl:if>
            <xsl:if test="$RC_TITLE_L1 != '' and $RC_TITLE_L2 != ''"><xsl:text> </xsl:text></xsl:if>
            <xsl:if test="$RC_TITLE_L2 != ''">
              <span class="rbccm-hero__title-line rbccm-hero__title-line--accent"><xsl:value-of select="$RC_TITLE_L2"/></span>
            </xsl:if>
          </xsl:element>
        </xsl:if>

        <xsl:if test="normalize-space($RC_SUBTITLE_TEXT) != ''">
          <xsl:element name="{$RC_SUBTITLE_TAG}">
            <xsl:attribute name="class">rbccm-hero__subtitle</xsl:attribute>
            <xsl:attribute name="data-hero-rise">rise</xsl:attribute>
            <xsl:attribute name="data-animate-delay">300</xsl:attribute>
            <xsl:call-template name="rbccmRich"><xsl:with-param name="s" select="$RC_SUBTITLE_TEXT"/></xsl:call-template>
          </xsl:element>
        </xsl:if>

      </div>
    </section>

  </xsl:template>

</xsl:stylesheet>

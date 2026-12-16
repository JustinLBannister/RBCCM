<!DOCTYPE html-entities SYSTEM "http://www.interwoven.com/livesite/xsl/xsl-html.dtd">
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <!-- Skin: RBC CM Case Studies Carousel
       ===================================================================
       Each slide is either a picked case study or a pasted URL.

       Picked (the "Pick the case study" field): the card is printed
       here, in the page, from the picked record - title, description,
       image and link are in the HTML without scripts.

       URL only: an empty <div class="rbccm-case-studies__slide"
       data-cs-url="..."/> is printed and the script fills it from the
       shared case-studies feed
         /en/expertise/transactions/data/case-studies.page
       matching the URL to a feed record by slug.

       A pick wins over a URL on the same slide. The two kinds can be
       mixed in one carousel.

       Deploy alongside this skin:
         /assets/rbccm/css/components/case-studies-carousel.css
         /assets/rbccm/js/components/case-studies-carousel.js
       =================================================================== -->

  <xsl:output method="html" indent="no" encoding="UTF-8"/>
  <xsl:strip-space elements="*"/>

  <xsl:include href="http://www.interwoven.com/livesite/xsl/HTMLTemplates.xsl"/>
  <xsl:include href="http://www.interwoven.com/livesite/xsl/StringTemplates.xsl"/>


  <!-- ===================================================================
       clean - fold non-breaking spaces + collapse whitespace.
       XSLT-1.0 compatible (uses only translate() and normalize-space()). -->
  <xsl:template name="clean">
    <xsl:param name="s" select="''"/>
    <xsl:value-of select="normalize-space(translate(string($s), '&#160;', ' '))"/>
  </xsl:template>


  <!-- rbccm-cs-swap - recursive string replace (XSLT 1.0). -->
  <xsl:template name="rbccm-cs-swap">
    <xsl:param name="s" select="''"/>
    <xsl:param name="find"/>
    <xsl:param name="with"/>
    <xsl:choose>
      <xsl:when test="$find != '' and contains($s, $find)">
        <xsl:value-of select="substring-before($s, $find)"/>
        <xsl:value-of select="$with"/>
        <xsl:call-template name="rbccm-cs-swap">
          <xsl:with-param name="s" select="substring-after($s, $find)"/>
          <xsl:with-param name="find" select="$find"/>
          <xsl:with-param name="with" select="$with"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise><xsl:value-of select="$s"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- rbccm-cs-strip-tags - drop anything between < and > in authored text. -->
  <xsl:template name="rbccm-cs-strip-tags">
    <xsl:param name="s" select="''"/>
    <xsl:choose>
      <xsl:when test="contains($s, '&lt;') and contains(substring-after($s, '&lt;'), '&gt;')">
        <xsl:value-of select="substring-before($s, '&lt;')"/>
        <xsl:text> </xsl:text>
        <xsl:call-template name="rbccm-cs-strip-tags">
          <xsl:with-param name="s" select="substring-after(substring-after($s, '&lt;'), '&gt;')"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise><xsl:value-of select="$s"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- rbccm-cs-plain - record text as plain text: tags out, the written-out
       entities editors use (&#36; for a dollar sign, &period;,
       &comma;, &amp;) turned back into characters, whitespace
       folded. The script decodes any other entity left over. -->
  <xsl:template name="rbccm-cs-plain">
    <xsl:param name="s" select="''"/>
    <xsl:variable name="a"><xsl:call-template name="rbccm-cs-strip-tags"><xsl:with-param name="s" select="string($s)"/></xsl:call-template></xsl:variable>
    <xsl:variable name="b"><xsl:call-template name="rbccm-cs-swap"><xsl:with-param name="s" select="string($a)"/><xsl:with-param name="find" select="'&amp;#36;'"/><xsl:with-param name="with" select="'$'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="c"><xsl:call-template name="rbccm-cs-swap"><xsl:with-param name="s" select="string($b)"/><xsl:with-param name="find" select="'&amp;period;'"/><xsl:with-param name="with" select="'.'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="d"><xsl:call-template name="rbccm-cs-swap"><xsl:with-param name="s" select="string($c)"/><xsl:with-param name="find" select="'&amp;comma;'"/><xsl:with-param name="with" select="','"/></xsl:call-template></xsl:variable>
    <xsl:variable name="e"><xsl:call-template name="rbccm-cs-swap"><xsl:with-param name="s" select="string($d)"/><xsl:with-param name="find" select="'&amp;amp;'"/><xsl:with-param name="with" select="'&amp;'"/></xsl:call-template></xsl:variable>
    <xsl:call-template name="clean"><xsl:with-param name="s" select="string($e)"/></xsl:call-template>
  </xsl:template>


  <!-- ===================================================================
       Main - assemble the section shell.
       =================================================================== -->
  <xsl:template match="/">

    <!-- Heading (blank falls back to "Signature case studies") -->
    <xsl:variable name="headingRaw" select="/Properties/Datum[@ID='Heading']"/>
    <xsl:variable name="heading">
      <xsl:choose>
        <xsl:when test="normalize-space($headingRaw) != ''">
          <xsl:call-template name="clean"><xsl:with-param name="s" select="$headingRaw"/></xsl:call-template>
        </xsl:when>
        <xsl:otherwise>Signature case studies</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>

    <xsl:variable name="headingId" select="normalize-space(/Properties/Datum[@ID='HeadingId'])"/>

    <xsl:variable name="ariaLabel">
      <xsl:choose>
        <xsl:when test="normalize-space(/Properties/Datum[@ID='AriaLabel']) != ''">
          <xsl:value-of select="normalize-space(/Properties/Datum[@ID='AriaLabel'])"/>
        </xsl:when>
        <xsl:otherwise><xsl:value-of select="$heading"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>

    <xsl:variable name="introRaw" select="/Properties/Datum[@ID='Intro']"/>
    <xsl:variable name="intro">
      <xsl:call-template name="clean"><xsl:with-param name="s" select="$introRaw"/></xsl:call-template>
    </xsl:variable>

    <!-- View all CTA. `showCta` is a hard gate - author flips it
         off to hide the button while KEEPING their label/link
         values. The label/link fallback still applies too: blank
         either one and the button drops even when showCta is true. -->
    <xsl:variable name="showCta"         select="not(/Properties/Datum[@ID='ShowCta'] = 'false')"/>
    <xsl:variable name="ctaLabel"        select="normalize-space(/Properties/Datum[@ID='CtaLabel'])"/>
    <xsl:variable name="ctaLink"         select="normalize-space(/Properties/Datum[@ID='CtaLink'])"/>
    <xsl:variable name="ctaNewTab"       select="/Properties/Datum[@ID='CtaNewTab'] = 'true'"/>
    <xsl:variable name="ariaViewAllLabel" select="normalize-space(/Properties/Datum[@ID='AriaViewAllLabel'])"/>

    <!-- Slide padding toggle - when true, section root carries
         data-slide-padding="true" which the CSS uses to add 15px
         internal padding to each slide. Default off. -->
    <xsl:variable name="slidePadding" select="/Properties/Datum[@ID='SlidePadding'] = 'true'"/>

    <!-- Feed URL - blank falls back to the shared feed page. -->
    <xsl:variable name="feedUrl">
      <xsl:choose>
        <xsl:when test="normalize-space(/Properties/Datum[@ID='FeedUrl']) != ''">
          <xsl:value-of select="normalize-space(/Properties/Datum[@ID='FeedUrl'])"/>
        </xsl:when>
        <xsl:otherwise>/en/expertise/transactions/data/case-studies.page</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>

    <!-- Accessibility overrides - piped to slick via data attrs on the
         root; the JS init reads them and falls back to defaults when blank. -->
    <xsl:variable name="regionLabel"        select="normalize-space(/Properties/Datum[@ID='RegionLabel'])"/>
    <xsl:variable name="instructionsText"   select="normalize-space(/Properties/Datum[@ID='InstructionsText'])"/>
    <xsl:variable name="prevArrowAriaLabel" select="normalize-space(/Properties/Datum[@ID='PrevArrowAriaLabel'])"/>
    <xsl:variable name="nextArrowAriaLabel" select="normalize-space(/Properties/Datum[@ID='NextArrowAriaLabel'])"/>

    <!-- Transition mode - case-insensitive; unknown values default to slide. -->
    <xsl:variable name="transitionMode">
      <xsl:choose>
        <xsl:when test="translate(normalize-space(/Properties/Datum[@ID='TransitionMode']),
                                  'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
                                  'abcdefghijklmnopqrstuvwxyz') = 'fade'">fade</xsl:when>
        <xsl:otherwise>slide</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>

    <!-- Slides - one Group per slide, only Url is required. -->
    <xsl:variable name="slides"     select="/Properties/Data/Group[@ID='Slide' or @Name='Case Study Slide']"/>
    <xsl:variable name="slideCount" select="count($slides)"/>

    <!-- Padding overrides - inline CSS vars on the section root. -->
    <xsl:variable name="padTopMobile"     select="normalize-space(/Properties/Datum[@ID='PadTopMobile'])"/>
    <xsl:variable name="padBottomMobile"  select="normalize-space(/Properties/Datum[@ID='PadBottomMobile'])"/>
    <xsl:variable name="padTopDesktop"    select="normalize-space(/Properties/Datum[@ID='PadTopDesktop'])"/>
    <xsl:variable name="padBottomDesktop" select="normalize-space(/Properties/Datum[@ID='PadBottomDesktop'])"/>
    <xsl:variable name="hasPadOverride"
                  select="$padTopMobile != '' or $padBottomMobile != ''
                       or $padTopDesktop != '' or $padBottomDesktop != ''"/>


    <!-- "Last updated" is added to the CSS and JS addresses as ?v=...
         so a new upload is fetched straight away; the server keeps
         each address for about a day. Blank adds nothing. Only
         letters, digits, dot, dash and underscore are kept. -->
    <xsl:variable name="cacheRaw" select="normalize-space(/Properties/Datum[@ID='CacheVersion'])"/>
    <xsl:variable name="cacheVersion">
      <xsl:if test="translate($cacheRaw, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_', '') = ''"><xsl:value-of select="$cacheRaw"/></xsl:if>
    </xsl:variable>

    <!-- Background colour: blank = white (the stylesheet default).
         "grey" is the pale band; otherwise only a #rgb or #rrggbb
         hex colour is accepted, anything else is ignored. -->
    <xsl:variable name="bgRaw" select="translate(normalize-space(/Properties/Datum[@ID='Background']), 'ABCDEFGRYabcdefgry ', 'abcdefgryabcdefgry')"/>
    <xsl:variable name="bg">
      <xsl:choose>
        <xsl:when test="$bgRaw = 'grey' or $bgRaw = 'gray'">#E7EEF1</xsl:when>
        <xsl:when test="starts-with($bgRaw, '#')
                        and (string-length($bgRaw) = 4 or string-length($bgRaw) = 7)
                        and translate(substring($bgRaw, 2), '0123456789abcdef', '') = ''"><xsl:value-of select="$bgRaw"/></xsl:when>
      </xsl:choose>
    </xsl:variable>

    <!-- Description length, read by the script: blank, "full" or a number. -->
    <xsl:variable name="descLength" select="translate(normalize-space(/Properties/Datum[@ID='DescLength']), 'FUL ', 'ful')"/>

    <!-- Locale: only "fr" is passed on (the script works English out
         for itself and saved copies hold the default "en"). -->
    <xsl:variable name="isFr" select="starts-with(translate(normalize-space(/Properties/Datum[@ID='Locale']), 'FR', 'fr'), 'fr')"/>

    <!-- Gate at >= 3 slides with a pick or a non-empty URL. Below that
         the carousel has less visual weight than a single hero card
         (2 dots looks broken, 1 dot pointless). Author can queue
         URLs whose case studies don't yet exist in the feed - the
         gate is markup-level; feed misses drop out at runtime. -->
    <xsl:variable name="filledSlideCount"
                  select="count($slides[normalize-space(Datum[@ID='Url' or @Name='Case Study URL']) != ''
                                        or Datum[@ID='CaseStudyPick' or starts-with(@Name, 'Pick the case study')]/DCR/*])"/>

    <xsl:if test="$filledSlideCount &gt;= 3">

      <!-- === EXTERNAL CSS === -->
      <link rel="stylesheet">
        <xsl:attribute name="href">/assets/rbccm/css/components/case-studies-carousel.css<xsl:if test="$cacheVersion != ''">?v=<xsl:value-of select="$cacheVersion"/></xsl:if></xsl:attribute>
      </link>

      <!-- Inline padding overrides. -->
      <xsl:if test="$hasPadOverride">
        <style>
          #rbccm-case-studies {
            <xsl:if test="$padTopMobile     != ''">--cs-pad-top-mobile: <xsl:value-of select="$padTopMobile"/>;</xsl:if>
            <xsl:if test="$padBottomMobile  != ''">--cs-pad-bottom-mobile: <xsl:value-of select="$padBottomMobile"/>;</xsl:if>
            <xsl:if test="$padTopDesktop    != ''">--cs-pad-top-desktop: <xsl:value-of select="$padTopDesktop"/>;</xsl:if>
            <xsl:if test="$padBottomDesktop != ''">--cs-pad-bottom-desktop: <xsl:value-of select="$padBottomDesktop"/>;</xsl:if>
          }
        </style>
      </xsl:if>


      <!-- ===========================================================
           MARKUP - shell only. JS hydrates each slide from the feed.
           =========================================================== -->
      <section class="rbccm-case-studies" id="rbccm-case-studies">
        <xsl:attribute name="aria-label"><xsl:value-of select="$ariaLabel"/></xsl:attribute>
        <!-- Data attrs picked up by case-studies-carousel.js: feed URL,
             a11y overrides, transition mode. Blank Datums emit no
             attribute, which the JS treats as "use default". -->
        <xsl:attribute name="data-feed-url"><xsl:value-of select="$feedUrl"/></xsl:attribute>
        <xsl:if test="$regionLabel      != ''"><xsl:attribute name="data-region-label"><xsl:value-of select="$regionLabel"/></xsl:attribute></xsl:if>
        <xsl:if test="$instructionsText != ''"><xsl:attribute name="data-instructions"><xsl:value-of select="$instructionsText"/></xsl:attribute></xsl:if>
        <xsl:attribute name="data-transition"><xsl:value-of select="$transitionMode"/></xsl:attribute>
        <xsl:if test="$slidePadding"><xsl:attribute name="data-slide-padding">true</xsl:attribute></xsl:if>
        <xsl:if test="$descLength != ''"><xsl:attribute name="data-desc-length"><xsl:value-of select="$descLength"/></xsl:attribute></xsl:if>
        <xsl:if test="$isFr"><xsl:attribute name="data-locale">fr</xsl:attribute></xsl:if>
        <xsl:if test="$bg != ''"><xsl:attribute name="style">--cs-bg: <xsl:value-of select="$bg"/>;</xsl:attribute></xsl:if>

        <div class="rbccm-case-studies__container">

          <header class="rbccm-case-studies__header">
            <h2 class="rbccm-case-studies__heading">
              <xsl:if test="$headingId != ''">
                <xsl:attribute name="id"><xsl:value-of select="$headingId"/></xsl:attribute>
              </xsl:if>
              <xsl:if test="$headingId = ''">
                <xsl:attribute name="id">rbccm-case-studies-heading</xsl:attribute>
              </xsl:if>
              <xsl:value-of select="$heading"/>
            </h2>
            <!-- Suppress the intro when it's just a TinyMCE bogus BR
                 (author opened the visual editor and saved without
                 typing - the placeholder <br data-mce-bogus="1">
                 leaks through as literal content). Same guard we
                 use across other components that have a Textarea
                 Datum bound to TinyMCE. -->
            <xsl:if test="$intro != '' and not(contains($intro, 'data-mce-bogus'))">
              <p class="rbccm-case-studies__intro"><xsl:value-of select="$intro"/></p>
            </xsl:if>
          </header>

          <div class="rbccm-case-studies__carousel">

            <!-- PREV -->
            <button type="button"
                    class="rbccm-case-studies__btn rbccm-case-studies__btn--prev"
                    tabindex="0">
              <xsl:attribute name="aria-label">
                <xsl:choose>
                  <xsl:when test="$prevArrowAriaLabel != ''"><xsl:value-of select="$prevArrowAriaLabel"/></xsl:when>
                  <xsl:otherwise>Previous case study</xsl:otherwise>
                </xsl:choose>
              </xsl:attribute>
              <svg xmlns="http://www.w3.org/2000/svg" class="rbccm-case-studies__btn-icon--mobile" width="14" height="24" viewBox="0 0 14 24" fill="none" aria-hidden="true">
                <path d="M12.3032 1L1.41422 11.889L12.3032 22.778" stroke="#003168" stroke-width="2" stroke-linecap="round"/>
              </svg>
              <svg xmlns="http://www.w3.org/2000/svg" class="rbccm-case-studies__btn-icon--desktop" width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
                <rect x="1" y="1" width="42" height="42" rx="21" stroke="#003168" stroke-width="2"/>
                <path d="M25 31L16 21.5L25 12" stroke="#003168" stroke-width="2" stroke-linecap="round"/>
              </svg>
            </button>

            <!-- TRACK - one slide per Group. A picked case study is
                 printed in full; a URL-only slide is an empty shell the
                 script fills from the feed (data-cs-url matched by slug). -->
            <div class="rbccm-case-studies__track">
              <xsl:for-each select="$slides">
                <xsl:variable name="url" select="normalize-space(Datum[@ID='Url' or @Name='Case Study URL'])"/>
                <xsl:variable name="ovEyebrow"  select="normalize-space(Datum[@ID='Eyebrow'  or @Name='Eyebrow Override (blank = use feed)'])"/>
                <xsl:variable name="ovReadTime" select="normalize-space(Datum[@ID='ReadTime' or @Name='Read Time Override (blank = use feed)'])"/>
                <xsl:variable name="ovTitle"    select="normalize-space(Datum[@ID='TitleOverride' or starts-with(@Name, 'Title Override')])"/>

                <!-- The picked record. Its wrapper element is wildcarded. -->
                <xsl:variable name="pick" select="Datum[@ID='CaseStudyPick' or starts-with(@Name, 'Pick the case study')]/DCR"/>
                <xsl:variable name="rec"  select="$pick/*[1]"/>

                <!-- Link for a picked slide: the record's own link, else
                     the typed URL, else built from where the record is
                     saved (.../casestudy/data/YYYY/MM/slug gives
                     /en/expertise/transactions/case-study/YYYY/MM/slug). -->
                <xsl:variable name="savedRaw">
                  <xsl:choose>
                    <xsl:when test="contains($pick/@path, 'casestudy/data/')"><xsl:value-of select="substring-after($pick/@path, 'casestudy/data/')"/></xsl:when>
                    <xsl:when test="contains($rec/can_url, 'casestudy/data/')"><xsl:value-of select="substring-after($rec/can_url, 'casestudy/data/')"/></xsl:when>
                  </xsl:choose>
                </xsl:variable>
                <xsl:variable name="saved">
                  <xsl:choose>
                    <xsl:when test="contains($savedRaw, '.xml')"><xsl:value-of select="substring-before($savedRaw, '.xml')"/></xsl:when>
                    <xsl:when test="contains($savedRaw, '&amp;')"><xsl:value-of select="substring-before($savedRaw, '&amp;')"/></xsl:when>
                    <xsl:otherwise><xsl:value-of select="$savedRaw"/></xsl:otherwise>
                  </xsl:choose>
                </xsl:variable>
                <xsl:variable name="pickLink">
                  <xsl:choose>
                    <xsl:when test="normalize-space($rec/link) != ''"><xsl:value-of select="normalize-space($rec/link)"/></xsl:when>
                    <xsl:when test="$url != ''"><xsl:value-of select="$url"/></xsl:when>
                    <xsl:when test="normalize-space($saved) != ''"><xsl:value-of select="concat('/en/expertise/transactions/case-study/', normalize-space($saved))"/></xsl:when>
                  </xsl:choose>
                </xsl:variable>
                <xsl:variable name="pickTitle">
                  <xsl:choose>
                    <xsl:when test="$ovTitle != ''"><xsl:value-of select="$ovTitle"/></xsl:when>
                    <xsl:otherwise><xsl:call-template name="rbccm-cs-plain"><xsl:with-param name="s" select="$rec/title"/></xsl:call-template></xsl:otherwise>
                  </xsl:choose>
                </xsl:variable>

                <xsl:choose>

                  <!-- PICKED: print the whole card. -->
                  <xsl:when test="$rec and string($pickLink) != '' and string($pickTitle) != ''">
                    <xsl:variable name="pickEyebrow">
                      <xsl:choose>
                        <xsl:when test="$ovEyebrow != ''"><xsl:value-of select="$ovEyebrow"/></xsl:when>
                        <xsl:when test="normalize-space($rec/eyebrow) != ''"><xsl:call-template name="rbccm-cs-plain"><xsl:with-param name="s" select="$rec/eyebrow"/></xsl:call-template></xsl:when>
                        <xsl:when test="normalize-space($rec/subcategory) != ''"><xsl:call-template name="rbccm-cs-plain"><xsl:with-param name="s" select="$rec/subcategory"/></xsl:call-template></xsl:when>
                        <xsl:otherwise>Case Study</xsl:otherwise>
                      </xsl:choose>
                    </xsl:variable>
                    <xsl:variable name="pickDesc"><xsl:call-template name="rbccm-cs-plain"><xsl:with-param name="s" select="$rec/description"/></xsl:call-template></xsl:variable>
                    <xsl:variable name="pickThumb" select="normalize-space($rec/thumbnail)"/>
                    <xsl:variable name="timeRaw">
                      <xsl:choose>
                        <xsl:when test="$ovReadTime != ''"><xsl:value-of select="$ovReadTime"/></xsl:when>
                        <xsl:otherwise><xsl:value-of select="normalize-space($rec/time_to_read)"/></xsl:otherwise>
                      </xsl:choose>
                    </xsl:variable>
                    <xsl:variable name="timeLow" select="translate($timeRaw, 'READLCTU', 'readlctu')"/>

                    <div class="rbccm-case-studies__slide" data-cs-rendered="true">
                      <xsl:attribute name="data-cs-url"><xsl:value-of select="$pickLink"/></xsl:attribute>
                      <a class="rbccm-case-studies__card">
                        <xsl:attribute name="href"><xsl:value-of select="$pickLink"/></xsl:attribute>
                        <div class="rbccm-case-studies__media">
                          <xsl:if test="$pickThumb != ''">
                            <img loading="lazy" alt="">
                              <xsl:attribute name="src"><xsl:value-of select="$pickThumb"/></xsl:attribute>
                            </img>
                          </xsl:if>
                        </div>
                        <div class="rbccm-case-studies__body">
                          <p class="rbccm-case-studies__eyebrow"><xsl:value-of select="$pickEyebrow"/></p>
                          <div class="rbccm-case-studies__divider" aria-hidden="true"></div>
                          <h3 class="rbccm-case-studies__title"><xsl:value-of select="$pickTitle"/></h3>
                          <xsl:if test="string($pickDesc) != ''">
                            <p class="rbccm-case-studies__desc"><xsl:value-of select="$pickDesc"/></p>
                          </xsl:if>
                          <xsl:if test="string($timeRaw) != ''">
                            <span class="rbccm-case-studies__cta">
                              <xsl:value-of select="$timeRaw"/>
                              <xsl:if test="not($isFr) and not(contains($timeLow, 'read')) and not(contains($timeLow, 'lecture'))"> read</xsl:if>
                              <xsl:text> </xsl:text>
                              <svg xmlns="http://www.w3.org/2000/svg" width="8" height="10" viewBox="0 0 8 10" fill="currentColor" aria-hidden="true"><path d="M2 0L1 1l3 4-3 4 1 1 4-5z"/></svg>
                            </span>
                          </xsl:if>
                        </div>
                      </a>
                    </div>
                  </xsl:when>

                  <!-- URL ONLY: empty shell, filled by the script. -->
                  <xsl:when test="$url != ''">
                    <div class="rbccm-case-studies__slide">
                      <xsl:attribute name="data-cs-url"><xsl:value-of select="$url"/></xsl:attribute>
                      <xsl:if test="$ovEyebrow  != ''"><xsl:attribute name="data-cs-eyebrow"><xsl:value-of select="$ovEyebrow"/></xsl:attribute></xsl:if>
                      <xsl:if test="$ovReadTime != ''"><xsl:attribute name="data-cs-readtime"><xsl:value-of select="$ovReadTime"/></xsl:attribute></xsl:if>
                      <xsl:if test="$ovTitle    != ''"><xsl:attribute name="data-cs-title"><xsl:value-of select="$ovTitle"/></xsl:attribute></xsl:if>
                    </div>
                  </xsl:when>

                </xsl:choose>
              </xsl:for-each>
            </div>

            <!-- NEXT -->
            <button type="button"
                    class="rbccm-case-studies__btn rbccm-case-studies__btn--next"
                    tabindex="0">
              <xsl:attribute name="aria-label">
                <xsl:choose>
                  <xsl:when test="$nextArrowAriaLabel != ''"><xsl:value-of select="$nextArrowAriaLabel"/></xsl:when>
                  <xsl:otherwise>Next case study</xsl:otherwise>
                </xsl:choose>
              </xsl:attribute>
              <svg xmlns="http://www.w3.org/2000/svg" class="rbccm-case-studies__btn-icon--mobile" width="14" height="24" viewBox="0 0 14 24" fill="none" aria-hidden="true">
                <path d="M1.69678 1L12.5858 11.889L1.69678 22.778" stroke="#003168" stroke-width="2" stroke-linecap="round"/>
              </svg>
              <svg xmlns="http://www.w3.org/2000/svg" class="rbccm-case-studies__btn-icon--desktop" width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
                <rect x="1" y="1" width="42" height="42" rx="21" stroke="#003168" stroke-width="2"/>
                <path d="M19 31L28 21.5L19 12" stroke="#003168" stroke-width="2" stroke-linecap="round"/>
              </svg>
            </button>

            <!-- DOTS - slick appends <ul.slick-dots> here via appendDots. -->
            <div class="rbccm-case-studies__dots-wrap"></div>

          </div><!-- /.__carousel -->

          <!-- View all CTA - rendered when showCta is true AND both
               label and link are populated. Author can flip showCta
               off to hide without clearing their label/link values. -->
          <xsl:if test="$showCta and $ctaLabel != '' and $ctaLink != ''">
            <div class="rbccm-case-studies__viewall-wrap">
              <a class="rbccm-case-studies__viewall">
                <xsl:attribute name="href"><xsl:value-of select="$ctaLink"/></xsl:attribute>
                <xsl:if test="$ctaNewTab">
                  <xsl:attribute name="target">_blank</xsl:attribute>
                  <xsl:attribute name="rel">noopener</xsl:attribute>
                </xsl:if>
                <xsl:if test="$ariaViewAllLabel != ''">
                  <xsl:attribute name="aria-label"><xsl:value-of select="$ariaViewAllLabel"/></xsl:attribute>
                </xsl:if>
                <xsl:value-of select="$ctaLabel"/>
              </a>
            </div>
          </xsl:if>

        </div><!-- /.__container -->
      </section>

      <!-- === EXTERNAL JS === -->
      <script>
        <xsl:attribute name="src">/assets/rbccm/js/components/case-studies-carousel.js<xsl:if test="$cacheVersion != ''">?v=<xsl:value-of select="$cacheVersion"/></xsl:if></xsl:attribute>
      </script>

    </xsl:if><!-- /filledSlideCount >= 3 -->

  </xsl:template>

</xsl:stylesheet>

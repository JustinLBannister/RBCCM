<?xml version="1.0" encoding="UTF-8"?>
<!--
  RBCCM Video Poster :: etf-innovators (single-skin build)
  ============================================================
  Standalone skin for TeamSite's Skin dropdown. Same poster, play
  button, Brightcove modal and JS as the default skin, laid out as
  the ETF Innovators "Featured" section:

    - a section with a heading and a description above the poster
      (SectionHeading / SectionDescription). Navy (#092549) by
      default; SectionBackground switches it to white or light blue
      with dark text
    - the poster is a 16:9 box at the full content width (max
      1100px) instead of the 1100 x 366 strip, no overlap into the
      next section (SpaceAbove / OverlapBelow are ignored)
    - the heading and description sit left or centred above the
      poster (HeadingAlign)
    - optional pill in the top right corner (BadgeText, e.g.
      "Season Promo")
    - up to two episode cards under the poster (Episode1... and
      Episode2... fields): picture on the left with a pill and a
      play mark, title and date on the right. Each card is one
      link to the episode. With a Brightcove video ID it plays in
      the poster's pop-up instead. A card with no title is left out.
      Each card can be picked with its story field (TeamSite's
      article picker): title, link, picture, date, length and video
      then come from the episode. A typed field wins over the picked
      one, so leave a field blank to use the episode's own.

  Companion skin: rbccm-video-poster.xsl (default, MAAS+MATA)
  Fields: rbccm-video-poster-properties.xml
  ============================================================ -->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">

  <xsl:output method="html" indent="no" omit-xml-declaration="yes"/>

  <!-- Datum reader: last text node, whitespace collapsed. -->
  <xsl:template name="datum">
    <xsl:param name="id"/>
    <xsl:value-of select="normalize-space(//Datum[@ID=$id]/text()[last()])"/>
  </xsl:template>

  <!-- A picked episode's title: its short tile title when it has
       one, else its headline. -->
  <xsl:template name="pickedTitle">
    <xsl:param name="n"/>
    <xsl:variable name="rec" select="//Datum[@ID=concat('Episode', $n, 'Story')]/DCR"/>
    <xsl:choose>
      <xsl:when test="normalize-space($rec/*/summarytitle) != ''"><xsl:value-of select="normalize-space($rec/*/summarytitle)"/></xsl:when>
      <xsl:otherwise><xsl:value-of select="normalize-space($rec/*/title)"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- One episode card under the poster. Left out when the title is
       blank. The whole card is one link. With a video ID the link
       also carries data-video-src, which the script plays in the
       poster's pop-up; the href still works on its own. -->
  <xsl:template name="episode">
    <xsl:param name="n"/>
    <xsl:param name="account"/>
    <xsl:param name="player"/>
    <xsl:param name="modal"/>
    <!-- The picked episode, when there is one. -->
    <xsl:variable name="DCR" select="//Datum[@ID=concat('Episode', $n, 'Story')]/DCR"/>
    <xsl:variable name="T_TITLE"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Episode', $n, 'Title')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T_LINK"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Episode', $n, 'Link')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T_IMAGE"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Episode', $n, 'Image')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="PILL"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Episode', $n, 'Pill')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T_DATE"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Episode', $n, 'Date')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T_LENGTH"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Episode', $n, 'Length')"/></xsl:call-template></xsl:variable>
    <xsl:variable name="T_VIDEO"><xsl:call-template name="datum"><xsl:with-param name="id" select="concat('Episode', $n, 'VideoId')"/></xsl:call-template></xsl:variable>

    <xsl:variable name="TITLE">
      <xsl:choose>
        <xsl:when test="$T_TITLE != ''"><xsl:value-of select="$T_TITLE"/></xsl:when>
        <xsl:otherwise><xsl:call-template name="pickedTitle"><xsl:with-param name="n" select="$n"/></xsl:call-template></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <!-- The episode's address. Story pages publish to
         /en/insights/YYYY/MM/slug, which mirrors where the story is
         saved; the record only carries the internal viewer address,
         so the clean one is built from that path. -->
    <xsl:variable name="CAN" select="normalize-space($DCR/*/can_url)"/>
    <xsl:variable name="SAVED_AT" select="substring-after($CAN, 'templatedata/article/story/data/')"/>
    <xsl:variable name="LINK">
      <xsl:choose>
        <xsl:when test="$T_LINK != ''"><xsl:value-of select="$T_LINK"/></xsl:when>
        <xsl:when test="normalize-space($DCR/*/content/link) != ''"><xsl:value-of select="normalize-space($DCR/*/content/link)"/></xsl:when>
        <xsl:when test="normalize-space($DCR/*/link) != ''"><xsl:value-of select="normalize-space($DCR/*/link)"/></xsl:when>
        <xsl:when test="$SAVED_AT != '' and contains($SAVED_AT, '.xml')"><xsl:value-of select="concat('/en/insights/', substring-before($SAVED_AT, '.xml'))"/></xsl:when>
        <xsl:when test="$SAVED_AT != '' and contains($SAVED_AT, '&amp;')"><xsl:value-of select="concat('/en/insights/', substring-before($SAVED_AT, '&amp;'))"/></xsl:when>
        <xsl:when test="$SAVED_AT != ''"><xsl:value-of select="concat('/en/insights/', $SAVED_AT)"/></xsl:when>
        <xsl:when test="$CAN != '' and not(contains($CAN, 'dcr='))"><xsl:value-of select="$CAN"/></xsl:when>
        <xsl:otherwise><xsl:value-of select="normalize-space($DCR/*/url)"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="IMAGE">
      <xsl:choose>
        <xsl:when test="$T_IMAGE != ''"><xsl:value-of select="$T_IMAGE"/></xsl:when>
        <xsl:otherwise><xsl:value-of select="normalize-space($DCR/*/thumbnail)"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <!-- Date: the episode's publish_date (YYYY-MM-DD) shown as
         "Jun 16, 2026". 0000-00-00 means none. -->
    <xsl:variable name="P_DATE" select="normalize-space($DCR/*/publish_date)"/>
    <xsl:variable name="P_MONTH" select="number(substring($P_DATE, 6, 2))"/>
    <xsl:variable name="DATE">
      <xsl:choose>
        <xsl:when test="$T_DATE != ''"><xsl:value-of select="$T_DATE"/></xsl:when>
        <xsl:when test="string-length($P_DATE) &gt;= 10 and not(starts-with($P_DATE, '0000')) and $P_MONTH &gt;= 1 and $P_MONTH &lt;= 12"><xsl:value-of select="concat(substring('JanFebMarAprMayJunJulAugSepOctNovDec', $P_MONTH * 3 - 2, 3), ' ', number(substring($P_DATE, 9, 2)), ', ', substring($P_DATE, 1, 4))"/></xsl:when>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="P_WATCH" select="normalize-space($DCR/*/time_to_watch)"/>
    <xsl:variable name="LENGTH">
      <xsl:choose>
        <xsl:when test="$T_LENGTH != ''"><xsl:value-of select="$T_LENGTH"/></xsl:when>
        <xsl:when test="$P_WATCH != '' and contains($P_WATCH, 'watch')"><xsl:value-of select="$P_WATCH"/></xsl:when>
        <xsl:when test="$P_WATCH != ''"><xsl:value-of select="concat($P_WATCH, ' watch')"/></xsl:when>
      </xsl:choose>
    </xsl:variable>
    <!-- Video: the typed ID, else the picked episode's. The record
         may hold a player address (...videoId=123) or the bare ID,
         so both are read, whatever the field is called. -->
    <xsl:variable name="P_PLAYER" select="normalize-space(($DCR//*[not(*)][contains(., 'videoId=')])[1])"/>
    <xsl:variable name="P_VIDEO_TAIL" select="substring-after($P_PLAYER, 'videoId=')"/>
    <xsl:variable name="P_VIDEO_BARE" select="normalize-space(($DCR//*[not(*)][contains(local-name(), 'video')][string-length(normalize-space(.)) &gt; 9][translate(normalize-space(.), '0123456789', '') = ''])[1])"/>
    <xsl:variable name="VIDEO">
      <xsl:choose>
        <xsl:when test="$T_VIDEO != ''"><xsl:value-of select="$T_VIDEO"/></xsl:when>
        <xsl:when test="contains($P_VIDEO_TAIL, '&amp;')"><xsl:value-of select="substring-before($P_VIDEO_TAIL, '&amp;')"/></xsl:when>
        <xsl:when test="$P_VIDEO_TAIL != ''"><xsl:value-of select="$P_VIDEO_TAIL"/></xsl:when>
        <xsl:otherwise><xsl:value-of select="$P_VIDEO_BARE"/></xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:if test="string($TITLE) != ''">
      <li class="rbccm-video-poster-section__episode rbccm-video-poster-section__episode--etf-innovators">
        <a class="rbccm-video-poster-section__episode-link rbccm-video-poster-section__episode-link--etf-innovators">
          <xsl:attribute name="href">
            <xsl:choose>
              <xsl:when test="string($LINK) != ''"><xsl:value-of select="$LINK"/></xsl:when>
              <xsl:otherwise>#</xsl:otherwise>
            </xsl:choose>
          </xsl:attribute>
          <xsl:if test="string($VIDEO) != ''">
            <xsl:attribute name="data-video-src"><xsl:value-of select="concat('https://players.brightcove.net/', $account, '/', $player, '_default/index.html?videoId=', $VIDEO)"/></xsl:attribute>
            <xsl:attribute name="data-video-modal"><xsl:value-of select="$modal"/></xsl:attribute>
            <xsl:attribute name="data-video-label"><xsl:value-of select="$TITLE"/></xsl:attribute>
          </xsl:if>
          <!-- No video ID known: the script looks the episode up in
               the insights feed by its address and plays it in the
               pop-up when it finds one. Until then the card is a
               plain link. -->
          <xsl:if test="string($VIDEO) = '' and starts-with($LINK, '/en/insights/')">
            <xsl:attribute name="data-video-lookup"><xsl:value-of select="concat('https://players.brightcove.net/', $account, '/', $player, '_default/index.html?videoId=')"/></xsl:attribute>
            <xsl:attribute name="data-video-modal"><xsl:value-of select="$modal"/></xsl:attribute>
            <xsl:attribute name="data-video-label"><xsl:value-of select="$TITLE"/></xsl:attribute>
          </xsl:if>
          <span class="rbccm-video-poster-section__episode-media rbccm-video-poster-section__episode-media--etf-innovators">
            <xsl:if test="string($IMAGE) != ''">
              <!-- The title beside it says what the picture is, so
                   the picture itself is left unannounced. -->
              <img class="rbccm-video-poster-section__episode-image rbccm-video-poster-section__episode-image--etf-innovators" alt="" width="208" height="117" loading="lazy" decoding="async">
                <xsl:attribute name="src"><xsl:value-of select="$IMAGE"/></xsl:attribute>
              </img>
            </xsl:if>
            <xsl:if test="$PILL != ''">
              <span class="rbccm-video-poster-section__episode-pill rbccm-video-poster-section__episode-pill--etf-innovators"><xsl:value-of select="$PILL"/></span>
            </xsl:if>
            <span class="rbccm-video-poster-section__episode-play rbccm-video-poster-section__episode-play--etf-innovators" aria-hidden="true">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 17 17" fill="currentColor" focusable="false"><path d="M10.8635 8.4337L6.78964 10.7858L6.78964 6.08164L10.8635 8.4337Z"/></svg>
            </span>
          </span>
          <span class="rbccm-video-poster-section__episode-body rbccm-video-poster-section__episode-body--etf-innovators">
            <h3 class="rbccm-video-poster-section__episode-title rbccm-video-poster-section__episode-title--etf-innovators"><xsl:value-of select="$TITLE"/></h3>
            <xsl:if test="string($DATE) != '' or string($LENGTH) != ''">
              <span class="rbccm-video-poster-section__episode-meta rbccm-video-poster-section__episode-meta--etf-innovators">
                <xsl:value-of select="$DATE"/>
                <xsl:if test="string($DATE) != '' and string($LENGTH) != ''"><xsl:text> &#183; </xsl:text></xsl:if>
                <xsl:value-of select="$LENGTH"/>
              </span>
            </xsl:if>
          </span>
        </a>
      </li>
    </xsl:if>
  </xsl:template>

  <xsl:template match="/">

    <xsl:variable name="CSS_PATH_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'CssPath'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="JS_PATH_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'JsPath'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="CACHE_VERSION"><xsl:call-template name="datum"><xsl:with-param name="id" select="'CacheVersion'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="SECTION_ID_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'SectionID'"/></xsl:call-template></xsl:variable>

    <xsl:variable name="POSTER"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PosterImage'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="POSTER_ALT"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PosterAlt'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="POSTER_WEBP"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PosterImageWebp'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="LOADING_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PosterLoading'"/></xsl:call-template></xsl:variable>
    <!-- priority (default) or lazy. See the PosterLoading field. -->
    <xsl:variable name="LAZY" select="translate($LOADING_RAW, 'LAZY', 'lazy') = 'lazy'"/>
    <xsl:variable name="PLAY_LABEL_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'PlayButtonLabel'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="VIDEO_TITLE_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'VideoTitle'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="BC_ACCOUNT_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'BrightcoveAccount'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="BC_PLAYER_RAW"><xsl:call-template name="datum"><xsl:with-param name="id" select="'BrightcovePlayer'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="BC_VIDEO"><xsl:call-template name="datum"><xsl:with-param name="id" select="'BrightcoveVideoId'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="HEADING"><xsl:call-template name="datum"><xsl:with-param name="id" select="'SectionHeading'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="DESCRIPTION" select="//Datum[@ID='SectionDescription']"/>
    <!-- Left (default) or center. Reads the picked option; a typed
         value is the fallback. -->
    <xsl:variable name="ALIGN_CENTER" select="translate(normalize-space((//Datum[@ID='HeadingAlign']/Option[@Selected='true']/Value | //Datum[@ID='HeadingAlign']/text()[last()][not(../Option[@Selected='true'])])[1]), 'CENTR', 'centr') = 'center'"/>
    <!-- dark (default), white or tint. Same read as HeadingAlign. -->
    <xsl:variable name="BG" select="translate(normalize-space((//Datum[@ID='SectionBackground']/Option[@Selected='true']/Value | //Datum[@ID='SectionBackground']/text()[last()][not(../Option[@Selected='true'])])[1]), 'WHITEN', 'whiten')"/>
    <xsl:variable name="BADGE"><xsl:call-template name="datum"><xsl:with-param name="id" select="'BadgeText'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="EP1_TITLE"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Episode1Title'"/></xsl:call-template><xsl:call-template name="pickedTitle"><xsl:with-param name="n" select="'1'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="EP2_TITLE"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Episode2Title'"/></xsl:call-template><xsl:call-template name="pickedTitle"><xsl:with-param name="n" select="'2'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="EP1_VIDEO"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Episode1VideoId'"/></xsl:call-template></xsl:variable>
    <xsl:variable name="EP2_VIDEO"><xsl:call-template name="datum"><xsl:with-param name="id" select="'Episode2VideoId'"/></xsl:call-template></xsl:variable>

    <!-- Defaults -->
    <xsl:variable name="CSS_PATH">
      <xsl:choose>
        <xsl:when test="$CSS_PATH_RAW != ''"><xsl:value-of select="$CSS_PATH_RAW"/></xsl:when>
        <xsl:otherwise>/assets/rbccm/css/components/rbccm-video-poster.css</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="JS_PATH">
      <xsl:choose>
        <xsl:when test="$JS_PATH_RAW != ''"><xsl:value-of select="$JS_PATH_RAW"/></xsl:when>
        <xsl:otherwise>/assets/rbccm/js/components/rbccm-video-poster.js</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="SECTION_ID">
      <xsl:choose>
        <xsl:when test="$SECTION_ID_RAW != ''"><xsl:value-of select="translate($SECTION_ID_RAW, ' ', '-')"/></xsl:when>
        <xsl:otherwise>rbccm-video-poster-1</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="MODAL_ID" select="concat($SECTION_ID, '-modal')"/>
    <!-- Screen reader name of the play button. A typed label wins. With
         none (or the generic "Play platform video" the field starts
         with), the name says which video plays: "Play video: <title>". -->
    <xsl:variable name="PLAY_LABEL">
      <xsl:choose>
        <xsl:when test="$PLAY_LABEL_RAW != '' and $PLAY_LABEL_RAW != 'Play platform video'"><xsl:value-of select="$PLAY_LABEL_RAW"/></xsl:when>
        <xsl:when test="$VIDEO_TITLE_RAW != ''">Play video: <xsl:value-of select="$VIDEO_TITLE_RAW"/></xsl:when>
        <xsl:otherwise>Play video</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="VIDEO_TITLE">
      <xsl:choose>
        <xsl:when test="$VIDEO_TITLE_RAW != ''"><xsl:value-of select="$VIDEO_TITLE_RAW"/></xsl:when>
        <xsl:otherwise>Video</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <!-- Account + player are RBC-wide constants; only the video ID
         normally changes. -->
    <xsl:variable name="BC_ACCOUNT">
      <xsl:choose>
        <xsl:when test="$BC_ACCOUNT_RAW != ''"><xsl:value-of select="$BC_ACCOUNT_RAW"/></xsl:when>
        <xsl:otherwise>6021289101001</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="BC_PLAYER">
      <xsl:choose>
        <xsl:when test="$BC_PLAYER_RAW != ''"><xsl:value-of select="$BC_PLAYER_RAW"/></xsl:when>
        <xsl:otherwise>VyvCc9BZx</xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="HAS_VIDEO" select="$BC_VIDEO != ''"/>
    <xsl:variable name="BC_SRC" select="concat('https://players.brightcove.net/', $BC_ACCOUNT, '/', $BC_PLAYER, '_default/index.html?videoId=', $BC_VIDEO)"/>

    <link rel="stylesheet" type="text/css">
      <xsl:attribute name="href">
        <xsl:value-of select="$CSS_PATH"/>
        <xsl:if test="$CACHE_VERSION != ''">?v=<xsl:value-of select="$CACHE_VERSION"/></xsl:if>
      </xsl:attribute>
    </link>

    <section>
      <xsl:attribute name="class">rbccm-video-poster-section rbccm-video-poster-section--etf-innovators<xsl:choose><xsl:when test="$BG = 'white'"> rbccm-video-poster-section--bg-white</xsl:when><xsl:when test="$BG = 'tint'"> rbccm-video-poster-section--bg-tint</xsl:when></xsl:choose></xsl:attribute>
      <xsl:attribute name="id"><xsl:value-of select="$SECTION_ID"/>-section</xsl:attribute>
      <xsl:if test="$HEADING != ''">
        <xsl:attribute name="aria-labelledby"><xsl:value-of select="$SECTION_ID"/>-heading</xsl:attribute>
      </xsl:if>
      <div class="rbccm-video-poster-section__inner rbccm-video-poster-section__inner--etf-innovators">

        <xsl:if test="$HEADING != '' or normalize-space($DESCRIPTION) != ''">
          <div data-animate="fadeInUp">
            <xsl:attribute name="class">rbccm-video-poster-section__header rbccm-video-poster-section__header--etf-innovators<xsl:if test="$ALIGN_CENTER"> rbccm-video-poster-section__header--center</xsl:if></xsl:attribute>
            <xsl:if test="$HEADING != ''">
              <h2 class="rbccm-video-poster-section__heading rbccm-video-poster-section__heading--etf-innovators">
                <xsl:attribute name="id"><xsl:value-of select="$SECTION_ID"/>-heading</xsl:attribute>
                <xsl:value-of select="$HEADING"/>
              </h2>
            </xsl:if>
            <xsl:if test="normalize-space($DESCRIPTION) != ''">
              <!-- HTML allowed (strong, em, a, br), output as entered. -->
              <p class="rbccm-video-poster-section__description rbccm-video-poster-section__description--etf-innovators"><xsl:value-of select="$DESCRIPTION" disable-output-escaping="yes"/></p>
            </xsl:if>
          </div>
        </xsl:if>

        <div class="rbccm-video-poster rbccm-video-poster--etf-innovators" data-animate="fadeInUp" data-animate-delay="150">
          <xsl:attribute name="id"><xsl:value-of select="$SECTION_ID"/></xsl:attribute>

          <xsl:if test="$POSTER != ''">
            <!-- width / height reserve the 16:9 box before the file
                 arrives. Optional WebP offered first. -->
            <picture>
              <xsl:if test="$POSTER_WEBP != ''">
                <source type="image/webp">
                  <xsl:attribute name="srcset"><xsl:value-of select="$POSTER_WEBP"/></xsl:attribute>
                </source>
              </xsl:if>
              <img class="rbccm-video-poster__image rbccm-video-poster__image--etf-innovators" width="1100" height="619">
                <xsl:choose>
                  <xsl:when test="$LAZY">
                    <xsl:attribute name="loading">lazy</xsl:attribute>
                    <xsl:attribute name="decoding">async</xsl:attribute>
                  </xsl:when>
                  <xsl:otherwise>
                    <xsl:attribute name="fetchpriority">high</xsl:attribute>
                  </xsl:otherwise>
                </xsl:choose>
                <xsl:attribute name="src"><xsl:value-of select="$POSTER"/></xsl:attribute>
                <xsl:attribute name="alt"><xsl:value-of select="$POSTER_ALT"/></xsl:attribute>
              </img>
            </picture>
          </xsl:if>

          <!-- Pill, top right. Blank = none. -->
          <xsl:if test="$BADGE != ''">
            <span class="rbccm-video-poster__badge rbccm-video-poster__badge--etf-innovators"><xsl:value-of select="$BADGE"/></span>
          </xsl:if>

          <!-- Play button only when there's a video to play. -->
          <xsl:if test="$HAS_VIDEO">
            <button type="button" class="rbccm-video-poster__play rbccm-video-poster__play--etf-innovators" data-toggle="modal" data-bs-toggle="modal" aria-haspopup="dialog">
              <xsl:attribute name="data-target">#<xsl:value-of select="$MODAL_ID"/></xsl:attribute>
              <xsl:attribute name="data-bs-target">#<xsl:value-of select="$MODAL_ID"/></xsl:attribute>
              <xsl:attribute name="aria-controls"><xsl:value-of select="$MODAL_ID"/></xsl:attribute>
              <xsl:attribute name="aria-label"><xsl:value-of select="$PLAY_LABEL"/></xsl:attribute>
              <svg class="rbccm-video-poster__play-icon rbccm-video-poster__play-icon--etf-innovators" xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56" fill="currentColor" aria-hidden="true" focusable="false"><path d="M36.6843 28.4791L22.9275 36.4216L22.9275 20.5366L36.6843 28.4791Z"/></svg>
            </button>
          </xsl:if>
        </div>

        <!-- Episode cards under the poster. role="list" keeps the
             list announced where the bullets are styled away. -->
        <xsl:if test="$EP1_TITLE != '' or $EP2_TITLE != ''">
          <ul class="rbccm-video-poster-section__episodes rbccm-video-poster-section__episodes--etf-innovators" role="list" data-animate="fadeInUp" data-animate-delay="300">
            <xsl:call-template name="episode">
              <xsl:with-param name="n" select="'1'"/>
              <xsl:with-param name="account" select="$BC_ACCOUNT"/>
              <xsl:with-param name="player" select="$BC_PLAYER"/>
              <xsl:with-param name="modal" select="$MODAL_ID"/>
            </xsl:call-template>
            <xsl:call-template name="episode">
              <xsl:with-param name="n" select="'2'"/>
              <xsl:with-param name="account" select="$BC_ACCOUNT"/>
              <xsl:with-param name="player" select="$BC_PLAYER"/>
              <xsl:with-param name="modal" select="$MODAL_ID"/>
            </xsl:call-template>
          </ul>
        </xsl:if>

      </div>
    </section>

    <xsl:if test="$HAS_VIDEO">
      <!-- Site-standard modal (same shell as the two-up cards video
           modal). width: 100% on the dialog - with width: auto the
           16:9 box has nothing to size against and the modal opens
           at zero width. The iframe src sits in data-src and is only
           set on open, so nothing buffers on page load. -->
      <div class="modal fade rbccm-video-poster__modal" role="dialog" tabindex="-1" aria-hidden="true">
        <xsl:attribute name="id"><xsl:value-of select="$MODAL_ID"/></xsl:attribute>
        <xsl:attribute name="aria-label"><xsl:value-of select="$VIDEO_TITLE"/></xsl:attribute>
        <div role="document" class="modal-dialog" style="top: 0px; width: 100%; max-width: 960px;">
          <div class="modal-content">
            <div class="modal-header" style="border: none; border-top: 8px #FBDE00 solid; padding: 0px;">
              <button aria-label="Close video" class="close" style="font-size: 41px; color: #595959; font-weight: normal;" type="button" data-dismiss="modal" data-bs-dismiss="modal">&#215;</button>
            </div>
            <div class="modal-body" style="padding: 0px;">
              <div class="white-box-text" style="padding: 25px; padding-top: 10px;">
                <div style="position: relative; display: block; max-width: 960px;">
                  <div style="padding-top: 56.25%;">
                    <iframe class="rbccm-video-poster__iframe" style="position: absolute; top: 0px; right: 0px; bottom: 0px; left: 0px; width: 100%; height: 100%;" allowfullscreen="allowfullscreen" allow="autoplay; fullscreen" frameborder="0">
                      <xsl:attribute name="title"><xsl:value-of select="$VIDEO_TITLE"/></xsl:attribute>
                      <xsl:attribute name="data-src"><xsl:value-of select="$BC_SRC"/></xsl:attribute>
                    </iframe>
                  </div>
                </div>
                <!-- Focus guard: Tab past the iframe loops back to Close. -->
                <span class="rbccm-video-poster__focus-guard" tabindex="0" aria-hidden="true"></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </xsl:if>

    <script>
      <xsl:attribute name="src">
        <xsl:value-of select="$JS_PATH"/>
        <xsl:if test="$CACHE_VERSION != ''">?v=<xsl:value-of select="$CACHE_VERSION"/></xsl:if>
      </xsl:attribute>
    </script>

  </xsl:template>

</xsl:stylesheet>

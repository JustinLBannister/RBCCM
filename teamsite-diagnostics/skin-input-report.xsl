<?xml version="1.0" encoding="UTF-8"?>
<!--
  Skin input report  |  diagnostic XSL skin
  ============================================================
  Not a component. Attach it as the skin of any component on a
  TEST page, preview the page, and it prints a plain report in
  place of the component:

    1. Which XSL engine TeamSite runs skins with.
    2. Whether the skin can read the current date and time, and
       what it reads. Reload the preview a few times: if the time
       changes on every reload, pages are built per view; if it
       only changes after a republish, pages are built on publish.
    3. Every element TeamSite hands to the skin, as a list of
       paths. Field values are left out; short values of anything
       that is not a field are shown, so a page or publish date
       would be visible here.

  Use on a test or preview page only, and switch the component
  back to its normal skin afterwards. The report can show
  internal paths, so do not publish it.
  ============================================================ -->
<xsl:stylesheet version="1.0"
    xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
    xmlns:date="http://exslt.org/dates-and-times"
    xmlns:java="http://xml.apache.org/xalan/java"
    exclude-result-prefixes="date java">

  <xsl:output method="html" indent="no" omit-xml-declaration="yes"/>

  <xsl:template match="/">
    <pre style="background:#fff;color:#000;border:2px solid #003168;padding:16px;margin:16px;font:12px/1.5 monospace;white-space:pre-wrap;word-break:break-all;">
      <xsl:text>SKIN INPUT REPORT&#10;=================&#10;&#10;</xsl:text>

      <xsl:text>1. XSL ENGINE&#10;</xsl:text>
      <xsl:text>   vendor:  </xsl:text><xsl:value-of select="system-property('xsl:vendor')"/><xsl:text>&#10;</xsl:text>
      <xsl:text>   url:     </xsl:text><xsl:value-of select="system-property('xsl:vendor-url')"/><xsl:text>&#10;</xsl:text>
      <xsl:text>   version: </xsl:text><xsl:value-of select="system-property('xsl:version')"/><xsl:text>&#10;&#10;</xsl:text>

      <xsl:text>2. DATE AND TIME&#10;</xsl:text>
      <xsl:text>   standard date add-on: </xsl:text>
      <xsl:choose>
        <xsl:when test="function-available('date:date-time')">
          <xsl:text>AVAILABLE, reads </xsl:text><xsl:value-of select="date:date-time()"/>
        </xsl:when>
        <xsl:otherwise><xsl:text>not available</xsl:text></xsl:otherwise>
      </xsl:choose>
      <xsl:text>&#10;   Java date add-on:     </xsl:text>
      <xsl:choose>
        <xsl:when test="function-available('java:java.util.Date.new')">
          <xsl:text>AVAILABLE, reads </xsl:text><xsl:value-of select="java:toString(java:java.util.Date.new())"/>
        </xsl:when>
        <xsl:otherwise><xsl:text>not available</xsl:text></xsl:otherwise>
      </xsl:choose>
      <xsl:text>&#10;   (reload the preview: does the time above change?)&#10;&#10;</xsl:text>

      <xsl:text>3. WHAT TEAMSITE PASSES TO THE SKIN&#10;</xsl:text>
      <xsl:text>   elements: </xsl:text><xsl:value-of select="count(//*)"/>
      <xsl:text>, fields (Datum): </xsl:text><xsl:value-of select="count(//Datum)"/><xsl:text>&#10;&#10;</xsl:text>
      <xsl:apply-templates select="/*" mode="report">
        <xsl:with-param name="path" select="''"/>
      </xsl:apply-templates>
    </pre>
  </xsl:template>

  <!-- One line per element: its path, its attributes, and its text when
       it is a short leaf. Fields are listed by ID with no value, and
       nothing inside a field is walked. -->
  <xsl:template match="*" mode="report">
    <xsl:param name="path"/>
    <xsl:variable name="here" select="concat($path, '/', name())"/>
    <xsl:text>   </xsl:text><xsl:value-of select="$here"/>
    <xsl:choose>
      <xsl:when test="self::Datum">
        <xsl:text> [ID=</xsl:text><xsl:value-of select="@ID"/><xsl:text>] (value not shown)&#10;</xsl:text>
      </xsl:when>
      <xsl:otherwise>
        <xsl:for-each select="@*">
          <xsl:text> @</xsl:text><xsl:value-of select="name()"/><xsl:text>="</xsl:text>
          <xsl:value-of select="substring(., 1, 80)"/><xsl:text>"</xsl:text>
        </xsl:for-each>
        <xsl:if test="not(*) and normalize-space(.) != ''">
          <xsl:text> = </xsl:text><xsl:value-of select="substring(normalize-space(.), 1, 80)"/>
        </xsl:if>
        <xsl:text>&#10;</xsl:text>
        <xsl:apply-templates select="*" mode="report">
          <xsl:with-param name="path" select="$here"/>
        </xsl:apply-templates>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

</xsl:stylesheet>

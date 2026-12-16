$(document).ready(function() {

    if (window.location.hash) {
        var y = window.location.hash.replace("#", "");
        $.get("data/" + y + ".page", function(xml) {
            $(".news-listing").html("");
            $(xml).find("news").each(function() {
                var n = '<div class="news-item"><div class="row"><div class="col-xs-12"><span class="news-date">' + $(this).find("date").text() + '</span><h2><a href="' + $(this).find("link").text() + '">' + $(this).find("title").text() + '</a></h2></div></div></div>';
                $(".news-listing").append(n);
            });
        });
    }

    $(".archive-year").click(function() {
        var y = $(this).attr("rel");
        $(".news-listing").html("<p style='text-align: center;'><img src='/assets/rbccm/images/ajax-loader.gif' alt='Loading...'></p>");
        $.get("data/" + y + ".page", function(xml) {
            $(".news-listing").html("");
            $(xml).find("news").each(function() {
                var n = '<div class="news-item"><div class="row"><div class="col-xs-12"><span class="news-date">' + $(this).find("date").text() + '</span><h2><a href="' + $(this).find("link").text() + '">' + $(this).find("title").text() + '</a></h2></div></div></div>';
                $(".news-listing").append(n);               
                
            });
            /* The awards page has its own table to return to; every other
               page that uses this script scrolls to the content column. */
            var $target = $('#awards-table').length ? $('#awards-table') : $('#content-column');
            if ($target.length) {
                $("html, body").stop(true).animate({ scrollTop: $target.offset().top - 100}, 500);
            }
        });
    });

    $('select').mousedown(function(){
        $('meta[name=viewport]').remove();
        $('head').append('<meta name="viewport" content="width=device-width, maximum-scale=1.0, user-scalable=0">');
    })

    $('select').focusout(function(){
        $('meta[name=viewport]').remove();
        $('head').append('<meta name="viewport" content="width=device-width, initial-scale=1">' );
    })
});
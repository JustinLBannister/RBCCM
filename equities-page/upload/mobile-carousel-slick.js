/* Mobile carousel only: a carousel below 992px, a plain row above. */

$(document).ready(function () {

  var $rows = $('.mobile-carousel > .row');
  var mobile = window.matchMedia('(max-width: 991px)');
  var settings = {
    infinite: true,
    dots: true,
    slidesToShow: 1,
    slidesToScroll: 1,
    arrows: true
  };

  /* Start the carousel once when the screen is narrow, remove it when
     the screen is wide, and re-measure it on every other resize. */
  function sync() {
    $rows.each(function () {
      var $row = $(this);
      var running = $row.hasClass('slick-initialized');

      if (mobile.matches) {
        if (!running) {
          $row.slick(settings);
        } else {
          $row.slick('setPosition');
        }
      } else if (running) {
        $row.slick('unslick');
      }
    });
  }

  sync();
  $(window).on('resize orientationchange', sync);

});

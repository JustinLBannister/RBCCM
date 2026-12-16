$(document).ready(function(){
  /* The news archive script is also on this page and binds these
     links too (it scrolls to the top of the content column). Drop
     its handler so only the awards one runs. */
  $(".archive-year").off("click").on("click", function (e){
    e.preventDefault();
    var y = $(this).attr("rel");
    $(".award-row").hide();
    $(".award-row[rel='"+y+"']").show();
    var table = document.getElementById("awards-table");
    if (table) {
      var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({
        top: table.getBoundingClientRect().top + window.pageYOffset - 100,
        behavior: calm ? "auto" : "smooth"
      });
    }
  });
});

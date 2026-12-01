// Octofeed landing — theme toggle (remembered) and copy buttons. No tracking.
(function () {
  var root = document.documentElement;
  var btn = document.querySelector("[data-theme-toggle]");
  if (btn) {
    var sync = function () { btn.setAttribute("aria-pressed", root.classList.contains("dark") ? "true" : "false"); };
    sync();
    btn.addEventListener("click", function () {
      var dark = !root.classList.contains("dark");
      root.classList.toggle("dark", dark);
      try { localStorage.setItem("octofeed-theme", dark ? "dark" : "light"); } catch (e) {}
      sync();
    });
  }
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    var label = b.querySelector("span");
    var idle = label ? label.textContent : "";
    b.addEventListener("click", function () {
      var text = b.getAttribute("data-copy");
      var done = function () {
        if (!label) return;
        label.textContent = b.getAttribute("data-copied") || "Copied";
        setTimeout(function () { label.textContent = idle; }, 1600);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
    });
  });
})();

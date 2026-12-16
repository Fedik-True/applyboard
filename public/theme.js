// Runs before anything is painted, so that a dark page never flashes light. The rest is in src/logic/theme.ts.
(function () {
  var theme;
  try {
    theme = localStorage.getItem("applyboard:theme");
  } catch (e) {
    /* storage blocked */
  }
  if (theme !== "dark" && theme !== "light") theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
})();

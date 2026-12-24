// Fiction toggle for the writings list. Without JS the links just load the full
// list; with it they filter in place and keep ?kind= in the URL.
;(function () {
  const nav = document.querySelector(".writings-filter")
  if (!nav) return
  const chips = [...nav.querySelectorAll("a")]

  function apply(kind) {
    if (!chips.some((c) => c.dataset.kind === kind)) kind = ""
    for (const chip of chips) {
      if (chip.dataset.kind === kind) chip.setAttribute("aria-current", "true")
      else chip.removeAttribute("aria-current")
    }
    for (const li of document.querySelectorAll(".entry-list > li")) li.hidden = !!kind && li.dataset.kind !== kind
  }

  nav.addEventListener("click", (e) => {
    const link = e.target.closest("a")
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    const kind = link.dataset.kind
    history.replaceState(null, "", kind ? `?kind=${kind}` : location.pathname)
    apply(kind)
  })

  apply(new URLSearchParams(location.search).get("kind") || "")
})()

// Per-page OpenGraph image generation via satori (SVG) + resvg (PNG).
import satori from "satori"
import { Resvg } from "@resvg/resvg-js"
import { readFile } from "node:fs/promises"

let fonts = null

async function loadFonts(root) {
  if (fonts) return fonts
  const [bold, regular] = await Promise.all([
    readFile(`${root}/og-fonts/Geist-Bold.ttf`),
    readFile(`${root}/og-fonts/Geist-Regular.ttf`),
  ])
  fonts = [
    { name: "Geist", data: bold, weight: 700, style: "normal" },
    { name: "Geist", data: regular, weight: 400, style: "normal" },
  ]
  return fonts
}

// The site's light theme: paper, ink and a hairline rule.
const PAPER = "#e9e7e1"
const INK = "#2b2926"
const MUTED = "#6a655c"
const RULE = "#d8d5cd"

const box = (style, children) => ({ type: "div", props: { style: { display: "flex", ...style }, children } })

export async function makeOgImage(root, { title, subtitle }) {
  const f = await loadFonts(root)
  if (title === "El reto de Feijoo") return makeFeijooCard(root, f)
  const fontSize = title.length > 90 ? 64 : title.length > 24 ? 84 : 110
  const node = box({ width: 1200, height: 630, flexDirection: "column", justifyContent: "space-between", background: PAPER, padding: "56px 64px", fontFamily: "Geist" }, [
    box({ fontSize, fontWeight: 700, color: INK, lineHeight: 1.08, letterSpacing: "-0.02em" }, title),
    box({ justifyContent: "space-between", borderTop: `2px solid ${RULE}`, paddingTop: 22, fontSize: 26, color: MUTED }, [
      box({}, "blog.m19182.dev"),
      box({}, subtitle || ""),
    ]),
  ])
  const svg = await satori(node, { width: 1200, height: 630, fonts: f })
  return new Resvg(svg).render().asPng()
}

// Use the original pages as the visual evidence in this article's share card.
async function makeFeijooCard(root, fonts) {
  const scans = await Promise.all(["C001_feijoo", "C001_trevoux"].map(async name =>
    "data:image/jpeg;base64," + (await readFile(`${root}/content/data/feijoo-results/${name}.jpg`)).toString("base64")
  ))
  const node = box({ width: 1200, height: 630, background: "#eee9df", padding: 24, gap: 24, alignItems: "center" }, scans.map(src =>
    box({ width: 564, height: 582, overflow: "hidden", background: "#fff" }, [
      { type: "img", props: { src, width: 564, height: 582, style: { objectFit: "cover", objectPosition: "top" } } },
    ])
  ))
  const svg = await satori(node, { width: 1200, height: 630, fonts })
  return new Resvg(svg).render().asPng()
}

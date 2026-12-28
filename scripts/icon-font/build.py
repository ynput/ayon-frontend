#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools", "brotli"]
# ///
"""Writes src/assets/iconFont/icons.woff2: the icons AYON's code names, from ARC's icon font.

The full font has every Material symbol (about 400 KB, the largest file of a page load). The app
shows its first page with this one (about 55 KB) and then loads the full one, see
src/lazy/loadIconFont.ts. An icon that is missing here only shows a moment later, so run this
now and then, and after ARC gets a new version of the font: `yarn icon-font`.
"""

import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph

ROOT = Path(__file__).resolve().parents[2]
ARC = ROOT / "node_modules/@ynput/ayon-react-components/dist"
TARGET = ROOT / "src/assets/iconFont/icons.woff2"
SOURCES = ["src", "shared/src", "addon/src"]
NAME_CHARACTERS = "abcdefghijklmnopqrstuvwxyz0123456789_"

font = TTFont(ARC / "fonts/material-symbols-outlined.woff2")
gsub = font["GSUB"].table
characters = {glyph: chr(code) for code, glyph in font.getBestCmap().items()}


def subtables(lookups):
    for lookup in lookups:
        for table in lookup.SubTable:
            yield getattr(table, "ExtSubTable", table)


# icon name -> glyph: an icon is the ligature of the letters of its name
glyph_of = {
    "".join(characters.get(glyph, "?") for glyph in [first, *ligature.Component]): ligature.LigGlyph
    for table in subtables(gsub.LookupList.Lookup)
    for first, ligatures in getattr(table, "ligatures", {}).items()
    for ligature in ligatures
}

# glyph -> the one that takes its place when the icon is filled
filled = {}
for record in gsub.FeatureVariations.FeatureVariationRecord:
    for substitution in record.FeatureTableSubstitution.SubstitutionRecord:
        lookups = [gsub.LookupList.Lookup[i] for i in substitution.Feature.LookupListIndex]
        for table in subtables(lookups):
            filled.update(getattr(table, "mapping", {}))

# every string in the code that is the name of an icon
code = [
    file.read_text(errors="ignore")
    for source in SOURCES
    for file in (ROOT / source).rglob("*")
    if file.suffix in {".ts", ".tsx", ".js", ".jsx"}
]
code.append((ARC / "ayon-react-components.es.js").read_text())
names = set()
for text in code:
    found = glyph_of.keys() & re.findall(r"""["'`]([a-z0-9_]+)["'`]""", text)
    # not a list of every icon there is (src/types/icons.ts)
    if len(found) < 1000:
        names |= found
names |= set((Path(__file__).parent / "server-and-addon-icons.txt").read_text().split())
icons = sorted(names & glyph_of.keys())

glyphs = {glyph_of[icon] for icon in icons}
glyphs |= {filled[glyph] for glyph in glyphs if glyph in filled}

options = subset.Options()
options.flavor = "woff2"
options.hinting = False
options.layout_features = ["*"]
# else the letters bring every icon back
options.layout_closure = False
subsetter = subset.Subsetter(options)
subsetter.populate(glyphs=glyphs, text=NAME_CHARACTERS)
subsetter.subset(font)

# the letters are blank and take no room: an icon that isn't here shows nothing, not its name, until
# the full font is in
cmap = font.getBestCmap()
for character in NAME_CHARACTERS:
    glyph = cmap[ord(character)]
    font["glyf"][glyph] = Glyph()
    font["hmtx"][glyph] = (0, 0)
    font["gvar"].variations.pop(glyph, None)

font.flavor = "woff2"
TARGET.parent.mkdir(parents=True, exist_ok=True)
font.save(TARGET)
print(f"{len(icons)} icons, {TARGET.stat().st_size / 1024:.0f} KB: {TARGET.relative_to(ROOT)}")
if missing := sorted(set(sys.argv[1:]) - set(icons)):
    print("not in it:", ", ".join(missing))

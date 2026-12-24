"""
Builds public/fonts/InteriorMono.woff2 from Kode Mono (SIL Open Font License 1.1).

    pip install fonttools brotli
    python scripts/font.py KodeMono-Regular.ttf

V, v, A, J, T and 0 are redrawn so that words like LIVING ROOM read at a glance,
and capitals are centred on the line so that they sit in the middle of a button.
"""
import sys
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

SHAPES = {
    "V": [[(60, 700), (145, 700), (300, 144), (455, 700), (540, 700), (345, 0), (255, 0)]],
    "v": [[(65, 532), (150, 532), (300, 112), (450, 532), (535, 532), (345, 0), (255, 0)]],
    "A": [
        [(255, 700), (345, 700), (540, 0), (455, 0), (408, 170), (192, 170), (145, 0), (60, 0)],
        [(212, 242), (388, 242), (300, 556)],
    ],
    "T": [[(70, 700), (530, 700), (530, 628), (340, 628), (340, 0), (260, 0), (260, 628), (70, 628)]],
    "J": [[(200, 700), (521, 700), (521, 82), (443, 0), (159, 0), (79, 118), (79, 215), (159, 215),
           (159, 132), (197, 72), (409, 72), (440, 106), (440, 628), (200, 628)]],
}

font = TTFont(sys.argv[1])
if "fvar" in font:
    from fontTools.varLib.instancer import instantiateVariableFont
    font = instantiateVariableFont(font, {"wght": 400})
cmap = font.getBestCmap()
for char, contours in SHAPES.items():
    pen = TTGlyphPen(None)
    for points in contours:
        pen.moveTo(points[0])
        for p in points[1:]:
            pen.lineTo(p)
        pen.closePath()
    name = cmap[ord(char)]
    font["glyf"][name] = pen.glyph()
    font["glyf"][name].recalcBounds(font["glyf"])
    font["hmtx"][name] = (600, font["glyf"][name].xMin)
font["glyf"]["zero"] = font["glyf"]["O"]
font["hmtx"]["zero"] = font["hmtx"]["O"]

options = Options()
options.layout_features = ["ccmp", "locl", "mark", "mkmk"]  # no code ligatures
options.hinting = False
options.flavor = "woff2"
options.name_IDs = ["*"]
subset = Subsetter(options)
subset.populate(unicodes=[*range(0x20, 0x250), *range(0x2010, 0x2040), 0x20AC, 0x2122, 0x2190, 0x2192, 0x2212])
subset.subset(font)

# ascent minus descent = cap height, so capitals sit exactly mid-line
font["hhea"].ascent, font["hhea"].descent, font["hhea"].lineGap = 970, -270, 0
os2 = font["OS/2"]
os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = 970, -270, 0
os2.usWinAscent, os2.usWinDescent = 970, 270
for record in font["name"].names:
    if record.nameID in (1, 3, 4, 6, 16):
        record.string = "InteriorMono-Regular" if record.nameID == 6 else "Interior Mono"
font.flavor = "woff2"
font.save("public/fonts/InteriorMono.woff2")

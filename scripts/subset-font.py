"""Build with fonttools and brotli. Pass the unmodified Pretendard Variable WOFF2."""
from pathlib import Path
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1] / "docs"
font = TTFont(sys.argv[1], recalcTimestamp=False)
points = set(range(32, 256)) | set(range(0x2000, 0x2070))
for file in sorted(root.iterdir()):
    if file.suffix in (".js", ".css", ".md") or file.name == "index.html":
        points.update(map(ord, file.read_text(encoding="utf-8")))
options = subset.Options()
options.name_IDs = ["*"]
options.name_languages = ["*"]
builder = subset.Subsetter(options)
builder.populate(unicodes=points)
builder.subset(font)
family = "Mira UI Subset"
names = {1:family, 2:"Regular", 3:"MiraUISubset Regular", 4:family, 6:"MiraUISubset",
         16:family, 17:"Regular", 21:family, 22:"Regular", 25:"MiraUISubset"}
for record in font["name"].names:
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
font.flavor = "woff2"
font.save(root / "assets" / "mira-ui.woff2")

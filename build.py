"""Makes the ZIP to upload to the Chrome Web Store: only the files the extension needs."""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = ["manifest.json", "background.js", "content.js", "matcher.js", "popup.html", "popup.js"]

version = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))["version"]
target = ROOT / "dist" / f"jobflow-{version}.zip"
target.parent.mkdir(exist_ok=True)

with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
    for path in [ROOT / name for name in FILES] + sorted((ROOT / "icons").glob("*.png")):
        archive.write(path, path.relative_to(ROOT).as_posix())

print(f"Created {target}")

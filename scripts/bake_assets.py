"""Bake the frozen TypeScript model contract; run from any working directory."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

from make_garments import build

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "frontend/public"


def contract():
    return json.loads(subprocess.check_output(
        ["node", str(ROOT / "scripts/asset_contract.mjs")], text=True))


def main():
    data = contract()
    charts = {p["id"]: p["sizeChart"] for p in data["products"]}
    source = ROOT / "assets/t-shirt_lp.glb"
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    entries = []
    for asset in data["models"]:
        product, size = asset["productId"], asset["sizeId"]
        row = charts[product][size]
        measures = {"chest": row["chestCm"], "length": row["lengthCm"]}
        if row["sleeveCm"] is not None:
            measures["sleeve"] = row["sleeveCm"]
        path = PUBLIC / asset["path"].lstrip("/")
        build(argparse.Namespace(garment=product.replace("-", "_"), size=size,
              measurements=measures, src=source, out=path, sleeve=None,
              sleeve_length=None, sleeve_extra=26, fabric=None, width=1, length=1))
        entries.append({**asset, "measurementsCm": row, "bytes": path.stat().st_size,
                        "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
    assert hashlib.sha256(source.read_bytes()).hexdigest() == digest, "Source changed"
    manifest = {"schemaVersion": 1, "status": "baked", "units": "meter",
                "sourceSha256": digest, "models": entries}
    (PUBLIC / "models/manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

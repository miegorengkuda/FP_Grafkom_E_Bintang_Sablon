"""Validate baked geometry against the live TypeScript contract, not filenames."""
import hashlib
import json
import numpy as np
import trimesh
from PIL import Image
from bake_assets import PUBLIC, contract
from make_garments import boundary_loops, cuff_axis


def measure(scene):
    body = np.vstack([m.vertices for name, m in scene.geometry.items() if name.startswith("body_")])
    result = {"chestCm": float(np.ptp(body[:, 0])*100), "lengthCm": float(np.ptp(body[:, 1])*100)}
    for side in ("L", "R"):
        sleeve = scene.geometry[f"sleeve_{side}"]
        loops = boundary_loops(sleeve)
        cuff = max(loops, key=lambda loop: abs(sleeve.vertices[loop, 0].mean()))
        center, axis = cuff_axis(sleeve.vertices[cuff])
        result[f"sleeve{side}Cm"] = float((abs(center[0])-scene.metadata["shoulderX"]) / abs(axis[0])*100)
    return result


def main():
    data = contract()
    charts = {p["id"]: p["sizeChart"] for p in data["products"]}
    manifest = json.loads((PUBLIC / "models/manifest.json").read_text(encoding="utf-8"))
    assert len(manifest["models"]) == len(data["models"]) == 30
    assert {e["path"] for e in manifest["models"]} == {e["path"] for e in data["models"]}
    saved = {e["path"]: e for e in manifest["models"]}
    max_error = 0
    for asset in data["models"]:
        path = PUBLIC / asset["path"].lstrip("/")
        assert path.stat().st_size <= 1_200_000, f"Over budget: {path}"
        assert hashlib.sha256(path.read_bytes()).hexdigest() == saved[asset["path"]]["sha256"], f"Stale manifest: {path}"
        scene = trimesh.load(path, force="scene", process=False)
        assert set(scene.geometry) == set(asset["meshNames"]), f"Mesh mismatch: {path}"
        metadata = scene.metadata
        assert metadata.get("units") == "meter", f"Missing units metadata: {path}"
        assert isinstance(metadata.get("shoulderX"), (int, float)), f"Missing shoulderX metadata: {path}"
        anchor = metadata.get("neckAnchor")
        assert isinstance(anchor, list) and len(anchor) == 3, f"Missing neckAnchor metadata: {path}"
        densities = {}
        for edge in scene.graph.transforms.edge_data.values():
            geometry = edge.get("geometry")
            node_metadata = edge.get("metadata") or {}
            density = node_metadata.get("uvPerMetre")
            if geometry is not None and density is not None:
                densities[geometry] = density
        for name, mesh in scene.geometry.items():
            assert len(mesh.faces) and np.isfinite(mesh.vertices).all(), f"Invalid mesh: {path}"
            assert mesh.visual.uv is not None and np.isfinite(mesh.visual.uv).all(), f"Missing UV: {path}"
            uv = np.asarray(mesh.visual.uv)
            if uv.min() >= -1e-6 and uv.max() <= 1.0 + 1e-6:
                density = densities.get(name)
                assert isinstance(density, (int, float)) and density > 0, f"Missing uvPerMetre metadata: {path} {name}"
        measured = measure(scene)
        target = charts[asset["productId"]][asset["sizeId"]]
        for key in ("chestCm", "lengthCm", "sleeveLCm", "sleeveRCm"):
            expected = target["sleeveCm"] if key.startswith("sleeve") else target[key]
            if expected is not None:
                error = abs(measured[key]-expected)
                max_error = max(max_error, error)
                assert error <= 1, f"{path.name} {key}: {measured[key]:.3f} vs {expected} cm"
        print(path.name, {k: round(v, 3) for k, v in measured.items()})
    fingerprints = set()
    for fabric in data["fabrics"]:
        folder = PUBLIC / "textures" / fabric["id"]
        paths = [folder / f"{name}.png" for name in ("map", "normal", "roughness")]
        assert sum(p.stat().st_size for p in paths) <= 1_500_000
        assert (folder / "SOURCE.md").is_file()
        for path in paths:
            pixels = np.asarray(Image.open(path), dtype=float)
            assert pixels.shape[:2] == (512, 512)
            # Boundary transitions must be comparable to interior adjacent pixels.
            edge = max(np.abs(pixels[0]-pixels[-1]).mean(), np.abs(pixels[:, 0]-pixels[:, -1]).mean())
            interior = max(np.abs(np.diff(pixels, axis=0)).mean(), np.abs(np.diff(pixels, axis=1)).mean())
            assert edge <= interior*4 + 2, f"Tile discontinuity: {path}"
        fingerprints.add(hashlib.sha256(paths[0].read_bytes()).hexdigest())
    assert len(fingerprints) == 7, "Duplicate fabric patterns"
    total = sum(p.stat().st_size for p in PUBLIC.rglob("*") if p.is_file())
    assert total <= 20_000_000, f"Public asset budget exceeded: {total}"
    print(f"PASS: 30 GLBs, 7 PBR sets; max dimension error {max_error:.4f} cm; public bytes {total}")


if __name__ == "__main__":
    main()

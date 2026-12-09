# Environment assets: handoff to scene owner

Regenerate from repo root with `python scripts/generate_environment.py`.
Dependencies are the existing scripts/requirements.txt. No external assets or
textures are downloaded. All generated M5 assets are dedicated to CC0-1.0;
each public folder contains SOURCE.md. Original garments retain their own license.

## HDRI

The existing runtime URLs are preserved:

- /hdri/studio-day.hdr
- /hdri/studio-night.hdr

These are procedural studio lighting panoramas, not photographic environments.
Both are 512x256 equirectangular, linear Radiance RGBE, with a warm key panel,
cool fill panel, sky and floor. Night has substantially less radiance. Load with
RGBELoader/Environment; no sRGB conversion. Repeat horizontally, clamp vertically.
Nominal decoded memory is 1 MiB/image in RGBA half float, 2 MiB in float32;
PMREM and GPU allocation overhead are additional. Existing environmentIntensity
profiles remain under C's control. Each file is below 2 MB.

## Mannequin

Load /mannequin/bust.glb and /mannequin/stand.glb separately. Coordinates are
metres, +Y up, +Z front, +X wearer's left, matching garment GLBs. The bust has no
head and uses a continuous, capped elliptical torso/shoulder/neck surface.
It has no arms; sleeve-filling arms are outside this delivery.

The bust is authored around the tshirt_M body frame, with neck base [0, .34, 0],
neck top .43 m and torso bottom -.28 m. The stand shares the origin, with floor
at Y=-1.12 m. See mannequin/manifest.json for measured bounds.

For other garments, align exported garment neckAnchor with the bust neck base;
fit width/depth conservatively against the body meshes, excluding the hood and
sleeves. Scale the bust independently; do not stretch the stand or scale the
garment. The temporary capsule proxy in Mannequin.tsx has different dimensions:
do not carry its offsets over blindly. Final all-size clipping QA belongs to C
when these GLBs are integrated.

## Wardrobe

All three modules have one mesh, one material and no image texture. A combined
rack or hanger contains disconnected solid parts in a single mesh. Share their
geometry/material and use InstancedMesh for repeated shelves/hangers.

| URL | Origin and placement |
|---|---|
| /wardrobe/rack.glb | Floor center [0,0,0]; rail Y=1.72 m; top Y=2.1 m |
| /wardrobe/shelf.glb | Panel center; 2.3 x .045 x .5 m; place Y=.12 and 2.04 |
| /wardrobe/hanger.glb | Hook reference at local origin; place at rail Y=1.72 |

wardrobe/manifest.json includes suggested instance positions. Translate the
whole set to the scene floor; do not copy the temporary proxy's center offset.
Suggested five hangers are at X=-.8,-.4,0,.4,.8. Rack + instanced shelves +
instanced hangers require three base draw calls, excluding shadows and passes.
Reflection, lights, walls, and shadow policies remain runtime responsibilities.

## Checks and preview

`npm.cmd --prefix frontend run assets:validate` checks all existing garment assets
plus the environment. Three.js decodes the HDR files, checking real HDR values
and day/night luminance. GLBs are checked for one mesh/material/primitive.
Python checks finite geometry, closed surfaces, winding, bounds, file sizes and
triangle totals. Limits: 250 KB/module, 4000 triangles/module, 10000 total,
2 MB/HDRI, 20 MB for all public files. Actual GPU FPS must be measured after integration.

Optional preview with the provided Blender 5.3 executable:

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --python scripts/preview_environment.py
```

Output: frontend/test-results/environment-preview.png (ignored by Git).

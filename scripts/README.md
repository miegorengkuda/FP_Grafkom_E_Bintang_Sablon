# Asset pipeline

Run from the repository root (Python 3.12 tested; Node 24 tested):

```powershell
python -m pip install -r scripts/requirements.txt
npm.cmd --prefix frontend ci
python scripts/bake_assets.py
python scripts/generate_fabrics.py
npm.cmd --prefix frontend run assets:validate
```

The batch reads live TypeScript exports from data/models.ts, products.ts and
fabrics.ts using the project's existing TypeScript compiler. It does not parse
TypeScript with regex or keep another size chart for batch generation.
sizes.ts defines size IDs; physical measurements are in products.ts.

Output follows the frozen M0 paths: models/hoodie_L.glb (not nested folders).
All 30 output files and models/manifest.json are regenerated. The source GLB is
read only and its SHA-256 is checked before/after baking. Legacy unsuffixed
models are retained. manifest.json records generated files, target measurements,
byte counts and SHA-256; status baked means written, not a replacement for validation.

For one garment with the existing CLI size guide:

```powershell
python scripts/make_garments.py hoodie --all-sizes --output-dir frontend/public/models
```

Use the full batch before validation to refresh manifest hashes and use the
TypeScript size chart. The generator previously lived at assets/make_garments.py.

## Measurements and coordinate system

GLBs use metres, +Y up, +Z front and +X wearer's left. Body length is graded
around TOP_Y (the source neck line), then translated to a body-centered frame.
The exported neckAnchor metadata lets the runtime align necks across sizes:
translate by a common target minus neckAnchor. Recentring alone does not keep
the exported neck position fixed. No runtime size scaling is needed.

Body width/length are measured on body_* meshes, excluding sleeves, hood and
collar; hem rib is included. A whole-scene bounding box is NOT a chest measure.
Long sleeves use the source's approximate shoulder plane, recorded as shoulderX,
and the cuff-plane axis. Both sides are measured from exported vertices. This
is a visual regular-fit grading convention, not a validated sewing pattern.
Short-sleeve chart lengths are null and are not invented by the validator.

Print-zone UVs may be normalized into 0–1 per unwrapped island. Legacy garments
store 10 UV units per metre; normalized meshes must export a `uvPerMetre` custom
property so the runtime can preserve physical print sizes and 10 cm fabric
tiles. Blender exports must enable custom properties/extras and retain the
scene-level `units`, `shoulderX`, and `neckAnchor` metadata. The physical tile
repeat is `10 / uvPerMetre`, independently for every mesh. Keep mesh names and
the double-sided cloth material stable. Normal maps use OpenGL +Y; base color is
sRGB, while normal and roughness are linear data. Each map is 512x512;
textures/manifest.json lists URLs.

## Validation and limits

assets:validate runs existing GLB structure checks, 30 contract/size/UV tests,
and the Python validator. It fails on missing files, stale hashes, wrong mesh
names, invalid UVs, size error over 1 cm, or asset budgets being exceeded.
It checks periodic texture boundaries and distinct patterns as well.

Budgets: 1.2 MB/GLB, 1.5 MB/fabric set, 20 MB total public assets (decimal MB).
Geometry is baked; the scene loader and material binding remain the work of C.
See models/SOURCE.md for CC BY 4.0 attribution and textures/SOURCE.md for CC0.

Run the full checks before handoff:

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run test:unit
npm.cmd --prefix frontend run build
```

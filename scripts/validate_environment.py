"""Independent on-disk checks for environment geometry and deployment budgets."""
import json
import numpy as np
import trimesh
from generate_environment import PUBLIC


def validate():
    count = 0
    triangles = 0
    for folder, expected in [('mannequin', {'bust', 'stand'}), ('wardrobe', {'rack', 'shelf', 'hanger'})]:
        manifest = json.loads((PUBLIC / folder / 'manifest.json').read_text())
        assert {entry['mesh'] for entry in manifest['assets']} == expected
        assert manifest['units'] == 'meter' and manifest['up'] == '+Y'
        assert (PUBLIC / folder / 'SOURCE.md').is_file()
        for entry in manifest['assets']:
            path = PUBLIC / entry['path'].lstrip('/')
            assert path.stat().st_size == entry['bytes'] and path.stat().st_size <= 250_000
            scene = trimesh.load(path, force='scene', process=False)
            assert set(scene.geometry) == {entry['mesh']}, 'One mesh per reusable module required'
            mesh = next(iter(scene.geometry.values()))
            assert np.isfinite(mesh.vertices).all()
            assert mesh.is_watertight and mesh.is_winding_consistent and mesh.volume > 0
            assert 0 < len(mesh.faces) <= 4000 and len(mesh.faces) == entry['triangles']
            assert np.allclose(scene.bounds, entry['bounds'], atol=1e-6)
            assert mesh.visual.material.baseColorTexture is None, 'Environment GLBs must not embed textures'
            if entry['mesh'] == 'bust':
                assert .3 < mesh.extents[0] < .47 and .6 < mesh.extents[1] < .9
                assert .12 < mesh.extents[2] < .25
            count += 1
            triangles += len(mesh.faces)
    assert triangles <= 10_000
    for mode in ('day', 'night'):
        path = PUBLIC / 'hdri' / f'studio-{mode}.hdr'
        assert 0 < path.stat().st_size <= 2_000_000
    total = sum(p.stat().st_size for p in PUBLIC.rglob('*') if p.is_file())
    assert total <= 20_000_000, f'Public budget exceeded: {total}'
    print(f'PASS environment: {count} modules, {triangles} triangles, public total {total:,} bytes')


if __name__ == '__main__':
    validate()

#!/usr/bin/env python3
"""Turn t-shirt_lp.glb into other garments, split into print zones for Three.js decals.

Meshes in the output: body_front (body_front_L/_R for polo and coach_jacket, which are cut into two panels), body_back, sleeve_L, sleeve_R, plus the garment's own parts
(collar, placket, buttons, hood, pocket, drawstring ...).
Units: metres, origin at body centre, wearer's left = +x, front faces +z.

    pip install trimesh numpy scipy networkx
    python make_garments.py crew_neck --sleeve short
    python make_garments.py jersey --sleeve long          # crew neck shape, jersey fabric
    python make_garments.py polo --sleeve short
    python make_garments.py hoodie
    python make_garments.py coach_jacket
    python make_garments.py crew_neck --sleeve-length 15 --width 1.05 --length 1.05
"""
import argparse
from functools import lru_cache
from pathlib import Path

import numpy as np
import trimesh
from scipy.interpolate import NearestNDInterpolator

# Measured on t-shirt_lp.glb (cm). shortcut: tied to this source file, re-measure for another model.
AXIS_Z = -4.5      # neck and hem loops are both centred here -> front/back split plane
ARMHOLE_X = 22.0   # |x| beyond this = sleeve
CUFF_X = 30.0      # boundary loops further out than this are sleeve cuffs
SHOULDER_X = 15.0  # approximate shoulder seam used by the regular-fit sleeve chart
TOP_Y = 166.5      # neck line, pivot for --length
GAP_X = 1.8        # collar front opening, half width
SHORT_SLEEVE = 13.5
ROUGHNESS = {"cotton": 0.9, "jersey": 0.5}
# Folded collar profile, (out, up) cm per ring from the neck: stand, fold line, leaf. At the front the points drop onto the chest.
COLLAR_SIDE = [(0.3, 1.6), (0.9, 2.9), (2.0, 2.3), (3.0, 0.9)]
COLLAR_FRONT = [(0.3, 1.6), (0.8, 2.6), (1.2, 1.2), (1.4, -1.4)]
PLACKET_END = 145.9   # where the source's placket, and so the polo slit, ends

TSHIRT_SIZES = {
    "S": {"chest": 47, "length": 67},
    "M": {"chest": 49, "length": 69},
    "L": {"chest": 51, "length": 71},
    "XL": {"chest": 53, "length": 73},
    "XXL": {"chest": 56, "length": 75},
}
HOODIE_SIZES = {
    "S": {"chest": 54, "length": 67, "sleeve": 60},
    "M": {"chest": 56, "length": 69, "sleeve": 61},
    "L": {"chest": 58, "length": 71, "sleeve": 62},
    "XL": {"chest": 60, "length": 73, "sleeve": 63},
    "XXL": {"chest": 63, "length": 75, "sleeve": 64},
}
SIZE_GUIDE = {
    "tshirt": TSHIRT_SIZES,
    "jersey": TSHIRT_SIZES,
    "polo": {
        "S": {"chest": 48, "length": 68},
        "M": {"chest": 50, "length": 70},
        "L": {"chest": 52, "length": 72},
        "XL": {"chest": 54, "length": 74},
        "XXL": {"chest": 57, "length": 76},
    },
    "crew_neck": HOODIE_SIZES,
    "hoodie": HOODIE_SIZES,
    "coach_jacket": {
        "S": {"chest": 53, "length": 66, "sleeve": 59},
        "M": {"chest": 55, "length": 68, "sleeve": 60},
        "L": {"chest": 57, "length": 70, "sleeve": 61},
        "XL": {"chest": 59, "length": 72, "sleeve": 62},
        "XXL": {"chest": 62, "length": 74, "sleeve": 63},
    },
}


def weld(g):
    """Merge duplicate (UV-seam) vertices and drop textures."""
    m = trimesh.Trimesh(g.vertices.copy(), g.faces.copy(), process=False)
    m.merge_vertices(digits_vertex=3)
    return m


def boundary_loops(m):
    """Open-edge loops as vertex lists that follow the face winding."""
    e = m.edges
    _, inv, cnt = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True)
    nxt = dict(e[cnt[inv.ravel()] == 1].tolist())
    loops, seen = [], set()
    for a in nxt:
        if a in seen:
            continue
        loop, k = [a], nxt[a]
        seen.add(a)
        while k != a:
            if k in seen or k not in nxt:
                raise ValueError("Boundary is branched or open; expected a simple loop")
            loop.append(k)
            seen.add(k)
            k = nxt[k]
        loops.append(loop)
    return loops


def bridge(loop, rings, base):
    """Faces joining `loop` (vertex ids) to successive new rings stored from vertex id `base`."""
    k, prev, f = len(loop), np.array(loop), []
    for i in range(len(rings)):
        idx = base + i * k + np.arange(k)
        a, b, a2, b2 = prev, np.roll(prev, -1), idx, np.roll(idx, -1)
        f += [np.stack([b, a, a2], 1), np.stack([b, a2, b2], 1)]
        prev = idx
    return np.vstack(f)


def cuff_axis(p):
    """Centre and outward axis (sleeve direction) of a cuff loop."""
    c = p.mean(0)
    n = np.linalg.svd(p - c)[2][-1]
    return c, (n if n[0] * np.sign(c[0]) > 0 else -n)


def sleeve_length(v, loop):
    """Cuff to armhole plane (|x| = ARMHOLE_X), along the sleeve axis. Robust to the source's uneven triangulation."""
    c, n = cuff_axis(v[loop])
    return (abs(c[0]) - ARMHOLE_X) / abs(n[0])


def trim_sleeves(v, cuffs, target):
    """Slide each cuff toward the shoulder until the sleeve is `target` cm, squashing it along its axis (topology unchanged)."""
    for loop in cuffs:
        c, n = cuff_axis(v[loop])
        L0 = sleeve_length(v, loop)
        assert 0 < target < L0, f"--sleeve-length must be below {L0:.1f} cm (use --sleeve long to go longer)"
        m = v[:, 0] * np.sign(c[0]) > ARMHOLE_X
        s = np.clip(((v[m] - c) @ n + L0) / L0, 0, 1)      # 0 at the armhole, 1 at the cuff
        v[m] -= np.outer(s * (L0 - target), n)
        assert abs(sleeve_length(v, loop) - target) < 0.3, "sleeve trim missed its target"
    return v


def fit_sleeves(v, cuffs, target, shoulder_x, vertex_ids=None):
    """Fit finished shoulder-to-cuff length after body width/length scaling."""
    for loop in cuffs:
        c, n = cuff_axis(v[loop])
        current = (abs(c[0]) - shoulder_x) / abs(n[0])
        assert current > 0 and target > 0
        mask = v[:, 0] * np.sign(c[0]) > shoulder_x
        if vertex_ids is not None:
            allowed = np.zeros(len(v), dtype=bool)
            allowed[vertex_ids] = True
            mask &= allowed
        weight = np.clip(((v[mask] - c) @ n + current) / current, 0, 1)
        v[mask] += np.outer(weight * (target - current), n)
        fitted = (abs(cuff_axis(v[loop])[0][0]) - shoulder_x) / abs(cuff_axis(v[loop])[1][0])
        assert abs(fitted - target) < 0.3, "size chart sleeve fit missed its target"
    return v


def extend_sleeve(v, loop, extra, rib=0, rings=6, taper=0.85, ridge=0):
    """Extrude a cuff `extra` cm along its axis, narrowing to `taper` of its size, plus a tight `rib` cm band. Returns new verts + faces."""
    c, n = cuff_axis(v[loop])
    q = v[loop] - c
    q -= np.outer(q @ n, n)
    new = [c + n * extra * t + q * (1 - (1 - taper) * t) for t in np.linspace(0, 1, rings + 1)[1:]]
    if rib:                                                # tight band, optionally ridged like knit rib
        r = (1 + ridge * np.sin(2 * np.pi * (len(loop) // 4) * np.arange(len(loop)) / len(loop)))[:, None]
        new += [c + n * (extra + d) + q * taper * 0.9 * r for d in (0.5, rib)]
    return np.vstack(new), bridge(loop, new, len(v))


def hem_rib(v, loop, depth=5, scale=0.95):
    """Tight band hanging below the hem loop."""
    p = v[loop]
    c = p.mean(0)
    rings = [np.c_[c[0] + (p[:, 0] - c[0]) * scale, p[:, 1] - d, c[2] + (p[:, 2] - c[2]) * scale] for d in (0.6, depth)]
    return np.vstack(rings), bridge(loop, rings, len(v))


def fold_collar(v, neck, side=COLLAR_SIDE, front=COLLAR_FRONT, gap=GAP_X):
    """Folded collar on the neck loop (stand, fold, leaf), open at the front so a placket fits between the points."""
    p = v[neck]
    out = p - p.mean(0)
    out[:, 1] = 0
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    w = np.clip(out[:, 2], 0, 1)[:, None]                  # 1 at the front, 0 at the sides and back
    rings = [p + out * ((1 - w) * s[0] + w * f[0]) + ((1 - w) * s[1] + w * f[1]) * [0, 1, 0]
             for s, f in zip(side, front)]
    k = len(neck)
    f = bridge(np.arange(k), rings, k)
    cut_ = np.where((np.abs(p[:, 0]) < gap) & (p[:, 2] > AXIS_Z))[0]
    bad = np.concatenate([cut_ + i * k for i in range(len(rings) + 1)])
    return np.vstack([p, *rings]), f[~np.isin(f, bad).any(1)]


def hood_up(v, neck):
    """Raised fabric hood with a rounded crown and a tapered, open face rim."""
    p = v[neck]
    centre = p[:, [0, 2]].mean(0)
    angle = np.mod(np.arctan2(p[:, 0] - centre[0], p[:, 2] - centre[1]), 2 * np.pi)
    order = np.argsort(angle)
    nu, nv = 96, 64
    rings = []
    for t in np.sin(np.linspace(0, np.pi / 2 - 0.025, nv + 1)):
        gap = 0.025 + 1.00 * np.sin(np.pi * t) ** 0.8
        if t > 0.55:
            # Bring the upper rim to the crown's equator for a smooth arch at the apex.
            u = (t - 0.55) / 0.45
            gap += (np.pi / 2 - gap) * u * u * (3 - 2 * u)
        theta = np.linspace(gap, 2 * np.pi - gap, nu + 1)
        base = np.column_stack([np.interp(theta, angle[order], p[order, axis], period=2 * np.pi) for axis in range(3)])
        crown = max(0.0, (t - 0.55) / 0.45)
        dome = np.sqrt(1 - crown ** 2)
        fullness = np.sin(np.pi / 2 * min(t / 0.55, 1.0))
        width = (9.0 + 3.0 * fullness) * dome
        depth = (10.0 + 3.0 * fullness) * dome
        shell = np.column_stack([centre[0] + width * np.sin(theta),
                                 np.full(nu + 1, p[:, 1].max() + 32 * t),
                                 centre[1] - 1.5 * t + depth * np.cos(theta)])
        blend = min(t / 0.20, 1.0)
        ring = base * (1 - blend) + shell * blend
        height = 32 * t if t <= 0.55 else 32 * 0.55 + 12 * crown
        ring[:, 1] = p[:, 1].max() + height + (base[:, 1] - p[:, 1].max()) * (1 - blend)
        rings.append(ring)
    verts = np.vstack(rings)
    faces = grid_faces(nu, nv, verts, -1)
    tip = len(verts)
    verts = np.vstack([verts, [centre[0], p[:, 1].max() + 32 * 0.55 + 12, centre[1] - 1.5]])
    last = nv * (nu + 1) + np.arange(nu)
    faces = np.vstack([faces, np.column_stack([last, last + 1, np.full(nu, tip)])])
    mesh = trimesh.Trimesh(verts, faces, process=False)
    mesh.fix_normals()
    assert mesh.is_winding_consistent and np.all(mesh.area_faces > 1e-8)
    # A lining and rounded binding give the opening actual fabric thickness.
    outer = mesh.vertices
    inner = outer - mesh.vertex_normals * 0.30
    edges = mesh.edges[trimesh.grouping.group_rows(np.sort(mesh.edges, axis=1), require_count=1)]
    count = len(outer)
    walls = np.vstack([np.column_stack([edges[:, 1], edges[:, 0], edges[:, 0] + count]),
                       np.column_stack([edges[:, 1], edges[:, 0] + count, edges[:, 1] + count])])
    shell = (np.vstack([outer, inner]), np.vstack([mesh.faces, mesh.faces[:, ::-1] + count, walls]))
    rim_ids = np.r_[np.arange(nv + 1) * (nu + 1), tip,
                    np.arange(nv, -1, -1) * (nu + 1) + nu]
    path = outer[rim_ids]
    tangent = np.gradient(path, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    normal = mesh.vertex_normals[rim_ids].copy()
    normal -= tangent * (normal * tangent).sum(1)[:, None]
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    side = np.cross(tangent, normal)
    a = np.arange(12) * 2 * np.pi / 12
    binding = path[:, None] + 0.42 * (normal[:, None] * np.cos(a)[None, :, None]
                                     + side[:, None] * np.sin(a)[None, :, None])
    binding_faces = bridge(np.arange(12), binding[1:], 12)
    result = trimesh.Trimesh(*join(shell, (binding.reshape(-1, 3), binding_faces)), process=False)
    result.fix_normals()
    assert result.is_winding_consistent and np.all(result.area_faces > 1e-8)
    return result.vertices, result.faces


def drape(v, f, pts, lift):
    """Move points onto the nearest spot of the body surface, then lift them `lift` cm along its normal (brute force: small inputs only)."""
    tri, fn = v[f], trimesh.Trimesh(v, f, process=False).face_normals
    out = np.empty_like(pts)
    for i in range(0, len(pts), 40):
        q = pts[i:i + 40]
        cp = trimesh.triangles.closest_point(np.tile(tri, (len(q), 1, 1)), np.repeat(q, len(tri), 0)).reshape(len(q), len(tri), 3)
        j = np.linalg.norm(cp - q[:, None], axis=2).argmin(1)
        out[i:i + 40] = cp[np.arange(len(q)), j] + fn[j] * lift[i:i + 40, None]
    return out


def rib_flat(v, f, neck, n=144, waves=24, amp=0.06):
    """Flat ribbed neck band lying on the body next to the neck loop (not standing up), with fine ridges."""
    m = trimesh.Trimesh(v, f, process=False)
    k, loop = len(neck), set(neck)
    d = np.array([np.mean([(v[b] - v[a]) / np.linalg.norm(v[b] - v[a]) for b in m.vertex_neighbors[a] if b not in loop] or [[np.nan] * 3], 0)
                  for a in neck])
    while np.isnan(d[:, 0]).any():                        # a vertex with no inner neighbour borrows from its loop neighbours
        bad = np.isnan(d[:, 0])
        with np.errstate(all="ignore"):
            d[bad] = np.nanmean([np.roll(d, 1, 0)[bad], np.roll(d, -1, 0)[bad]], axis=0)
    s = np.arange(n) * k / n
    i0 = s.astype(int)
    lerp = lambda a: a[i0] + (s - i0)[:, None] * (a[(i0 + 1) % k] - a[i0])
    q, d, nrm = lerp(v[neck]), lerp(d), lerp(m.vertex_normals[neck])
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    wave = np.sin(2 * np.pi * waves * np.arange(n) / n)[:, None]
    profile = ((0.3, 0.5), (0.7, 1.0), (1.1, 1.0), (1.5, 0.5), (1.8, 0.0))
    rings = [drape(v, f, q + d * dist, (0.10 + amp * w * wave)[:, 0]) for dist, w in profile]
    verts, faces = np.vstack([drape(v, f, q, np.full(n, 0.10)), *rings]), bridge(np.arange(n), rings, n)
    ref = np.tile(nrm, (len(rings) + 1, 1))[faces[:, 0]]
    flip = (trimesh.Trimesh(verts, faces, process=False).face_normals * ref).sum(1).mean() < 0
    return verts, faces[:, ::-1] if flip else faces


def front_surface(v, f):
    """z(x, y) of the torso front, read off the front-facing triangles themselves (barycentric), so patches sit exactly on it."""
    t = v[f[trimesh.Trimesh(v, f, process=False).face_normals[:, 2] > 0.0]]
    near = NearestNDInterpolator(t.reshape(-1, 3)[:, :2], t.reshape(-1, 3)[:, 2])
    a, b, c = t[:, 0], t[:, 1], t[:, 2]
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])

    def surf(x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        px, py = x.reshape(-1, 1), y.reshape(-1, 1)
        with np.errstate(all="ignore"):
            l1 = ((b[:, 1] - c[:, 1]) * (px - c[:, 0]) + (c[:, 0] - b[:, 0]) * (py - c[:, 1])) / d
            l2 = ((c[:, 1] - a[:, 1]) * (px - c[:, 0]) + (a[:, 0] - c[:, 0]) * (py - c[:, 1])) / d
        l3 = 1 - l1 - l2
        z = np.where((l1 >= -1e-9) & (l2 >= -1e-9) & (l3 >= -1e-9), l1 * a[:, 2] + l2 * b[:, 2] + l3 * c[:, 2], -np.inf).max(1)
        return np.where(np.isfinite(z), z, near(px[:, 0], py[:, 0])).reshape(x.shape)
    return surf


def back_surface(v, f):
    """z(x, y) of the torso back: front_surface of the mirrored mesh."""
    s = front_surface(v * [1, 1, -1], f[:, ::-1])
    return lambda x, y: -s(x, y)


def grid_faces(nu, nv, pts, outward):
    """Triangles for an (nv+1) x (nu+1) point grid, wound so the normal points toward sign `outward` on z."""
    i = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
    a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    f = np.vstack([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    nz = np.cross(pts[f[:, 1]] - pts[f[:, 0]], pts[f[:, 2]] - pts[f[:, 0]])[:, 2]
    return f if np.sign(nz.mean()) == outward else f[:, ::-1]


def patch(surf, corners, nu, nv, lift):
    """Grid patch draped on the torso front. corners = bottom-left, bottom-right, top-right, top-left as (x, y) cm;
    lift is a constant or a function of (u, w) in 0..1."""
    bl, br, tr, tl = np.array(corners, float)
    u, w = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
    xy = (1 - w[..., None]) * ((1 - u[..., None]) * bl + u[..., None] * br) + w[..., None] * ((1 - u[..., None]) * tl + u[..., None] * tr)
    L = lift(u, w) if callable(lift) else lift
    pts = np.c_[xy[..., 0].ravel(), xy[..., 1].ravel(), surf(xy[..., 0], xy[..., 1]).ravel() + np.ravel(L)]
    return pts, grid_faces(nu, nv, pts, 1)


def strip(surf, p0, p1, w0, w1, lift):
    """Slanted strip from p0 to p1 (x, y), spanning w0..w1 cm sideways of that line."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d = (p1 - p0) / np.linalg.norm(p1 - p0)
    nrm = np.array([-d[1], d[0]])
    return patch(surf, [p0 + nrm * w0, p0 + nrm * w1, p1 + nrm * w1, p1 + nrm * w0], 1, 6, lift)


def join(*parts):
    """Concatenate (verts, faces) parts."""
    off = np.cumsum([0] + [len(p[0]) for p in parts[:-1]])
    return np.vstack([p[0] for p in parts]), np.vstack([p[1] + o for p, o in zip(parts, off)])


def front_hem_y(v, hem):
    return float(np.median(v[hem][v[hem][:, 2] > AXIS_Z, 1]))


def split_front(v, f, flag, y_min):
    """Cut the front (z > AXIS_Z) along x = 0 into two panels. Seam vertices above y_min are duplicated so the panels share
    nothing there; below y_min they stay shared (the polo slit ends). `flag` (one per face) is carried over to split faces."""
    v = v.copy()
    v[np.abs(v[:, 0]) < 0.05, 0] = 0                        # snap near-seam vertices onto the plane
    sg = np.sign(v[:, 0]).astype(int)
    verts, mid, nf, nflag = list(v), {}, [], []

    def cross(a, b):                                        # new vertex where edge a-b meets x = 0
        key = (min(a, b), max(a, b))
        if key not in mid:
            mid[key] = len(verts)
            verts.append(v[a] + v[a, 0] / (v[a, 0] - v[b, 0]) * (v[b] - v[a]))
        return mid[key]

    for tri, fl in zip(f, flag):
        s = sg[tri]
        if v[tri, 2].mean() > AXIS_Z and s.min() < 0 < s.max():
            if (s == 0).any():                              # seam vertex r: one crossing edge p-q
                p, q, r = np.roll(tri, 2 - int(np.argmax(s == 0)))
                m = cross(p, q)
                new = [(p, m, r), (m, q, r)]
            else:                                           # lone vertex p on one side, q and r on the other
                p, q, r = np.roll(tri, -int(np.argmax(s == -np.sign(s.sum()))))
                m1, m2 = cross(p, q), cross(p, r)
                new = [(p, m1, m2), (m1, q, r), (m1, r, m2)]
        else:
            new = [tuple(tri)]
        nf += new
        nflag += [fl] * len(new)
    V, F = np.array(verts), np.array(nf)
    seam = np.where((V[:, 0] == 0) & (V[:, 2] > AXIS_Z) & (V[:, 1] >= y_min))[0]
    assert len(seam), "front cut found nothing to split"
    lut = np.arange(len(V))
    lut[seam] = len(V) + np.arange(len(seam))
    right = V[F][:, :, 0].sum(1) < 0                        # wearer's right (x < 0) takes the twin vertices
    F[right] = lut[F[right]]
    return np.vstack([V, V[seam]]), F, np.array(nflag)


def zone(v, f, mask, n=None):
    """Sub-mesh of the faces in `mask`, keeping the full smooth normals so zone seams stay invisible."""
    if n is None:
        n = trimesh.Trimesh(v, f, process=False).vertex_normals
    fs = f[mask]
    ref = np.unique(fs)
    remap = np.zeros(len(v), int)
    remap[ref] = np.arange(len(ref))
    return trimesh.Trimesh(v[ref], remap[fs], vertex_normals=n[ref], process=False)


def normalize_uv(u, v, pad=0.02):
    """Uniformly scale (u, v) into [pad, 1 - pad] and return the UV units per metre."""
    span = max(float(np.ptp(u)), float(np.ptp(v)), 1e-6)
    scale = (1.0 - 2.0 * pad) / span
    u_out = 0.5 + (u - 0.5 * (u.min() + u.max())) * scale
    v_out = 0.5 + (v - 0.5 * (v.min() + v.max())) * scale
    return np.column_stack([u_out, v_out]), scale


def unwrap_sleeve(mesh, side_sign):
    """Cylindrical arc-length unwrap of a sleeve with the UV seam placed cleanly along the underarm."""
    verts = mesh.vertices.copy()
    faces = mesh.faces.copy()
    normals = mesh.vertex_normals.copy()

    loops = boundary_loops(mesh)
    cuff_loop = max(loops, key=lambda l: abs(verts[l, 0].mean()))
    origin, axis = cuff_axis(verts[cuff_loop])

    up = np.array([0.0, 1.0, 0.0])
    up -= axis * np.dot(up, axis)
    up /= np.linalg.norm(up)
    fwd = np.cross(up, axis)
    if fwd[2] < 0:
        fwd = -fwd

    rel = verts - origin
    t = rel @ axis
    du = rel @ up
    df = rel @ fwd
    # Seam sits at du < 0, df = 0 (underside of sleeve); outer sleeve (du > 0) sits upright at the centre.
    theta = np.arctan2(-side_sign * df, du)

    # Duplicate seam-crossing vertices so triangles never wrap from -pi to +pi across the UV map.
    new_verts, new_norms, new_theta, new_t = list(verts), list(normals), list(theta), list(t)
    seam_twin = {}
    for fi, tri in enumerate(faces):
        th = theta[tri]
        if th.max() - th.min() > np.pi:
            updated = tri.copy()
            for k, vid in enumerate(tri):
                if theta[vid] < 0:
                    if vid not in seam_twin:
                        seam_twin[vid] = len(new_verts)
                        new_verts.append(verts[vid])
                        new_norms.append(normals[vid])
                        new_theta.append(theta[vid] + 2.0 * np.pi)
                        new_t.append(t[vid])
                    updated[k] = seam_twin[vid]
            faces[fi] = updated

    verts = np.asarray(new_verts)
    normals = np.asarray(new_norms)
    theta = np.asarray(new_theta)
    t = np.asarray(new_t)

    r_mean = float(np.median(np.hypot(du, df)))
    uv, density = normalize_uv(theta * r_mean, -t)
    out = trimesh.Trimesh(verts, faces, vertex_normals=normals, process=False)
    return out, uv, density


def unwrap_torso(mesh, is_back=False):
    """Cylindrical arc-length unwrap of front or back torso panels to avoid side-seam compression."""
    v = mesh.vertices
    # After centring in build(), torso z-axis is at z = 0.
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    if is_back:
        theta = np.arctan2(-x, -z)
    else:
        theta = np.arctan2(x, z)
    r_eff = float(np.median(np.hypot(x, z)))
    return normalize_uv(theta * r_eff, y)


def unwrap_triplanar(mesh):
    """Dominant-axis projection per triangle so collars, hoods, and strips do not collapse edge-on."""
    v = mesh.vertices
    f = mesh.faces
    fn = np.abs(mesh.face_normals)
    axis = np.argmax(fn, axis=1)  # 0 -> YZ, 1 -> XZ, 2 -> XY

    out_v = v[f].reshape(-1, 3)
    out_n = mesh.vertex_normals[f].reshape(-1, 3)
    out_f = np.arange(len(out_v)).reshape(-1, 3)
    uv = np.zeros((len(out_v), 2), dtype=float)

    for ax, cols in ((0, (2, 1)), (1, (0, 2)), (2, (0, 1))):
        mask = np.repeat(axis == ax, 3)
        if mask.any():
            uv[mask] = out_v[mask][:, cols]

    out = trimesh.Trimesh(out_v, out_f, vertex_normals=out_n, process=False)
    return out, normalize_uv(uv[:, 0], uv[:, 1])


def crew_extras(c):
    cv, cf = rib_flat(c["v"], c["f"], c["neck"])
    return {"collar": (cv, cf, "cloth")}


def jersey_extras(c):
    g = weld(c["scene"].geometry["up_LP_T_shirt_0"])      # the source's own collar
    return {"collar": (g.vertices, g.faces, "cloth")}


def polo_extras(c):
    v, neck = c["v"], c["neck"]
    cv, cf = fold_collar(v, neck)
    assert trimesh.Trimesh(cv, cf, process=False).is_winding_consistent
    top = 160.2                                           # button band over the slit; buttons come from the source (henley strip)
    bv, bf = patch(front_surface(v, c["f"]), [(-1.5, PLACKET_END), (1.5, PLACKET_END), (1.5, top), (-1.5, top)], 1, 6, 0.4)
    g = c["scene"].geometry
    return {"collar": (cv, cf, "cloth"), "placket": (bv, bf, "cloth"),
            "buttons": (g["bottom_LP_T_shirt_0"].vertices, g["bottom_LP_T_shirt_0"].faces, "button")}


def hoodie_extras(c):
    v, neck = c["v"], c["neck"]
    surf, y0 = front_surface(v, c["f"]), front_hem_y(v, c["hem"])
    hv, hf = hood_up(v, neck)
    bulge = lambda u, w: 0.8 + 0.9 * np.sin(np.pi * u) * np.sin(np.pi * w) ** 0.5
    pocket = patch(surf, [(-17, y0 + 5), (17, y0 + 5), (12, y0 + 22), (-12, y0 + 22)], 10, 4, bulge)   # kangaroo pocket
    lips, slits = [], []
    for s in (-1, 1):                                     # raised lip and dark gap along each slanted side entry
        p0, p1 = (s * 17, y0 + 5), (s * 12, y0 + 22)
        lips.append(strip(surf, p0, p1, 0, 1.0 * s, 2.0))
        slits.append(strip(surf, p0, p1, 0, -0.8 * s, 0.1))
    cords = []
    for x in (-5.0, 5.0):                                 # drawstrings hang from the ends of the hood rim down the chest
        ys = v[neck][:, 1].min() - np.linspace(0, 15, 5)
        pts = np.c_[np.full(5, x), ys, surf(np.full(5, x), ys) + 0.6]
        cords += [trimesh.creation.cylinder(0.25, segment=[a, b], sections=6) for a, b in zip(pts[:-1], pts[1:])]
    cord = trimesh.util.concatenate(cords)
    return {"hood": (hv, hf, "cloth"), "pocket": (*pocket, "cloth"), "pocket_lip": (*join(*lips), "cloth"),
            "pocket_slit": (*join(*slits), "dark"), "drawstring": (cord.vertices, cord.faces, "cloth")}


def jacket_extras(c):
    v, neck = c["v"], c["neck"]
    surf, y0 = front_surface(v, c["f"]), front_hem_y(v, c["hem"])
    cv, cf = fold_collar(v, neck)
    assert trimesh.Trimesh(cv, cf, process=False).is_winding_consistent
    top = 160.2                                           # where the source's placket starts
    bv, bf = patch(surf, [(-1.5, y0 + 0.5), (1.5, y0 + 0.5), (1.5, top), (-1.5, top)], 1, 12, 0.5)   # button band, neck to hem
    snaps = trimesh.util.concatenate([
        trimesh.creation.cylinder(0.7, 0.35, sections=12, transform=trimesh.transformations.translation_matrix(
            [0, y, float(surf(0.0, y)) + 0.7])) for y in np.linspace(top - 4, y0 + 4.5, 7)])
    out = {"collar": (cv, cf, "cloth"), "placket": (bv, bf, "cloth"), "buttons": (snaps.vertices, snaps.faces, "button")}
    slits = []
    for name, s in (("pocket_L", 1), ("pocket_R", -1)):   # slanted slash pockets near the side seams: two welt lips round a dark slit
        t, b = (s * 12.5, y0 + 26), (s * 15.0, y0 + 9)
        out[name] = (*join(strip(surf, b, t, 0.4, 1.4, 0.7), strip(surf, b, t, -1.4, -0.4, 0.7)), "cloth")
        slits.append(strip(surf, b, t, -0.4, 0.4, 0.1))
    out["pocket_slit"] = (*join(*slits), "dark")
    return out


GARMENTS = {
    "tshirt": dict(fabric="cotton", extras=crew_extras),
    "crew_neck": dict(fabric="cotton", extras=crew_extras, sleeve="long", cuff_rib=3, ridge=0.06),
    "jersey": dict(fabric="jersey", extras=jersey_extras),
    "polo": dict(fabric="cotton", extras=polo_extras, cut_front=PLACKET_END),
    "hoodie": dict(fabric="cotton", extras=hoodie_extras, sleeve="long", cuff_rib=4, hem_rib=True),
    "coach_jacket": dict(fabric="cotton", extras=jacket_extras, sleeve="long", cuff_rib=3, cut_front=-np.inf),
}


@lru_cache(maxsize=1)
def source_scene(path):
    return trimesh.load(path)


def build(a):
    G = GARMENTS[a.garment]
    size = getattr(a, "measurements", None) or (SIZE_GUIDE[a.garment][a.size] if a.size else None)
    fabric, sleeve_kind = a.fabric or G["fabric"], a.sleeve or G.get("sleeve", "short")
    scene = source_scene(a.src)
    body = weld(scene.geometry["body_LP_T_shirt_0"])
    v, f = np.array(body.vertices), np.array(body.faces)
    loops = boundary_loops(body)
    assert len(loops) == 4 and body.is_winding_consistent, "unexpected source topology"
    cuffs = [l for l in loops if abs(v[l, 0].mean()) > CUFF_X]
    neck = max(loops, key=lambda l: v[l, 1].mean())
    hem = min(loops, key=lambda l: v[l, 1].mean())
    extras = G["extras"](dict(scene=scene, v=v, f=f, neck=neck, hem=hem))
    is_sleeve = np.abs(v[f].mean(1)[:, 0]) > ARMHOLE_X     # classified before trimming, so squashed sleeve faces stay sleeve
    target = a.sleeve_length or (SHORT_SLEEVE if sleeve_kind == "short" else None)
    rib, ridge = G.get("cuff_rib", 0), G.get("ridge", 0)
    if target and (sleeve_kind == "short" or size is None):
        v = trim_sleeves(v, cuffs, target)
    if sleeve_kind == "long":
        for l in cuffs:
            nv, nf = extend_sleeve(v, l, a.sleeve_extra, rib, ridge=ridge)
            f, v = np.vstack([f, nf]), np.vstack([v, nv])
            is_sleeve = np.r_[is_sleeve, np.ones(len(nf), bool)]
    if G.get("hem_rib"):
        nv, nf = hem_rib(v, hem)
        f, v = np.vstack([f, nf]), np.vstack([v, nv])
        is_sleeve = np.r_[is_sleeve, np.zeros(len(nf), bool)]
    assert trimesh.Trimesh(v, f, process=False).is_winding_consistent and len(boundary_loops(trimesh.Trimesh(v, f, process=False))) == 4
    # Front splitting creates seam branches; preserve the cuff indices beforehand.
    fitted_cuffs = sorted(boundary_loops(trimesh.Trimesh(v, f, process=False)),
                          key=lambda loop: abs(v[loop, 0].mean()), reverse=True)[:2]
    if "cut_front" in G:                                  # two real panels
        v, f, is_sleeve = split_front(v, f, is_sleeve, G["cut_front"])
        assert trimesh.Trimesh(v, f, process=False).is_winding_consistent

    body_ids = np.unique(f[~is_sleeve])
    sleeve_ids = np.setdiff1d(np.unique(f[is_sleeve]), body_ids)
    body_width = np.ptp(v[body_ids, 0])
    body_length = np.ptp(v[body_ids, 1])
    width_scale = size["chest"] / body_width if size else a.width
    length_scale = size["length"] / body_length if size else a.length

    def tf(x):
        x = np.array(x, dtype=float)
        x[:, 0] *= width_scale
        x[:, 1] = TOP_Y + (x[:, 1] - TOP_Y) * length_scale
        return x
    tv = tf(v)
    if size and "sleeve" in size and sleeve_kind == "long":
        for loop in fitted_cuffs:
            n = cuff_axis(tv[loop])[1]
            shoulder_part = (ARMHOLE_X - SHOULDER_X) * width_scale / abs(n[0])
            fit_sleeves(tv, [loop], size["sleeve"] - shoulder_part,
                        ARMHOLE_X * width_scale, sleeve_ids)
    c = np.array([0, (tv[:, 1].min() + TOP_Y) / 2, AXIS_Z])
    fin = lambda x: (tf(x) - c) * 0.01                    # centre, cm -> m
    v = (tv - c) * 0.01

    pbr = trimesh.visual.material.PBRMaterial
    mats = {"cloth": pbr(baseColorFactor=[235, 235, 235, 255], roughnessFactor=ROUGHNESS[fabric],
                         metallicFactor=0.0, doubleSided=True),
            "button": pbr(baseColorFactor=[215, 215, 215, 255], roughnessFactor=0.4, metallicFactor=0.0),
            "dark": pbr(baseColorFactor=[110, 110, 110, 255], roughnessFactor=0.9, metallicFactor=0.0, doubleSided=True)}
    cen = v[f].mean(1)
    sleeve = is_sleeve
    zones = {"sleeve_L": sleeve & (cen[:, 0] > 0), "sleeve_R": sleeve & (cen[:, 0] < 0),   # wearer's left = +x
             "body_front": ~sleeve & (cen[:, 2] > 0), "body_back": ~sleeve & (cen[:, 2] <= 0)}
    if "cut_front" in G:                                  # left and right chest zones
        front = zones.pop("body_front")
        zones.update(body_front_L=front & (cen[:, 0] > 0), body_front_R=front & (cen[:, 0] <= 0))
    n = trimesh.Trimesh(v, f, process=False).vertex_normals
    out = trimesh.Scene()
    out.metadata = {"units": "meter", "shoulderX": SHOULDER_X * width_scale * 0.01,
                    "neckAnchor": ((np.array([0, TOP_Y, AXIS_Z]) - c) * 0.01).tolist()}
    for name, mask in zones.items():
        assert mask.any(), f"zone {name} is empty"
        m = zone(v, f, mask, n)
        if name.startswith("sleeve_"):
            m, uv, density = unwrap_sleeve(m, 1.0 if name == "sleeve_L" else -1.0)
        else:
            uv, density = unwrap_torso(m, is_back=(name == "body_back"))
        m.visual = trimesh.visual.TextureVisuals(uv=uv, material=mats["cloth"])
        out.add_geometry(m, geom_name=name, node_name=name, metadata={"uvPerMetre": density})
    for name, (ev, ef, kind) in extras.items():
        ev, ef = fin(ev), np.array(ef)
        m = zone(ev, ef, np.ones(len(ef), bool))
        m, uv, density = unwrap_triplanar(m)
        m.visual = trimesh.visual.TextureVisuals(uv=uv, material=mats[kind])
        out.add_geometry(m, geom_name=name, node_name=name, metadata={"uvPerMetre": density})
    path = Path(a.out or f"{a.garment}_{a.size or sleeve_kind}.glb")
    path.parent.mkdir(parents=True, exist_ok=True)
    out.export(str(path))
    actual_chest = np.ptp(v[body_ids, 0]) * 100
    actual_length = np.ptp(v[body_ids, 1]) * 100
    print("wrote", path, {
        "size": a.size,
        "chest_cm": round(float(actual_chest), 2),
        "length_cm": round(float(actual_length), 2),
        "fabric": fabric,
        "zones": {k: int(mask.sum()) for k, mask in zones.items()},
    })
    return path


def parse_args():
    ap = argparse.ArgumentParser()
    ap.add_argument("garment", choices=list(GARMENTS))   # add new garments to GARMENTS
    ap.add_argument("--size", choices=list(TSHIRT_SIZES), help="regular-fit size chart in centimetres")
    ap.add_argument("--all-sizes", action="store_true", help="export S, M, L, XL, and XXL")
    ap.add_argument("--output-dir", type=Path, default=Path("."), help="directory used by --all-sizes")
    ap.add_argument("--sleeve", choices=["short", "long"], help="default: long for crewneck, hoodie, and coach jacket")
    ap.add_argument("--sleeve-length", type=float, help="cm, cuff to armhole (default: 13.5 for short; long keeps the source sleeve)")
    ap.add_argument("--sleeve-extra", type=float, default=26, help="cm added to the sleeve for --sleeve long")
    ap.add_argument("--fabric", choices=list(ROUGHNESS), help="override the garment's default fabric")
    ap.add_argument("--width", type=float, default=1.0, help="manual x scale when --size is omitted")
    ap.add_argument("--length", type=float, default=1.0, help="manual body-length scale when --size is omitted")
    ap.add_argument("--src", type=Path, default=Path(__file__).resolve().parents[1] / "assets" / "t-shirt_lp.glb")
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()
    if args.all_sizes and args.size:
        ap.error("--all-sizes cannot be combined with --size")
    if args.all_sizes and args.out:
        ap.error("--all-sizes uses --output-dir instead of --out")
    if not args.src.is_file():
        ap.error(f"source GLB not found: {args.src}")
    return args


def main():
    args = parse_args()
    if args.all_sizes:
        for size in SIZE_GUIDE[args.garment]:
            values = vars(args).copy()
            values["size"] = size
            values["out"] = args.output_dir / f"{args.garment.replace('_', '-')}_{size}.glb"
            build(argparse.Namespace(**values))
    else:
        if args.size and args.out is None and args.output_dir != Path("."):
            args.out = args.output_dir / f"{args.garment}_{args.size}.glb"
        build(args)


if __name__ == "__main__":
    main()

"""Automatic checks for a jewellery chain saved as a GLB.

The checker never looks at the generator's code. It gets two things: the file,
and the brief (what was ordered). Everything else is measured from the mesh.

Each check returns (passed, one plain sentence with the measured number).
"""
import json
from pathlib import Path

import fcl
import numpy as np
import trimesh

MM = 1000.0                     # glTF is in metres, jewellers think in millimetres


class Part:
    """One moving part: its metal, its stones and its hinge."""

    def __init__(self, name, frame):
        self.name, self.frame = name, frame
        self.metal, self.stones = None, []

    @property
    def hinge(self):
        return self.frame[:3, 3]

    @property
    def across(self):           # direction of the hinge pin
        return unit(self.frame[:3, 1])


def unit(v):
    return v / np.linalg.norm(v)


def load(path):
    """Read a GLB into an ordered list of parts, in millimetres."""
    scene = trimesh.load(path, process=False)
    parts, graph = {}, scene.graph
    for node in graph.nodes_geometry:
        world, geom = graph[node]
        owner = graph.transforms.parents[node]
        if owner not in parts:
            frame = graph[owner][0].copy()
            frame[:3, 3] *= MM
            parts[owner] = Part(owner, frame)
        mesh = scene.geometry[geom].copy()
        mesh.apply_transform(world)
        mesh.apply_scale(MM)
        mesh.merge_vertices(merge_norm=True, merge_tex=True)
        if node.endswith("_metal"):
            parts[owner].metal = mesh
        else:
            parts[owner].stones.append(mesh)
    order = lambda p: (0, "") if p.name == "Head" else (2, "") if p.name == "Tail" else (1, p.name)
    return sorted(parts.values(), key=order)


# ---------------------------------------------------------------- helpers

def bvh(mesh, pose=None):
    m = fcl.BVHModel()
    m.beginModel(len(mesh.vertices), len(mesh.faces))
    m.addSubModel(np.asarray(mesh.vertices), np.asarray(mesh.faces))
    m.endModel()
    t = fcl.Transform() if pose is None else fcl.Transform(pose[:3, :3], pose[:3, 3])
    return fcl.CollisionObject(m, t)


def gap(a, b):
    """Shortest distance between two surfaces. Zero means they touch or cross."""
    if fcl.collide(a, b, fcl.CollisionRequest(), fcl.CollisionResult()):
        return 0.0
    return fcl.distance(a, b, fcl.DistanceRequest(), fcl.DistanceResult())


def turn(point, axis, degrees):
    """Rotation about a line in space, as a 4 x 4 matrix."""
    return trimesh.transformations.rotation_matrix(np.radians(degrees), axis, point)


def names(found, limit=3):
    return ", ".join(found[:limit]) + (f" and {len(found) - limit} more" if len(found) > limit else "")


# ----------------------------------------------------------------- checks

def size(parts, brief):
    """Does it fit the wrist that was ordered?"""
    pts = np.vstack([p.metal.vertices for p in parts])
    axis = unit(np.mean([p.across for p in parts], axis=0))
    u = unit(np.cross(axis, [0.3, 0.5, 0.8]))
    v = np.cross(axis, u)
    mid = np.mean([p.hinge for p in parts], axis=0)
    flat = np.c_[(pts - mid) @ u, (pts - mid) @ v]
    # Look out from the middle in 360 directions and note the first metal.
    where = ((np.arctan2(flat[:, 1], flat[:, 0]) + np.pi) / (2 * np.pi) * 360).astype(int) % 360
    dist = np.hypot(*flat.T)
    first = np.full(360, np.inf)
    np.minimum.at(first, where, dist)
    # Settle each direction on the lowest metal within one link either side,
    # because skin rests on the high spots and does not follow every groove.
    first = np.min([np.roll(first, k) for k in range(-9, 10)], axis=0)
    ok = np.isfinite(first)
    ang = (np.arange(360)[ok] + 0.5) / 360 * 2 * np.pi - np.pi
    ring = np.c_[np.cos(ang), np.sin(ang)] * first[ok, None]
    inside = np.linalg.norm(np.roll(ring, -1, 0) - ring, axis=1).sum()
    want = brief["inside"]
    return abs(inside - want) <= 4.0, f"Measures {inside:,.0f} mm around the inside, ordered {want:.0f} mm."


def closed(parts, brief):
    """No holes. Metal poured into an open mesh is not a solid."""
    bad = [p.name for p in parts if not p.metal.is_watertight]
    return not bad, f"Open edges in {names(bad)}." if bad else f"All {len(parts)} parts are closed."


def normals(parts, brief):
    """Every separate shell must face outwards (positive volume)."""
    bad = []
    for p in parts:
        if any(s.is_watertight and s.volume < 0 for s in p.metal.split(only_watertight=False)):
            bad.append(p.name)
    return not bad, f"Faces point inwards in {names(bad)}." if bad else "All faces point outwards."


def clearance(parts, brief, least=0.08):
    """Neighbours must not touch, now or while the chain opens and closes."""
    worst, who = np.inf, ""
    for a, b in zip(parts, parts[1:]):
        fixed = bvh(a.metal)
        for deg in (0, -6, 6, 12):
            g = gap(fixed, bvh(b.metal, turn(b.hinge, b.across, deg)))
            if g < worst:
                worst, who = g, f"{a.name} and {b.name}" + (f" when bent {deg:+d} degrees" if deg else "")
    if worst < least:
        return False, f"{who} are {worst:.2f} mm apart, need {least} mm."
    return True, f"Tightest gap while bending is {worst:.2f} mm."


def hinges(parts, brief, tolerance=0.05):
    """The ring of each part must sit round the pin of the part before it."""
    worst, who = 0.0, ""
    for a, b in zip(parts, parts[1:]):
        # Cut both parts with a plane through the middle of the hinge and
        # compare the centre of the pin with the centre of the ring's hole.
        pin = section_centre(a.metal, b.hinge, b.across, smallest=True)
        hole = section_centre(b.metal, b.hinge, b.across, smallest=True)
        off = np.inf if pin is None or hole is None else np.linalg.norm(pin - hole)
        if off > worst:
            worst, who = off, b.name
    if worst > tolerance:
        far = "not on its pin at all" if not np.isfinite(worst) else f"{worst:.2f} mm off its pin"
        return False, f"{who} is {far}."
    return True, f"Every ring is centred on its pin within {max(worst, 0.01):.2f} mm."


def section_centre(mesh, point, axis, smallest):
    cut = mesh.section(plane_origin=point, plane_normal=axis)
    if cut is None:
        return None
    best = None
    for loop in cut.discrete:
        reach = np.linalg.norm(loop - point, axis=1).max()
        if reach < 1.0 and (best is None or reach < best[0]):
            best = (reach, (loop.min(0) + loop.max(0)) / 2)
    return None if best is None else best[1]


def stones(parts, brief, loose=0.10):
    """Right number of stones, each one resting in its setting and not cut by it."""
    count = sum(len(p.stones) for p in parts)
    if count != brief["stones"]:
        return False, f"{count} stones, ordered {brief['stones']}."
    worst = 0.0
    for p in parts:
        metal = bvh(p.metal)
        for s in p.stones:
            # Push the stone up by the play we allow. If nothing stops it, it is loose.
            g = gap(metal, bvh(s))
            if g == 0.0:
                return False, f"Metal cuts into a stone in {p.name}."
            up = unit(p.frame[:3, 2])
            lift = np.eye(4)
            lift[:3, 3] = up * loose * 2.5
            if gap(metal, bvh(s, lift)) > 0 or g > loose:
                return False, f"A stone in {p.name} is loose, {g:.2f} mm from its setting."
            worst = max(worst, g)
    return True, f"All {count} stones are held, largest play {worst:.2f} mm."


def thickness(parts, brief, least=0.6, seed=7):
    """Metal thinner than this may not fill in casting, or will bend in wear."""
    rng = np.random.default_rng(seed)
    worst, who = np.inf, ""
    seen = {}
    for p in parts:
        key = (len(p.metal.vertices), round(float(p.metal.area), 2))
        if key not in seen:                         # equal links are measured once
            seen[key] = np.percentile(np.concatenate([walls(s, rng) for s in p.metal.split()]), 1.0) if p.metal.is_watertight else np.inf
        if seen[key] < worst:
            worst, who = seen[key], p.name
    if worst < least:
        return False, f"{who} is only {worst:.2f} mm thick in places, need {least} mm."
    return True, f"Thinnest metal is {worst:.2f} mm."


def walls(solid, rng):
    """Stand on the surface, look straight in, and measure to the far side."""
    pts, face = trimesh.sample.sample_surface(solid, min(4000, max(60, int(solid.area * 6))), seed=int(rng.integers(1 << 30)))
    n = solid.face_normals[face]
    hits, ray, _ = solid.ray.intersects_location(pts - n * 1e-3, -n, multiple_hits=False)
    d = np.linalg.norm(hits - pts[ray], axis=1)
    # Near a rounded edge the far side is not opposite, so it says nothing about wall thickness.
    far = solid.face_normals[solid.ray.intersects_first(pts - n * 1e-3, -n)[ray]]
    flat = np.einsum("ij,ij->i", far, -n[ray]) > 0.8
    return d[flat]


ALL = {f.__name__: f for f in (size, closed, normals, hinges, clearance, stones, thickness)}


def inspect(path):
    """Run everything on one file. The brief sits next to it as .json."""
    path = Path(path)
    brief = json.loads(path.with_suffix(".json").read_text())
    parts = load(path)
    report = {}
    for name, check in ALL.items():
        try:
            ok, note = check(parts, brief)
        except Exception as err:                    # a checker must never pass by crashing
            ok, note = False, f"Could not be measured ({type(err).__name__}: {err})."
        report[name] = {"ok": bool(ok), "note": note}
    return report

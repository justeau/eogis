#!/usr/bin/env python3
"""
Boundary data of the map templates ("colour-in maps"), made light enough to ship with the site.

Sources (download them next to this script's output folder, see deploy notes in PLAN.md):
  ne_50m_admin_0_countries.geojson   Natural Earth 1:50m, public domain
      https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
  regions-version-simplifiee.geojson, departements-version-simplifiee.geojson
      https://github.com/gregoiredavid/france-geojson (from IGN ADMIN EXPRESS, Licence Ouverte Etalab)

Usage: python3 -I scripts/build-boundaries.py <folder with the 3 files> src/templates/data
Geometry is simplified (Douglas-Peucker) and coordinates rounded; only a few attributes are kept.
"""
import json
import math
import sys
from pathlib import Path


def dp(points, tol):
    """Douglas-Peucker on a list of [x, y]."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = points[a]
        bx, by = points[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy)
        best, idx = -1.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / norm if norm else math.hypot(px - ax, py - ay)
            if d > best:
                best, idx = d, i
        if best > tol and idx > 0:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(points, keep) if k]


def ring_area(r):
    return abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) / 2


def simplify(geom, tol, digits, min_area):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    out = []
    for poly in polys:
        rings = []
        for i, ring in enumerate(poly):
            s = [[round(x, digits), round(y, digits)] for x, y in dp(ring, tol)]
            dedup = [p for j, p in enumerate(s) if j == 0 or p != s[j - 1]]
            if len(dedup) < 4 or (i == 0 and ring_area(dedup) < min_area):
                if i == 0:
                    break
                continue
            rings.append(dedup)
        if rings:
            out.append(rings)
    if not out:
        # Tiny country or island: keep its largest polygon, only rounded, so that no feature is lost.
        best = max(polys, key=lambda poly: ring_area(poly[0]))
        ring = [[round(x, digits + 1), round(y, digits + 1)] for x, y in best[0]]
        return {"type": "Polygon", "coordinates": [ring]}
    return {"type": "Polygon", "coordinates": out[0]} if len(out) == 1 else {"type": "MultiPolygon", "coordinates": out}


def write(path, features):
    path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{path}: {len(features)} features, {path.stat().st_size // 1024} KB")


def main(src, dst):
    src, dst = Path(src), Path(dst)
    dst.mkdir(parents=True, exist_ok=True)

    world = json.loads((src / "ne_50m_admin_0_countries.geojson").read_text(encoding="utf-8"))
    countries = []
    for f in world["features"]:
        p = f["properties"]
        g = simplify(f["geometry"], 0.08, 2, 0.02)
        if not g:
            continue
        iso2 = p.get("ISO_A2_EH") if p.get("ISO_A2_EH") not in (None, "-99") else ""
        iso3 = p.get("ISO_A3_EH") if p.get("ISO_A3_EH") not in (None, "-99") else ""
        countries.append({
            "type": "Feature",
            "properties": {
                "name_fr": p.get("NAME_FR") or p.get("NAME"),
                "name_en": p.get("NAME_EN") or p.get("NAME"),
                "iso2": iso2,
                "iso3": iso3,
                "continent": p.get("CONTINENT"),
                "population": int(p["POP_EST"]) if p.get("POP_EST") else None,
                "population_year": int(p["POP_YEAR"]) if p.get("POP_YEAR") else None,
            },
            "geometry": g,
        })
    countries.sort(key=lambda f: f["properties"]["name_en"])
    write(dst / "countries.json", countries)

    for name, out, tol in [("regions-version-simplifiee.geojson", "fr-regions.json", 0.004), ("departements-version-simplifiee.geojson", "fr-departements.json", 0.004)]:
        data = json.loads((src / name).read_text(encoding="utf-8"))
        feats = []
        for f in data["features"]:
            g = simplify(f["geometry"], tol, 4, 0.0005)
            if g:
                feats.append({"type": "Feature", "properties": {"code": f["properties"]["code"], "nom": f["properties"]["nom"]}, "geometry": g})
        feats.sort(key=lambda f: f["properties"]["code"])
        write(dst / out, feats)


if __name__ == "__main__":
    main(*sys.argv[1:3])

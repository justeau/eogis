#!/usr/bin/env python3
"""
Boundary data of the map templates ("colour-in maps"), made light enough to ship with the site.

Sources (download them into one folder):
  ne_50m_admin_0_countries.geojson   Natural Earth 1:50m, public domain
      https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
  regions-version-simplifiee.geojson, departements-version-simplifiee.geojson
      https://github.com/gregoiredavid/france-geojson (from IGN ADMIN EXPRESS, Licence Ouverte Etalab)

  ne_10m_admin_1_states_provinces.geojson, ne_50m_populated_places_simple.geojson
      Natural Earth (public domain), same repository: states, provinces and regions of every
      country, and capitals.
  zone.tab: the IANA time zone database (public domain), /usr/share/zoneinfo/zone.tab on Linux.

Usage: python3 -I scripts/build-boundaries.py <folder with the source files> src/templates/data public/boundaries
The first 3 files make countries.json, fr-regions.json and fr-departements.json (skipped when absent);
the others make places.json (countries: continent, extent, capital; time zones) and one file of
states/provinces per country in public/boundaries/ (loaded only when that country is chosen).
Geometry is simplified (Douglas-Peucker) and coordinates rounded; only a few attributes are kept.
"""
import json
import math
import re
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


# Continents of the template filter; Natural Earth's "Seven seas" and Antarctica are placed by hand.
CONTINENT = {"Africa": "africa", "Europe": "europe", "Asia": "asia", "Oceania": "oceania", "North America": "americas", "South America": "americas"}
CONTINENT_BY_ISO = {"IO": "asia", "MV": "asia", "MU": "africa", "SC": "africa", "SH": "africa", "TF": "africa", "HM": "oceania", "GS": "americas", "AQ": "oceania"}


def bbox(geom):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    xs = [x for poly in polys for x, _ in poly[0]]
    ys = [y for poly in polys for _, y in poly[0]]
    return [min(xs), min(ys), max(xs), max(ys)]


def main_bbox(geom):
    """Extent of the country without its far-away islands: polygons at least 2 % of the largest, near it."""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    biggest = max(polys, key=lambda p: ring_area(p[0]))
    bx = bbox({"type": "Polygon", "coordinates": biggest})
    span = max(bx[2] - bx[0], bx[3] - bx[1], 1)
    keep = [p for p in polys if ring_area(p[0]) >= ring_area(biggest[0]) * 0.02]
    out = list(bx)
    for p in keep:
        b = bbox({"type": "Polygon", "coordinates": p})
        if b[0] > bx[2] + span or b[2] < bx[0] - span or b[1] > bx[3] + span or b[3] < bx[1] - span:
            continue
        out = [min(out[0], b[0]), min(out[1], b[1]), max(out[2], b[2]), max(out[3], b[3])]
    return [round(v, 2) for v in out]


def places(src, data_dir, admin1_dir):
    countries = json.loads((data_dir / "countries.json").read_text(encoding="utf-8"))["features"]
    caps = {}
    for f in json.loads((src / "ne_50m_populated_places_simple.geojson").read_text(encoding="utf-8"))["features"]:
        p = f["properties"]
        if p["featurecla"].startswith("Admin-0 capital") and p["iso_a2"] not in ("-99", None):
            # Several capitals (e.g. administrative and legislative): the most populous.
            if p["iso_a2"] not in caps or p["pop_max"] > caps[p["iso_a2"]][2]:
                caps[p["iso_a2"]] = [round(p["longitude"], 3), round(p["latitude"], 3), p["pop_max"]]

    admin1 = {}
    for f in json.loads((src / "ne_10m_admin_1_states_provinces.geojson").read_text(encoding="utf-8"))["features"]:
        iso = f["properties"]["iso_a2"]
        if iso and iso != "-1":
            admin1.setdefault(iso, []).append(f)

    index = {}
    admin1_dir.mkdir(parents=True, exist_ok=True)
    total = 0
    for f in countries:
        p = f["properties"]
        iso = p["iso2"]
        if not iso:
            continue
        # Natural Earth gives a few territories their country's code: keep the largest land.
        polys = f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]]
        area = max(ring_area(poly[0]) for poly in polys)
        if iso in index and index[iso]["_area"] >= area:
            continue
        entry = {
            "fr": p["name_fr"],
            "en": p["name_en"],
            "continent": CONTINENT_BY_ISO.get(iso) or CONTINENT.get(p["continent"]),
            "bbox": main_bbox(f["geometry"]),
            "_area": area,
        }
        if iso in caps:
            entry["capital"] = caps[iso][:2]
        feats = admin1.get(iso, [])
        # France has its own sets (IGN): regions and departments of mainland France.
        if len(feats) >= 2 and iso != "FR":
            b = entry["bbox"]
            span = max(b[2] - b[0], b[3] - b[1])
            tol = max(span / 600, 0.002)
            digits = 3 if span > 2 else 4
            out = []
            for a in feats:
                ap = a["properties"]
                g = simplify(a["geometry"], tol, digits, (tol * 4) ** 2)
                if not g:
                    continue
                out.append({
                    "type": "Feature",
                    "properties": {
                        "code": ap["iso_3166_2"] if ap["iso_3166_2"] and not ap["iso_3166_2"].endswith("~") else ap["adm1_code"],
                        "name_fr": ap.get("name_fr") or ap["name"],
                        "name_en": ap.get("name_en") or ap["name"],
                        "name_local": ap.get("name_local") or ap["name"],
                        "type_en": ap.get("type_en") or "",
                    },
                    "geometry": g,
                })
            out.sort(key=lambda x: x["properties"]["name_en"] or "")
            path = admin1_dir / f"{iso}.json"
            path.write_text(json.dumps({"type": "FeatureCollection", "source": "Natural Earth (public domain), naturalearthdata.com", "features": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            total += path.stat().st_size
            entry["regions"] = len(out)
        index[iso] = entry
    for entry in index.values():
        del entry["_area"]
    entry = index.get("FR")
    if entry:
        entry["regions"] = 13

    zones = {}
    for line in Path("/usr/share/zoneinfo/zone.tab" if not (src / "zone.tab").exists() else src / "zone.tab").read_text(encoding="utf-8").splitlines():
        if line.startswith("#") or not line.strip():
            continue
        code, coords, tz = line.split("\t")[:3]
        m = re.match(r"([+-]\d{2})(\d{2})(\d{2})?([+-]\d{3})(\d{2})(\d{2})?", coords)
        sign = lambda v: -1 if v.startswith("-") else 1
        lat = int(m[1]) + sign(m[1]) * (int(m[2]) / 60 + int(m[3] or 0) / 3600)
        lon = int(m[4]) + sign(m[4]) * (int(m[5]) / 60 + int(m[6] or 0) / 3600)
        if code in index:
            zones[tz] = [code, round(lon, 3), round(lat, 3)]
    out = {"countries": dict(sorted(index.items())), "zones": zones}
    path = data_dir / "places.json"
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{path}: {len(index)} countries, {len(zones)} time zones, {path.stat().st_size // 1024} KB")
    print(f"{admin1_dir}: {sum(1 for _ in admin1_dir.glob('*.json'))} countries, {total // 1024} KB")


def main(src, dst, admin1=None):
    src, dst = Path(src), Path(dst)
    dst.mkdir(parents=True, exist_ok=True)

    if not (src / "ne_50m_admin_0_countries.geojson").exists():
        places(src, dst, Path(admin1 or "public/boundaries"))
        return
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
    places(src, dst, Path(admin1 or "public/boundaries"))


if __name__ == "__main__":
    main(*sys.argv[1:4])

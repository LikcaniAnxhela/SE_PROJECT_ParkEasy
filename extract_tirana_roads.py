import json
import osmium

PBF_FILE = "albania-261218.osm.pbf"
OUTPUT_FILE = "tirana_roads.geojson"

# Tirana extraction area
MIN_LON, MAX_LON = 19.70, 19.92
MIN_LAT, MAX_LAT = 41.22, 41.40


class RoadHandler(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.roads = []

    def way(self, way):
        tags = way.tags

        if not tags.get("highway") or not tags.get("name"):
            return

        coordinates = []

        try:
            for node in way.nodes:
                lon = node.lon
                lat = node.lat

                if lon is None or lat is None:
                    return

                coordinates.append([lon, lat])
        except (osmium.InvalidLocationError, RuntimeError):
            return

        if len(coordinates) < 2:
            return

        # Keep roads that have at least one node in the Tirana area.
        if not any(
            MIN_LON <= lon <= MAX_LON
            and MIN_LAT <= lat <= MAX_LAT
            for lon, lat in coordinates
        ):
            return

        self.roads.append({
            "type": "Feature",
            "properties": {
                "name": tags.get("name"),
                "highway": tags.get("highway")
            },
            "geometry": {
                "type": "LineString",
                "coordinates": coordinates
            }
        })


handler = RoadHandler()

print("Reading Albania OSM data. Please wait...")
handler.apply_file(PBF_FILE, locations=True)

geojson = {
    "type": "FeatureCollection",
    "features": handler.roads
}

with open(OUTPUT_FILE, "w", encoding="utf-8") as file:
    json.dump(geojson, file, ensure_ascii=False)

print(f"Extracted {len(handler.roads)} named roads.")
print(f"Saved to {OUTPUT_FILE}")
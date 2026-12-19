import json
import math

PARKING_FILE = "tirana_parking.geojson"
ROADS_FILE = "tirana_roads.geojson"
OUTPUT_FILE = "parking_road_matches.json"

MAX_DISTANCE_METERS = 80
REFERENCE_LATITUDE = 41.3275

METERS_PER_DEGREE_LAT = 111320
METERS_PER_DEGREE_LON = (
    111320 * math.cos(math.radians(REFERENCE_LATITUDE))
)


def project(lon, lat):
    return (
        lon * METERS_PER_DEGREE_LON,
        lat * METERS_PER_DEGREE_LAT
    )


def distance_to_segment(point, start, end):
    px, py = point
    ax, ay = start
    bx, by = end

    dx = bx - ax
    dy = by - ay

    length_squared = dx * dx + dy * dy

    if length_squared == 0:
        return math.hypot(px - ax, py - ay)

    t = (
        (px - ax) * dx + (py - ay) * dy
    ) / length_squared

    t = max(0, min(1, t))

    nearest_x = ax + t * dx
    nearest_y = ay + t * dy

    return math.hypot(
        px - nearest_x,
        py - nearest_y
    )


print("Loading parking locations...")

with open(PARKING_FILE, encoding="utf-8") as file:
    parking_data = json.load(file)

print("Loading named roads...")

with open(ROADS_FILE, encoding="utf-8") as file:
    roads_data = json.load(file)

roads = []

for feature in roads_data["features"]:
    name = feature["properties"].get("name")
    coordinates = feature["geometry"]["coordinates"]

    if not name or len(coordinates) < 2:
        continue

    projected = [
        project(lon, lat)
        for lon, lat in coordinates
    ]

    roads.append((name, projected))

matches = {}
matched_count = 0
unmatched_count = 0

print("Matching parking locations to roads...")

for parking in parking_data["features"]:
    properties = parking.get("properties", {})
    coordinates = parking["geometry"]["coordinates"]

    parking_id = (
        properties.get("@id")
        or parking.get("id")
    )

    point = project(coordinates[0], coordinates[1])

    best_name = None
    best_distance = float("inf")

    for road_name, road_points in roads:
        for index in range(len(road_points) - 1):
            distance = distance_to_segment(
                point,
                road_points[index],
                road_points[index + 1]
            )

            if distance < best_distance:
                best_distance = distance
                best_name = road_name

    if best_name and best_distance <= MAX_DISTANCE_METERS:
        matches[parking_id] = {
            "street": best_name,
            "streetDistanceMeters": round(best_distance, 1)
        }
        matched_count += 1
    else:
        matches[parking_id] = {
            "street": None,
            "streetDistanceMeters": None
        }
        unmatched_count += 1

with open(OUTPUT_FILE, "w", encoding="utf-8") as file:
    json.dump(matches, file, ensure_ascii=False, indent=2)

print("Matching complete.")
print("Matched:", matched_count)
print("Unmatched:", unmatched_count)
print("Saved:", OUTPUT_FILE)
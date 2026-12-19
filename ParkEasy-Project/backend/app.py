
from flask import Flask, jsonify, request, send_from_directory
from pathlib import Path
from urllib.parse import urlparse, unquote, urlencode
from urllib.request import Request, urlopen
import json
import math
import os
import threading
import time

import pg8000.dbapi
from dotenv import load_dotenv


FRONTEND_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..")
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]

load_dotenv(PROJECT_ROOT / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")

app = Flask(
    __name__,
    static_folder=FRONTEND_DIR,
    static_url_path=""
)

CACHE_DURATION = 300
SEARCH_RADIUS_METERS = 1500
MAX_SEARCH_RESULTS = 30

ROAD_MATCHES_FILE = PROJECT_ROOT / "parking_road_matches.json"

parking_cache = {
    "data": None,
    "updated_at": 0
}

geocode_cache = {}
geocode_lock = threading.Lock()
last_geocode_request = 0

_road_matches_cache = None


def get_database_connection():
    if not DATABASE_URL:
        raise ValueError("DATABASE_URL is missing from .env")

    url = urlparse(DATABASE_URL)

    return pg8000.dbapi.connect(
        host=url.hostname,
        port=url.port or 5432,
        database=url.path.lstrip("/"),
        user=unquote(url.username),
        password=unquote(url.password),
        ssl_context=True,
        timeout=15
    )


def load_road_matches():
    global _road_matches_cache

    if _road_matches_cache is not None:
        return _road_matches_cache

    try:
        with open(
            ROAD_MATCHES_FILE,
            "r",
            encoding="utf-8"
        ) as file:
            raw_matches = json.load(file)

        _road_matches_cache = {}

        for osm_id, match in raw_matches.items():
            full_id = str(osm_id).strip()
            numeric_id = full_id.split("/")[-1]

            # Keep both ID formats for reliable matching.
            _road_matches_cache[full_id] = match
            _road_matches_cache[numeric_id] = match

        print(
            f"Loaded {len(raw_matches)} parking road matches."
        )

    except (OSError, json.JSONDecodeError) as error:
        app.logger.warning(
            "Could not load parking road matches: %s",
            error
        )
        _road_matches_cache = {}

    return _road_matches_cache


def get_parking_street(osm_id):
    if not osm_id:
        return None

    matches = load_road_matches()

    full_id = str(osm_id).strip()

    # First try the complete OSM ID.
    match = matches.get(full_id)

    # Then try the numeric ID.
    if not match:
        normalized_id = full_id.split("/")[-1]
        match = matches.get(normalized_id)

    if not match:
        return None

    return match.get("street")


def get_local_parking_locations():
    geojson_path = PROJECT_ROOT / "tirana_parking.geojson"

    if not geojson_path.exists():
        raise FileNotFoundError(
            f"Parking GeoJSON file not found: {geojson_path}"
        )

    with open(
        geojson_path,
        "r",
        encoding="utf-8"
    ) as file:
        data = json.load(file)

    locations = []

    for index, feature in enumerate(
        data.get("features", []),
        start=1
    ):
        geometry = feature.get("geometry") or {}
        properties = feature.get("properties") or {}

        if geometry.get("type") != "Point":
            continue

        coordinates = geometry.get("coordinates") or []

        if len(coordinates) < 2:
            continue

        longitude = coordinates[0]
        latitude = coordinates[1]

        if longitude is None or latitude is None:
            continue

        osm_id = properties.get("@id") or feature.get("id")

        locations.append({
            "id": feature.get("id") or index,
            "osmId": osm_id,
            "name": properties.get("name") or "Unnamed parking",
            "area": "Tirana",
            "street": get_parking_street(osm_id),
            "latitude": float(latitude),
            "longitude": float(longitude),
            "parkingType": properties.get("parking"),
            "access": properties.get("access"),
            "capacity": properties.get("capacity"),
            "available": None,
            "reportedAt": None
        })

    if not locations:
        raise ValueError(
            "No valid parking locations found in GeoJSON."
        )

    print(
        f"Loaded {len(locations)} parking locations from local GeoJSON."
    )

    return locations


def get_parking_locations():
    connection = None
    cursor = None

    try:
        connection = get_database_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT
                id,
                osm_id,
                name,
                latitude,
                longitude,
                parking_type,
                access
            FROM parking_locations
            ORDER BY id;
        """)

        rows = cursor.fetchall()

        if rows:
            locations = []

            for row in rows:
                osm_id = row[1]

                locations.append({
                    "id": row[0],
                    "osmId": osm_id,
                    "name": row[2] or "Unnamed parking",
                    "area": "Tirana",
                    "street": get_parking_street(osm_id),
                    "latitude": float(row[3]),
                    "longitude": float(row[4]),
                    "parkingType": row[5],
                    "access": row[6],
                    "capacity": None,
                    "available": None,
                    "reportedAt": None
                })

            print(
                f"Loaded {len(locations)} parking locations from Neon."
            )

            return locations

        print(
            "Neon returned no parking locations. Using local GeoJSON."
        )

    except Exception as error:
        app.logger.warning(
            "Neon database unavailable. Using local GeoJSON. Error: %s",
            error
        )

    finally:
        if cursor:
            try:
                cursor.close()
            except Exception:
                pass

        if connection:
            try:
                connection.close()
            except Exception:
                pass

    return get_local_parking_locations()


def get_cached_parking_locations():
    current_time = time.monotonic()

    if (
        parking_cache["data"] is not None
        and current_time - parking_cache["updated_at"] < CACHE_DURATION
    ):
        return parking_cache["data"]

    locations = get_parking_locations()

    parking_cache["data"] = locations
    parking_cache["updated_at"] = current_time

    return locations


def calculate_distance(lat1, lon1, lat2, lon2):
    earth_radius = 6371000

    lat1 = math.radians(lat1)
    lon1 = math.radians(lon1)
    lat2 = math.radians(lat2)
    lon2 = math.radians(lon2)

    difference_lat = lat2 - lat1
    difference_lon = lon2 - lon1

    value = (
        math.sin(difference_lat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(difference_lon / 2) ** 2
    )

    return earth_radius * 2 * math.atan2(
        math.sqrt(value),
        math.sqrt(1 - value)
    )


def geocode_location(query):
    global last_geocode_request

    normalized_query = query.strip().lower()

    if normalized_query in geocode_cache:
        return geocode_cache[normalized_query]

    search_query = f"{query}, Tirana, Albania"

    parameters = urlencode({
        "q": search_query,
        "format": "jsonv2",
        "limit": 1,
        "countrycodes": "al",
        "viewbox": "19.70,41.40,19.90,41.25",
        "bounded": 1
    })

    url = (
        "https://nominatim.openstreetmap.org/search?"
        + parameters
    )

    headers = {
        "User-Agent": "ParkEasy/1.0 (student parking discovery project)"
    }

    with geocode_lock:
        wait_time = 1.1 - (
            time.monotonic() - last_geocode_request
        )

        if wait_time > 0:
            time.sleep(wait_time)

        request_object = Request(url, headers=headers)

        try:
            with urlopen(request_object, timeout=12) as response:
                results = json.loads(
                    response.read().decode("utf-8")
                )

        finally:
            last_geocode_request = time.monotonic()

    if not results:
        return None

    location = {
        "latitude": float(results[0]["lat"]),
        "longitude": float(results[0]["lon"]),
        "displayName": results[0].get(
            "display_name",
            search_query
        )
    }

    geocode_cache[normalized_query] = location

    return location


@app.route("/")
def home():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/api/parking-spaces")
def parking_spaces():
    try:
        return jsonify(get_cached_parking_locations())

    except Exception:
        app.logger.exception(
            "Could not retrieve parking locations"
        )

        if parking_cache["data"] is not None:
            return jsonify(parking_cache["data"])

        return jsonify({
            "error": "Could not load parking locations."
        }), 503


@app.route("/api/search")
def search_parking():
    query = request.args.get("query", "").strip()

    if len(query) < 3:
        return jsonify({
            "error": "Please enter at least three characters."
        }), 400

    try:
        searched_location = geocode_location(query)

        if searched_location is None:
            return jsonify({
                "error": "We could not find that street in Tirana."
            }), 404

        parking_locations = get_cached_parking_locations()

        nearby_locations = []

        for parking in parking_locations:
            distance = calculate_distance(
                searched_location["latitude"],
                searched_location["longitude"],
                parking["latitude"],
                parking["longitude"]
            )

            if distance <= SEARCH_RADIUS_METERS:
                result = parking.copy()
                result["distanceMeters"] = round(distance)
                result["distanceKm"] = round(distance / 1000, 2)

                nearby_locations.append(result)

        nearby_locations.sort(
            key=lambda parking: parking["distanceMeters"]
        )

        nearby_locations = nearby_locations[:MAX_SEARCH_RESULTS]

        return jsonify({
            "query": query,
            "matchedLocation": searched_location["displayName"],
            "searchLatitude": searched_location["latitude"],
            "searchLongitude": searched_location["longitude"],
            "radiusMeters": SEARCH_RADIUS_METERS,
            "count": len(nearby_locations),
            "results": nearby_locations
        })

    except Exception:
        app.logger.exception("Street parking search failed")

        return jsonify({
            "error": "Street search failed. Please try again."
        }), 500


if __name__ == "__main__":
    app.run(debug=False)


from flask import Flask, jsonify, send_from_directory
from pathlib import Path
from urllib.parse import urlparse, unquote
import os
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

# Keep database results in memory for five minutes.
parking_cache = {
    "data": None,
    "updated_at": 0
}

CACHE_DURATION = 300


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

        locations = []

        for row in rows:
            locations.append({
                "id": row[0],
                "osmId": row[1],
                "name": row[2] or f"Parking location {row[0]}",
                "area": "Tirana",
                "latitude": float(row[3]),
                "longitude": float(row[4]),
                "parkingType": row[5],
                "access": row[6],
                "capacity": None,
                "available": None,
                "reportedAt": None
            })

        return locations

    finally:
        if cursor:
            cursor.close()

        if connection:
            connection.close()


@app.route("/")
def home():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/api/parking-spaces")
def parking_spaces():

    current_time = time.monotonic()

    # Use cached data when it is still fresh.
    if (
        parking_cache["data"] is not None
        and current_time - parking_cache["updated_at"] < CACHE_DURATION
    ):
        return jsonify(parking_cache["data"])

    try:
        locations = get_parking_locations()

        parking_cache["data"] = locations
        parking_cache["updated_at"] = current_time

        return jsonify(locations)

    except Exception:
        app.logger.exception("Could not retrieve parking locations")

        # Keep serving the last successful data if Neon is temporarily unavailable.
        if parking_cache["data"] is not None:
            return jsonify(parking_cache["data"])

        return jsonify({
            "error": "Could not load parking locations from the database."
        }), 503


if __name__ == "__main__":
    app.run(debug=False)

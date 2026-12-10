
from flask import Flask, jsonify, send_from_directory
from pathlib import Path
from urllib.parse import urlparse, unquote
import os

import pg8000.dbapi
from dotenv import load_dotenv


# Project paths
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


# Connect to Neon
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


# Home page
@app.route("/")
def home():

    return send_from_directory(
        FRONTEND_DIR,
        "index.html"
    )


# Get parking locations
@app.route("/api/parking-spaces")
def parking_spaces():

    connection = None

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

        parking_locations = []

        for row in rows:

            parking_locations.append({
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

        cursor.close()

        return jsonify(parking_locations)

    except Exception:

        app.logger.exception("Could not retrieve parking locations")

        return jsonify({
            "error": "Could not load parking locations from the database."
        }), 503

    finally:

        if connection:
            connection.close()


if __name__ == "__main__":
    app.run(debug=True)

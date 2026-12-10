
import json
import os
from pathlib import Path
from urllib.parse import urlparse, unquote

import pg8000.dbapi
from dotenv import load_dotenv

PROJECT_DIR = Path(__file__).resolve().parent
GEOJSON_FILE = PROJECT_DIR / "tirana_parking.geojson"

load_dotenv(PROJECT_DIR / ".env")
DATABASE_URL = os.getenv("DATABASE_URL")

# Import only 10 records while testing.
# Change to None after the test succeeds.
MAX_RECORDS = None


def connect_to_database():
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


def import_parking_locations():
    if not GEOJSON_FILE.exists():
        raise FileNotFoundError(f"File not found: {GEOJSON_FILE}")

    with open(GEOJSON_FILE, "r", encoding="utf-8") as file:
        data = json.load(file)

    features = data.get("features", [])

    if MAX_RECORDS is not None:
        features = features[:MAX_RECORDS]

    print(f"Processing {len(features)} records...", flush=True)

    connection = connect_to_database()

    imported = 0
    skipped = 0

    try:
        cursor = connection.cursor()

        # Prevent an individual SQL query from waiting indefinitely.
        cursor.execute("SET statement_timeout = '15s'")

        for index, feature in enumerate(features, start=1):
            properties = feature.get("properties") or {}
            geometry = feature.get("geometry") or {}

            coordinates = geometry.get("coordinates")

            if (
                geometry.get("type") != "Point"
                or not isinstance(coordinates, list)
                or len(coordinates) < 2
            ):
                skipped += 1
                continue

            osm_id = feature.get("id")

            if not osm_id:
                skipped += 1
                continue

            longitude, latitude = coordinates[:2]

            if not all(
                isinstance(value, (int, float))
                for value in (latitude, longitude)
            ):
                skipped += 1
                continue

            osm_tags = {
                key: value
                for key, value in properties.items()
                if not key.startswith("@")
            }

            print(
                f"Record {index}/{len(features)}: {osm_id}",
                flush=True
            )

            try:
                cursor.execute(
                    """
                    INSERT INTO parking_locations (
                        osm_id,
                        name,
                        latitude,
                        longitude,
                        parking_type,
                        access,
                        osm_tags
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb)
                    ON CONFLICT (osm_id) DO NOTHING;
                    """,
                    (
                        osm_id,
                        properties.get("name"),
                        latitude,
                        longitude,
                        properties.get("parking"),
                        properties.get("access"),
                        json.dumps(osm_tags)
                    )
                )

                if cursor.rowcount == 1:
                    imported += 1
                else:
                    skipped += 1

                print("  Completed.", flush=True)

            except Exception as error:
                connection.rollback()
                raise RuntimeError(
                    f"Failed at record {index}, OSM ID {osm_id}: {error}"
                ) from error

        connection.commit()

        print("\nImport completed!")
        print(f"Imported: {imported}")
        print(f"Skipped or already existing: {skipped}")

        cursor.close()

    finally:
        connection.close()


if __name__ == "__main__":
    import_parking_locations()

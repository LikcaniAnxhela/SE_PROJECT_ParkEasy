
import os
import json
from pathlib import Path
from urllib.parse import urlparse, unquote

import pg8000.dbapi
from dotenv import load_dotenv

PROJECT_DIR = Path(__file__).resolve().parent
load_dotenv(PROJECT_DIR / ".env")

url = urlparse(os.getenv("DATABASE_URL"))

print("Connecting...", flush=True)

connection = pg8000.dbapi.connect(
    host=url.hostname,
    port=url.port or 5432,
    database=url.path.lstrip("/"),
    user=unquote(url.username),
    password=unquote(url.password),
    ssl_context=True,
    timeout=15
)

print("Connected!", flush=True)

try:
    cursor = connection.cursor()

    print("Testing SELECT...", flush=True)
    cursor.execute("SELECT COUNT(*) FROM parking_locations;")
    print("Current records:", cursor.fetchone(), flush=True)

    print("Testing INSERT...", flush=True)

    cursor.execute(
        """
        INSERT INTO parking_locations (
            osm_id, name, latitude, longitude,
            parking_type, access, osm_tags
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb)
        ON CONFLICT (osm_id) DO NOTHING;
        """,
        (
            "test_parkeasy_001",
            "Test Parking",
            41.3275,
            19.8187,
            "surface",
            "public",
            json.dumps({"test": True})
        )
    )

    print("INSERT completed!", flush=True)

finally:
    connection.rollback()
    connection.close()
    print("Test finished. No test record was saved.", flush=True)

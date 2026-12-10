
from flask import Flask, jsonify, send_from_directory
from datetime import datetime
import os
import time

FRONTEND_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "ParkEasy-Project")
)

app = Flask(
    __name__,
    static_folder=FRONTEND_DIR,
    static_url_path=""
)

@app.route("/")
def home():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/api/parking-spaces")
def parking_spaces():

    now = int(time.time() * 1000)

    return jsonify([
        {
            "id": 1,
            "name": "City Center Parking",
            "area": "Qendër",
            "capacity": 40,
            "available": 12,
            "reportedAt": now - 5 * 60000
        },
        {
            "id": 2,
            "name": "Blloku Parking",
            "area": "Blloku",
            "capacity": 25,
            "available": 4,
            "reportedAt": now - 12 * 60000
        },
        {
            "id": 3,
            "name": "Lake Parking",
            "area": "Liqeni",
            "capacity": 30,
            "available": 0,
            "reportedAt": now - 8 * 60000
        },
        {
            "id": 4,
            "name": "Komuna Parking",
            "area": "Komuna e Parisit",
            "capacity": 45,
            "available": 18,
            "reportedAt": now - 3 * 60000
        },
        {
            "id": 5,
            "name": "Central Parking",
            "area": "Qendër",
            "capacity": 50,
            "available": 8,
            "reportedAt": now - 85 * 60000
        },
        {
            "id": 6,
            "name": "Blloku Underground",
            "area": "Blloku",
            "capacity": 60,
            "available": None,
            "reportedAt": None
        }
    ])


if __name__ == "__main__":
    app.run(debug=True)

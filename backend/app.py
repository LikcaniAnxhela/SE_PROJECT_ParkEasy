
from flask import Flask, jsonify

app = Flask(__name__)

@app.route("/")
def home():
    return jsonify({
        "project": "ParkEasy",
        "status": "Backend running successfully"
    })

@app.route("/api/parking-spaces")
def parking_spaces():
    return jsonify([
        {"id": 1, "name": "Space A1", "available": True},
        {"id": 2, "name": "Space A2", "available": True},
        {"id": 3, "name": "Space B1", "available": False}
    ])

if __name__ == "__main__":
    app.run(debug=True)

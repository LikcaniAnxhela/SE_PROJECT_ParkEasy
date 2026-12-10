
// ==========================================
// PARKEASY - FRONTEND APPLICATION
// ==========================================

// 1. HTML ELEMENTS

const parkingList = document.getElementById("parking-list");
const searchInput = document.getElementById("search-input");
const areaFilter = document.getElementById("area-filter");
const statusFilter = document.getElementById("status-filter");
const resultCount = document.getElementById("result-count");
const noResults = document.getElementById("no-results");


// 2. PARKING DATA

let parkingLocations = [];


// 3. HELPER FUNCTION

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (character) {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}


// 4. LOAD PARKING DATA FROM FLASK API

async function loadParking() {

    try {

        const response = await fetch("/api/parking-spaces");

        if (!response.ok) {
            throw new Error("Failed to load parking spaces");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Invalid parking data received");
        }

        parkingLocations = data;

        filterParking();

    } catch (error) {

        console.error("Parking API error:", error);

        parkingList.innerHTML = "";
        resultCount.textContent = "Unavailable";

        noResults.hidden = false;
        noResults.textContent =
            "Could not connect to the ParkEasy server.";

    }

}


// 5. AVAILABILITY LOGIC

function getReportAge(parking) {

    if (
        parking.reportedAt === null ||
        parking.reportedAt === undefined
    ) {
        return null;
    }

    return (Date.now() - parking.reportedAt) / 60000;

}


function getStatus(parking) {

    const age = getReportAge(parking);

    if (
        age === null ||
        age > 60 ||
        parking.available === null ||
        parking.available === undefined
    ) {
        return "unknown";
    }

    if (Number(parking.available) <= 0) {
        return "full";
    }

    return "available";

}


// 6. CREATE PARKING CARD

function createParkingCard(parking) {

    const status = getStatus(parking);
    const age = getReportAge(parking);

    const statusText =
        status.charAt(0).toUpperCase() + status.slice(1);

    const freeSpaces =
        status === "unknown"
            ? "—"
            : Number(parking.available);

    const capacity = Number(parking.capacity) || 0;

    let percentage = 0;

    if (status !== "unknown" && capacity > 0) {
        percentage = Math.max(
            0,
            Math.min(100, (Number(parking.available) / capacity) * 100)
        );
    }

    const updateText =
        age === null
            ? "No availability report"
            : `Reported ${Math.max(0, Math.floor(age))} min ago` +
              (status === "unknown" ? " — outdated" : "");

    const mapsUrl =
        "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(
            "parking near " + parking.area + ", Tirana, Albania"
        );

    const cardClass =
        status === "full" ? "parking-card is-full" : "parking-card";

    return `
        <article class="${cardClass}">

            <div class="card-top">

                <div class="card-header">

                    <div class="parking-icon">P</div>

                    <div>
                        <h3>${escapeHTML(parking.name)}</h3>

                        <p class="card-location">
                            ${escapeHTML(parking.area)}, Tirana
                        </p>
                    </div>

                </div>

                <span class="status ${status}">
                    ${statusText}
                </span>

            </div>

            <div class="spaces">

                <div class="space-main">

                    <span class="space-number">
                        ${freeSpaces}
                    </span>

                    <span class="space-label">
                        Free spaces
                    </span>

                </div>

                <div class="space-meta">

                    <p class="capacity">
                        ${capacity} total capacity
                    </p>

                    <p class="updated">
                        ${updateText}
                    </p>

                </div>

            </div>

            <div class="progress-bar"
                 ${status === "unknown" ? "hidden" : ""}>

                <div class="progress-fill"
                     style="width: ${percentage}%">
                </div>

            </div>

            <a class="directions-button"
               href="${mapsUrl}"
               target="_blank"
               rel="noopener noreferrer">

                Explore area on Maps <span aria-hidden="true">→</span>

            </a>

        </article>
    `;

}


// 7. DISPLAY PARKING LOCATIONS

function displayParking(locations) {

    parkingList.innerHTML = "";

    locations.forEach(function (parking) {

        parkingList.innerHTML += createParkingCard(parking);

    });

    resultCount.textContent =
        `${locations.length} locations`;

    noResults.hidden = locations.length !== 0;

    noResults.textContent =
        "No parking locations match your search.";

}


// 8. SEARCH AND FILTERS

function filterParking() {

    const search = searchInput.value.toLowerCase().trim();

    const selectedArea = areaFilter.value;

    const selectedStatus = statusFilter.value;

    const filteredLocations = parkingLocations.filter(
        function (parking) {

            const name = String(parking.name ?? "").toLowerCase();
            const area = String(parking.area ?? "").toLowerCase();

            const matchesSearch =
                name.includes(search) ||
                area.includes(search);

            const matchesArea =
                selectedArea === "all" ||
                parking.area === selectedArea;

            const matchesStatus =
                selectedStatus === "all" ||
                getStatus(parking) === selectedStatus;

            return (
                matchesSearch &&
                matchesArea &&
                matchesStatus
            );

        }
    );

    displayParking(filteredLocations);

}


// 9. EVENT LISTENERS

searchInput.addEventListener("input", filterParking);

areaFilter.addEventListener("change", filterParking);

statusFilter.addEventListener("change", filterParking);


// 10. INITIAL PAGE LOAD

loadParking();


// 11. REFRESH PARKING DATA EVERY MINUTE

setInterval(loadParking, 60000);

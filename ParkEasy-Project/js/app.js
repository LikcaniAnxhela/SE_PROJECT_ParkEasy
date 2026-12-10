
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


// 3. LOAD PARKING DATA FROM FLASK API

async function loadParking() {

    try {

        const response = await fetch("/api/parking-spaces");

        if (!response.ok) {
            throw new Error("Failed to load parking spaces");
        }

        parkingLocations = await response.json();

        filterParking();

    } catch (error) {

        console.error("Parking API error:", error);

        parkingList.innerHTML = "";
        resultCount.textContent = "Unable to load parking data";

        noResults.hidden = false;
        noResults.textContent =
            "Could not connect to the ParkEasy server.";

    }

}


// 4. AVAILABILITY LOGIC

function getReportAge(parking) {

    if (parking.reportedAt === null) {
        return null;
    }

    return (Date.now() - parking.reportedAt) / 60000;

}


function getStatus(parking) {

    const age = getReportAge(parking);

    if (
        age === null ||
        age > 60 ||
        parking.available === null
    ) {
        return "unknown";
    }

    if (parking.available === 0) {
        return "full";
    }

    return "available";

}


// 5. CREATE PARKING CARD

function createParkingCard(parking) {

    const status = getStatus(parking);
    const age = getReportAge(parking);

    const statusText =
        status.charAt(0).toUpperCase() + status.slice(1);

    const freeSpaces =
        status === "unknown" ? "—" : parking.available;

    const percentage =
        status === "unknown"
            ? 0
            : (parking.available / parking.capacity) * 100;

    const updateText =
        age === null
            ? "No availability report"
            : `Reported ${Math.floor(age)} min ago` +
              (status === "unknown" ? " — outdated" : "");

    const mapsUrl =
        "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(
            "parking near " + parking.area + ", Tirana, Albania"
        );

    return `
        <article class="parking-card">

            <div class="card-header">

                <div class="parking-icon">P</div>

                <div>
                    <h3>${parking.name}</h3>

                    <p class="card-location">
                        ${parking.area}, Tirana
                    </p>
                </div>

            </div>

            <span class="status ${status}">
                ${statusText}
            </span>

            <div class="spaces">

                <span class="space-number">
                    ${freeSpaces}
                </span>

                <div>
                    <p class="space-label">Free spaces</p>

                    <p class="capacity">
                        ${parking.capacity} total capacity
                    </p>
                </div>

            </div>

            <div class="progress-bar"
                 ${status === "unknown" ? "hidden" : ""}>

                <div class="progress-fill"
                     style="width: ${percentage}%">
                </div>

            </div>

            <p class="updated">${updateText}</p>

            <a class="directions-button"
               href="${mapsUrl}"
               target="_blank"
               rel="noopener noreferrer">

                Explore area on Maps &rarr;

            </a>

        </article>
    `;

}


// 6. DISPLAY PARKING LOCATIONS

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


// 7. SEARCH AND FILTERS

function filterParking() {

    const search = searchInput.value.toLowerCase().trim();

    const selectedArea = areaFilter.value;

    const selectedStatus = statusFilter.value;

    const filteredLocations = parkingLocations.filter(
        function (parking) {

            const matchesSearch =
                parking.name.toLowerCase().includes(search) ||
                parking.area.toLowerCase().includes(search);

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


// 8. EVENT LISTENERS

searchInput.addEventListener("input", filterParking);

areaFilter.addEventListener("change", filterParking);

statusFilter.addEventListener("change", filterParking);


// 9. INITIAL PAGE LOAD

loadParking();


// 10. REFRESH PARKING DATA EVERY MINUTE

setInterval(loadParking, 60000);

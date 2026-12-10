

// 1. HTML Elements


const parkingList = document.getElementById("parking-list");
const searchInput = document.getElementById("search-input");
const areaFilter = document.getElementById("area-filter");
const statusFilter = document.getElementById("status-filter");
const resultCount = document.getElementById("result-count");
const noResults = document.getElementById("no-results");



// 2. Availability Logic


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



// 3. Create Parking Card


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

            <div class="progress-bar" ${status === "unknown" ? "hidden" : ""}>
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



// 4. Display Parking


function displayParking(locations) {

    parkingList.innerHTML = "";

    locations.forEach(function (parking) {
        parkingList.innerHTML += createParkingCard(parking);
    });

    resultCount.textContent =
        `${locations.length} locations`;

    noResults.hidden = locations.length !== 0;
}



// 5. Search and Filters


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



// 6. Event Listeners


searchInput.addEventListener("input", filterParking);

areaFilter.addEventListener("change", filterParking);

statusFilter.addEventListener("change", filterParking);



// 7. Initial Page Load


displayParking(parkingLocations);

// Refresh report ages and availability every minute.
setInterval(filterParking, 60000);

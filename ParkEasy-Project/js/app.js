
// PARKEASY - FRONTEND APPLICATION

const parkingList = document.getElementById("parking-list");
const searchInput = document.getElementById("search-input");
const areaFilter = document.getElementById("area-filter");
const statusFilter = document.getElementById("status-filter");
const resultCount = document.getElementById("result-count");
const noResults = document.getElementById("no-results");

// Keep all parking records in memory.
let parkingLocations = [];
let filteredLocations = [];

const PAGE_SIZE = 24;
let visibleCount = PAGE_SIZE;


// Create the Load More button without changing index.html.
const loadMoreButton = document.createElement("button");

loadMoreButton.textContent = "Load more";
loadMoreButton.type = "button";

loadMoreButton.style.display = "none";
loadMoreButton.style.margin = "25px auto 5px";
loadMoreButton.style.padding = "12px 28px";
loadMoreButton.style.border = "1px solid #c5f467";
loadMoreButton.style.borderRadius = "12px";
loadMoreButton.style.background = "#c5f467";
loadMoreButton.style.color = "#111318";
loadMoreButton.style.fontWeight = "700";
loadMoreButton.style.cursor = "pointer";

parkingList.insertAdjacentElement("afterend", loadMoreButton);


// Escape text before adding it to HTML.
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


// Load parking data from the backend.
async function loadParking() {
    try {
        resultCount.textContent = "Loading...";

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
        loadMoreButton.style.display = "none";

        resultCount.textContent = "Unavailable";
        noResults.hidden = false;
        noResults.textContent =
            "Could not connect to the ParkEasy server.";
    }
}


// Check the age of an availability report.
function getReportAge(parking) {
    if (
        parking.reportedAt === null ||
        parking.reportedAt === undefined
    ) {
        return null;
    }

    return (Date.now() - parking.reportedAt) / 60000;
}


// Determine parking availability.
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


// Create one parking card.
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
            Math.min(
                100,
                (Number(parking.available) / capacity) * 100
            )
        );
    }

    const updateText =
        age === null
            ? "No availability report"
            : `Reported ${Math.max(0, Math.floor(age))} min ago` +
              (status === "unknown" ? " — outdated" : "");

    const latitude = Number(parking.latitude);
    const longitude = Number(parking.longitude);

    const mapsUrl =
        Number.isFinite(latitude) && Number.isFinite(longitude)
            ? "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent(`${latitude},${longitude}`)
            : "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent("parking in Tirana, Albania");

    const cardClass =
        status === "full"
            ? "parking-card is-full"
            : "parking-card";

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

                View on Maps <span aria-hidden="true">→</span>

            </a>

        </article>
    `;
}


// Render only the currently visible cards.
function displayParking() {
    const visibleLocations = filteredLocations.slice(0, visibleCount);

    const cardsHTML = visibleLocations
        .map(createParkingCard)
        .join("");

    parkingList.innerHTML = cardsHTML;

    resultCount.textContent =
        `${filteredLocations.length} locations`;

    noResults.hidden = filteredLocations.length !== 0;

    noResults.textContent =
        "No parking locations match your search.";

    if (visibleCount < filteredLocations.length) {
        loadMoreButton.style.display = "block";

        const remaining = filteredLocations.length - visibleCount;

        loadMoreButton.textContent =
            `Load more (${remaining} remaining)`;
    } else {
        loadMoreButton.style.display = "none";
    }
}


// Filter all parking records.
function filterParking() {
    const search = searchInput.value.toLowerCase().trim();
    const selectedArea = areaFilter.value;
    const selectedStatus = statusFilter.value;

    filteredLocations = parkingLocations.filter(function (parking) {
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
    });

    // Start from the first page after every filter change.
    visibleCount = PAGE_SIZE;

    displayParking();
}


// Avoid rendering repeatedly while the user is typing.
let searchTimeout;

searchInput.addEventListener("input", function () {
    clearTimeout(searchTimeout);

    searchTimeout = setTimeout(filterParking, 150);
});

areaFilter.addEventListener("change", filterParking);
statusFilter.addEventListener("change", filterParking);


// Display the next group of cards.
loadMoreButton.addEventListener("click", function () {
    visibleCount += PAGE_SIZE;
    displayParking();
});


// Load data once when the page opens.
loadParking();

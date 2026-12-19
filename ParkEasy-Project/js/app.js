
const parkingList = document.getElementById("parking-list");
const searchInput = document.getElementById("search-input");
const areaFilter = document.getElementById("area-filter");
const statusFilter = document.getElementById("status-filter");
const resultCount = document.getElementById("result-count");
const noResults = document.getElementById("no-results");

const mapContainer = document.getElementById("parking-map");
const listViewBtn = document.getElementById("list-view-btn");
const mapViewBtn = document.getElementById("map-view-btn");

let parkingLocations = [];
let filteredLocations = [];
let streetSearchResults = null;
let streetSearchActive = false;

const PAGE_SIZE = 24;
let visibleCount = PAGE_SIZE;

let parkingMap = null;
let parkingMarkers = null;
let currentView = "list";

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


function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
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


function getParkingDisplayName(parking) {
    const name = String(parking.name || "").trim();

    if (
        !name ||
        /^parking location\s*\d*$/i.test(name) ||
        /^unnamed parking$/i.test(name)
    ) {
        return "Parking";
    }

    return name;
}


function getParkingStreet(parking) {
    const street = String(parking.street || "").trim();

    return street || "Street not available";
}


function getAccessLabel(access) {
    const labels = {
        yes: "Public access",
        permissive: "Permitted access",
        private: "Private access",
        permit: "Permit required",
        customers: "Customers only",
        no: "Access prohibited",
        unspecified: "Access not specified"
    };

    return labels[String(access || "unspecified").toLowerCase()]
        || "Access not specified";
}


function getParkingTypeLabel(type) {
    return String(type || "unspecified")
        .replace(/_/g, " ")
        .replace(/\b\w/g, character => character.toUpperCase());
}


async function loadParking() {
    try {
        resultCount.textContent = "Loading...";

        const response = await fetch("/api/parking-spaces");

        if (!response.ok) {
            throw new Error("Failed to load parking locations.");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Invalid parking data received.");
        }

        parkingLocations = data;
        filterParking();

        if (currentView === "map") {
            updateMap();
        }

    } catch (error) {
        console.error("Parking API error:", error);

        parkingList.innerHTML = "";
        loadMoreButton.style.display = "none";

        resultCount.textContent = "Unavailable";
        noResults.hidden = false;
        noResults.textContent =
            "Could not load parking locations. Please try again.";
    }
}


function getStatus(parking) {
    const age = parking.reportedAt == null
        ? null
        : (Date.now() - Number(parking.reportedAt)) / 60000;

    if (
        age === null ||
        age > 60 ||
        parking.available === null ||
        parking.available === undefined
    ) {
        return "unknown";
    }

    return Number(parking.available) <= 0
        ? "full"
        : "available";
}


function createParkingCard(parking) {
    const latitude = Number(parking.latitude);
    const longitude = Number(parking.longitude);

    const mapsUrl =
        "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(`${latitude},${longitude}`);

    const parkingName = getParkingDisplayName(parking);
    const parkingStreet = getParkingStreet(parking);

    const distanceHTML =
        Number.isFinite(Number(parking.distanceMeters))
            ? `<p class="card-location">
                ${Number(parking.distanceMeters) < 1000
                    ? `${Math.round(parking.distanceMeters)} m away`
                    : `${Number(parking.distanceKm).toFixed(2)} km away`}
               </p>`
            : "";

    const accessLabel = getAccessLabel(parking.access);
    const typeLabel = getParkingTypeLabel(parking.parkingType);

    return `
        <article class="parking-card">
            <div class="card-top">
                <div class="card-header">
                    <div class="parking-icon">P</div>

                    <div>
                        <h3>${escapeHTML(parkingName)}</h3>

                        <p class="card-location">
                            <span aria-hidden="true">📍</span>
                            ${escapeHTML(parkingStreet)}
                        </p>

                        ${distanceHTML}
                    </div>
                </div>

                <span class="status unknown">Unknown</span>
            </div>

            <div class="spaces">
                <div class="space-main">
                    <span class="space-number">—</span>
                    <span class="space-label">
                        Availability unknown
                    </span>
                </div>

                <div class="space-meta">
                    <p class="capacity">
                        ${escapeHTML(typeLabel)}
                    </p>

                    <p class="updated">
                        ${escapeHTML(accessLabel)}
                    </p>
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


function displayParking() {
    const visibleLocations =
        filteredLocations.slice(0, visibleCount);

    parkingList.innerHTML = visibleLocations
        .map(createParkingCard)
        .join("");

    resultCount.textContent =
        `${filteredLocations.length} locations`;

    noResults.hidden = filteredLocations.length !== 0;

    if (filteredLocations.length === 0 && streetSearchActive) {
        noResults.textContent =
            "No parking locations were found within 1.5 km of this street.";
    } else {
        noResults.textContent =
            "No parking locations match your search.";
    }

    if (visibleCount < filteredLocations.length) {
        loadMoreButton.style.display = "block";

        const remaining = filteredLocations.length - visibleCount;

        loadMoreButton.textContent =
            `Load more (${remaining} remaining)`;
    } else {
        loadMoreButton.style.display = "none";
    }

    if (currentView === "map") {
        updateMap();
    }
}


function filterParking() {
    const search = searchInput.value.toLowerCase().trim();
    const selectedArea = areaFilter.value;
    const selectedStatus = statusFilter.value;

    let sourceLocations = streetSearchActive
        ? streetSearchResults
        : parkingLocations;

    if (!Array.isArray(sourceLocations)) {
        sourceLocations = [];
    }

    filteredLocations = sourceLocations.filter(parking => {
        const name = String(parking.name ?? "").toLowerCase();
        const street = String(parking.street ?? "").toLowerCase();
        const area = String(parking.area ?? "").toLowerCase();

        const matchesSearch =
            streetSearchActive ||
            search === "" ||
            name.includes(search) ||
            street.includes(search) ||
            area.includes(search);

        const matchesArea =
            selectedArea === "all" ||
            parking.area === selectedArea;

        const matchesStatus =
            selectedStatus === "all" ||
            getStatus(parking) === selectedStatus;

        return matchesSearch && matchesArea && matchesStatus;
    });

    visibleCount = PAGE_SIZE;
    displayParking();
}


async function searchStreet() {
    const query = searchInput.value.trim();

    if (query.length < 3) {
        noResults.hidden = false;
        noResults.textContent =
            "Please enter at least three characters for the street search.";
        return;
    }

    streetSearchActive = false;
    streetSearchResults = null;

    resultCount.textContent = "Searching...";
    parkingList.innerHTML = "";
    loadMoreButton.style.display = "none";
    noResults.hidden = false;

    noResults.textContent =
        `Searching for ${query} and nearby parking locations...`;

    try {
        const response = await fetch(
            `/api/search?query=${encodeURIComponent(query)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Street search failed.");
        }

        streetSearchResults = data.results;
        streetSearchActive = true;

        filterParking();

        if (data.count > 0) {
            noResults.hidden = true;
            resultCount.textContent =
                `${data.count} nearby locations`;

            console.log("Matched street:", data.matchedLocation);
        }

    } catch (error) {
        console.error("Street search error:", error);

        streetSearchActive = false;
        streetSearchResults = null;

        parkingList.innerHTML = "";
        loadMoreButton.style.display = "none";

        resultCount.textContent = "Search failed";
        noResults.hidden = false;
        noResults.textContent = error.message;
    }
}


// MAP

function initializeMap() {
    if (parkingMap || !window.L) {
        return;
    }

    parkingMap = L.map("parking-map").setView(
        [41.3275, 19.8187],
        13
    );

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    }).addTo(parkingMap);

    parkingMarkers = L.layerGroup().addTo(parkingMap);
}


function updateMap() {
    if (!parkingMap || !parkingMarkers) {
        return;
    }

    parkingMarkers.clearLayers();

    const validLocations = filteredLocations.filter(parking => {
        const latitude = Number(parking.latitude);
        const longitude = Number(parking.longitude);

        return Number.isFinite(latitude) &&
            Number.isFinite(longitude) &&
            latitude >= -90 && latitude <= 90 &&
            longitude >= -180 && longitude <= 180;
    });

    const coordinates = [];

    validLocations.forEach(parking => {
        const latitude = Number(parking.latitude);
        const longitude = Number(parking.longitude);

        const marker = L.marker([latitude, longitude]);

        const mapsUrl =
            "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(`${latitude},${longitude}`);

        const parkingName = getParkingDisplayName(parking);
        const parkingStreet = getParkingStreet(parking);

        marker.bindPopup(`
            <div class="map-popup">
                <strong>${escapeHTML(parkingName)}</strong>

                <p>
                    📍 ${escapeHTML(parkingStreet)}
                </p>

                <p>
                    ${escapeHTML(getParkingTypeLabel(parking.parkingType))}
                </p>

                <p>
                    ${escapeHTML(getAccessLabel(parking.access))}
                </p>

                <p>Availability: Unknown</p>

                <a href="${mapsUrl}"
                   target="_blank"
                   rel="noopener noreferrer">
                    Get directions
                </a>
            </div>
        `);

        marker.addTo(parkingMarkers);
        coordinates.push([latitude, longitude]);
    });

    if (coordinates.length > 0) {
        parkingMap.fitBounds(coordinates, {
            padding: [30, 30],
            maxZoom: 16
        });
    } else {
        parkingMap.setView([41.3275, 19.8187], 13);
    }
}


function showListView() {
    currentView = "list";

    parkingList.style.display = "";
    loadMoreButton.style.display =
        visibleCount < filteredLocations.length ? "block" : "none";

    mapContainer.style.display = "none";

    listViewBtn.classList.add("active");
    mapViewBtn.classList.remove("active");
}


function showMapView() {
    currentView = "map";

    parkingList.style.display = "none";
    loadMoreButton.style.display = "none";
    mapContainer.style.display = "block";

    listViewBtn.classList.remove("active");
    mapViewBtn.classList.add("active");

    initializeMap();

    if (parkingMap) {
        updateMap();

        setTimeout(() => {
            parkingMap.invalidateSize();
        }, 100);
    }
}


// EVENTS

listViewBtn.addEventListener("click", showListView);
mapViewBtn.addEventListener("click", showMapView);

searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        searchStreet();
    }
});

searchInput.addEventListener("input", () => {
    streetSearchActive = false;
    streetSearchResults = null;
    filterParking();
});

areaFilter.addEventListener("change", filterParking);
statusFilter.addEventListener("change", filterParking);

loadMoreButton.addEventListener("click", () => {
    visibleCount += PAGE_SIZE;
    displayParking();
});

loadParking();


// SIDEBAR AND MOBILE NAVIGATION

const menuToggle = document.getElementById("menu-toggle");
const sidebar = document.getElementById("app-sidebar");
const sidebarOverlay = document.getElementById("sidebar-overlay");
const sidebarLinks = document.querySelectorAll(".sidebar-link");


function openSidebar() {
    if (!sidebar || !sidebarOverlay) return;

    sidebar.classList.add("open");
    sidebarOverlay.classList.add("visible");

    if (menuToggle) {
        menuToggle.setAttribute("aria-expanded", "true");
    }

    document.body.classList.add("sidebar-open");
}


function closeSidebar() {
    if (!sidebar || !sidebarOverlay) return;

    sidebar.classList.remove("open");
    sidebarOverlay.classList.remove("visible");

    if (menuToggle) {
        menuToggle.setAttribute("aria-expanded", "false");
    }

    document.body.classList.remove("sidebar-open");
}


if (menuToggle) {
    menuToggle.addEventListener("click", () => {
        sidebar?.classList.contains("open")
            ? closeSidebar()
            : openSidebar();
    });
}


if (sidebarOverlay) {
    sidebarOverlay.addEventListener("click", closeSidebar);
}


sidebarLinks.forEach(link => {
    link.addEventListener("click", () => {
        sidebarLinks.forEach(item => {
            item.classList.remove("active");
        });

        link.classList.add("active");
        closeSidebar();
    });
});


document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSidebar();
    }
});

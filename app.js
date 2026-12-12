// Centralized API endpoints
const API_URLS = {
  geocoding: "https://geocoding-api.open-meteo.com/v1/search",
  forecast: "https://api.open-meteo.com/v1/forecast"
};

const STORAGE_KEY = "skypulse_last_city";

const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const statusMsg = document.getElementById("status-msg");
const currentCard = document.getElementById("current-weather");
const forecastSection = document.getElementById("forecast-section");
const forecastGrid = document.getElementById("forecast-grid");

// WMO Weather interpretation codes mapped to clean labels and icon keys
const WEATHER_CODES = {
  0: { label: "Clear", icon: "sun" },
  1: { label: "Mainly Clear", icon: "sun" },
  2: { label: "Partly Cloudy", icon: "cloud" },
  3: { label: "Cloudy", icon: "cloud" },
  45: { label: "Fog", icon: "fog" },
  48: { label: "Rime Fog", icon: "fog" },
  51: { label: "Light Drizzle", icon: "rain" },
  53: { label: "Drizzle", icon: "rain" },
  55: { label: "Heavy Drizzle", icon: "rain" },
  61: { label: "Light Rain", icon: "rain" },
  63: { label: "Rain", icon: "rain" },
  65: { label: "Heavy Rain", icon: "rain" },
  71: { label: "Light Snow", icon: "snow" },
  73: { label: "Snow", icon: "snow" },
  75: { label: "Heavy Snow", icon: "snow" },
  80: { label: "Rain Showers", icon: "rain" },
  81: { label: "Heavy Showers", icon: "rain" },
  82: { label: "Violent Showers", icon: "rain" },
  95: { label: "Thunderstorm", icon: "storm" },
  96: { label: "Thunderstorm with Hail", icon: "storm" },
  99: { label: "Severe Thunderstorm", icon: "storm" }
};

function getWeatherMeta(code) {
  return WEATHER_CODES[code] || { label: "Cloudy", icon: "cloud" };
}

// Create clean SVG icon safely via DOM namespace
function createWeatherIcon(type) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "weather-icon");
  svg.setAttribute("aria-hidden", "true");

  const paths = {
    sun: [
      { tag: "circle", attrs: { cx: "12", cy: "12", r: "4" } },
      { tag: "path", attrs: { d: "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" } }
    ],
    cloud: [
      { tag: "path", attrs: { d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" } }
    ],
    rain: [
      { tag: "path", attrs: { d: "M17.5 16H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" } },
      { tag: "path", attrs: { d: "M8 19v2M12 19v2M16 19v2" } }
    ],
    fog: [
      { tag: "path", attrs: { d: "M4 10h16M4 14h16M6 18h12" } }
    ],
    snow: [
      { tag: "path", attrs: { d: "M17.5 16H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" } },
      { tag: "circle", attrs: { cx: "9", cy: "20", r: "1" } },
      { tag: "circle", attrs: { cx: "15", cy: "20", r: "1" } }
    ],
    storm: [
      { tag: "path", attrs: { d: "M17.5 16H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" } },
      { tag: "path", attrs: { d: "M13 13l-2 4h3l-2 4" } }
    ]
  };

  (paths[type] || paths.cloud).forEach((item) => {
    const el = document.createElementNS(svgNS, item.tag);
    Object.entries(item.attrs).forEach(([k, v]) => el.setAttribute(k, v));
    svg.appendChild(el);
  });

  return svg;
}

function setStatus(message, type = "") {
  statusMsg.textContent = message;
  statusMsg.className = type ? `status-msg ${type}` : "status-msg";
}

// Step 1: Look up city coordinates
async function findCity(name) {
  const url = `${API_URLS.geocoding}?count=1&name=${encodeURIComponent(name)}`;
  let response;

  try {
    response = await fetch(url);
  } catch (networkErr) {
    throw new Error("Network problem. Please check your internet connection.");
  }

  if (!response.ok) {
    throw new Error("Search service is not responding right now.");
  }

  const data = await response.json();
  if (!data.results || data.results.length === 0) {
    throw new Error(`City "${name}" not found. Try another spelling.`);
  }

  const city = data.results[0];
  return {
    name: city.name,
    country: city.country || "",
    lat: city.latitude,
    lon: city.longitude
  };
}

// Step 2: Fetch current & 5-day forecast using coordinates
async function getWeather(lat, lon) {
  const url = `${API_URLS.forecast}?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto`;
  let response;

  try {
    response = await fetch(url);
  } catch (networkErr) {
    throw new Error("Network problem. Could not reach weather servers.");
  }

  if (!response.ok) {
    throw new Error("Could not load the weather forecast.");
  }

  return response.json();
}

// Step 3: Render current weather and 5-day cards safely with textContent
function renderDashboard(city, weather) {
  const currentMeta = getWeatherMeta(weather.current.weather_code);
  const currentTemp = Math.round(weather.current.temperature_2m);

  // Build Current Weather Card
  currentCard.innerHTML = "";

  const leftDiv = document.createElement("div");
  leftDiv.className = "current-location";

  const heading = document.createElement("h2");
  heading.textContent = city.country ? `${city.name}, ${city.country}` : city.name;

  const dateText = document.createElement("p");
  dateText.className = "current-date";
  dateText.textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric"
  });

  const badge = document.createElement("span");
  badge.className = "condition-badge";
  const badgeLabel = document.createElement("span");
  badgeLabel.textContent = currentMeta.label;
  badge.append(createWeatherIcon(currentMeta.icon), badgeLabel);

  leftDiv.append(heading, dateText, badge);

  const tempDiv = document.createElement("div");
  tempDiv.className = "current-temp";
  tempDiv.textContent = `${currentTemp}°C`;

  currentCard.append(leftDiv, tempDiv);
  currentCard.classList.remove("hidden");

  // Build 5-Day Forecast Cards
  forecastGrid.innerHTML = "";
  const days = weather.daily.time;

  days.forEach((dateStr, index) => {
    const dayMeta = getWeatherMeta(weather.daily.weather_code[index]);
    const maxTemp = Math.round(weather.daily.temperature_2m_max[index]);
    const minTemp = Math.round(weather.daily.temperature_2m_min[index]);

    const card = document.createElement("article");
    card.className = "day-card";

    const dayName = document.createElement("div");
    dayName.className = "day-name";
    const formattedDate = new Date(`${dateStr}T00:00:00`).toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    });
    dayName.textContent = formattedDate;

    const iconEl = createWeatherIcon(dayMeta.icon);

    const conditionEl = document.createElement("div");
    conditionEl.className = "day-label";
    conditionEl.textContent = dayMeta.label;

    const tempsEl = document.createElement("div");
    tempsEl.className = "day-temps";

    const maxSpan = document.createElement("span");
    maxSpan.className = "temp-max";
    maxSpan.textContent = `${maxTemp}°`;

    const minSpan = document.createElement("span");
    minSpan.className = "temp-min";
    minSpan.textContent = `${minTemp}°`;

    tempsEl.append(maxSpan, minSpan);
    card.append(dayName, iconEl, conditionEl, tempsEl);
    forecastGrid.appendChild(card);
  });

  forecastSection.classList.remove("hidden");
}

// Main search orchestrator
async function handleSearch(cityName) {
  const cleaned = cityName.trim();
  if (!cleaned) {
    setStatus("Please enter a city name.", "error");
    return;
  }

  searchBtn.disabled = true;
  setStatus(`Loading weather for "${cleaned}"...`, "loading");

  try {
    const city = await findCity(cleaned);
    const weather = await getWeather(city.lat, city.lon);

    renderDashboard(city, weather);
    setStatus("");
    localStorage.setItem(STORAGE_KEY, city.name);
  } catch (err) {
    currentCard.classList.add("hidden");
    forecastSection.classList.add("hidden");
    setStatus(err.message, "error");
  } finally {
    searchBtn.disabled = false;
  }
}

searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  handleSearch(cityInput.value);
});

// Load saved city on startup (or default to Jabalpur)
const savedCity = localStorage.getItem(STORAGE_KEY) || "Jabalpur";
cityInput.value = savedCity;
handleSearch(savedCity);
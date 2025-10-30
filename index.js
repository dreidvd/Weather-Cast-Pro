const container = document.querySelector('.container');
const cityInput = document.getElementById('cityInput');
const searchSuggestions = document.getElementById('searchSuggestions');
const weatherBox = document.querySelector('.weather-box');
const weatherDetails = document.querySelector('.weather-details');
const additionalWeatherDetails = document.querySelector('.additional-weather-details');
const error404 = document.querySelector('.not-found');
const forecastSection = document.querySelector('.forecast-section');
// additional-features section removed by user request
const favoritesSection = document.querySelector('.favorites-section');

// Global variables
let currentUnit = 'metric'; // 'metric' for Celsius, 'imperial' for Fahrenheit
let currentCity = '';
let favorites = JSON.parse(localStorage.getItem('weatherFavorites')) || [];

// API Configuration
const API_CONFIG = {
    openWeatherMap: {
        key: '5ef1b4867402348be815fbe7b2e5402d',
        baseUrl: 'https://api.openweathermap.org/data/2.5'
    },
    weatherAPI: {
        key: 'YOUR_WEATHERAPI_KEY', // Replace with your actual key from weatherapi.com
        baseUrl: 'https://api.weatherapi.com/v1'
    }
};

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
    loadFavorites();
    updateFavoriteButton();
    addLoadingAnimations();
    addInteractiveEffects();
    initializeNewFeatures();
    initializeShareFeature();
    initializeNavigation();
    
    // Initialize chart help button
    const chartHelpBtn = document.getElementById('chartHelpBtn');
    if (chartHelpBtn) {
        chartHelpBtn.addEventListener('click', () => {
            showToast('📊 Chart Guide: The RED line shows temperature changes. The BLUE line shows humidity changes. The X-axis shows time (24 hours) and the Y-axis shows the values. Higher positions mean higher values!', 6000);
        });
    }
    
    // Initialize    rotation
    setTimeout(rotateWeatherFacts, 1000);
    
    // Handle window resize for chart
    let resizeTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
            if (window.currentWeatherData) {
                updateWeatherChart(window.currentWeatherData);
            }
        }, 250);
    });
});

// Initialize Navigation
function initializeNavigation() {
    // Theme toggle functionality
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('dark-theme');
            const icon = themeToggle.querySelector('i');
            if (icon) {
                icon.classList.toggle('fa-moon');
                icon.classList.toggle('fa-sun');
            }
        });
    }
}

// Add loading animations and interactive effects
function addLoadingAnimations() {
    // Add pulse animation to search button when loading
    // Add ripple effect to buttons
    document.querySelectorAll('button').forEach(button => {
        button.addEventListener('click', function(e) {
            const ripple = document.createElement('span');
            const rect = this.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            const x = e.clientX - rect.left - size / 2;
            const y = e.clientY - rect.top - size / 2;
            
            ripple.style.width = ripple.style.height = size + 'px';
            ripple.style.left = x + 'px';
            ripple.style.top = y + 'px';
            ripple.classList.add('ripple');
            
            this.appendChild(ripple);
            
            setTimeout(() => {
                ripple.remove();
            }, 600);
        });
    });
}

function addInteractiveEffects() {
    // Add hover effects to weather cards
    const weatherCards = document.querySelectorAll('.weather-details > div, .additional-weather-details > div, .forecast-item');
    
    weatherCards.forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-5px) scale(1.02)';
        });
        
        card.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0) scale(1)';
        });
    });
    
    // Add typing animation to search input
    const searchInput = document.getElementById('cityInput');
    searchInput.addEventListener('focus', function() {
        this.parentElement.style.transform = 'scale(1.02)';
    });
    
    searchInput.addEventListener('blur', function() {
        this.parentElement.style.transform = 'scale(1)';
    });
}

// Enter key support for search
cityInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const city = cityInput.value.trim();
        if (city === '') return;
        
        currentCity = city;
        searchWeather(city);
        hideSuggestions();
    }
});

// City suggestions functionality with debouncing
let suggestionTimeout;
cityInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    
    // Clear previous timeout
    clearTimeout(suggestionTimeout);
    
    if (query.length >= 1) {
        // Show loading state immediately
        searchSuggestions.innerHTML = '<div class="suggestion-item"><div class="suggestion-main"><div class="suggestion-city">Searching...</div></div></div>';
        searchSuggestions.style.display = 'block';
        
        // Debounce the API call
        suggestionTimeout = setTimeout(() => {
            if (query.length >= 1) {
                showCitySuggestions(query);
            }
        }, 300); // Wait 300ms after user stops typing
    } else {
        hideSuggestions();
    }
});

// Also show suggestions on focus if there's text
cityInput.addEventListener('focus', (e) => {
    const query = e.target.value.trim();
    if (query.length >= 1) {
        showCitySuggestions(query);
    }
});

// Hide suggestions when clicking outside (but allow clicking on suggestions)
document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-box') && !e.target.closest('.search-suggestions')) {
        hideSuggestions();
    }
});

// Keep suggestions visible when clicking on search box
document.addEventListener('click', (e) => {
    if (e.target.closest('.search-box') || e.target.closest('.search-wrapper')) {
        const query = cityInput.value.trim();
        if (query.length >= 1) {
            showCitySuggestions(query);
        }
    }
});

// Popular city buttons
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('city-btn')) {
        const city = e.target.getAttribute('data-city');
        cityInput.value = city;
        currentCity = city;
        searchWeather(city);
    }
});

// Location button functionality (next to search box)
const locationSearchBtn = document.querySelector('.location-search-btn');
if (locationSearchBtn) {
    locationSearchBtn.addEventListener('click', () => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const lat = position.coords.latitude;
                    const lon = position.coords.longitude;
                    searchWeatherByCoords(lat, lon);
                },
                (error) => {
                    showToast('Unable to retrieve your location. Please try searching manually.');
                }
            );
        } else {
            showToast('Geolocation is not supported by this browser.');
        }
    });
}

// Main search function with multiple API fallback
function searchWeather(city) {
    const unitSymbol = currentUnit === 'metric' ? '°C' : '°F';
    
    // Show loading state
    showLoading();
    
    // Try OpenWeatherMap first
    searchWithOpenWeatherMap(city, unitSymbol)
        .catch(() => {
            // Fallback to WeatherAPI if OpenWeatherMap fails
            console.log('OpenWeatherMap failed, trying WeatherAPI...');
            return searchWithWeatherAPI(city, unitSymbol);
        })
        .catch(() => {
            // If both fail, show error
            console.error('All weather APIs failed');
            showError(city);
        });
}

// OpenWeatherMap search function
function searchWithOpenWeatherMap(city, unitSymbol) {
    const { key, baseUrl } = API_CONFIG.openWeatherMap;
    
    return fetch(`${baseUrl}/weather?q=${city}&units=${currentUnit}&appid=${key}`)
        .then(response => response.json())
        .then(json => {
            if (json.cod === '404') {
                throw new Error('City not found in OpenWeatherMap');
            }
            
            displayCurrentWeather(json, unitSymbol);
            updateFavoriteButton();
            
            // Get forecast data
            return fetch(`${baseUrl}/forecast?q=${city}&units=${currentUnit}&appid=${key}`);
        })
        .then(response => response.json())
        .then(forecastData => {
            if (forecastData.cod === '200') {
                displayForecast(forecastData.list, unitSymbol);
            }
        });
}

// WeatherAPI search function (fallback)
function searchWithWeatherAPI(city, unitSymbol) {
    const { key, baseUrl } = API_CONFIG.weatherAPI;
    
    // Skip if no API key is provided
    if (key === 'YOUR_WEATHERAPI_KEY') {
        throw new Error('WeatherAPI key not configured');
    }
    
    const unit = currentUnit === 'metric' ? 'metric' : 'imperial';
    
    return fetch(`${baseUrl}/current.json?key=${key}&q=${city}&aqi=no`)
        .then(response => response.json())
        .then(json => {
            if (json.error) {
                throw new Error('City not found in WeatherAPI');
            }
            
            // Convert WeatherAPI format to our display format
            const convertedData = convertWeatherAPIData(json);
            displayCurrentWeather(convertedData, unitSymbol);
            updateFavoriteButton();
            
            // Get forecast data
            return fetch(`${baseUrl}/forecast.json?key=${key}&q=${city}&days=5&aqi=no&alerts=no`);
        })
        .then(response => response.json())
        .then(forecastData => {
            if (!forecastData.error) {
                const convertedForecast = convertWeatherAPIForecast(forecastData);
                displayForecast(convertedForecast, unitSymbol);
            }
        });
}

// Convert WeatherAPI data to OpenWeatherMap format for consistent display
function convertWeatherAPIData(data) {
    return {
        main: {
            temp: data.current.temp_c,
            feels_like: data.current.feelslike_c,
            humidity: data.current.humidity,
            pressure: data.current.pressure_mb
        },
        weather: [{
            main: getWeatherMain(data.current.condition.code),
            description: data.current.condition.text
        }],
        wind: {
            speed: data.current.wind_kph / 3.6 // Convert km/h to m/s
        },
        visibility: data.current.vis_km * 1000, // Convert km to meters
        name: data.location.name,
        sys: {
            country: data.location.country
        }
    };
}

// Convert WeatherAPI forecast to OpenWeatherMap format
function convertWeatherAPIForecast(data) {
    const forecastList = [];
    
    data.forecast.forecastday.forEach(day => {
        // Create multiple entries per day to match OpenWeatherMap format
        const date = new Date(day.date);
        
        // Add entries for different times of day
        ['morning', 'afternoon', 'evening'].forEach((time, index) => {
            const hourOffset = index * 6; // 6-hour intervals
            const forecastTime = new Date(date.getTime() + hourOffset * 60 * 60 * 1000);
            
            forecastList.push({
                dt: Math.floor(forecastTime.getTime() / 1000),
                main: {
                    temp: day.day.avgtemp_c,
                    feels_like: day.day.avgtemp_c,
                    humidity: day.day.avghumidity,
                    pressure: day.day.avgpressure_mb
                },
                weather: [{
                    main: getWeatherMain(day.day.condition.code),
                    description: day.day.condition.text,
                    icon: getIconCodeForMain(getWeatherMain(day.day.condition.code))
                }],
                wind: {
                    speed: day.day.maxwind_kph / 3.6
                },
                visibility: day.day.avgvis_km * 1000
            });
        });
    });
    
    return forecastList;
}

// Map WeatherAPI condition codes to OpenWeatherMap weather types
function getWeatherMain(code) {
    const weatherMap = {
        1000: 'Clear', // Sunny
        1003: 'Clouds', // Partly cloudy
        1006: 'Clouds', // Cloudy
        1009: 'Clouds', // Overcast
        1030: 'Mist', // Mist
        1063: 'Rain', // Patchy rain possible
        1066: 'Snow', // Patchy snow possible
        1069: 'Rain', // Patchy sleet possible
        1072: 'Rain', // Patchy freezing drizzle possible
        1087: 'Thunderstorm', // Thundery outbreaks possible
        1114: 'Snow', // Blowing snow
        1117: 'Snow', // Blizzard
        1135: 'Mist', // Fog
        1147: 'Mist', // Freezing fog
        1150: 'Rain', // Patchy light drizzle
        1153: 'Rain', // Light drizzle
        1168: 'Rain', // Freezing drizzle
        1171: 'Rain', // Heavy freezing drizzle
        1180: 'Rain', // Patchy light rain
        1183: 'Rain', // Light rain
        1186: 'Rain', // Moderate rain at times
        1189: 'Rain', // Moderate rain
        1192: 'Rain', // Heavy rain at times
        1195: 'Rain', // Heavy rain
        1198: 'Rain', // Light freezing rain
        1201: 'Rain', // Moderate or heavy freezing rain
        1204: 'Rain', // Light sleet
        1207: 'Rain', // Moderate or heavy sleet
        1210: 'Snow', // Patchy light snow
        1213: 'Snow', // Light snow
        1216: 'Snow', // Patchy moderate snow
        1219: 'Snow', // Moderate snow
        1222: 'Snow', // Patchy heavy snow
        1225: 'Snow', // Heavy snow
        1237: 'Snow', // Ice pellets
        1240: 'Rain', // Light rain shower
        1243: 'Rain', // Moderate or heavy rain shower
        1246: 'Rain', // Torrential rain shower
        1249: 'Rain', // Light sleet showers
        1252: 'Rain', // Moderate or heavy sleet showers
        1255: 'Snow', // Light snow showers
        1258: 'Snow', // Moderate or heavy snow showers
        1261: 'Snow', // Light showers of ice pellets
        1264: 'Snow', // Moderate or heavy showers of ice pellets
        1273: 'Thunderstorm', // Patchy light rain with thunder
        1276: 'Thunderstorm', // Moderate or heavy rain with thunder
        1279: 'Thunderstorm', // Patchy light snow with thunder
        1282: 'Thunderstorm' // Moderate or heavy snow with thunder
    };
    
    return weatherMap[code] || 'Clouds';
}

// Map generic weather main types to OpenWeather icon codes
function getIconCodeForMain(main) {
    switch (main) {
        case 'Clear':
            return '01d';
        case 'Rain':
        case 'Drizzle':
            return '10d';
        case 'Thunderstorm':
            return '11d';
        case 'Snow':
            return '13d';
        case 'Mist':
        case 'Fog':
        case 'Haze':
            return '50d';
        case 'Clouds':
        default:
            return '03d';
    }
}

// Map weather to Weather Icons (monochrome) classes
function getWiClassForWeather(main, description = '') {
    const desc = (description || '').toLowerCase();
    switch (main) {
        case 'Clear':
            return 'wi-day-sunny';
        case 'Rain':
        case 'Drizzle':
            return desc.includes('shower') ? 'wi-showers' : 'wi-rain';
        case 'Thunderstorm':
            return 'wi-thunderstorm';
        case 'Snow':
            return 'wi-snow';
        case 'Mist':
        case 'Fog':
        case 'Haze':
            return 'wi-fog';
        case 'Clouds':
        default:
            if (desc.includes('few') || desc.includes('scattered')) return 'wi-day-cloudy';
            if (desc.includes('broken') || desc.includes('overcast')) return 'wi-cloudy';
            return 'wi-cloud';
    }
}

// Colored SVG icon mapping (Meteocons-like, via basmilius weather-icons)
function getColoredIconUrl(main, description = '', isDay = true) {
    const desc = (description || '').toLowerCase();
    const base = 'https://cdn.jsdelivr.net/gh/basmilius/weather-icons/production/fill/all';
    const day = isDay;
    // Map common conditions to icon filenames
    if (main === 'Clear') return `${base}/${day ? 'clear-day' : 'clear-night'}.svg`;
    if (main === 'Clouds') {
        if (desc.includes('few') || desc.includes('scattered')) {
            return `${base}/${day ? 'partly-cloudy-day' : 'partly-cloudy-night'}.svg`;
        }
        if (desc.includes('broken') || desc.includes('overcast')) {
            return `${base}/overcast.svg`;
        }
        return `${base}/${day ? 'partly-cloudy-day' : 'partly-cloudy-night'}.svg`;
    }
    if (main === 'Rain' || main === 'Drizzle') {
        if (desc.includes('thunder')) return `${base}/thunderstorms-rain.svg`;
        if (desc.includes('shower')) return `${base}/showers.svg`;
        return `${base}/rain.svg`;
    }
    if (main === 'Thunderstorm') return `${base}/thunderstorms.svg`;
    if (main === 'Snow') return `${base}/snow.svg`;
    if (main === 'Mist' || main === 'Fog' || main === 'Haze') return `${base}/fog.svg`;
    if (main === 'Sleet') return `${base}/sleet.svg`;
    if (main === 'Wind') return `${base}/wind.svg`;
    return `${base}/${day ? 'partly-cloudy-day' : 'partly-cloudy-night'}.svg`;
}

// Search by coordinates
function searchWeatherByCoords(lat, lon) {
    const APIKey = '5ef1b4867402348be815fbe7b2e5402d';
    const unitSymbol = currentUnit === 'metric' ? '°C' : '°F';
    
    fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=${currentUnit}&appid=${APIKey}`)
        .then(response => response.json())
        .then(json => {
            currentCity = json.name;
            
            // Get full location info with reverse geocoding for better location display
            fetch(`https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${APIKey}`)
                .then(response => response.json())
                .then(geoData => {
                    if (geoData && geoData.length > 0) {
                        const location = geoData[0];
                        // Store enhanced location data
                        if (location.state) {
                            json.state = location.state;
                        }
                        if (location.country) {
                            json.sys = json.sys || {};
                            json.sys.country = location.country;
                        }
                        // Update city input with full location
                        const countryName = getCountryName(location.country || '');
                        if (location.state && location.country) {
                            cityInput.value = `${json.name}, ${location.state}, ${countryName}`;
                        } else if (location.country) {
                            cityInput.value = `${json.name}, ${countryName}`;
                        } else {
                            cityInput.value = json.name;
                        }
                    } else {
                        cityInput.value = currentCity;
                    }
                })
                .catch(err => {
                    console.log('Could not fetch reverse geocoding:', err);
                    cityInput.value = currentCity;
                })
                .finally(() => {
                    displayCurrentWeather(json, unitSymbol);
                    updateFavoriteButton();
                });
            
            // Get forecast data
            return fetch(`https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=${currentUnit}&appid=${APIKey}`);
        })
        .then(response => response.json())
        .then(forecastData => {
            if (forecastData.cod === '200') {
                displayForecast(forecastData.list, unitSymbol);
            }
        })
        .catch(error => {
            console.error('Error fetching weather data:', error);
            showError();
        });
}

// Display current weather
function displayCurrentWeather(json, unitSymbol) {
    // Hide welcome overlay when weather is displayed
    const welcomeOverlay = document.getElementById('welcomeOverlay');
    if (welcomeOverlay) {
        welcomeOverlay.style.opacity = '0';
        setTimeout(() => {
            welcomeOverlay.style.display = 'none';
        }, 500);
    }
    
    hideError();

            const image = document.querySelector('.weather-box img');
            const temperature = document.querySelector('.weather-box .temperature');
            const description = document.querySelector('.weather-box .description');
            const humidity = document.querySelector('.weather-details .humidity span');
            const wind = document.querySelector('.weather-details .wind span');
    const pressure = document.querySelector('.additional-weather-details .pressure span');
    const visibility = document.querySelector('.additional-weather-details .visibility span');
    const feelsLike = document.querySelector('.additional-weather-details .feels-like span');

    // Set weather icon and animations
            const sunAnimation = document.getElementById('sunAnimation');
            const rainAnimation = document.getElementById('rainAnimation');
            const snowAnimation = document.getElementById('snowAnimation');
            const cloudAnimation = document.getElementById('cloudAnimation');
            const windAnimation = document.getElementById('windAnimation');
            const weatherBox = document.querySelector('.weather-box');
            
            // Hide all animations first
            if (sunAnimation) sunAnimation.style.display = 'none';
            if (rainAnimation) rainAnimation.style.display = 'none';
            if (snowAnimation) snowAnimation.style.display = 'none';
            if (cloudAnimation) cloudAnimation.style.display = 'none';
            if (windAnimation) {
                windAnimation.style.display = 'none';
                windAnimation.classList.remove('strong-wind');
            }
            
            // Remove has-animation class to show image by default
            if (weatherBox) weatherBox.classList.remove('has-animation');
            
            // Check wind speed for wind animation
            const windSpeed = json.wind?.speed || 0;
            const windSpeedKmh = currentUnit === 'metric' ? windSpeed * 3.6 : windSpeed * 2.237; // Convert to km/h or mph
            const isWindy = windSpeedKmh > 20; // Show wind animation if wind speed > 20 km/h or ~12 mph
            const isVeryWindy = windSpeedKmh > 40; // Strong wind animation if > 40 km/h or ~25 mph
            
            switch (json.weather[0].main) {
                case 'Clear':
                    // Hide image, show animated sun
                    if (weatherBox) weatherBox.classList.add('has-animation');
                    if (sunAnimation) sunAnimation.style.display = 'block';
                    // Add wind if windy
                    if (windAnimation && isWindy) {
                        windAnimation.style.display = 'block';
                        if (isVeryWindy) windAnimation.classList.add('strong-wind');
                    }
                    break;
                case 'Rain':
                case 'Drizzle':
                case 'Thunderstorm':
                    // Hide image, show animated rain
                    if (weatherBox) weatherBox.classList.add('has-animation');
                    if (rainAnimation) rainAnimation.style.display = 'block';
                    // Add wind if windy
                    if (windAnimation && isWindy) {
                        windAnimation.style.display = 'block';
                        if (isVeryWindy) windAnimation.classList.add('strong-wind');
                    }
                    break;
                case 'Snow':
                    // Hide image, show animated snow
                    if (weatherBox) weatherBox.classList.add('has-animation');
                    if (snowAnimation) snowAnimation.style.display = 'block';
                    // Add wind if windy
                    if (windAnimation && isWindy) {
                        windAnimation.style.display = 'block';
                        if (isVeryWindy) windAnimation.classList.add('strong-wind');
                    }
                    break;
                case 'Clouds':
                    // Hide image, show animated clouds
                    if (weatherBox) weatherBox.classList.add('has-animation');
                    if (cloudAnimation) cloudAnimation.style.display = 'block';
                    // Add wind if windy
                    if (windAnimation && isWindy) {
                        windAnimation.style.display = 'block';
                        if (isVeryWindy) windAnimation.classList.add('strong-wind');
                    }
                    break;
                case 'Haze':
                case 'Mist':
                case 'Fog':
                    // Hide image, show animated clouds
                    if (weatherBox) weatherBox.classList.add('has-animation');
                    if (cloudAnimation) cloudAnimation.style.display = 'block';
                    // Add wind if windy
                    if (windAnimation && isWindy) {
                        windAnimation.style.display = 'block';
                        if (isVeryWindy) windAnimation.classList.add('strong-wind');
                    }
                    break;
                default:
                    // Show image as fallback
                    if (cloudAnimation) cloudAnimation.style.display = 'block';
                    if (weatherBox) weatherBox.classList.add('has-animation');
                    // Add wind if windy
                    if (windAnimation && isWindy) {
                        windAnimation.style.display = 'block';
                        if (isVeryWindy) windAnimation.classList.add('strong-wind');
                    }
            }

    // Use OpenWeather's standard icon set for current conditions
    const conditionDescCurrent = json.weather?.[0]?.description || 'Weather';
    // Prefer colored SVG icon similar to provided style
    const nowHour = new Date().getHours();
    const isDayNow = nowHour >= 6 && nowHour < 18;
    const coloredIcon = getColoredIconUrl(json.weather?.[0]?.main || 'Clouds', conditionDescCurrent, isDayNow);
    const fallbackOwmIconSrc = `https://openweathermap.org/img/wn/${getIconCodeForMain(json.weather?.[0]?.main || 'Clouds')}@4x.png`;
    const monoFallbackClass = getWiClassForWeather(json.weather?.[0]?.main || 'Clouds', conditionDescCurrent);
    if (image) {
        image.style.display = '';
        image.src = coloredIcon;
        image.alt = conditionDescCurrent;
        image.title = conditionDescCurrent;
        image.setAttribute('aria-label', conditionDescCurrent);
        image.onerror = function() {
            // If colored SVG fails, try OpenWeather PNG, then CSS icon
            if (this.src !== fallbackOwmIconSrc) {
                this.src = fallbackOwmIconSrc;
            } else {
                this.style.display = 'none';
                const host = document.querySelector('.weather-box');
                if (host) {
                    let iEl = host.querySelector('#currentWeatherIcon');
                    if (!iEl) {
                        iEl = document.createElement('i');
                        iEl.id = 'currentWeatherIcon';
                        host.insertBefore(iEl, host.querySelector('.temperature'));
                    }
                    iEl.className = `wi ${monoFallbackClass} current-weather-icon`;
                    iEl.setAttribute('title', conditionDescCurrent);
                    iEl.setAttribute('aria-label', conditionDescCurrent);
                    iEl.setAttribute('role', 'img');
                }
            }
        };
    }

    temperature.innerHTML = `${parseInt(json.main.temp)}<span>${unitSymbol}</span>`;
            description.innerHTML = `${json.weather[0].description}`;
            humidity.innerHTML = `${json.main.humidity}%`;
    wind.innerHTML = `${parseInt(json.wind.speed)}${currentUnit === 'metric' ? 'Km/h' : 'mph'}`;
    
    // Additional weather details
    pressure.innerHTML = `${json.main.pressure} hPa`;
    visibility.innerHTML = `${Math.round(json.visibility / 1000)} km`;
    feelsLike.innerHTML = `${parseInt(json.main.feels_like)}${unitSymbol}`;
    
    // Store current weather data for chart resize
    window.currentWeatherData = json;
    
    // New metrics
    updateWeatherMetrics(json);
    updateWindDirection(json.wind.deg || 0);
    updateWeatherChart(json);
    updateWeatherBackground(json.weather[0].main);
    
    // Show sections with animation
            weatherBox.style.display = '';
            weatherDetails.style.display = '';
    additionalWeatherDetails.style.display = '';
            weatherBox.classList.add('fadeIn');
            weatherDetails.classList.add('fadeIn');
    additionalWeatherDetails.classList.add('fadeIn');
    
    // Add class to container to stop pulse animation
    const container = document.querySelector('.container');
    if (container) {
        container.classList.add('has-weather');
    }
    
    // Show new sections
    const weatherMetrics = document.querySelector('.weather-metrics');
    const chartSection = document.querySelector('.weather-chart-section');
    const summaryCard = document.querySelector('.weather-summary-card');
    const sunriseCard = document.querySelector('.sunrise-sunset-card');
    const tipsCard = document.querySelector('.weather-tips-card');
    const factsCard = document.querySelector('.fun-facts-card');
    const recommendationsCard = document.querySelector('.weather-recommendations-card');
    
    if (weatherMetrics) weatherMetrics.classList.add('fadeIn');
    if (chartSection) chartSection.classList.add('fadeIn');
    if (summaryCard) summaryCard.classList.add('fadeIn');
    if (sunriseCard) sunriseCard.classList.add('fadeIn');
    if (tipsCard) tipsCard.classList.add('fadeIn');
    if (factsCard) factsCard.classList.add('fadeIn');
    if (recommendationsCard) recommendationsCard.classList.add('fadeIn');
    
    // Update location info
    updateLocationInfo(json);
    
    // Update weather summary
    updateWeatherSummary(json);
    
    // Update sunrise/sunset
    updateSunriseSunset(json);
    
    // Update recommendations
    updateWeatherRecommendations(json);
    
    // Check and show weather alerts based on conditions
    checkWeatherAlerts(json);
}

// Display 5-day forecast
function displayForecast(forecastList, unitSymbol) {
    const forecastContainer = document.getElementById('forecastContainer');
    forecastContainer.innerHTML = '';
    
    // Group forecasts by date and get daily data
    const dailyForecasts = {};
    forecastList.forEach(item => {
        const date = new Date(item.dt * 1000).toDateString();
        if (!dailyForecasts[date]) {
            dailyForecasts[date] = item;
        }
    });
    
    // Get next 5 days
    const dates = Object.keys(dailyForecasts).slice(0, 5);
    
    dates.forEach(date => {
        const forecast = dailyForecasts[date];
        const forecastItem = document.createElement('div');
        forecastItem.className = 'forecast-item';
        
        const dayName = new Date(forecast.dt * 1000).toLocaleDateString('en', { weekday: 'short' });
        
        const conditionDesc = (forecast.weather && forecast.weather[0] && forecast.weather[0].description) ? forecast.weather[0].description : 'Weather';
        const forecastHour = new Date(forecast.dt * 1000).getHours();
        const isDayForecast = forecastHour >= 6 && forecastHour < 18;
        const coloredIcon = getColoredIconUrl(forecast.weather?.[0]?.main || 'Clouds', conditionDesc, isDayForecast);
        const fallbackIcon = `https://openweathermap.org/img/wn/${getIconCodeForMain(forecast.weather?.[0]?.main || 'Clouds')}@2x.png`;
        
        forecastItem.innerHTML = `
            <div class="day">${dayName}</div>
            <img src="${coloredIcon}" alt="${conditionDesc}" title="${conditionDesc}" aria-label="${conditionDesc}" role="img" class="forecast-icon" onerror="this.onerror=null;this.src='${fallbackIcon}';">
            <div class="forecast-label">${conditionDesc}</div>
            <div class="forecast-temp">${parseInt(forecast.main.temp)}${unitSymbol}</div>
        `;
        
        forecastContainer.appendChild(forecastItem);
    });
    
    // Store forecast data for hourly view
    window.currentForecastData = forecastList;
    window.currentUnitSymbol = unitSymbol;
    
    forecastSection.classList.add('fadeIn');
}

// Enhanced city suggestions with better global coverage and multiple fallbacks
function showCitySuggestions(query) {
    if (!query || query.length < 1) {
        hideSuggestions();
        return;
    }
    
    const APIKey = '5ef1b4867402348be815fbe7b2e5402d';
    const encodedQuery = encodeURIComponent(query);
    
    // Strategy 1: Use OpenWeatherMap Geocoding API with higher limit
    fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${encodedQuery}&limit=15&appid=${APIKey}`)
        .then(response => {
            if (!response.ok) throw new Error('API error');
            return response.json();
        })
        .then(data => {
            if (data && data.length > 0) {
                // Transform geocoding API response to match our display format
                const suggestions = data.map(location => ({
                    name: location.name,
                    sys: {
                        country: location.country || '',
                        state: location.state || ''
                    },
                    coord: {
                        lat: location.lat,
                        lon: location.lon
                    },
                    state: location.state || ''
                }));
                displaySuggestions(suggestions);
            } else {
                // Strategy 2: Try with different query format (remove special chars, try variations)
                const cleanQuery = query.replace(/[^\w\s]/g, ' ').trim();
                if (cleanQuery !== query) {
                    return fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(cleanQuery)}&limit=15&appid=${APIKey}`)
                        .then(response => response.json())
                        .then(data => {
                            if (data && data.length > 0) {
                                const suggestions = data.map(location => ({
                                    name: location.name,
                                    sys: {
                                        country: location.country || '',
                                        state: location.state || ''
                                    },
                                    coord: {
                                        lat: location.lat,
                                        lon: location.lon
                                    },
                                    state: location.state || ''
                                }));
                                displaySuggestions(suggestions);
                            } else {
                                // Strategy 3: Fallback to find API
                                tryFallbackFindAPI(query, APIKey);
                            }
                        })
                        .catch(() => tryFallbackFindAPI(query, APIKey));
                } else {
                    // Strategy 3: Fallback to find API
                    tryFallbackFindAPI(query, APIKey);
                }
            }
        })
        .catch(error => {
            console.error('Error fetching geocoding suggestions:', error);
            // Try fallback
            tryFallbackFindAPI(query, APIKey);
        });
}

// Fallback function for find API
function tryFallbackFindAPI(query, APIKey) {
    const encodedQuery = encodeURIComponent(query);
    
    // Try exact match first
    fetch(`https://api.openweathermap.org/data/2.5/find?q=${encodedQuery}&type=like&sort=population&cnt=15&appid=${APIKey}`)
        .then(response => response.json())
        .then(data => {
            if (data.cod === '200' && data.list && data.list.length > 0) {
                displaySuggestions(data.list);
            } else {
                // Show message that no results found but keep dropdown visible
                showNoSuggestionsMessage();
            }
        })
        .catch(error => {
            console.error('Error with find API:', error);
            showNoSuggestionsMessage();
        });
}

// Show message when no suggestions found
function showNoSuggestionsMessage() {
    searchSuggestions.innerHTML = '<div class="suggestion-item"><div class="suggestion-main"><div class="suggestion-city" style="color: #7f8c8d; font-style: italic;">No cities found. Try a different search term.</div></div></div>';
    searchSuggestions.style.display = 'block';
}

// Fallback geocoding search for better global coverage
function searchWithGeocodingAPI(query) {
    // Using OpenCage Geocoding API (free tier: 2,500 requests/day)
    const geocodingKey = 'YOUR_OPENCAGE_KEY'; // Replace with your actual key from opencagedata.com
    
    if (geocodingKey === 'YOUR_OPENCAGE_KEY') {
        hideSuggestions();
        return;
    }
    
    fetch(`https://api.opencagedata.com/geocode/v1/json?q=${query}&key=${geocodingKey}&limit=5&no_annotations=1`)
        .then(response => response.json())
        .then(data => {
            if (data.results && data.results.length > 0) {
                const suggestions = data.results.map(result => ({
                    name: result.components.city || result.components.town || result.components.village || result.formatted.split(',')[0],
                    sys: {
                        country: result.components.country_code?.toUpperCase() || ''
                    },
                    coord: {
                        lat: result.geometry.lat,
                        lon: result.geometry.lng
                    }
                }));
                displaySuggestions(suggestions);
            } else {
                hideSuggestions();
            }
        })
        .catch(error => {
            console.error('Error fetching geocoding suggestions:', error);
            hideSuggestions();
        });
}

// Country code to name mapping
const countryNames = {
    'US': 'United States', 'GB': 'United Kingdom', 'CA': 'Canada', 'AU': 'Australia',
    'FR': 'France', 'DE': 'Germany', 'IT': 'Italy', 'ES': 'Spain', 'NL': 'Netherlands',
    'BE': 'Belgium', 'CH': 'Switzerland', 'AT': 'Austria', 'SE': 'Sweden', 'NO': 'Norway',
    'DK': 'Denmark', 'FI': 'Finland', 'PL': 'Poland', 'CZ': 'Czech Republic', 'IE': 'Ireland',
    'PT': 'Portugal', 'GR': 'Greece', 'HU': 'Hungary', 'RO': 'Romania', 'BG': 'Bulgaria',
    'HR': 'Croatia', 'SI': 'Slovenia', 'SK': 'Slovakia', 'EE': 'Estonia', 'LV': 'Latvia',
    'LT': 'Lithuania', 'LU': 'Luxembourg', 'MT': 'Malta', 'CY': 'Cyprus', 'IS': 'Iceland',
    'JP': 'Japan', 'CN': 'China', 'KR': 'South Korea', 'IN': 'India', 'ID': 'Indonesia',
    'TH': 'Thailand', 'VN': 'Vietnam', 'PH': 'Philippines', 'MY': 'Malaysia', 'SG': 'Singapore',
    'NZ': 'New Zealand', 'ZA': 'South Africa', 'EG': 'Egypt', 'MA': 'Morocco', 'KE': 'Kenya',
    'NG': 'Nigeria', 'GH': 'Ghana', 'TZ': 'Tanzania', 'ET': 'Ethiopia', 'UG': 'Uganda',
    'MX': 'Mexico', 'BR': 'Brazil', 'AR': 'Argentina', 'CL': 'Chile', 'CO': 'Colombia',
    'PE': 'Peru', 'VE': 'Venezuela', 'EC': 'Ecuador', 'BO': 'Bolivia', 'PY': 'Paraguay',
    'UY': 'Uruguay', 'PK': 'Pakistan', 'BD': 'Bangladesh', 'LK': 'Sri Lanka', 'NP': 'Nepal',
    'AF': 'Afghanistan', 'IR': 'Iran', 'IQ': 'Iraq', 'SA': 'Saudi Arabia', 'AE': 'United Arab Emirates',
    'IL': 'Israel', 'JO': 'Jordan', 'LB': 'Lebanon', 'SY': 'Syria', 'TR': 'Turkey', 'RU': 'Russia',
    'UA': 'Ukraine', 'BY': 'Belarus', 'KZ': 'Kazakhstan', 'UZ': 'Uzbekistan', 'GE': 'Georgia'
};

function getCountryName(code) {
    return countryNames[code] || code;
}

function displaySuggestions(cities) {
    searchSuggestions.innerHTML = '';
    
    cities.forEach(city => {
        const suggestionItem = document.createElement('div');
        suggestionItem.className = 'suggestion-item';
        
        // Get country name
        const countryCode = city.sys?.country || '';
        const countryName = getCountryName(countryCode);
        
        // Try to get state/province information
        let stateProvince = '';
        if (city.state) {
            stateProvince = city.state;
        } else if (city.sys?.state) {
            stateProvince = city.sys.state;
        }
        
        // Build location string
        let locationParts = [];
        if (stateProvince) {
            locationParts.push(stateProvince);
        }
        locationParts.push(countryName);
        const locationString = locationParts.join(', ');
        
        suggestionItem.innerHTML = `
            <div class="suggestion-main">
                <div class="suggestion-city">${city.name}</div>
                <div class="suggestion-location">
                    ${locationString ? `<i class="fa-solid fa-map-marker-alt"></i> ${locationString}` : ''}
                </div>
            </div>
            <div class="suggestion-coords" data-lat="${city.coord?.lat || ''}" data-lon="${city.coord?.lon || ''}"></div>
        `;
        
        suggestionItem.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            // Use coordinates if available for more accurate search
            if (city.coord?.lat && city.coord?.lon) {
                searchWeatherByCoords(city.coord.lat, city.coord.lon);
                cityInput.value = `${city.name}${locationString ? `, ${locationString}` : ''}`;
                currentCity = city.name;
            } else {
                cityInput.value = city.name;
                currentCity = city.name;
                searchWeather(city.name);
            }
            hideSuggestions();
        });
        
        searchSuggestions.appendChild(suggestionItem);
    });
    
    searchSuggestions.style.display = 'block';
}

function hideSuggestions() {
    searchSuggestions.style.display = 'none';
}

// Show loading state
function showLoading() {
    hideError();
    weatherBox.style.display = 'none';
    weatherDetails.style.display = 'none';
    additionalWeatherDetails.style.display = 'none';
    forecastSection.style.display = 'none';
}

// Show error state with enhanced information
function showError(searchedCity) {
    // Show welcome overlay again if error
    const welcomeOverlay = document.getElementById('welcomeOverlay');
    if (welcomeOverlay) {
        welcomeOverlay.style.display = 'flex';
        setTimeout(() => {
            welcomeOverlay.style.opacity = '1';
        }, 100);
    }
    
    weatherBox.style.display = 'none';
    weatherDetails.style.display = 'none';
    additionalWeatherDetails.style.display = 'none';
    forecastSection.style.display = 'none';
    error404.style.display = 'block';
    error404.classList.add('fadeIn');
    
    // Update error message with searched city
    const errorMessage = document.querySelector('.not-found p');
    errorMessage.textContent = `"${searchedCity}" not found. Please try a different search.`;
}

// Hide error state
function hideError() {
    error404.style.display = 'none';
    error404.classList.remove('fadeIn');
    forecastSection.style.display = '';
    additionalWeatherDetails.style.display = '';
}

// Favorites functionality
function toggleFavorite(city) {
    const index = favorites.indexOf(city);
    if (index > -1) {
        favorites.splice(index, 1);
    } else {
        favorites.push(city);
    }
    
    localStorage.setItem('weatherFavorites', JSON.stringify(favorites));
    loadFavorites();
    updateFavoriteButton();
}

function updateFavoriteButton() {
    const favoriteBtn = document.querySelector('.favorite-btn');
    if (favorites.includes(currentCity)) {
        favoriteBtn.classList.add('favorited');
    } else {
        favoriteBtn.classList.remove('favorited');
    }
}

function loadFavorites() {
    const favoritesList = document.querySelector('.favorites-list');
    favoritesList.innerHTML = '';
    
    favorites.forEach(city => {
        const favoriteItem = document.createElement('button');
        favoriteItem.className = 'favorite-city';
        favoriteItem.innerHTML = `
            ${city}
            <span class="remove-btn" onclick="removeFavorite('${city}')">×</span>
        `;
        
        favoriteItem.addEventListener('click', (e) => {
            if (!e.target.classList.contains('remove-btn')) {
                currentCity = city;
                document.querySelector('.search-box input').value = city;
                searchWeather(city);
            }
        });
        
        favoritesList.appendChild(favoriteItem);
    });
    
    if (favorites.length > 0) {
        favoritesSection.classList.add('fadeIn');
    }
}

function removeFavorite(city) {
    event.stopPropagation();
    const index = favorites.indexOf(city);
    if (index > -1) {
        favorites.splice(index, 1);
        localStorage.setItem('weatherFavorites', JSON.stringify(favorites));
        loadFavorites();
        updateFavoriteButton();
    }
}


// ===== NEW EXCITING FEATURES =====

// Initialize all new features
function initializeNewFeatures() {
    initializeWeatherGame();
    initializeAudioControls();
    initializeWeatherAlerts();
    initializeActivities();
    initializeClothingRecommendations();
    initializeStatistics();
}

// Weather game functionality
function initializeWeatherGame() {
    const gameStartBtn = document.querySelector('.game-start-btn');
    gameStartBtn.addEventListener('click', startWeatherGame);
    
    let gameScore = 0;
    let gameStreak = 0;
    let currentQuestion = null;
    
    function startWeatherGame() {
        gameScore = 0;
        gameStreak = 0;
        updateGameScore();
        generateQuestion();
    }
    
    function generateQuestion() {
        const weatherQuestions = [
            {
                question: "What weather condition is associated with thunderstorms?",
                options: ["Rain", "Snow", "Sunny", "Cloudy"],
                correct: 0
            },
            {
                question: "Which temperature is considered freezing?",
                options: ["32°F", "50°F", "70°F", "90°F"],
                correct: 0
            },
            {
                question: "What causes wind?",
                options: ["Temperature differences", "Humidity", "Pressure", "All of the above"],
                correct: 3
            },
            {
                question: "What is the main component of clouds?",
                options: ["Water vapor", "Dust", "Smoke", "Gas"],
                correct: 0
            },
            {
                question: "Which season has the longest days?",
                options: ["Spring", "Summer", "Fall", "Winter"],
                correct: 1
            }
        ];
        
        currentQuestion = weatherQuestions[Math.floor(Math.random() * weatherQuestions.length)];
        
        document.getElementById('gameQuestion').textContent = currentQuestion.question;
        
        const optionsContainer = document.getElementById('gameOptions');
        optionsContainer.innerHTML = '';
        
        currentQuestion.options.forEach((option, index) => {
            const optionBtn = document.createElement('button');
            optionBtn.className = 'game-option';
            optionBtn.textContent = option;
            optionBtn.addEventListener('click', () => checkAnswer(index));
            optionsContainer.appendChild(optionBtn);
        });
    }
    
    function checkAnswer(selectedIndex) {
        const options = document.querySelectorAll('.game-option');
        
        options.forEach((option, index) => {
            if (index === currentQuestion.correct) {
                option.classList.add('correct');
            } else if (index === selectedIndex && index !== currentQuestion.correct) {
                option.classList.add('wrong');
            }
            option.disabled = true;
        });
        
        if (selectedIndex === currentQuestion.correct) {
            gameScore += 10;
            gameStreak++;
        } else {
            gameStreak = 0;
        }
        
        updateGameScore();
        
        setTimeout(() => {
            generateQuestion();
        }, 2000);
    }
    
    function updateGameScore() {
        document.getElementById('gameScore').textContent = gameScore;
        document.getElementById('gameStreak').textContent = gameStreak;
    }
}

// Audio controls functionality
function initializeAudioControls() {
    const audioBtns = document.querySelectorAll('.audio-btn');
    const volumeSlider = document.getElementById('volumeSlider');
    
    let currentAudio = null;
    
    audioBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const sound = btn.getAttribute('data-sound');
            
            // Stop current audio
            if (currentAudio) {
                currentAudio.pause();
                currentAudio.currentTime = 0;
            }
            
            // Remove active class from all buttons
            audioBtns.forEach(b => b.classList.remove('active'));
            
            if (btn.classList.contains('active')) {
                btn.classList.remove('active');
                currentAudio = null;
            } else {
                btn.classList.add('active');
                playWeatherSound(sound);
            }
        });
    });
    
    volumeSlider.addEventListener('input', (e) => {
        if (currentAudio) {
            currentAudio.volume = e.target.value / 100;
        }
    });
    
    function playWeatherSound(sound) {
        // Create audio context for web audio (simulated sounds)
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // Generate different sounds based on weather type
        switch(sound) {
            case 'rain':
                playRainSound(audioContext);
                break;
            case 'thunder':
                playThunderSound(audioContext);
                break;
            case 'wind':
                playWindSound(audioContext);
                break;
            case 'birds':
                playBirdsSound(audioContext);
                break;
            case 'ocean':
                playOceanSound(audioContext);
                break;
        }
    }
    
    function playRainSound(ctx) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        
        oscillator.frequency.setValueAtTime(200, ctx.currentTime);
        oscillator.type = 'sawtooth';
        
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 2);
        
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 2);
    }
    
    function playThunderSound(ctx) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        
        oscillator.frequency.setValueAtTime(80, ctx.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(20, ctx.currentTime + 0.5);
        oscillator.type = 'sawtooth';
        
        gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
        
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.5);
    }
    
    function playWindSound(ctx) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        
        oscillator.frequency.setValueAtTime(100, ctx.currentTime);
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.05, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 3);
        
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 3);
    }
    
    function playBirdsSound(ctx) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        
        oscillator.frequency.setValueAtTime(800, ctx.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.3);
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.3);
    }
    
    function playOceanSound(ctx) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        
        oscillator.frequency.setValueAtTime(60, ctx.currentTime);
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.08, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 4);
        
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 4);
    }
}

// Weather alerts functionality
function initializeWeatherAlerts() {
    // Alerts will be shown based on actual weather conditions
    // This function is kept for future API integration
}

function showWeatherAlert(message, type = "info") {
    const alertsContainer = document.getElementById('weatherAlerts');
    
    const alertDiv = document.createElement('div');
    alertDiv.className = `alert-item ${type}`;
    alertDiv.innerHTML = `
        <i class="fa-solid fa-exclamation-triangle"></i>
        <span>${message}</span>
    `;
    
    alertsContainer.appendChild(alertDiv);
    alertsContainer.classList.add('fadeIn');
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
        alertDiv.remove();
    }, 5000);
}

// Activities functionality
function initializeActivities() {
    const activitiesGrid = document.getElementById('activitiesGrid');
    
    const activities = [
        { icon: "🏃‍♂️", title: "Running", desc: "Perfect weather for outdoor exercise" },
        { icon: "🚴‍♂️", title: "Cycling", desc: "Great day for a bike ride" },
        { icon: "🏕️", title: "Camping", desc: "Ideal conditions for outdoor camping" },
        { icon: "🎣", title: "Fishing", desc: "Good weather for fishing" },
        { icon: "🏖️", title: "Beach Day", desc: "Perfect for beach activities" },
        { icon: "🎾", title: "Tennis", desc: "Great weather for outdoor sports" },
        { icon: "🥾", title: "Hiking", desc: "Excellent conditions for hiking" },
        { icon: "🏄‍♂️", title: "Surfing", desc: "Good waves for surfing" }
    ];
    
    activities.forEach(activity => {
        const activityCard = document.createElement('div');
        activityCard.className = 'activity-card';
        activityCard.innerHTML = `
            <div class="activity-icon">${activity.icon}</div>
            <div class="activity-title">${activity.title}</div>
            <div class="activity-desc">${activity.desc}</div>
        `;
        activitiesGrid.appendChild(activityCard);
    });
}

// Clothing recommendations functionality
function initializeClothingRecommendations() {
    const clothingContainer = document.getElementById('clothingRecommendations');
    
    const clothingItems = [
        { icon: "👕", name: "T-Shirt", temp: "20°C+" },
        { icon: "👔", name: "Shirt", temp: "15-25°C" },
        { icon: "🧥", name: "Jacket", temp: "5-15°C" },
        { icon: "🧣", name: "Scarf", temp: "0-10°C" },
        { icon: "🧤", name: "Gloves", temp: "Below 5°C" },
        { icon: "👢", name: "Boots", temp: "Rainy weather" },
        { icon: "👟", name: "Sneakers", temp: "Dry weather" },
        { icon: "🕶️", name: "Sunglasses", temp: "Sunny weather" }
    ];
    
    clothingItems.forEach(item => {
        const clothingItem = document.createElement('div');
        clothingItem.className = 'clothing-item';
        clothingItem.innerHTML = `
            <div class="clothing-icon">${item.icon}</div>
            <div class="clothing-name">${item.name}</div>
            <div class="clothing-temp">${item.temp}</div>
        `;
        clothingContainer.appendChild(clothingItem);
    });
}

// Statistics functionality
function initializeStatistics() {
    // This would typically fetch historical weather data
    // For demo purposes, we'll show sample statistics
    updateStatistics({
        avgTemp: "22°C",
        avgHumidity: "65%",
        avgWind: "12 km/h",
        sunnyDays: "8/10"
    });
}

function updateStatistics(stats) {
    document.getElementById('avgTemp').textContent = stats.avgTemp;
    document.getElementById('avgHumidity').textContent = stats.avgHumidity;
    document.getElementById('avgWind').textContent = stats.avgWind;
    document.getElementById('sunnyDays').textContent = stats.sunnyDays;
}

// ===== NEW FEATURES IMPLEMENTATION =====

// Update Weather Metrics (UV Index, Air Quality)
function updateWeatherMetrics(json) {
    // Simulated UV Index based on weather conditions (more realistic)
    // UV Index depends on weather condition, not just random
    const weatherMain = json.weather[0].main;
    const weatherDesc = json.weather[0].description.toLowerCase();
    
    let uvIndex;
    
    // Calculate UV Index based on weather conditions
    if (weatherMain === 'Clear' && !weatherDesc.includes('cloud')) {
        // Clear skies = higher UV (3-10, more likely 5-8)
        uvIndex = Math.floor(Math.random() * 6) + 4; // 4-9
    } else if (weatherMain === 'Clouds') {
        if (weatherDesc.includes('few') || weatherDesc.includes('scattered')) {
            // Few clouds = moderate UV (2-6)
            uvIndex = Math.floor(Math.random() * 5) + 2; // 2-6
        } else {
            // Overcast = low UV (0-3)
            uvIndex = Math.floor(Math.random() * 4); // 0-3
        }
    } else if (weatherMain === 'Rain' || weatherMain === 'Drizzle' || weatherMain === 'Thunderstorm') {
        // Rainy = very low UV (0-2)
        uvIndex = Math.floor(Math.random() * 3); // 0-2
    } else if (weatherMain === 'Snow') {
        // Snow = low UV but can be higher due to reflection (1-4)
        uvIndex = Math.floor(Math.random() * 4) + 1; // 1-4
    } else if (weatherMain === 'Mist' || weatherMain === 'Fog' || weatherMain === 'Haze') {
        // Misty/foggy = low UV (0-2)
        uvIndex = Math.floor(Math.random() * 3); // 0-2
    } else {
        // Default for other conditions (1-5)
        uvIndex = Math.floor(Math.random() * 5) + 1; // 1-5
    }
    
    document.getElementById('uvIndex').textContent = uvIndex;
    
    let uvStatus = '';
    if (uvIndex <= 2) uvStatus = 'Low';
    else if (uvIndex <= 5) uvStatus = 'Moderate';
    else if (uvIndex <= 7) uvStatus = 'High';
    else uvStatus = 'Very High';
    
    document.getElementById('uvStatus').textContent = uvStatus;
    
    // Simulated Air Quality (OpenWeatherMap free tier doesn't include AQI)
    const aqi = Math.floor(Math.random() * 300) + 50; // 50-350
    document.getElementById('airQuality').textContent = aqi;
    
    let aqStatus = '';
    if (aqi <= 50) aqStatus = 'Good';
    else if (aqi <= 100) aqStatus = 'Moderate';
    else if (aqi <= 150) aqStatus = 'Unhealthy';
    else aqStatus = 'Very Unhealthy';
    
    document.getElementById('aqStatus').textContent = aqStatus;
}

// Update Wind Direction
function updateWindDirection(degrees) {
    const compassArrow = document.getElementById('compassArrow');
    const windDirectionText = document.getElementById('windDirectionText');
    
    // Rotate arrow to point in wind direction
    compassArrow.style.transform = `translate(-50%, -100%) rotate(${degrees}deg)`;
    
    // Convert degrees to direction
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(degrees / 22.5) % 16;
    windDirectionText.textContent = directions[index];
}

// Update Weather Chart
function updateWeatherChart(json) {
    const canvas = document.getElementById('weatherChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const unitSymbol = currentUnit === 'metric' ? '°C' : '°F';
    
    // Update temp unit in legend
    const tempUnitEl = document.getElementById('tempUnit');
    if (tempUnitEl) tempUnitEl.textContent = unitSymbol;
    
    // Set canvas dimensions
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Simulate 24-hour data (in real app, you'd fetch hourly forecast)
    const hours = Array.from({length: 24}, (_, i) => i);
    const temps = hours.map(() => json.main.temp + (Math.random() * 10 - 5));
    const humidity = hours.map(() => json.main.humidity + (Math.random() * 20 - 10));
    
    // Find min and max values for both
    const minTemp = Math.min(...temps);
    const maxTemp = Math.max(...temps);
    const minHumidity = Math.min(...humidity);
    const maxHumidity = Math.max(...humidity);
    
    const padding = 50;
    const chartWidth = canvas.width - padding * 2;
    const chartHeight = canvas.height - padding * 2;
    
    // Draw grid lines for better readability
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 0.5;
    // Horizontal grid lines (4 lines)
    for (let i = 0; i <= 4; i++) {
        const y = padding + (chartHeight / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(padding + chartWidth, y);
        ctx.stroke();
    }
    // Vertical grid lines (every 4 hours)
    for (let i = 0; i <= 6; i++) {
        const x = padding + (chartWidth / 6) * i;
        ctx.beginPath();
        ctx.moveTo(x, padding);
        ctx.lineTo(x, padding + chartHeight);
        ctx.stroke();
    }
    
    // Draw temperature line (RED)
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    
    temps.forEach((temp, index) => {
        const x = padding + (index / (temps.length - 1)) * chartWidth;
        const y = padding + chartHeight - ((temp - minTemp) / (maxTemp - minTemp)) * chartHeight;
        
        if (index === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
    });
    ctx.stroke();
    
    // Draw humidity line (BLUE)
    ctx.strokeStyle = '#667eea';
    ctx.lineWidth = 3;
    ctx.beginPath();
    
    humidity.forEach((hum, index) => {
        const x = padding + (index / (humidity.length - 1)) * chartWidth;
        const y = padding + chartHeight - ((hum - minHumidity) / (maxHumidity - minHumidity)) * chartHeight;
        
        if (index === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
    });
    ctx.stroke();
    
    // Draw axes
    ctx.strokeStyle = '#7f8c8d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, padding + chartHeight);
    ctx.lineTo(padding + chartWidth, padding + chartHeight);
    ctx.stroke();
    
    // Add Y-axis labels (left side - temperature values)
    ctx.fillStyle = '#ff6b6b';
    ctx.font = '11px Poppins';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    
    // Temperature labels on left
    for (let i = 0; i <= 4; i++) {
        const value = maxTemp - ((maxTemp - minTemp) / 4) * i;
        const y = padding + (chartHeight / 4) * i;
        ctx.fillText(Math.round(value) + unitSymbol, padding - 8, y);
    }
    
    // Humidity labels on right side
    ctx.fillStyle = '#667eea';
    ctx.textAlign = 'left';
    for (let i = 0; i <= 4; i++) {
        const value = maxHumidity - ((maxHumidity - minHumidity) / 4) * i;
        const y = padding + (chartHeight / 4) * i;
        ctx.fillText(Math.round(value) + '%', padding + chartWidth + 8, y);
    }
    
    // Add X-axis labels (hours)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#7f8c8d';
    ctx.font = '11px Poppins';
    for (let i = 0; i <= 6; i++) {
        const hour = (24 / 6) * i;
        const x = padding + (chartWidth / 6) * i;
        const hourLabel = hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : (hour - 12) + ' PM';
        ctx.fillText(hourLabel, x, padding + chartHeight + 8);
    }
    
    // Add axis titles
    ctx.fillStyle = '#2c3e50';
    ctx.font = 'bold 12px Poppins';
    
    // Y-axis title (rotated)
    ctx.save();
    ctx.translate(15, padding + chartHeight / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Values', 0, 0);
    ctx.restore();
    
    // X-axis title
    ctx.fillText('Time (24 hours)', padding + chartWidth / 2, canvas.height - 8);
}


// Initialize Share Feature
function initializeShareFeature() {
    const shareBtn = document.getElementById('shareWeatherBtn');
    
    shareBtn.addEventListener('click', () => {
        shareWeather();
    });
}

// Share Weather Function
function shareWeather() {
    if (!currentCity) {
        showToast('Search for a city first!');
        return;
    }
    
    const temp = document.querySelector('.weather-box .temperature').textContent;
    const desc = document.querySelector('.weather-box .description').textContent;
    
    const shareText = `Current weather in ${currentCity}: ${temp}, ${desc}. Check out WeatherCast Pro!`;
    
    if (navigator.share) {
        navigator.share({
            title: `Weather in ${currentCity}`,
            text: shareText
        }).catch(err => {
            copyToClipboard(shareText);
        });
    } else {
        copyToClipboard(shareText);
    }
}

// Copy to Clipboard
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast('Weather copied to clipboard!');
    }).catch(() => {
        // Fallback for older browsers
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        showToast('Weather copied to clipboard!');
    });
}

// Show Toast Notification
function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideUp 0.3s ease-out reverse';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 2000);
}

// Check Weather Alerts based on conditions
function checkWeatherAlerts(json) {
    const alertsContainer = document.getElementById('weatherAlerts');
    if (!alertsContainer) return;
    
    // Clear existing alerts
    alertsContainer.innerHTML = '';
    
    const temp = parseInt(json.main.temp);
    const weatherMain = json.weather[0].main;
    const windSpeed = parseInt(json.wind.speed);
    
    // Temperature-based alerts
    if (temp > 35) {
        showWeatherAlert("Extreme Heat Warning: Stay hydrated and avoid prolonged sun exposure", "warning");
    } else if (temp < 0) {
        showWeatherAlert("Freezing Temperatures: Dress warmly and watch for icy conditions", "warning");
    }
    
    // Weather condition alerts
    if (weatherMain === 'Thunderstorm') {
        showWeatherAlert("Thunderstorm Alert: Seek shelter indoors and avoid outdoor activities", "warning");
    }
    
    if (weatherMain === 'Snow') {
        showWeatherAlert("Snow Alert: Drive carefully and allow extra travel time", "info");
    }
    
    // Wind alerts
    if (windSpeed > 30) {
        showWeatherAlert("High Wind Warning: Secure outdoor items and use caution", "warning");
    }
    
    // UV Index alert (if available)
    const uvElement = document.getElementById('uvIndex');
    if (uvElement && uvElement.textContent !== '--') {
        const uvIndex = parseInt(uvElement.textContent);
        if (uvIndex > 7) {
            showWeatherAlert("High UV Index: Apply sunscreen and wear protective clothing", "warning");
        }
    }
}


// Rotate Fun Facts
function rotateWeatherFacts() {
    const facts = [
        "Lightning strikes the Earth about 100 times every second!",
        "A single raindrop can fall at speeds of up to 22 mph!",
        "The largest snowflake ever recorded was 15 inches wide!",
        "Wind doesn't make a sound until it blows against something!",
        "Raindrops are actually shaped like hamburger buns, not teardrops!",
        "A bolt of lightning can reach temperatures of 53,000°F!",
        "Clouds can weigh more than a million pounds!",
        "The coldest temperature ever recorded was -128.6°F in Antarctica!",
        "Hail can fall at speeds of over 100 mph!",
        "There are around 2,000 thunderstorms happening on Earth right now!"
    ];
    
    const factsContent = document.getElementById('weatherFacts');
    if (!factsContent) return;
    
    // Get random fact
    const randomFact = facts[Math.floor(Math.random() * facts.length)];
    factsContent.innerHTML = `<p class="fact-text">${randomFact}</p>`;
    
    // Rotate facts every 10 seconds
    setInterval(() => {
        const newFact = facts[Math.floor(Math.random() * facts.length)];
        factsContent.innerHTML = `<p class="fact-text">${newFact}</p>`;
    }, 10000);
}

// Get Time Ago
function getTimeAgo(index) {
    const times = ['Just now', '5m ago', '10m ago', '1h ago', '2h ago'];
    return times[index] || `${index + 1}h ago`;
}

// Update Weather-Based Background
function updateWeatherBackground(weatherMain) {
    const body = document.body;
    
    // Remove existing weather classes
    body.classList.remove('weather-clear', 'weather-rain', 'weather-clouds', 'weather-snow', 'weather-storm');
    
    // Add new weather class and update gradient
    let gradient = '';
    switch(weatherMain) {
        case 'Clear':
            body.classList.add('weather-clear');
            gradient = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
            break;
        case 'Rain':
            body.classList.add('weather-rain');
            gradient = 'linear-gradient(135deg, #4a5568 0%, #2d3748 100%)';
            break;
        case 'Clouds':
            body.classList.add('weather-clouds');
            gradient = 'linear-gradient(135deg, #718096 0%, #4a5568 100%)';
            break;
        case 'Snow':
            body.classList.add('weather-snow');
            gradient = 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e0 100%)';
            break;
        case 'Thunderstorm':
            body.classList.add('weather-storm');
            gradient = 'linear-gradient(135deg, #1a202c 0%, #2d3748 100%)';
            break;
        default:
            gradient = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    }
    
    body.style.background = gradient;
}

// Update Location Info
function updateLocationInfo(json) {
    const locationInfo = document.getElementById('locationInfo');
    const locationName = document.getElementById('currentLocationName');
    
    if (locationInfo && locationName && json.name) {
        // Get country name
        const countryCode = json.sys?.country || '';
        const countryName = getCountryName(countryCode);
        
        // Build location string with state/province if available
        let locationParts = [];
        
        // Check for state/province
        const stateProvince = json.state || '';
        
        if (stateProvince) {
            locationParts.push(json.name, stateProvince, countryName);
        } else if (countryName) {
            locationParts.push(json.name, countryName);
        } else {
            locationParts.push(json.name);
        }
        
        locationName.textContent = locationParts.join(', ');
        locationInfo.style.display = 'flex';
    }
}

// Update Weather Summary
function updateWeatherSummary(json) {
    const summaryContent = document.getElementById('weatherSummary');
    if (!summaryContent) return;
    
    const temp = parseInt(json.main.temp);
    const desc = json.weather[0].description;
    const humidity = json.main.humidity;
    const windSpeed = parseInt(json.wind.speed);
    
    let summaryText = `Currently experiencing ${desc} with temperatures around ${temp}°${currentUnit === 'metric' ? 'C' : 'F'}. `;
    
    if (humidity > 70) {
        summaryText += `High humidity levels (${humidity}%) may make it feel warmer than the actual temperature. `;
    } else if (humidity < 30) {
        summaryText += `Low humidity (${humidity}%) means dry conditions, so stay hydrated. `;
    }
    
    if (windSpeed > 20) {
        summaryText += `Strong winds at ${windSpeed} km/h are expected, so take precautions if outdoors.`;
    } else {
        summaryText += `Gentle breeze at ${windSpeed} km/h makes for pleasant conditions.`;
    }
    
    summaryContent.innerHTML = `<p>${summaryText}</p>`;
}

// Update Sunrise/Sunset
function updateSunriseSunset(json) {
    const sunriseTime = document.getElementById('sunriseTime');
    const sunsetTime = document.getElementById('sunsetTime');
    
    if (sunriseTime && sunsetTime && json.sys) {
        const sunrise = new Date(json.sys.sunrise * 1000);
        const sunset = new Date(json.sys.sunset * 1000);
        
        sunriseTime.textContent = sunrise.toLocaleTimeString('en-US', { 
            hour: '2-digit', 
            minute: '2-digit',
            hour12: false 
        });
        
        sunsetTime.textContent = sunset.toLocaleTimeString('en-US', { 
            hour: '2-digit', 
            minute: '2-digit',
            hour12: false 
        });
    }
}

// Update Weather Recommendations
function updateWeatherRecommendations(json) {
    const recommendationsContent = document.getElementById('weatherRecommendations');
    if (!recommendationsContent) return;
    
    const recommendations = [];
    const temp = parseInt(json.main.temp);
    const weatherMain = json.weather[0].main;
    const humidity = json.main.humidity;
    const windSpeed = parseInt(json.wind.speed);
    
    // Temperature-based recommendations
    if (temp > 25) {
        recommendations.push('<i class="fa-solid fa-check"></i><span>Stay hydrated and seek shade during peak hours</span>');
    } else if (temp < 10) {
        recommendations.push('<i class="fa-solid fa-check"></i><span>Dress warmly and layer your clothing</span>');
    }
    
    // Weather-based recommendations
    if (weatherMain === 'Rain') {
        recommendations.push('<i class="fa-solid fa-check"></i><span>Bring an umbrella or raincoat when going out</span>');
    }
    
    if (weatherMain === 'Snow') {
        recommendations.push('<i class="fa-solid fa-check"></i><span>Drive carefully and watch for icy conditions</span>');
    }
    
    if (weatherMain === 'Clear') {
        recommendations.push('<i class="fa-solid fa-check"></i><span>Perfect day for outdoor activities and exercise</span>');
    }
    
    // Wind-based recommendations
    if (windSpeed > 15) {
        recommendations.push('<i class="fa-solid fa-check"></i><span>Secure outdoor items due to strong winds</span>');
    }
    
    // Humidity-based recommendations
    if (humidity > 75) {
        recommendations.push('<i class="fa-solid fa-check"></i><span>High humidity - consider light, breathable clothing</span>');
    }
    
    // UV Index recommendations (from earlier UV index calculation)
    const uvElement = document.getElementById('uvIndex');
    if (uvElement && uvElement.textContent !== '--') {
        const uvIndex = parseInt(uvElement.textContent);
        if (uvIndex > 5) {
            recommendations.push('<i class="fa-solid fa-check"></i><span>High UV levels - apply sunscreen and wear sunglasses</span>');
        }
    }
    
    if (recommendations.length === 0) {
        recommendations.push('<i class="fa-solid fa-check"></i><span>Enjoy the pleasant weather conditions!</span>');
    }
    
    recommendationsContent.innerHTML = `
        <div class="recommendations-list">
            ${recommendations.map(rec => `<div class="recommendation-item">${rec}</div>`).join('')}
        </div>
    `;
}
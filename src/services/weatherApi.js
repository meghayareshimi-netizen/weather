import axios from 'axios';

const API_KEY = '8a5127f8e069e81a93b3efb3a8177061';
const BASE_URL = 'https://api.weatherstack.com';

const weatherApi = axios.create({
  baseURL: BASE_URL,
});

export const getCurrentWeather = async (query) => {
  try {
    const response = await weatherApi.get('/current', {
      params: {
        access_key: API_KEY,
        query
      },
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching current weather:', error);
    throw error;
  }
};

export const getForecast = async (query, days = 1) => {
  try {
    const response = await weatherApi.get('/forecast', {
      params: {
        access_key: API_KEY,
        query,
        forecast_days: days
      },
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching forecast:', error);
    throw error;
  }
};

export const getHistoricalWeather = async (query, date) => {
  try {
    const response = await weatherApi.get('/historical', {
      params: {
        access_key: API_KEY,
        query,
        historical_date: date
      },
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching historical weather:', error);
    throw error;
  }
};

export const autocompleteLocation = async (query) => {
  try {
    const response = await weatherApi.get('/autocomplete', {
      params: {
        access_key: API_KEY,
        query
      },
    });
    return response.data;
  } catch (error) {
    console.error('Error during autocomplete:', error);
    throw error;
  }
};

// Open-Meteo Fallback Functions (No Key Required)
export const getFallbackForecast = async (lat, lon) => {
  try {
    const response = await axios.get(`https://api.open-meteo.com/v1/forecast`, {
      params: {
        latitude: lat,
        longitude: lon,
        daily: 'temperature_2m_max,temperature_2m_min,weathercode',
        timezone: 'auto'
      }
    });

    // Map Open-Meteo to a structure similar to Weatherstack
    const forecast = {};
    response.data.daily.time.forEach((date, i) => {
      forecast[date] = {
        mintemp: Math.round(response.data.daily.temperature_2m_min[i]),
        maxtemp: Math.round(response.data.daily.temperature_2m_max[i]),
        condition_code: response.data.daily.weathercode[i]
      };
    });

    return { forecast };
  } catch (error) {
    console.error('Fallback Forecast Error:', error);
    throw error;
  }
};

export const getFallbackHistory = async (lat, lon, date) => {
  try {
    // Open-Meteo historical API requires a slightly different endpoint
    const response = await axios.get(`https://archive-api.open-meteo.com/v1/archive`, {
      params: {
        latitude: lat,
        longitude: lon,
        start_date: date,
        end_date: date,
        daily: 'temperature_2m_max,temperature_2m_min,weathercode',
        timezone: 'auto'
      }
    });

    if (!response.data.daily) return { historical: null };

    return {
      historical: {
        [date]: {
          mintemp: Math.round(response.data.daily.temperature_2m_min[0]),
          maxtemp: Math.round(response.data.daily.temperature_2m_max[0]),
          condition_code: response.data.daily.weathercode[0]
        }
      }
    };
  } catch (error) {
    console.error('Fallback History Error:', error);
    return { historical: null };
  }
};

// Open-Meteo Geocoding Fallback
export const getFallbackGeocoding = async (query) => {
  console.log(`Fallback Geocoding Request: ${query}`);
  try {
    const response = await axios.get(`https://geocoding-api.open-meteo.com/v1/search`, {
      params: {
        name: query,
        count: 5,
        language: 'en',
        format: 'json'
      }
    });

    if (!response.data.results || response.data.results.length === 0) {
      console.warn(`No results from fallback geocoding for: ${query}`);
      return { results: [] };
    }

    // Map to Weatherstack autocomplete format
    const results = response.data.results.map(item => ({
      name: item.name,
      region: item.admin1 || item.country,
      country: item.country,
      lat: item.latitude,
      lon: item.longitude
    }));

    return { results };
  } catch (error) {
    console.error('Fallback Geocoding Error:', error);
    throw error;
  }
};

// Open-Meteo Current Weather Fallback
export const getFallbackCurrent = async (lat, lon) => {
  try {
    const response = await axios.get(`https://api.open-meteo.com/v1/forecast`, {
      params: {
        latitude: lat,
        longitude: lon,
        current_weather: true,
        hourly: 'relativehumidity_2m,apparent_temperature,uv_index,pressure_msl,visibility,cloudcover,precipitation',
        timezone: 'auto'
      }
    });

    const current = response.data.current_weather;
    const hourly = response.data.hourly;
    const nowIdx = 0; // Simplified for this implementation

    return {
      current: {
        temperature: Math.round(current.temperature),
        wind_speed: Math.round(current.windspeed),
        humidity: hourly.relativehumidity_2m[nowIdx],
        feelslike: Math.round(hourly.apparent_temperature[nowIdx]),
        uv_index: Math.round(hourly.uv_index[nowIdx]),
        pressure: Math.round(hourly.pressure_msl[nowIdx]),
        visibility: Math.round(hourly.visibility[nowIdx] / 1000), // Convert to km
        cloudcover: hourly.cloudcover[nowIdx],
        precip: hourly.precipitation[nowIdx],
        weather_descriptions: ["Weather data provided by Open-Meteo"],
        weather_icons: ["https://cdn.worldweatheronline.com/images/wsymbols01_png_64/wsymbol_0001_sunny.png"] // Placeholder dynamic icon logic could be added
      },
      location: {
        name: "Resolved Location", // Will be overridden by search query
        lat,
        lon
      }
    };
  } catch (error) {
    console.error('Fallback Current Error:', error);
    throw error;
  }
};

export default weatherApi;

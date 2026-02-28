import React, { useState, useEffect } from 'react';
import { Search, Wind, Droplets, Thermometer, Calendar, History, Cloud } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getCurrentWeather, getForecast, getHistoricalWeather, autocompleteLocation, getFallbackForecast, getFallbackHistory, getFallbackGeocoding, getFallbackCurrent } from './services/weatherApi';
import GlassCard from './components/GlassCard';

function App() {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [weatherData, setWeatherData] = useState(null);
  const [activeTab, setActiveTab] = useState('current');
  const [selectedDate, setSelectedDate] = useState(new Date(Date.now() - 86400000).toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchWeather = async (searchQuery) => {
    setLoading(true);
    setError(null);
    try {
      let data;

      const tryWithFallback = async (originalSearchQuery) => {
        console.log(`Switching to full fallback provider (Open-Meteo) for: ${originalSearchQuery}`);
        let lat, lon, resolvedName;
        let geoData = await getFallbackGeocoding(originalSearchQuery);

        // Alias Mapping for commonly searched cities that might have variations
        const aliases = {
          'bengaluru': 'Bangalore',
          'bangalore': 'Bengaluru',
          'mumbai': 'Bombay',
          'chennai': 'Madras',
          'kolkata': 'Calcutta'
        };

        if ((!geoData.results || geoData.results.length === 0) && aliases[originalSearchQuery.toLowerCase()]) {
          const alias = aliases[originalSearchQuery.toLowerCase()];
          console.log(`Retrying fallback geocoding with alias: ${alias}`);
          geoData = await getFallbackGeocoding(alias);
        }

        if (geoData.results && geoData.results.length > 0) {
          const topResult = geoData.results[0];
          lat = topResult.lat;
          lon = topResult.lon;
          resolvedName = topResult.name;
        } else {
          throw new Error(`Location "${originalSearchQuery}" not found in fallback source. Please try a different name.`);
        }

        const currentFallback = await getFallbackCurrent(lat, lon);
        const baseData = { ...currentFallback, location: { ...currentFallback.location, name: resolvedName } };

        if (activeTab === 'current') {
          data = baseData;
        } else if (activeTab === 'forecast') {
          const fallbackData = await getFallbackForecast(lat, lon);
          data = { ...baseData, ...fallbackData };
        } else {
          const fallbackData = await getFallbackHistory(lat, lon, selectedDate);
          data = { ...baseData, ...fallbackData };
        }
      };

      if (activeTab === 'current') {
        try {
          data = await getCurrentWeather(searchQuery);
          if (data && data.success === false && (data.error?.code === 104 || data.error?.code === 105)) {
            await tryWithFallback(searchQuery);
          }
        } catch (err) {
          await tryWithFallback(searchQuery);
        }
      } else {
        try {
          if (activeTab === 'forecast') {
            data = await getForecast(searchQuery, 7);
          } else {
            data = await getHistoricalWeather(searchQuery, selectedDate);
          }

          if (data && data.success === false && (data.error?.code === 104 || data.error?.code === 105 || data.error?.info?.toLowerCase().includes('plan'))) {
            throw new Error('resilience_fallback');
          }
        } catch (err) {
          if (err.message === 'resilience_fallback' || err.response?.status === 400 || err.response?.status === 403 || err.response?.status === 429) {
            await tryWithFallback(searchQuery);
          } else {
            throw err;
          }
        }
      }

      if (data && data.success === false && data.error) {
        throw new Error(data.error.info || 'API Error');
      }

      setWeatherData(data);
      setSuggestions([]);
    } catch (err) {
      console.error('Fetch Error:', err);
      const errorMessage = err.response?.data?.error?.info || err.message;
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) fetchWeather(query);
  };

  const handleAutocomplete = async (val) => {
    setQuery(val);
    if (val.length > 2) {
      try {
        const res = await autocompleteLocation(val);
        if (res.results) {
          setSuggestions(res.results);
        } else if (res.success === false) {
          // Fallback geocoding if rate limited
          const fallbackRes = await getFallbackGeocoding(val);
          if (fallbackRes.results) setSuggestions(fallbackRes.results);
        }
      } catch (err) {
        // Silent fallback for geocoding
        try {
          const fallbackRes = await getFallbackGeocoding(val);
          if (fallbackRes.results) setSuggestions(fallbackRes.results);
        } catch (fallbackErr) {
          console.error('All geocoding sources failed');
        }
      }
    } else {
      setSuggestions([]);
    }
  };

  useEffect(() => {
    if (weatherData && query) {
      fetchWeather(query);
    }
  }, [activeTab, selectedDate]);

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl min-h-screen flex flex-col gap-6">
      <header className="flex flex-col gap-4 text-center mt-8">
        <h1 className="text-5xl font-bold tracking-tight text-white drop-shadow-lg">SkyGlass.</h1>
        <p className="text-white/70 text-lg">Premium Weather Intelligence</p>
      </header>

      <div className="relative group">
        <form onSubmit={handleSearch} className="relative z-20">
          <input
            type="text"
            className="glass-input w-full pl-12 pr-4 py-4 text-lg"
            placeholder="Search city, country..."
            value={query}
            onChange={(e) => handleAutocomplete(e.target.value)}
          />
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/50 group-focus-within:text-accent-color transition-colors" />
          <button type="submit" className="glass-button absolute right-2 top-2 bottom-2 px-6">
            Explore
          </button>
        </form>

        <AnimatePresence>
          {suggestions.length > 0 && (
            <motion.ul
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute z-10 w-full mt-2 glass-card overflow-hidden shadow-2xl"
            >
              {suggestions.map((item, idx) => (
                <li
                  key={idx}
                  className="px-6 py-3 hover:bg-white/10 cursor-pointer transition-colors text-white border-b border-white/5 last:border-none"
                  onClick={() => {
                    setQuery(item.name);
                    fetchWeather(item.name);
                    setSuggestions([]);
                  }}
                >
                  <span className="font-semibold">{item.name}</span>, {item.region}, {item.country}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-col items-center gap-4">
        <div className="flex justify-center gap-4">
          {[
            { id: 'current', label: 'Current', icon: Cloud },
            { id: 'forecast', label: 'Forecast', icon: Calendar },
            { id: 'history', label: 'History', icon: History }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-2 rounded-xl transition-all duration-300 ${activeTab === tab.id
                ? 'bg-white/20 shadow-lg text-white font-bold backdrop-blur-md border border-white/30'
                : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
            >
              <tab.icon size={18} />
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'history' && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 bg-white/5 p-2 rounded-xl border border-white/10"
          >
            <span className="text-white/60 text-sm font-medium pl-2">Select Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-white border-none outline-none cursor-pointer [color-scheme:dark]"
              max={new Date(Date.now() - 86400000).toISOString().split('T')[0]}
            />
          </motion.div>
        )}
      </div>

      {loading && (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-accent-color border-t-transparent"></div>
        </div>
      )}

      {error && (
        <GlassCard className="border-red-500/30 bg-red-500/10 text-center py-4">
          <p className="text-red-200">Error: {error}</p>
        </GlassCard>
      )}

      <AnimatePresence mode="wait">
        {weatherData && !loading && !error && (
          <motion.div
            key={weatherData.location?.name + activeTab}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col gap-6"
          >
            <GlassCard className="flex flex-col md:flex-row justify-between items-center gap-8 relative overflow-hidden">
              <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-accent-color/20 rounded-full blur-[100px]"></div>

              <div className="flex flex-col gap-2 z-10">
                <span className="text-white/60 font-medium uppercase tracking-widest text-xs">Right Now in</span>
                <h2 className="text-4xl font-bold">{weatherData.location.name}</h2>
                <span className="text-white/60">{weatherData.location.region}, {weatherData.location.country}</span>
                <div className="mt-4 flex items-center gap-4">
                  <img src={weatherData.current.weather_icons[0]} alt="weather icon" className="w-20 h-20 rounded-2xl shadow-xl border-2 border-white/20" />
                  <div>
                    <span className="text-6xl font-black">{weatherData.current.temperature}°</span>
                    <p className="text-white/70 italic">{weatherData.current.weather_descriptions[0]}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 w-full md:w-auto z-10">
                <div className="bg-white/5 p-4 rounded-2xl flex flex-col gap-1 border border-white/5">
                  <Wind className="text-accent-color" size={20} />
                  <span className="text-2xl font-bold">{weatherData.current.wind_speed} <span className="text-xs font-normal">km/h</span></span>
                  <span className="text-white/40 text-sm">Wind Speed</span>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl flex flex-col gap-1 border border-white/5">
                  <Droplets className="text-blue-400" size={20} />
                  <span className="text-2xl font-bold">{weatherData.current.humidity}%</span>
                  <span className="text-white/40 text-sm">Humidity</span>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl flex flex-col gap-1 border border-white/5">
                  <Thermometer className="text-orange-400" size={20} />
                  <span className="text-2xl font-bold">{weatherData.current.feelslike}°</span>
                  <span className="text-white/40 text-sm">Feels Like</span>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl flex flex-col gap-1 border border-white/5">
                  <Cloud className="text-gray-300" size={20} />
                  <span className="text-2xl font-bold">{weatherData.current.uv_index}</span>
                  <span className="text-white/40 text-sm">UV Index</span>
                </div>
              </div>
            </GlassCard>

            {activeTab === 'current' && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Pressure', value: `${weatherData.current.pressure} mb` },
                  { label: 'Precipitation', value: `${weatherData.current.precip} mm` },
                  { label: 'Visibility', value: `${weatherData.current.visibility} km` },
                  { label: 'Cloud Cover', value: `${weatherData.current.cloudcover}%` }
                ].map((stat, i) => (
                  <GlassCard key={i} className="py-4 text-center">
                    <span className="text-white/40 text-xs uppercase tracking-tighter">{stat.label}</span>
                    <p className="text-xl font-bold">{stat.value}</p>
                  </GlassCard>
                ))}
              </div>
            )}

            {activeTab === 'forecast' && weatherData.forecast && (
              <GlassCard className="flex flex-col gap-4">
                <h3 className="text-xl font-bold border-b border-white/10 pb-2">Weekly Forecast</h3>
                <div className="flex flex-col gap-2">
                  {Object.entries(weatherData.forecast).map(([date, data], i) => (
                    <div key={i} className="flex justify-between items-center p-3 hover:bg-white/5 rounded-xl transition-all">
                      <span>{date}</span>
                      <div className="flex items-center gap-4">
                        <span className="text-white/60">{data.mintemp}° / <span className="text-white font-bold">{data.maxtemp}°</span></span>
                        <span className="bg-accent-color/20 text-accent-color px-2 py-1 rounded text-xs font-bold">{data.totalsnow ? 'Snow' : 'Clear'}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-white/40 italic mt-2">* Dynamic data based on API response capabilities</p>
              </GlassCard>
            )}

            {activeTab === 'history' && (
              <GlassCard className="flex flex-col gap-4">
                <h3 className="text-xl font-bold border-b border-white/10 pb-2">Historical Weather Data</h3>
                {weatherData?.historical ? (
                  <div className="flex flex-col gap-2">
                    {Object.entries(weatherData.historical).map(([date, data], i) => (
                      <div key={i} className="flex justify-between items-center p-3 hover:bg-white/5 rounded-xl transition-all">
                        <span className="font-semibold">{date}</span>
                        <div className="flex items-center gap-4">
                          <span className="text-white/60">Min: <span className="text-white">{data.mintemp}°</span> / Max: <span className="text-white font-bold">{data.maxtemp}°</span></span>
                          <div className="bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full text-xs font-bold border border-blue-500/30">Historical</div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-white/40 italic">
                    {loading ? 'Fetching historical insights...' : 'No historical data found for this date/location.'}
                  </div>
                )}
              </GlassCard>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {!weatherData && !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-center gap-6">
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 4, repeat: Infinity }}
            className="bg-white/10 p-8 rounded-full backdrop-blur-xl border border-white/10"
          >
            <Cloud size={80} className="text-white/40" />
          </motion.div>
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-bold text-white/80">Search to Start</h2>
            <p className="text-white/40">Enter a city name above to reveal the sky's secrets.</p>
          </div>
        </div>
      )}

      <footer className="mt-auto py-8 text-center text-white/30 text-xs">
        Powered by Weatherstack API • SkyGlass Premium Build &copy; 2026
      </footer>
    </div>
  );
}

export default App;

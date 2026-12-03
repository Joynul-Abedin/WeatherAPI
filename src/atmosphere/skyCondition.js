// WeatherAPI.com condition codes -> the sky conditions the Glyph widgets draw.
// The names are the raw values of `SkyCondition` in the app (Shared/Services/AtmosphereWeather.swift): never rename one here alone.
// https://www.weatherapi.com/docs/weather_conditions.json

// Codes that say what falls out of the sky.
const BY_CODE = {
  1030: 'fog', 1135: 'fog', 1147: 'fog', // mist, fog, freezing fog
  1150: 'drizzle', 1153: 'drizzle', // patchy light drizzle, light drizzle
  1168: 'freezingRain', 1171: 'freezingRain', // freezing drizzle
  1180: 'drizzle', 1183: 'rain', 1186: 'rain', 1189: 'rain', // patchy light rain ... moderate rain
  1192: 'heavyRain', 1195: 'heavyRain',
  1198: 'freezingRain', 1201: 'freezingRain',
  1204: 'sleet', 1207: 'sleet', 1249: 'sleet', 1252: 'sleet',
  1237: 'sleet', 1261: 'sleet', 1264: 'sleet', // ice pellets
  1210: 'flurries', 1255: 'flurries', // patchy light snow, light snow showers
  1213: 'snow', 1216: 'snow', 1219: 'snow',
  1222: 'heavySnow', 1225: 'heavySnow', 1258: 'heavySnow',
  1114: 'blizzard', 1117: 'blizzard', // blowing snow, blizzard
  1240: 'sunShowers', 1243: 'heavyRain', 1246: 'heavyRain', // rain showers
  1273: 'thunderstorm', 1279: 'thunderstorm', // with thunder, light
  1276: 'strongStorm', 1282: 'strongStorm' // with thunder, moderate or heavy
};

// "Possible" codes (1063 1066 1069 1072 1087) and the plain sky codes (1000 1003 1006 1009) are drawn from the cloud cover instead:
// nothing is falling yet, and the chance of rain is its own number.
function skyFromCloud(cloudPercent) {
  const cloud = Number.isFinite(cloudPercent) ? cloudPercent : 50;
  if (cloud < 15) return 'clear';
  if (cloud < 35) return 'mostlyClear';
  if (cloud < 60) return 'partlyCloudy';
  if (cloud < 85) return 'mostlyCloudy';
  return 'cloudy';
}

const DRY = new Set(['clear', 'mostlyClear', 'partlyCloudy', 'mostlyCloudy', 'cloudy']);

// code: provider code; cloud: percent 0..100; windKph and temperatureC only colour a dry sky (breezy, windy, hot, frigid).
function skyCondition({ code, cloud, windKph, temperatureC }) {
  const sky = BY_CODE[code] || skyFromCloud(cloud);
  if (!DRY.has(sky)) return sky;
  if (windKph >= 50) return 'windy';
  if (windKph >= 38) return 'breezy';
  if (sky === 'clear' || sky === 'mostlyClear') {
    if (temperatureC >= 38) return 'hot';
    if (temperatureC <= -20) return 'frigid';
  }
  return sky;
}

module.exports = { skyCondition, skyFromCloud, BY_CODE };

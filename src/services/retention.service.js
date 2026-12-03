// Deletes provider data that is past its allowed caching period
const weatherRepository = require('../repositories/weather.repository');
const astronomyRepository = require('../repositories/astronomy.repository');
const atmosphereRepository = require('../repositories/atmosphere.repository');

async function purgeExpiredData() {
  const [weather, astronomy, atmosphere] = await Promise.all([
    weatherRepository.purgeExpired(),
    astronomyRepository.purgeExpired(),
    atmosphereRepository.purgeExpired()
  ]);
  return { weather, astronomy, atmosphere };
}

module.exports = { purgeExpiredData };

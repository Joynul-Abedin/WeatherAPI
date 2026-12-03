// Deletes provider data that is past its allowed caching period
const weatherRepository = require('../repositories/weather.repository');
const astronomyRepository = require('../repositories/astronomy.repository');

async function purgeExpiredData() {
  const [weather, astronomy] = await Promise.all([
    weatherRepository.purgeExpired(),
    astronomyRepository.purgeExpired()
  ]);
  return { weather, astronomy };
}

module.exports = { purgeExpiredData };

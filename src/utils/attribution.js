// WeatherAPI.com terms require crediting the source (Free plan) and showing a
// disclaimer to end users on every channel, including APIs. Every data response gets both.
const config = require('../config');

function withAttribution(payload) {
  return { ...payload, attribution: config.attribution };
}

module.exports = { withAttribution };

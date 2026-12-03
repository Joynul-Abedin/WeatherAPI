// OpenAPI 3 spec for the API, served by Swagger UI at /api/docs.
// Built from config so documented limits (forecast days, cache TTL...) match the running server.
const config = require('../config');
const { version } = require('../../package.json');

const { forecastDays, historyDays } = config.weatherApi;
const { weatherTtlMinutes, minRefreshMinutes, astronomyTtlHours } = config.cache;

const errorResponse = description => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } }
});

const commonErrors = {
  400: errorResponse('Invalid input (missing or out-of-range lat/lon, bad date).'),
  429: {
    description: `Too many requests: more than ${config.rateLimit.maxRequests} per minute from this IP.`,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } }
  },
  502: errorResponse('The weather provider returned an error.'),
  503: errorResponse('Monthly weather provider call limit reached.')
};

const tooManyRequests = { 429: commonErrors[429] };

const latLonQuery = [
  {
    name: 'lat',
    in: 'query',
    required: true,
    description: 'Latitude, -90 to 90. `latitude` is also accepted.',
    schema: { type: 'number', minimum: -90, maximum: 90, example: 23.8103 }
  },
  {
    name: 'lon',
    in: 'query',
    required: true,
    description: 'Longitude, -180 to 180. `longitude` is also accepted.',
    schema: { type: 'number', minimum: -180, maximum: 180, example: 90.4125 }
  }
];

const dateQuery = description => ({
  name: 'date',
  in: 'query',
  required: true,
  description,
  schema: { type: 'string', format: 'date', example: new Date().toISOString().slice(0, 10) }
});

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'Weather API',
    version,
    license: { name: 'MIT', url: 'https://opensource.org/licenses/MIT' }, // matches the LICENSE file
    description: [
      'Weather, forecast, history and astronomy data with caching in PostgreSQL.',
      '',
      `Data comes from [WeatherAPI.com](${config.attribution.url}). Every data response includes an`,
      '`attribution` object. **Show its `text` and `disclaimer` to your end users**: the provider terms require it.',
      '',
      `- Current conditions are reused for ${weatherTtlMinutes} minutes, then fetched again.`,
      `- Forecasts cover today and the next ${forecastDays - 1} days; history covers the past ${historyDays} day(s).`,
      '- All dates are UTC days in `YYYY-MM-DD` format.'
    ].join('\n')
  },
  servers: [{ url: '/api' }],
  security: [], // public API: no authentication required
  tags: [
    { name: 'Weather', description: 'Current conditions, forecast and history' },
    { name: 'Widgets', description: 'The compact weather the Glyph widgets read' },
    { name: 'Astronomy', description: 'Sunrise, sunset and moon data' },
    { name: 'Health', description: 'Service status' }
  ],
  paths: {
    '/weather': {
      get: {
        tags: ['Weather'],
        operationId: 'getWeather',
        summary: 'Get weather for a location and date',
        description: [
          `- **Today to +${forecastDays - 1} days**: current conditions plus forecast (\`source: "forecast"\`).`,
          `  Served from cache when a report within ${config.cache.weatherRadiusMeters / 1000} km is still fresh.`,
          `- **Past ${historyDays} day(s)**: that day's history (\`source: "history"\`, \`current: null\`).`,
          '- Other dates: 400.'
        ].join('\n'),
        parameters: [...latLonQuery, dateQuery(`Day to get, from ${historyDays} day(s) ago to ${forecastDays - 1} days ahead.`)],
        responses: {
          200: {
            description: 'Weather report',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/WeatherReport' } } }
          },
          404: errorResponse('The provider has no history for this location and date.'),
          ...commonErrors
        }
      }
    },
    '/fetch': {
      post: {
        tags: ['Weather'],
        operationId: 'fetchWeather',
        summary: 'Fetch fresh weather for a location',
        description:
          `Fetches new data from the provider, unless the cached report is under ${minRefreshMinutes} minutes old ` +
          '(the provider updates current conditions every 10-15 minutes, so a new call would return the same data).',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['lat', 'lon'],
                properties: {
                  lat: { type: 'number', minimum: -90, maximum: 90, example: 23.8103 },
                  lon: { type: 'number', minimum: -180, maximum: 180, example: 90.4125 }
                }
              }
            }
          }
        },
        responses: {
          200: {
            description: 'Cached report was recent enough; no provider call made',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/WeatherReport' } } }
          },
          201: {
            description: 'New report fetched from the provider and stored',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/WeatherReport' } } }
          },
          ...commonErrors,
          400: errorResponse('Invalid input or malformed JSON body.')
        }
      }
    },
    '/astronomy': {
      get: {
        tags: ['Astronomy'],
        operationId: 'getAstronomy',
        summary: 'Get sunrise, sunset and moon data',
        description:
          `Cached for ${astronomyTtlHours} hours. Reuses a cached forecast when it covers the date, ` +
          `otherwise one provider call. Cached data within ${config.cache.astronomyRadiusMeters / 1000} km is reused.`,
        parameters: [...latLonQuery, dateQuery('Day to get.')],
        responses: {
          200: {
            description: 'Astronomy data',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Astronomy' } } }
          },
          ...commonErrors
        }
      }
    },
    '/v1/atmosphere': {
      get: {
        tags: ['Widgets'],
        operationId: 'getAtmosphere',
        summary: 'The weather the Glyph widgets read',
        description: [
          'One compact answer for a position: the sky now, today\'s high and low, and every hour of the forecast (today and the next two days, UTC timestamps).',
          '',
          `- The position is rounded to a ${config.atmosphere.cellDegrees} degree cell (about 11 km) first; everyone in a cell shares one stored forecast.`,
          `- A cell is fetched again when asked for after ${config.atmosphere.refreshMinutes} minutes, and never kept past ${config.atmosphere.forecastMaxHours} hours.`,
          `- \`now\` is the provider's current conditions while they are under ${config.atmosphere.currentMaxMinutes} minutes old, otherwise the forecast hour that contains the moment.`,
          '- `stale: true` means the provider could not be reached and the stored forecast is served as it is.',
          '- `condition` is one of the Glyph sky conditions: clear, mostlyClear, partlyCloudy, mostlyCloudy, cloudy, haze, smoke, dust, fog, drizzle, sunShowers, rain, heavyRain, thunderstorm, strongStorm, flurries, snow, heavySnow, blizzard, sleet, freezingRain, hail, breezy, windy, hot, frigid.',
          '- Show `attribution.text` to end users: the provider terms require it.'
        ].join('\n'),
        parameters: latLonQuery,
        responses: {
          200: {
            description: 'Atmosphere report',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Atmosphere' } } }
          },
          400: errorResponse('Invalid input (missing or out-of-range lat/lon).'),
          429: commonErrors[429],
          502: errorResponse('The weather provider returned an error and nothing is stored for this cell.'),
          503: errorResponse('Provider quota or the hourly call budget is spent, and nothing is stored for this cell.')
        }
      }
    },
    '/health': {
      get: {
        tags: ['Health'],
        operationId: 'getHealth',
        summary: 'Database status and provider quota usage',
        responses: {
          200: {
            description: 'Service is healthy',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Health' } } }
          },
          ...tooManyRequests,
          503: {
            description: 'Database is unreachable',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { status: { type: 'string', example: 'error' }, database: { type: 'string', example: 'down' } } }
              }
            }
          }
        }
      }
    },
    '/ping': {
      get: {
        tags: ['Health'],
        operationId: 'ping',
        summary: 'Is the server up?',
        responses: {
          200: { description: 'Server is up', content: { 'text/plain': { schema: { type: 'string', example: 'pong' } } } },
          ...tooManyRequests
        }
      }
    }
  },
  components: {
    schemas: {
      Error: {
        type: 'object',
        required: ['message'],
        properties: {
          message: { type: 'string', example: 'lat must be a number between -90 and 90.' },
          details: { description: 'Extra information, when available' }
        }
      },
      AtmosphereNow: {
        type: 'object',
        properties: {
          observedAt: { type: 'string', format: 'date-time' },
          condition: { type: 'string', example: 'partlyCloudy' },
          temperatureC: { type: 'number', example: 10.3 },
          cloudCover: { type: 'number', minimum: 0, maximum: 1, example: 0.96 },
          isDaylight: { type: 'boolean' },
          precipitationMmPerHour: { type: 'number', example: 0.01 },
          windKph: { type: 'number', example: 6.8 },
          windFromDegrees: { type: 'number', nullable: true, example: 102 }
        }
      },
      AtmosphereHour: {
        type: 'object',
        properties: {
          date: { type: 'string', format: 'date-time', description: 'Start of the hour (UTC)' },
          condition: { type: 'string', example: 'rain' },
          temperatureC: { type: 'number' },
          feelsLikeC: { type: 'number' },
          precipitationChance: { type: 'number', minimum: 0, maximum: 1 },
          cloudCover: { type: 'number', minimum: 0, maximum: 1 },
          uvIndex: { type: 'integer' },
          windKph: { type: 'number' }
        }
      },
      Atmosphere: {
        type: 'object',
        properties: {
          version: { type: 'integer', example: 1 },
          source: { type: 'string', example: 'WeatherAPI.com' },
          fetchedAt: { type: 'string', format: 'date-time', description: 'When the cell was last fetched from the provider' },
          timezone: { type: 'string', example: 'Europe/London' },
          now: { $ref: '#/components/schemas/AtmosphereNow' },
          highC: { type: 'number', nullable: true },
          lowC: { type: 'number', nullable: true },
          hours: { type: 'array', items: { $ref: '#/components/schemas/AtmosphereHour' } },
          stale: { type: 'boolean', description: 'Present and true when the provider failed and the stored forecast is served as it is' },
          attribution: { $ref: '#/components/schemas/Attribution' }
        }
      },
      Attribution: {
        type: 'object',
        description: 'Must be shown to end users (WeatherAPI.com terms).',
        properties: {
          source: { type: 'string', example: 'WeatherAPI.com' },
          url: { type: 'string', format: 'uri', example: 'https://www.weatherapi.com/' },
          text: { type: 'string', example: 'Powered by WeatherAPI.com' },
          disclaimer: { type: 'string', example: 'Weather information displayed here is provided for general informational purposes only. ...' }
        }
      },
      GeoPoint: {
        type: 'object',
        description: 'GeoJSON point: [longitude, latitude]',
        properties: {
          type: { type: 'string', enum: ['Point'] },
          coordinates: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, example: [90.41, 23.81] }
        }
      },
      Location: {
        type: 'object',
        description: 'Location resolved by the provider',
        additionalProperties: true,
        properties: {
          name: { type: 'string', example: 'Dhaka' },
          region: { type: 'string', example: '' },
          country: { type: 'string', example: 'Bangladesh' },
          lat: { type: 'number', example: 23.72 },
          lon: { type: 'number', example: 90.41 },
          tz_id: { type: 'string', example: 'Asia/Dhaka' },
          localtime_epoch: { type: 'integer', example: 1796342400 },
          localtime: { type: 'string', example: '2026-12-04 01:26' },
          coordinates: { $ref: '#/components/schemas/GeoPoint' }
        }
      },
      Condition: {
        type: 'object',
        properties: {
          text: { type: 'string', example: 'Clear' },
          icon: { type: 'string', example: '//cdn.weatherapi.com/weather/64x64/night/113.png' },
          code: { type: 'integer', example: 1000 }
        }
      },
      Current: {
        type: 'object',
        description: 'Current conditions (all provider fields are passed through)',
        additionalProperties: true,
        properties: {
          last_updated: { type: 'string', example: '2026-12-04 01:15' },
          temp_c: { type: 'number', example: 19.2 },
          temp_f: { type: 'number', example: 66.6 },
          is_day: { type: 'integer', enum: [0, 1] },
          condition: { $ref: '#/components/schemas/Condition' },
          wind_kph: { type: 'number', example: 6.1 },
          wind_dir: { type: 'string', example: 'N' },
          pressure_mb: { type: 'number', example: 1015 },
          precip_mm: { type: 'number', example: 0 },
          humidity: { type: 'integer', example: 73 },
          cloud: { type: 'integer', example: 0 },
          feelslike_c: { type: 'number', example: 19.2 },
          vis_km: { type: 'number', example: 4 },
          uv: { type: 'number', example: 0 },
          gust_kph: { type: 'number', example: 11.8 }
        }
      },
      Astro: {
        type: 'object',
        additionalProperties: true,
        properties: {
          sunrise: { type: 'string', example: '06:28 AM' },
          sunset: { type: 'string', example: '05:12 PM' },
          moonrise: { type: 'string', example: '08:45 PM' },
          moonset: { type: 'string', example: '10:03 AM' },
          moon_phase: { type: 'string', example: 'Waning Gibbous' },
          moon_illumination: { type: 'integer', example: 82 }
        }
      },
      ForecastDay: {
        type: 'object',
        description: 'One day of forecast or history (all provider fields are passed through)',
        additionalProperties: true,
        properties: {
          date: { type: 'string', format: 'date', example: '2026-12-04' },
          day: {
            type: 'object',
            additionalProperties: true,
            properties: {
              maxtemp_c: { type: 'number', example: 26.4 },
              mintemp_c: { type: 'number', example: 17.9 },
              avgtemp_c: { type: 'number', example: 21.6 },
              totalprecip_mm: { type: 'number', example: 0 },
              daily_chance_of_rain: { type: 'integer', example: 0 },
              condition: { $ref: '#/components/schemas/Condition' }
            }
          },
          astro: { $ref: '#/components/schemas/Astro' },
          hour: { type: 'array', description: 'Hourly data', items: { type: 'object', additionalProperties: true } }
        }
      },
      WeatherReport: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 4 },
          source: {
            type: 'string',
            enum: ['forecast', 'history'],
            description: '`forecast`: current conditions + forecast. `history`: one past day, `current` is null.'
          },
          location: { $ref: '#/components/schemas/Location' },
          current: { type: 'object', allOf: [{ $ref: '#/components/schemas/Current' }], nullable: true },
          forecast: {
            type: 'object',
            properties: { forecastday: { type: 'array', items: { $ref: '#/components/schemas/ForecastDay' } } }
          },
          createdAt: { type: 'string', format: 'date-time', description: 'When the data was fetched from the provider' },
          updatedAt: { type: 'string', format: 'date-time', description: 'Forecast reports only' },
          expiresAt: { type: 'string', format: 'date-time', description: 'Forecast reports only: when the cached copy expires' },
          attribution: { $ref: '#/components/schemas/Attribution' }
        }
      },
      Astronomy: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 2 },
          location: { $ref: '#/components/schemas/GeoPoint' },
          data: {
            type: 'object',
            properties: {
              location: { $ref: '#/components/schemas/Location' },
              astronomy: { type: 'object', properties: { astro: { $ref: '#/components/schemas/Astro' } } }
            }
          },
          date: { type: 'string', format: 'date-time', description: 'Requested day (UTC midnight)' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          expiresAt: { type: 'string', format: 'date-time' },
          attribution: { $ref: '#/components/schemas/Attribution' }
        }
      },
      Health: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'ok' },
          release: { type: 'string', example: '20261204120000-5afdd6c', description: 'Deployed release (`dev` when run locally)' },
          database: { type: 'string', example: 'up' },
          provider: {
            type: 'object',
            description: 'Provider calls this calendar month (UTC)',
            properties: {
              month: { type: 'string', example: '2026-12' },
              calls: { type: 'integer', example: 5 },
              limit: { type: 'integer', example: 100000 }
            }
          }
        }
      }
    }
  }
};

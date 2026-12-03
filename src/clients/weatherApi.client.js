// HTTP client for weatherapi.com: the only place that talks to the provider.
// Keeps usage low and safe: identical in-flight calls are shared, calls are
// rate limited and counted against the monthly quota, and transient errors are retried.
const axios = require('axios');
const config = require('../config');
const ApiError = require('../utils/ApiError');
const usageRepository = require('../repositories/usage.repository');

const { baseUrl, key, timeoutMs, maxRetries, maxRequestsPerSecond, monthlyCallLimit, coordinatePrecision } =
  config.weatherApi;

const http = axios.create({ baseURL: baseUrl, timeout: timeoutMs });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// --- Rate limit: at most maxRequestsPerSecond calls in any 1-second window ---
const recentCalls = [];

async function waitForRateLimit() {
  for (;;) {
    const now = Date.now();
    while (recentCalls.length && now - recentCalls[0] >= 1000) recentCalls.shift();
    if (recentCalls.length < maxRequestsPerSecond) {
      recentCalls.push(now);
      return;
    }
    await sleep(1000 - (now - recentCalls[0]));
  }
}

// --- One provider call, counted against the monthly quota ---
async function reserveCall() {
  const allowed = await usageRepository.tryReserveCall(monthlyCallLimit);
  if (!allowed) {
    throw ApiError.serviceUnavailable('Monthly weather provider call limit reached. Try again next month.');
  }
  await waitForRateLimit();
}

// Retry network errors, timeouts, 429 and 5xx. Never retry 4xx (bad key, bad query, quota).
function isRetryable(err) {
  if (!err.response) return true;
  const status = err.response.status;
  return status === 429 || status >= 500;
}

async function callWithRetry(path, params) {
  for (let attempt = 0; ; attempt += 1) {
    await reserveCall();
    try {
      const { data } = await http.get(path, { params: { key, ...params } });
      return data;
    } catch (err) {
      if (attempt < maxRetries && isRetryable(err)) {
        await sleep(500 * 2 ** attempt); // 500 ms, then 1 s
        continue;
      }
      // Never log the raw axios error: its config holds the API key
      const providerMessage = err.response?.data?.error?.message;
      console.error(`Weather provider request to ${path} failed: ${providerMessage || err.message}`);
      throw ApiError.badGateway(`Weather provider error${providerMessage ? `: ${providerMessage}` : '.'}`);
    }
  }
}

// --- Share identical calls that are already in flight ---
const inFlight = new Map();

function request(path, params) {
  const dedupeKey = `${path}?${new URLSearchParams(params)}`;
  if (inFlight.has(dedupeKey)) return inFlight.get(dedupeKey);

  const promise = callWithRetry(path, params).finally(() => inFlight.delete(dedupeKey));
  inFlight.set(dedupeKey, promise);
  return promise;
}

// Rounded coordinates: nearby requests become identical, so they dedupe
function query(lat, lon) {
  return `${lat.toFixed(coordinatePrecision)},${lon.toFixed(coordinatePrecision)}`;
}

function getForecast(lat, lon) {
  return request('/forecast.json', { q: query(lat, lon), days: config.weatherApi.forecastDays });
}

function getHistory(lat, lon, isoDate) {
  return request('/history.json', { q: query(lat, lon), dt: isoDate });
}

function getAstronomy(lat, lon, isoDate) {
  return request('/astronomy.json', { q: query(lat, lon), dt: isoDate });
}

module.exports = { getForecast, getHistory, getAstronomy };

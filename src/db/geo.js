// SQL expression: great-circle distance in meters (Haversine) between the
// row's lat/lon columns and the given lat/lon parameters. No PostGIS needed.
function distanceSql(latCol, lonCol, latParam, lonParam) {
  return `(6371000 * 2 * ASIN(LEAST(1, SQRT(
    POWER(SIN(RADIANS(${latCol} - ${latParam}) / 2), 2) +
    COS(RADIANS(${latParam})) * COS(RADIANS(${latCol})) *
    POWER(SIN(RADIANS(${lonCol} - ${lonParam}) / 2), 2)
  ))))`;
}

module.exports = { distanceSql };

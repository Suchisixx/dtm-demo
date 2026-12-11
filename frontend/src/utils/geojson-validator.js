// Kiểm tra chất lượng GeoJSON ranh giới hành chính trước khi lưu cache hoặc vẽ lên bản đồ.
// Không tự sửa tọa độ theo cách làm biến dạng hình học.

const ALLOWED_GEOMETRY_TYPES = new Set(['Polygon', 'MultiPolygon']);

function isValidCoordinatePair(pair) {
  if (!Array.isArray(pair) || pair.length < 2) return false;
  const lng = pair[0];
  const lat = pair[1];
  if (typeof lng !== 'number' || typeof lat !== 'number') return false;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  if (lng === 0 && lat === 0) return false;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return false;
  return true;
}

function validateLinearRing(ring, bounds) {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  for (const pt of ring) {
    if (!isValidCoordinatePair(pt)) return false;
    const [lng, lat] = pt;
    if (lng < bounds.minLng) bounds.minLng = lng;
    if (lng > bounds.maxLng) bounds.maxLng = lng;
    if (lat < bounds.minLat) bounds.minLat = lat;
    if (lat > bounds.maxLat) bounds.maxLat = lat;
  }
  return true;
}

function validatePolygonCoords(rings, bounds) {
  if (!Array.isArray(rings) || rings.length === 0) return false;
  return rings.every((ring) => validateLinearRing(ring, bounds));
}

export function validateBoundaryGeoJson(featureCollection) {
  if (!featureCollection || typeof featureCollection !== 'object') {
    return { valid: false, reason: 'INVALID_GEOJSON_OBJECT' };
  }
  if (featureCollection.type !== 'FeatureCollection') {
    return { valid: false, reason: 'NOT_FEATURE_COLLECTION' };
  }
  if (!Array.isArray(featureCollection.features) || featureCollection.features.length === 0) {
    return { valid: false, reason: 'EMPTY_FEATURES' };
  }

  const bounds = {
    minLng: Infinity,
    maxLng: -Infinity,
    minLat: Infinity,
    maxLat: -Infinity,
  };

  for (const feature of featureCollection.features) {
    if (!feature || feature.type !== 'Feature' || !feature.geometry) {
      return { valid: false, reason: 'MISSING_GEOMETRY' };
    }
    const { type, coordinates } = feature.geometry;
    if (!ALLOWED_GEOMETRY_TYPES.has(type)) {
      return { valid: false, reason: 'UNSUPPORTED_GEOMETRY_TYPE' };
    }
    if (!Array.isArray(coordinates) || coordinates.length === 0) {
      return { valid: false, reason: 'EMPTY_COORDINATES' };
    }

    if (type === 'Polygon') {
      if (!validatePolygonCoords(coordinates, bounds)) {
        return { valid: false, reason: 'INVALID_POLYGON_COORDINATES' };
      }
    } else if (type === 'MultiPolygon') {
      const ok = coordinates.every((poly) => validatePolygonCoords(poly, bounds));
      if (!ok) {
        return { valid: false, reason: 'INVALID_MULTIPOLYGON_COORDINATES' };
      }
    }
  }

  const validBounds =
    Number.isFinite(bounds.minLng) &&
    Number.isFinite(bounds.maxLng) &&
    Number.isFinite(bounds.minLat) &&
    Number.isFinite(bounds.maxLat) &&
    bounds.minLng < bounds.maxLng &&
    bounds.minLat < bounds.maxLat;

  if (!validBounds) {
    return { valid: false, reason: 'INVALID_BOUNDS' };
  }

  return { valid: true, bounds };
}

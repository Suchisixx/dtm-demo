// Tuyến API phân loại hồ sơ môi trường, tra cứu danh mục ngành nghề, ranh giới hành chính và phân tích không gian GIS.

const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { NEARBY_PROJECTS_RADIUS_KM } = require('../config/gis-constants');
const logger = require('../utils/logger');
const {
  evaluateClassificationWithDb,
  getClassificationMetadata,
} = require('../services/classification-service');
const {
  analyzeSpatialContextWithDb,
  getAllGisLayersWithDb,
  haversineDistanceKm,
} = require('../services/spatial-gis-service');
const {
  getBoundaryByCode,
  getAllProvinceBoundaries,
  getProvinceCatalog,
  getProvinceUnits,
  fetchAdminWmsTile,
  locateAdministrativeUnit,
} = require('../services/administrative-boundary-service');
const { parseFiniteNumber, sendValidationError } = require('../utils/validation');

// GET /api/classification/administrative-units/catalog — danh sách tỉnh/thành, không kèm xã/phường
router.get('/administrative-units/catalog', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.json({ success: true, data: getProvinceCatalog() });
});

// GET /api/classification/administrative-units/catalog/:provinceCode — xã/phường của một tỉnh/thành
router.get('/administrative-units/catalog/:provinceCode', (req, res) => {
  try {
    const units = getProvinceUnits(req.params.provinceCode);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json({ success: true, data: units });
  } catch (error) {
    return res
      .status(error.status || 500)
      .json({ error: error.message || 'Không thể tải danh mục đơn vị hành chính.' });
  }
});

// GET /api/classification/administrative-units/provinces/boundaries — GeoJSON ranh giới toàn bộ 34 tỉnh/TP (cache 24h)
router.get('/administrative-units/provinces/boundaries', async (req, res) => {
  try {
    const featureCollection = await getAllProvinceBoundaries();
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json({ success: true, featureCollection });
  } catch (error) {
    const status = error.status || 502;
    if (status >= 500) logger.warn('Không thể tải ranh giới 34 tỉnh/TP:', error.message);
    return res
      .status(status)
      .json({ error: 'Không thể tải dữ liệu ranh giới 34 tỉnh/thành phố lúc này.' });
  }
});

// GET /api/classification/admin-wms — proxy cache tile WMS ranh giới cấp xã/phường
router.get('/admin-wms', async (req, res) => {
  try {
    const { buffer, contentType } = await fetchAdminWmsTile(req.query);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buffer);
  } catch (error) {
    const status = error.status || 502;
    if (status >= 500) logger.warn('Lỗi proxy tile WMS ranh giới:', error.message);
    return res
      .status(status)
      .json({ error: error.message || 'Không thể tải tile ranh giới hành chính.' });
  }
});

// GET /api/classification/administrative-units/locate — xác định đơn vị bằng giao cắt tọa độ
router.get('/administrative-units/locate', async (req, res) => {
  try {
    const { lat, lng } = req.query;
    const result = await locateAdministrativeUnit(lat, lng);
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.json({ success: true, result });
  } catch (error) {
    const status = error.status || 502;
    if (status >= 500) logger.warn('Không thể xác định đơn vị hành chính:', error.message);
    const safeMsg =
      status >= 500
        ? 'Không thể tra cứu ranh giới hành chính từ tọa độ lúc này.'
        : error.message || 'Tọa độ tra cứu không hợp lệ.';
    return res.status(status).json({ error: safeMsg });
  }
});

// GET /api/classification/administrative-units/:code/boundary — ranh giới theo mã địa giới hiện hành
router.get('/administrative-units/:code/boundary', async (req, res) => {
  try {
    const featureCollection = await getBoundaryByCode(req.params.code);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json({ success: true, featureCollection });
  } catch (error) {
    const status = error.status || 502;
    if (status >= 500)
      logger.warn('Không thể tải ranh giới hành chính:', error.message, error.cause?.message || '');
    const safeMsg =
      status >= 500
        ? 'Không thể kết nối dịch vụ bản đồ địa giới hành chính. Vui lòng thử lại sau.'
        : error.message || 'Mã đơn vị hành chính không hợp lệ.';
    return res.status(status).json({ error: safeMsg });
  }
});

// POST /api/classification/evaluate — máy chủ đánh giá hồ sơ bằng quy tắc từ cơ sở dữ liệu
router.post('/evaluate', async (req, res) => {
  try {
    const formData = req.body || {};
    const projectId = formData.projectId ?? formData.project_id ?? null;

    // Thực thi thuật toán phân loại và tra cứu luật từ PostgreSQL (kèm xác minh vùng nhạy cảm phía server)
    const result = await evaluateClassificationWithDb(formData, { db, projectId });

    return res.json({
      success: true,
      result,
    });
  } catch (error) {
    if (error.errorCode === 'RULE_DB_UNAVAILABLE' || error.name === 'RuleDataUnavailableError') {
      return res.status(503).json({
        errorCode: 'RULE_DB_UNAVAILABLE',
        error: error.message || 'Cơ sở dữ liệu quy tắc không khả dụng',
      });
    }
    logger.error('Lỗi thực thi phân loại hồ sơ:', error);
    return res.status(500).json({ error: 'Không thể xử lý phân loại dự án!' });
  }
});

// POST /api/classification/spatial-check — phân tích GIS cho tọa độ bằng dữ liệu PostgreSQL
router.post('/spatial-check', async (req, res) => {
  try {
    const { latitude, longitude, excludeProjectId } = req.body || {};
    const latParsed = parseFiniteNumber(latitude, { min: -90, max: 90 });
    const lngParsed = parseFiniteNumber(longitude, { min: -180, max: 180 });
    const fieldErrors = {};
    if (!latParsed.ok) fieldErrors.latitude = 'Vĩ độ phải là số hợp lệ trong khoảng [-90, 90].';
    if (!lngParsed.ok)
      fieldErrors.longitude = 'Kinh độ phải là số hợp lệ trong khoảng [-180, 180].';

    if (Object.keys(fieldErrors).length > 0) {
      return sendValidationError(res, 'Tọa độ không hợp lệ!', fieldErrors, 400);
    }
    const lat = latParsed.value;
    const lng = lngParsed.value;

    const spatial = await analyzeSpatialContextWithDb(lat, lng, { db });

    // Tìm các dự án lân cận trong bán kính 15 km từ CSDL
    let nearbyProjects = [];
    try {
      const projRes = await db.query(
        `SELECT id, name, latitude, longitude, dia_chi_hien_thi, classification_result, form_data
         FROM projects
         WHERE latitude IS NOT NULL AND longitude IS NOT NULL`
      );
      for (const row of projRes.rows) {
        if (excludeProjectId && Number(row.id) === Number(excludeProjectId)) continue;
        const pLat = parseFloat(row.latitude);
        const pLng = parseFloat(row.longitude);
        if (isNaN(pLat) || isNaN(pLng)) continue;
        const distKm = haversineDistanceKm(lat, lng, pLat, pLng);
        if (distKm <= NEARBY_PROJECTS_RADIUS_KM) {
          const cr = row.classification_result || {};
          const fd = row.form_data || {};
          nearbyProjects.push({
            id: row.id,
            name: row.name,
            latitude: pLat,
            longitude: pLng,
            distanceKm: Number(distKm.toFixed(2)),
            nhom: cr.nhom || 'Cần rà soát',
            hs: cr.hs || '—',
            dia_chi: row.dia_chi_hien_thi || fd.tinh || '',
          });
        }
      }
      nearbyProjects.sort((a, b) => a.distanceKm - b.distanceKm);
    } catch (dbErr) {
      logger.warn('Không thể truy vấn dự án lân cận:', dbErr.message);
    }

    return res.json({
      success: true,
      spatial: {
        ...spatial,
        nearbyProjects: nearbyProjects.slice(0, 8),
      },
    });
  } catch (error) {
    logger.error('Lỗi phân tích không gian GIS:', error);
    return res.status(500).json({ error: 'Không thể phân tích không gian GIS!' });
  }
});

// GET /api/classification/gis-layers — lấy lớp GIS từ PostgreSQL, có cơ chế dự phòng an toàn
router.get('/gis-layers', async (req, res) => {
  try {
    const layers = await getAllGisLayersWithDb({ db });
    return res.json({
      success: true,
      ...layers,
    });
  } catch (error) {
    logger.error('Lỗi tải lớp GIS:', error);
    return res.status(500).json({ error: 'Không thể tải dữ liệu lớp bản đồ GIS!' });
  }
});

// GET /api/classification/metadata — lấy danh mục ngành nghề, công đoạn và vùng nhạy cảm từ cơ sở dữ liệu
router.get('/metadata', async (req, res) => {
  try {
    const metadata = await getClassificationMetadata({ db });
    return res.json(metadata);
  } catch (error) {
    if (error.errorCode === 'RULE_DB_UNAVAILABLE' || error.name === 'RuleDataUnavailableError') {
      return res.status(503).json({
        errorCode: 'RULE_DB_UNAVAILABLE',
        error: error.message || 'Cơ sở dữ liệu danh mục ngành không khả dụng',
      });
    }
    logger.error('Lỗi lấy danh mục phân loại:', error);
    return res.status(500).json({ error: 'Không thể tải danh mục ngành nghề!' });
  }
});

// GET /api/classification/industries (và GET /api/industries) — danh sách ngành nghề chuẩn hóa từ PostgreSQL
router.get('/industries', async (req, res) => {
  try {
    const meta = await getClassificationMetadata({ db });
    const list = Object.values(meta.industries || {}).map((ind) => ({
      code: ind.code,
      name: ind.name,
      displayName: ind.displayName || ind.name,
      aliases: ind.aliases || [],
      groupLabel: ind.groupLabel || 'Ngành nghề khác',
      processStages: ind.processStages || [],
      hasProcessRules: Boolean(ind.hasProcessRules),
      verificationStatus: ind.verificationStatus || 'NEEDS_LEGAL_VERIFICATION',
      ruleVersion: ind.ruleVersion || '2026.2-audit',
    }));
    return res.json({
      success: true,
      data: list,
      industries: list,
      ruleSource: meta.ruleSource,
    });
  } catch (error) {
    if (error.errorCode === 'RULE_DB_UNAVAILABLE' || error.name === 'RuleDataUnavailableError') {
      return res.status(503).json({
        errorCode: 'RULE_DB_UNAVAILABLE',
        error: error.message || 'Cơ sở dữ liệu danh mục ngành không khả dụng',
      });
    }
    logger.error('Lỗi lấy danh mục ngành nghề:', error);
    return res.status(500).json({ error: 'Không thể tải danh sách ngành nghề!' });
  }
});

module.exports = router;

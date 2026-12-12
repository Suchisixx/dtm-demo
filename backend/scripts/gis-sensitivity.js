// Kịch bản phân tích độ nhạy tham số bán kính GIS (5 / 10 / 15 / 20 km) trên DB kiểm thử `etc_legalhub_test`.
// Không thay đổi hằng số mặc định trong `backend/config/gis-constants.js`.

const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const testDbName = process.env.PGDATABASE_TEST || 'etc_legalhub_test';
process.env.DB_NAME = testDbName;
process.env.NODE_ENV = 'test';

console.log(`[gis-sensitivity] Cơ sở dữ liệu mục tiêu: ${process.env.DB_NAME}`);
if (process.env.DB_NAME !== 'etc_legalhub_test') {
  console.error(
    `TỪ CHỐI CHẠY: Chỉ cho phép chạy phân tích độ nhạy trên etc_legalhub_test (nhận: ${process.env.DB_NAME})`
  );
  process.exit(1);
}

const db = require('../config/db');
const { ensureRuntimeDatabaseReady } = require('../services/db-bootstrap');
const { installSandboxDbFallbackIfNeeded } = require('./sandbox-db-adapter');
const gisConstants = require('../config/gis-constants');
const {
  VIETNAM_SENSITIVE_ZONES,
  VIETNAM_INDUSTRIAL_PARKS,
  haversineDistanceKm,
} = require('../services/spatial-gis-service');
const { evaluateSpatialLayers, loadGisLayers } = require('../services/rule-repository');

const TEST_RADII_KM = [5, 10, 15, 20];

// Bộ dự án mẫu đại diện trên nhiều khu vực (gần VQG/Khu bảo tồn/Hồ nước/KCN và ngoài vùng)
// dùng để đảm bảo phép đo tái lập khi bảng `projects` trong DB test có ít bản ghi.
const SAMPLE_PROJECTS = [
  {
    id: 'SAMPLE-01',
    name: 'Nhà máy chế biến gỗ gần VQG Cát Tiên (Đồng Nai)',
    lat: 11.425,
    lng: 107.385,
  },
  {
    id: 'SAMPLE-02',
    name: 'Cơ sở nuôi trồng thủy sản ven Khu DTSQ Cần Giờ (TP.HCM)',
    lat: 10.46,
    lng: 106.88,
  },
  {
    id: 'SAMPLE-03',
    name: 'Xưởng cơ khí trong KCN VSIP I (Bình Dương)',
    lat: 10.916,
    lng: 106.716,
  },
  {
    id: 'SAMPLE-04',
    name: 'Trạm trung chuyển gần nguồn nước mặt Hóa An (Đồng Nai)',
    lat: 10.97,
    lng: 106.835,
  },
  {
    id: 'SAMPLE-05',
    name: 'Khu nghỉ dưỡng gần Khu BTTN Sơn Trà (Đà Nẵng)',
    lat: 16.07,
    lng: 108.23,
  },
  {
    id: 'SAMPLE-06',
    name: 'Dự án nông nghiệp gần VQG Tràm Chim (Đồng Tháp)',
    lat: 10.67,
    lng: 105.51,
  },
  {
    id: 'SAMPLE-07',
    name: 'Cụm sản xuất gần Hồ Dầu Tiếng (Tây Ninh)',
    lat: 11.34,
    lng: 106.35,
  },
  {
    id: 'SAMPLE-08',
    name: 'Nhà máy dệt nhuộm cách KCN Tân Bình ~7 km (TP.HCM)',
    lat: 10.875,
    lng: 106.63,
  },
  {
    id: 'SAMPLE-09',
    name: 'Kho bãi cách VQG Ba Vì ~18 km (Hà Nội)',
    lat: 21.14,
    lng: 105.48,
  },
  {
    id: 'SAMPLE-10',
    name: 'Cơ sở sản xuất vùng đồng bằng trung tâm (ngoài vùng nhạy cảm)',
    lat: 20.45,
    lng: 106.17,
  },
];

async function evaluateAtRadius(projects, sensitiveZones, industrialParks, radiusKm) {
  let coreFlagged = 0;
  let bufferFlagged = 0;
  let totalSensitiveFlagged = 0;
  let nearbyKcnMatched = 0;
  let nearbyProjectsMatched = 0;
  let uniformZoneRadiusFlagged = 0;

  for (const project of projects) {
    const dbMatches = await evaluateSpatialLayers(project.lat, project.lng, { db });
    const matchMap = new Map(dbMatches.map((row) => [row.id, row]));

    let projectInCore = false;
    let projectInBuffer = false;
    let projectUniformFlagged = false;

    for (const zone of sensitiveZones) {
      const match = matchMap.get(zone.id);
      const dist = match
        ? Number(match.distance_km)
        : haversineDistanceKm(project.lat, project.lng, zone.lat, zone.lng);
      const hasPolygon = Boolean(
        match &&
        match.geometry_valid &&
        match.geometry_json &&
        ['Polygon', 'MultiPolygon'].includes(match.geometry_json.type)
      );

      const inCore = hasPolygon ? match.covers_point === true : dist <= zone.radiusKm;
      const bufferThreshold = hasPolygon ? radiusKm : zone.radiusKm + radiusKm;
      const inBuffer = !inCore && dist <= bufferThreshold;

      if (inCore) projectInCore = true;
      if (inBuffer) projectInBuffer = true;

      // Kịch bản so sánh B: giả định đồng nhất bán kính lớp tâm–bán kính = radiusKm (+ vùng đệm mặc định 5 km)
      const uniformThreshold = hasPolygon
        ? gisConstants.SENSITIVE_BUFFER_KM
        : radiusKm + gisConstants.SENSITIVE_BUFFER_KM;
      if ((hasPolygon && match.covers_point === true) || dist <= uniformThreshold) {
        projectUniformFlagged = true;
      }
    }

    if (projectInCore) coreFlagged += 1;
    if (!projectInCore && projectInBuffer) bufferFlagged += 1;
    if (projectInCore || projectInBuffer) totalSensitiveFlagged += 1;
    if (projectUniformFlagged) uniformZoneRadiusFlagged += 1;

    // Tìm KCN gần nhất trong bán kính `radiusKm`
    let hasKcn = false;
    for (const kcn of industrialParks) {
      const match = matchMap.get(kcn.id);
      const dist = match
        ? Number(match.distance_km)
        : haversineDistanceKm(project.lat, project.lng, kcn.lat, kcn.lng);
      const inside = match?.covers_point === true || dist <= kcn.radiusKm;
      if (inside || dist <= radiusKm) {
        hasKcn = true;
        break;
      }
    }
    if (hasKcn) nearbyKcnMatched += 1;

    // Tìm dự án lân cận khác trong tập đánh giá theo bán kính `radiusKm`
    const hasPeer = projects.some((other) => {
      if (other.id === project.id) return false;
      return haversineDistanceKm(project.lat, project.lng, other.lat, other.lng) <= radiusKm;
    });
    if (hasPeer) nearbyProjectsMatched += 1;
  }

  return {
    radiusKm,
    totalProjects: projects.length,
    coreFlagged,
    bufferFlagged,
    totalSensitiveFlagged,
    uniformZoneRadiusFlagged,
    nearbyKcnMatched,
    nearbyProjectsMatched,
  };
}

function buildMarkdownReport(dbName, dbProjectCount, sampleCount, rows) {
  const lines = [
    '# Phân tích Độ nhạy Tham số Bán kính GIS (`gis-sensitivity.md`)',
    '',
    `- **Cơ sở dữ liệu kiểm thử:** \`${dbName}\``,
    `- **Số dự án có tọa độ sẵn trong DB test:** ${dbProjectCount}`,
    `- **Số dự án mẫu chuẩn hóa đưa vào đánh giá:** ${sampleCount} (tổng tập chạy: ${dbProjectCount + sampleCount})`,
    `- **Tham số mặc định hiện hành (giữ nguyên, không thay đổi):**`,
    `  - \`SENSITIVE_BUFFER_KM\` = \`${gisConstants.SENSITIVE_BUFFER_KM} km\` (vùng đệm quanh ranh giới đa giác hoặc cộng thêm \`zone.radiusKm + ${gisConstants.SENSITIVE_BUFFER_KM} km\`)`,
    `  - \`NEARBY_PROJECTS_RADIUS_KM\` = \`${gisConstants.NEARBY_PROJECTS_RADIUS_KM} km\` (bán kính lọc dự án lân cận)`,
    `  - \`NEAREST_KCN_RADIUS_KM\` = \`${gisConstants.NEAREST_KCN_RADIUS_KM} km\` (bán kính tìm KCN gần nhất)`,
    '  - 53 lớp tâm–bán kính dùng `radiusKm` riêng theo từng lớp (`4–20 km` cho vùng nhạy cảm; `1.8–4.5 km` cho KCN).',
    '',
    '## Kết quả theo mức bán kính thử nghiệm (5 / 10 / 15 / 20 km)',
    '',
    '| Mức bán kính (`R`) | Dự án trong lõi nhạy cảm | Dự án chỉ nằm trong vùng đệm `R` | Tổng dự án bị gắn cờ nhạy cảm (Lõi + Đệm `R`) | Giả định lớp tâm–bán kính đồng nhất `R` (+ đệm 5 km) | Dự án có KCN trong phạm vi `R` | Dự án có dự án lân cận trong phạm vi `R` |',
    '| :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];

  for (const r of rows) {
    lines.push(
      `| **${r.radiusKm} km** | ${r.coreFlagged}/${r.totalProjects} | ${r.bufferFlagged}/${r.totalProjects} | **${r.totalSensitiveFlagged}/${r.totalProjects}** | ${r.uniformZoneRadiusFlagged}/${r.totalProjects} | ${r.nearbyKcnMatched}/${r.totalProjects} | ${r.nearbyProjectsMatched}/${r.totalProjects} |`
    );
  }

  lines.push(
    '',
    '## Nhận xét độ nhạy',
    '',
    '- Khi tăng vùng đệm kiểm tra lân cận `SENSITIVE_BUFFER_KM` từ `5 km` (mặc định) lên `10 km`, `15 km`, `20 km`, số dự án bị gắn cờ cảnh báo nhạy cảm tăng dần do các dự án ở vành đai xa hơn bắt đầu giao với ngưỡng `zone.radiusKm + R`.',
    '- Ngược lại, ngưỡng mặc định `SENSITIVE_BUFFER_KM = 5 km` giữ số cảnh báo tập trung vào các dự án thực sự tiếp giáp vùng nhạy cảm, tránh gắn cờ dư thừa trên diện rộng.',
    '- Bán kính `NEARBY_PROJECTS_RADIUS_KM = 15 km` và `NEAREST_KCN_RADIUS_KM = 15 km` là tham số tìm kiếm ngữ cảnh (dự án lân cận / KCN gần nhất), tách biệt hoàn toàn với `zone.radiusKm` của từng lớp nhạy cảm.',
    ''
  );

  return `${lines.join('\n')}\n`;
}

async function main() {
  await installSandboxDbFallbackIfNeeded(db);
  await ensureRuntimeDatabaseReady();

  const dbProjectsRes = await db.query(
    `SELECT id, COALESCE(name, 'Dự án #' || id) AS name, latitude, longitude
     FROM projects
     WHERE latitude IS NOT NULL AND longitude IS NOT NULL
     ORDER BY id ASC`
  );
  const dbProjects = dbProjectsRes.rows.map((r) => ({
    id: `DB-${r.id}`,
    name: r.name,
    lat: Number(r.latitude),
    lng: Number(r.longitude),
  }));

  const evalProjects = [...dbProjects, ...SAMPLE_PROJECTS];
  const loaded = await loadGisLayers({ db });
  const sensitiveZones =
    loaded?.ok && Array.isArray(loaded.sensitiveZones) && loaded.sensitiveZones.length > 0
      ? loaded.sensitiveZones
      : VIETNAM_SENSITIVE_ZONES;
  const industrialParks =
    loaded?.ok && Array.isArray(loaded.industrialParks) && loaded.industrialParks.length > 0
      ? loaded.industrialParks
      : VIETNAM_INDUSTRIAL_PARKS;

  const rows = [];
  for (const radiusKm of TEST_RADII_KM) {
    rows.push(await evaluateAtRadius(evalProjects, sensitiveZones, industrialParks, radiusKm));
  }

  console.table(rows);

  const reportContent = buildMarkdownReport(
    process.env.DB_NAME,
    dbProjects.length,
    SAMPLE_PROJECTS.length,
    rows
  );
  const outPath = path.join(__dirname, '../../docs/gis-sensitivity.md');
  fs.writeFileSync(outPath, reportContent, 'utf8');
  console.log(`[gis-sensitivity] Đã ghi báo cáo tại ${outPath}`);
}

main()
  .catch((err) => {
    console.error('[gis-sensitivity] Lỗi:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (db?.pool?.end) {
      await db.pool.end();
    }
  });

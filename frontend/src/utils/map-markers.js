// Tiện ích tính chữ ký và so sánh vi sai (diff) marker trên bản đồ GIS theo project ID,
// giúp tái sử dụng marker không đổi và chỉ thêm/xóa/cập nhật marker thực sự thay đổi.

export function buildProjectMarkerSignature(project, showImpactBuffers) {
  if (!project) return '';
  return JSON.stringify([
    Number(project.latitude),
    Number(project.longitude),
    project.nhom_du_an || '',
    project.loai_ho_so || '',
    project.quan_trac_gan_nhat_trang_thai || '',
    project.ten_du_an || '',
    project.dia_chi || '',
    project.tinh || '',
    project.co_quan || '',
    project.nt || 0,
    project.kt || 0,
    project.user_name || '',
    Number(project.impact_radius_meters) || 1000,
    Boolean(showImpactBuffers),
  ]);
}

export function diffProjectMarkers(existingEntriesMap, nextProjects, showImpactBuffers) {
  const nextById = new Map();
  for (const p of nextProjects || []) {
    if (p && p.id !== undefined && p.id !== null) {
      nextById.set(p.id, p);
    }
  }

  const toRemove = [];
  for (const [id, entry] of existingEntriesMap.entries()) {
    if (!nextById.has(id)) {
      toRemove.push({ id, entry });
    }
  }

  const toAdd = [];
  const toUpdate = [];
  const unchanged = [];

  for (const [id, project] of nextById.entries()) {
    const signature = buildProjectMarkerSignature(project, showImpactBuffers);
    const existing = existingEntriesMap.get(id);
    if (!existing) {
      toAdd.push({ id, project, signature });
    } else if (existing.signature !== signature) {
      toUpdate.push({ id, project, signature, existing });
    } else {
      unchanged.push({ id, project, signature, existing });
    }
  }

  return { toAdd, toUpdate, toRemove, unchanged };
}

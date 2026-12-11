// Nạp thư viện bản đồ Leaflet, plugin markercluster và CSS theo nhu cầu (chỉ tải một lần duy nhất).

let leafletPromise = null;

export function loadLeaflet() {
  if (typeof window !== 'undefined' && window.L && window.L.markerClusterGroup) {
    return Promise.resolve(window.L);
  }

  if (!leafletPromise) {
    leafletPromise = (async () => {
      const leafletModule = await import('leaflet');
      const L = leafletModule.default || leafletModule;

      if (typeof window !== 'undefined') {
        window.L = L;
      }

      await Promise.all([
        import('leaflet/dist/leaflet.css'),
        import('leaflet.markercluster/dist/MarkerCluster.css'),
        import('leaflet.markercluster/dist/MarkerCluster.Default.css'),
      ]);

      await import('leaflet.markercluster');

      return typeof window !== 'undefined' && window.L ? window.L : L;
    })().catch((err) => {
      // Xóa promise lỗi để người dùng có thể nhấn "Thử lại" khi mạng ổn định lại
      leafletPromise = null;
      throw err;
    });
  }

  return leafletPromise;
}

// Tiện ích ghi nhật ký trình duyệt (chỉ hiển thị chi tiết trong môi trường phát triển).

const isDev = import.meta.env.DEV;

export const logger = {
  error: (...args) => {
    if (isDev) console.error(...args);
  },
  warn: (...args) => {
    if (isDev) console.warn(...args);
  },
  info: (...args) => {
    if (isDev) console.log(...args);
  },
};

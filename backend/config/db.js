// Cấu hình nhóm kết nối PostgreSQL dùng chung với giới hạn vòng đời an toàn và bắt lỗi nền.
const path = require('path');
const { Pool } = require('pg');
const logger = require('../utils/logger');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function resolveDbPassword() {
  const isProduction = process.env.NODE_ENV === 'production';
  const configuredPassword = typeof process.env.DB_PASSWORD === 'string'
    ? process.env.DB_PASSWORD
    : '';

  if (isProduction && !configuredPassword.trim()) {
    throw new Error('Cấu hình bảo mật không hợp lệ: biến môi trường DB_PASSWORD là bắt buộc ở môi trường production.');
  }

  return configuredPassword || 'admin';
}

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER || 'postgres',
  password: resolveDbPassword(),
  database: process.env.DB_NAME || 'etc_legalhub',
  max: parseInt(process.env.DB_POOL_MAX || '20', 10),
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS || '30000', 10),
  connectionTimeoutMillis: parseInt(process.env.DB_CONN_TIMEOUT_MS || '5000', 10),
});

pool.on('error', (err) => {
  logger.error('Lỗi kết nối nhàn rỗi trong nhóm kết nối PostgreSQL:', err?.message || err);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};

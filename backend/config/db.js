// Cấu hình nhóm kết nối PostgreSQL dùng chung với giới hạn vòng đời an toàn và bắt lỗi nền.
const path = require('path');
const { Pool } = require('pg');
const logger = require('../utils/logger');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const WEAK_DB_PASSWORDS = new Set([
  'admin',
  'admin123',
  '123456',
  '12345678',
  'password',
  'postgres',
  'root',
  'etc_legalhub',
]);
const MIN_PRODUCTION_DB_PASSWORD_LENGTH = 8;

function resolveDbPassword() {
  const isProduction = process.env.NODE_ENV === 'production';
  const configuredPassword =
    typeof process.env.DB_PASSWORD === 'string' ? process.env.DB_PASSWORD : '';
  const trimmedPassword = configuredPassword.trim();

  if (isProduction) {
    if (!trimmedPassword) {
      throw new Error(
        'Cấu hình bảo mật không hợp lệ: biến môi trường DB_PASSWORD là bắt buộc ở môi trường production.'
      );
    }
    if (
      WEAK_DB_PASSWORDS.has(trimmedPassword.toLowerCase()) ||
      trimmedPassword.length < MIN_PRODUCTION_DB_PASSWORD_LENGTH
    ) {
      throw new Error(
        `Cấu hình bảo mật không hợp lệ: DB_PASSWORD ở môi trường production không được sử dụng mật khẩu mặc định/yếu (như "admin", "password", "postgres") và phải có tối thiểu ${MIN_PRODUCTION_DB_PASSWORD_LENGTH} ký tự.`
      );
    }
    return configuredPassword;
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
  resolveDbPassword,
};

// Các hằng số cấu hình xác thực, phân trang, cài đặt hệ thống và mã hành động kiểm toán dùng chung cho toàn bộ backend.
const path = require('path');
const logger = require('./logger');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DEFAULT_JWT_SECRET = 'etc_legalhub_jwt_secret_key_2026';
const MIN_PRODUCTION_JWT_SECRET_LENGTH = 32;

function resolveJwtSecret() {
  const isProduction = process.env.NODE_ENV === 'production';
  const configuredSecret =
    typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';

  if (isProduction) {
    if (
      !configuredSecret ||
      configuredSecret === DEFAULT_JWT_SECRET ||
      configuredSecret.length < MIN_PRODUCTION_JWT_SECRET_LENGTH
    ) {
      throw new Error(
        `Cấu hình bảo mật không hợp lệ: biến môi trường JWT_SECRET là bắt buộc ở môi trường production, phải có tối thiểu ${MIN_PRODUCTION_JWT_SECRET_LENGTH} ký tự và không được sử dụng khóa mặc định.`
      );
    }
    return configuredSecret;
  }

  if (!configuredSecret || configuredSecret === DEFAULT_JWT_SECRET) {
    logger.warn(
      'Đang sử dụng JWT_SECRET mặc định cho môi trường phát triển/kiểm thử. Tuyệt đối không sử dụng giá trị này ở môi trường production.'
    );
    return DEFAULT_JWT_SECRET;
  }

  return configuredSecret;
}

const JWT_SECRET = resolveJwtSecret();
const JWT_EXPIRY = '24h';
const COOKIE_NAME = 'token';
const COOKIE_MAX_AGE = 24 * 60 * 60 * 1000;
const JWT_SLIDING_REFRESH_THRESHOLD_MS = 6 * 60 * 60 * 1000; // Gia hạn phiên trượt khi token còn dưới 6 giờ

function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  };
}

function getClearCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  };
}

const BCRYPT_SALT_ROUNDS = 10;

const ROLES = { ADMIN: 'admin', STAFF: 'staff' };

const DEFAULT_PAGE_SIZE = 5;

const CRAWLER_SETTING_KEY = 'auto_crawl_enabled';

const ACTIONS = {
  LOGIN: 'LOGIN',
  LOGIN_FAILED: 'LOGIN_FAILED',
  LOGOUT: 'LOGOUT',
  CREATE_USER: 'CREATE_USER',
  UPDATE_USER: 'UPDATE_USER',
  DELETE_USER: 'DELETE_USER',
  CREATE_PROJECT: 'CREATE_PROJECT',
  UPDATE_PROJECT: 'UPDATE_PROJECT',
  DELETE_PROJECT: 'DELETE_PROJECT',
  DELETE_PROJECT_ADMIN: 'DELETE_PROJECT_ADMIN',
  CREATE_LAW: 'CREATE_LAW',
  UPDATE_LAW: 'UPDATE_LAW',
  DELETE_LAW: 'DELETE_LAW',
  CREATE_QCVN_SAMPLE: 'CREATE_QCVN_SAMPLE',
  UPDATE_QCVN_SAMPLE: 'UPDATE_QCVN_SAMPLE',
  DELETE_QCVN_SAMPLE: 'DELETE_QCVN_SAMPLE',
  CRAWL_CREATE: 'AUTO_CRAWL_CREATE',
  CRAWL_UPDATE: 'AUTO_CRAWL_UPDATE',
  CRAWL_EXPIRE: 'AUTO_CRAWL_EXPIRE',
  VERIFY_SENSITIVE_CRITERIA: 'VERIFY_SENSITIVE_CRITERIA',
  APPROVE_RULE_CANDIDATE: 'APPROVE_RULE_CANDIDATE',
  REJECT_RULE_CANDIDATE: 'REJECT_RULE_CANDIDATE',
  RESOLVE_LAW_IMPACT: 'RESOLVE_LAW_IMPACT',
  VERIFY_RULE_CATALOG: 'VERIFY_RULE_CATALOG',
  QCVN_SERVER_SELECT: 'QCVN_SERVER_SELECT',
  REVIEW_LAW: 'REVIEW_LAW',
  CREATE_MODERATION_PROPOSAL: 'CREATE_MODERATION_PROPOSAL',
  REVIEW_THRESHOLD_RULE: 'REVIEW_THRESHOLD_RULE',
  REVIEW_QCVN_CATALOG: 'REVIEW_QCVN_CATALOG',
  UPDATE_RULE: 'UPDATE_RULE',
  UPDATE_CRAWLER_SETTINGS: 'UPDATE_CRAWLER_SETTINGS',
  TRIGGER_MANUAL_CRAWL: 'TRIGGER_MANUAL_CRAWL',
};

module.exports = {
  JWT_SECRET,
  JWT_EXPIRY,
  COOKIE_NAME,
  COOKIE_MAX_AGE,
  JWT_SLIDING_REFRESH_THRESHOLD_MS,
  getSessionCookieOptions,
  getClearCookieOptions,
  BCRYPT_SALT_ROUNDS,
  ROLES,
  DEFAULT_PAGE_SIZE,
  CRAWLER_SETTING_KEY,
  ACTIONS,
};

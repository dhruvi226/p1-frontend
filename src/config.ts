export const CONFIG = {
  PORT: parseInt(process.env.PORT || '3000', 10),
  HOST: process.env.HOST || '0.0.0.0',
  BACKEND_URL: process.env.BACKEND_URL || 'http://localhost:8000',
  SESSION_SECRET: process.env.SESSION_SECRET || 'medicore-frontend-secret',
  STATIC_DIR: process.env.STATIC_DIR || './static',
};

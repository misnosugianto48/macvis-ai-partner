import winston from 'winston';

const level = process.env.LOG_LEVEL || 'info';

export const winstonLogger = winston.createLogger({
  level,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json(),
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          const suffix = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
          return `[${timestamp}] ${level} ${message}${suffix}`;
        }),
      ),
    }),
  ],
});

function toMeta(meta) {
  return meta && typeof meta === 'object' ? meta : meta ? { meta } : {};
}

export const logger = {
  info: (message, meta) => winstonLogger.info(message, toMeta(meta)),
  warn: (message, meta) => winstonLogger.warn(message, toMeta(meta)),
  error: (message, meta) => winstonLogger.error(message, toMeta(meta)),
  debug: (message, meta) => winstonLogger.debug(message, toMeta(meta)),
};
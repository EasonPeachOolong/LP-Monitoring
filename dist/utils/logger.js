"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = exports.Logger = void 0;
/**
 * 简单的日志工具
 */
class Logger {
    constructor(logLevel = 'info') {
        this.logLevel = logLevel.toLowerCase();
    }
    shouldLog(level) {
        const levels = ['debug', 'info', 'warn', 'error'];
        const currentLevelIndex = levels.indexOf(this.logLevel);
        const messageLevelIndex = levels.indexOf(level);
        return messageLevelIndex >= currentLevelIndex;
    }
    formatMessage(level, message, data) {
        const timestamp = new Date().toISOString();
        const levelUpper = level.toUpperCase().padEnd(5);
        let formatted = `${timestamp} [${levelUpper}] ${message}`;
        if (data) {
            formatted += ` ${JSON.stringify(data, null, 2)}`;
        }
        return formatted;
    }
    debug(message, data) {
        if (this.shouldLog('debug')) {
            console.log(this.formatMessage('debug', message, data));
        }
    }
    info(message, data) {
        if (this.shouldLog('info')) {
            console.log(this.formatMessage('info', message, data));
        }
    }
    warn(message, data) {
        if (this.shouldLog('warn')) {
            console.warn(this.formatMessage('warn', message, data));
        }
    }
    error(message, data) {
        if (this.shouldLog('error')) {
            console.error(this.formatMessage('error', message, data));
        }
    }
    /**
     * 记录池子事件
     */
    logPoolEvent(type, poolAddress, details) {
        const emoji = type === 'CREATED' ? '🎉' : type === 'UPDATED' ? '📝' : '❌';
        this.info(`${emoji} Pool ${type}: ${poolAddress}`, details);
    }
    /**
     * 记录扫描进度
     */
    logScanProgress(program, current, total) {
        const percentage = Math.round((current / total) * 100);
        this.info(`📊 ${program} 扫描进度: ${current}/${total} (${percentage}%)`);
    }
    /**
     * 记录错误并提供上下文
     */
    logError(operation, error, context) {
        this.error(`操作失败: ${operation}`, {
            error: error.message || error,
            context,
            stack: error.stack,
        });
    }
}
exports.Logger = Logger;
// 导出默认实例
exports.logger = new Logger(process.env.LOG_LEVEL || 'info');
//# sourceMappingURL=logger.js.map
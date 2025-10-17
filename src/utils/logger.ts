/**
 * 简单的日志工具
 */
export class Logger {
  private logLevel: string;

  constructor(logLevel: string = 'info') {
    this.logLevel = logLevel.toLowerCase();
  }

  private shouldLog(level: string): boolean {
    const levels = ['debug', 'info', 'warn', 'error'];
    const currentLevelIndex = levels.indexOf(this.logLevel);
    const messageLevelIndex = levels.indexOf(level);
    return messageLevelIndex >= currentLevelIndex;
  }

  private formatMessage(level: string, message: string, data?: any): string {
    const timestamp = new Date().toISOString();
    const levelUpper = level.toUpperCase().padEnd(5);
    let formatted = `${timestamp} [${levelUpper}] ${message}`;
    
    if (data) {
      formatted += ` ${JSON.stringify(data, null, 2)}`;
    }
    
    return formatted;
  }

  debug(message: string, data?: any): void {
    if (this.shouldLog('debug')) {
      console.log(this.formatMessage('debug', message, data));
    }
  }

  info(message: string, data?: any): void {
    if (this.shouldLog('info')) {
      console.log(this.formatMessage('info', message, data));
    }
  }

  warn(message: string, data?: any): void {
    if (this.shouldLog('warn')) {
      console.warn(this.formatMessage('warn', message, data));
    }
  }

  error(message: string, data?: any): void {
    if (this.shouldLog('error')) {
      console.error(this.formatMessage('error', message, data));
    }
  }

  /**
   * 记录池子事件
   */
  logPoolEvent(type: 'CREATED' | 'UPDATED' | 'REMOVED', poolAddress: string, details?: any): void {
    const emoji = type === 'CREATED' ? '🎉' : type === 'UPDATED' ? '📝' : '❌';
    this.info(`${emoji} Pool ${type}: ${poolAddress}`, details);
  }

  /**
   * 记录扫描进度
   */
  logScanProgress(program: string, current: number, total: number): void {
    const percentage = Math.round((current / total) * 100);
    this.info(`📊 ${program} 扫描进度: ${current}/${total} (${percentage}%)`);
  }

  /**
   * 记录错误并提供上下文
   */
  logError(operation: string, error: any, context?: any): void {
    this.error(`操作失败: ${operation}`, {
      error: error.message || error,
      context,
      stack: error.stack,
    });
  }
}

// 导出默认实例
export const logger = new Logger(process.env.LOG_LEVEL || 'info');

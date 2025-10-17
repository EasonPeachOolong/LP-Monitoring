/**
 * 简单的日志工具
 */
export declare class Logger {
    private logLevel;
    constructor(logLevel?: string);
    private shouldLog;
    private formatMessage;
    debug(message: string, data?: any): void;
    info(message: string, data?: any): void;
    warn(message: string, data?: any): void;
    error(message: string, data?: any): void;
    /**
     * 记录池子事件
     */
    logPoolEvent(type: 'CREATED' | 'UPDATED' | 'REMOVED', poolAddress: string, details?: any): void;
    /**
     * 记录扫描进度
     */
    logScanProgress(program: string, current: number, total: number): void;
    /**
     * 记录错误并提供上下文
     */
    logError(operation: string, error: any, context?: any): void;
}
export declare const logger: Logger;
//# sourceMappingURL=logger.d.ts.map
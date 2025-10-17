import { Connection } from '@solana/web3.js';
import { PoolDatabase } from '../database';
import { EventEmitter } from 'events';
/**
 * 实时池子监控器 - 使用 WebSocket 监听新池创建和更新
 */
export declare class RealtimeMonitor extends EventEmitter {
    private connection;
    private database;
    private orcaDecoder;
    private raydiumDecoder;
    private subscriptions;
    private isRunning;
    constructor(connection: Connection, database: PoolDatabase);
    /**
     * 启动实时监控
     */
    start(): Promise<void>;
    /**
     * 停止监控
     */
    stop(): Promise<void>;
    /**
     * 启动账户变化监听 (programSubscribe)
     */
    private startAccountMonitoring;
    /**
     * 启动日志监听 (logsSubscribe)
     */
    private startLogMonitoring;
    /**
     * 处理账户变化事件
     */
    private handleAccountChange;
    /**
     * 处理交易日志事件
     */
    private handleLogs;
    /**
     * 解析池子创建交易
     */
    private parsePoolCreationTransaction;
    /**
     * 解码池子账户数据（复用扫描器逻辑）
     */
    private decodePoolAccount;
    /**
     * 构建监听过滤器
     */
    private buildFilters;
    /**
     * 获取监控状态
     */
    getStatus(): {
        isRunning: boolean;
        subscriptionCount: number;
        uptime: number;
    };
}
//# sourceMappingURL=realtime-monitor.d.ts.map
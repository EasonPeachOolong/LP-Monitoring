import { Connection } from '@solana/web3.js';
/**
 * 创建 Solana 连接
 */
export declare function createConnection(): Connection;
/**
 * 测试连接
 */
export declare function testConnection(connection: Connection): Promise<boolean>;
/**
 * 获取连接健康状态
 */
export declare function getConnectionHealth(connection: Connection): Promise<{
    isHealthy: boolean;
    latency: number;
    slot: number;
    blockHeight: number;
}>;
//# sourceMappingURL=connection.d.ts.map
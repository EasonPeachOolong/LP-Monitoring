import { PoolInfo, ScanStats } from '../types/pool';
export declare class PoolDatabase {
    private db;
    constructor(dbPath?: string);
    private initTables;
    /**
     * 插入或更新池子信息
     */
    upsertPool(pool: PoolInfo): Promise<void>;
    /**
     * 批量插入池子
     */
    upsertPools(pools: PoolInfo[]): Promise<void>;
    /**
     * 获取池子信息
     */
    getPool(poolAddress: string): Promise<PoolInfo | null>;
    /**
     * 按程序查询池子
     */
    getPoolsByProgram(programId: string, limit?: number): Promise<PoolInfo[]>;
    /**
     * 获取最新创建的池子
     */
    getRecentPools(limit?: number): Promise<PoolInfo[]>;
    /**
     * 按Token对查询池子
     */
    getPoolsByTokenPair(tokenA: string, tokenB: string): Promise<PoolInfo[]>;
    /**
     * 保存扫描统计
     */
    saveScanStats(stats: ScanStats): Promise<void>;
    /**
     * 获取统计信息
     */
    getStats(): Promise<{
        totalPools: number;
        programBreakdown: Record<string, number>;
        recentActivity: number;
    }>;
    /**
     * 将数据库行转换为 PoolInfo
     */
    private rowToPoolInfo;
    /**
     * 关闭数据库连接
     */
    close(): void;
}
//# sourceMappingURL=index.d.ts.map
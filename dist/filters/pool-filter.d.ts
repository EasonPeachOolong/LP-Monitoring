import { Connection } from '@solana/web3.js';
import { PoolInfo } from '../types/pool';
/**
 * 池子过滤器 - 实现反垃圾和风控机制
 */
export declare class PoolFilter {
    private connection;
    private verifiedTokens;
    private blacklistedTokens;
    private suspiciousPatterns;
    constructor(connection: Connection);
    /**
     * 初始化过滤器规则
     */
    private initializeFilters;
    /**
     * 检查池子是否通过所有过滤器
     */
    filterPool(pool: PoolInfo): Promise<{
        passed: boolean;
        reasons: string[];
        riskScore: number;
    }>;
    /**
     * 检查程序是否在白名单中
     */
    private isWhitelistedProgram;
    /**
     * 检查单个 token
     */
    private checkToken;
    /**
     * 获取 Token 元数据
     */
    private getTokenMetadata;
    /**
     * 批量过滤池子
     */
    filterPools(pools: PoolInfo[]): Promise<{
        passed: PoolInfo[];
        rejected: Array<{
            pool: PoolInfo;
            reasons: string[];
            riskScore: number;
        }>;
    }>;
    /**
     * 添加到黑名单
     */
    addToBlacklist(mint: string): void;
    /**
     * 添加到验证列表
     */
    addToVerified(mint: string): void;
    /**
     * 获取过滤统计
     */
    getFilterStats(): {
        verifiedTokensCount: number;
        blacklistedTokensCount: number;
        suspiciousPatternsCount: number;
    };
}
//# sourceMappingURL=pool-filter.d.ts.map
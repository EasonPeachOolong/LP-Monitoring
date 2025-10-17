import { Connection, PublicKey } from '@solana/web3.js';
import { PoolDatabase } from '../database';
import { PoolInfo, ScanStats } from '../types/pool';
/**
 * 池子扫描器 - 负责全量拉取已有流动性池
 */
export declare class PoolScanner {
    private connection;
    private database;
    private orcaDecoder;
    private raydiumDecoder;
    constructor(connection: Connection, database: PoolDatabase);
    /**
     * 扫描所有支持的程序，获取池子信息
     */
    scanAllPrograms(): Promise<ScanStats>;
    /**
     * 扫描单个程序的所有池子
     */
    scanProgram(programId: PublicKey): Promise<{
        poolCount: number;
        newCount: number;
    }>;
    /**
     * 解码池子账户数据
     */
    private decodePoolAccount;
    /**
     * 构建 getProgramAccounts 的过滤器
     */
    private buildFilters;
    /**
     * 扫描特定程序的新池子（增量扫描）
     */
    scanProgramIncremental(programId: PublicKey, sinceSlot?: number): Promise<PoolInfo[]>;
    /**
     * 获取扫描进度
     */
    getScanProgress(): Promise<{
        isScanning: boolean;
        currentProgram?: string;
        progress: number;
    }>;
}
//# sourceMappingURL=pool-scanner.d.ts.map
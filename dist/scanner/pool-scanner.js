"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PoolScanner = void 0;
const programs_1 = require("../config/programs");
const orca_1 = require("../decoders/orca");
const raydium_1 = require("../decoders/raydium");
/**
 * 池子扫描器 - 负责全量拉取已有流动性池
 */
class PoolScanner {
    constructor(connection, database) {
        this.connection = connection;
        this.database = database;
        this.orcaDecoder = new orca_1.OrcaDecoder();
        this.raydiumDecoder = new raydium_1.RaydiumDecoder();
    }
    /**
     * 扫描所有支持的程序，获取池子信息
     */
    async scanAllPrograms() {
        const startTime = Date.now();
        const stats = {
            totalPools: 0,
            newPools: 0,
            updatedPools: 0,
            errorCount: 0,
            scanDuration: 0,
            lastScanSlot: 0,
            programStats: {},
        };
        console.log('🔍 开始扫描所有 AMM 程序的池子...');
        // 获取当前 slot
        const currentSlot = await this.connection.getSlot();
        stats.lastScanSlot = currentSlot;
        // 并行扫描所有程序
        const scanPromises = Object.entries(programs_1.PROGRAM_IDS).map(async ([name, programId]) => {
            try {
                console.log(`📡 扫描 ${name} (${programId.toBase58()})...`);
                const programStats = await this.scanProgram(programId);
                stats.programStats[name] = programStats;
                stats.totalPools += programStats.poolCount;
                stats.newPools += programStats.newCount;
                console.log(`✅ ${name}: 找到 ${programStats.poolCount} 个池子，新增 ${programStats.newCount} 个`);
            }
            catch (error) {
                console.error(`❌ 扫描 ${name} 失败:`, error);
                stats.errorCount++;
                stats.programStats[name] = { poolCount: 0, newCount: 0 };
            }
        });
        await Promise.all(scanPromises);
        stats.scanDuration = Date.now() - startTime;
        // 保存扫描统计
        await this.database.saveScanStats(stats);
        console.log('📊 扫描完成统计:');
        console.log(`  总池子数: ${stats.totalPools}`);
        console.log(`  新增池子: ${stats.newPools}`);
        console.log(`  错误数量: ${stats.errorCount}`);
        console.log(`  扫描耗时: ${stats.scanDuration}ms`);
        return stats;
    }
    /**
     * 扫描单个程序的所有池子
     */
    async scanProgram(programId) {
        const programInfo = (0, programs_1.getProgramInfo)(programId);
        if (!programInfo) {
            throw new Error(`未知程序: ${programId.toBase58()}`);
        }
        // 构建过滤器
        const filters = this.buildFilters(programId);
        const config = {
            filters,
            encoding: 'base64',
            withContext: true,
        };
        // 获取程序账户
        const accounts = await this.connection.getProgramAccounts(programId, config);
        console.log(`  获取到 ${accounts.length} 个 ${programInfo.name} 账户`);
        const pools = [];
        let newCount = 0;
        // 解码池子数据
        for (const { pubkey, account } of accounts) {
            try {
                const poolInfo = await this.decodePoolAccount(pubkey.toBase58(), account, programId, 0 // slot will be updated later
                );
                if (poolInfo) {
                    // 检查是否为新池子
                    const existingPool = await this.database.getPool(poolInfo.poolAddress);
                    if (!existingPool) {
                        newCount++;
                    }
                    pools.push(poolInfo);
                }
            }
            catch (error) {
                console.error(`解码池子 ${pubkey.toBase58()} 失败:`, error);
            }
        }
        // 批量保存到数据库
        if (pools.length > 0) {
            await this.database.upsertPools(pools);
        }
        return {
            poolCount: pools.length,
            newCount,
        };
    }
    /**
     * 解码池子账户数据
     */
    async decodePoolAccount(poolAddress, accountInfo, programId, slot) {
        const programIdStr = programId.toBase58();
        try {
            // 根据程序ID选择对应的解码器
            switch (programIdStr) {
                case programs_1.PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58(): {
                    const whirlpoolData = this.orcaDecoder.decodeWhirlpool(accountInfo);
                    if (whirlpoolData) {
                        return this.orcaDecoder.toPoolInfo(poolAddress, whirlpoolData, slot);
                    }
                    break;
                }
                case programs_1.PROGRAM_IDS.RAYDIUM_CLMM.toBase58(): {
                    const poolData = this.raydiumDecoder.decodePool(accountInfo);
                    if (poolData) {
                        return this.raydiumDecoder.toPoolInfo(poolAddress, poolData, slot);
                    }
                    break;
                }
                // TODO: 添加其他程序的解码器
                case programs_1.PROGRAM_IDS.METEORA_DLMM.toBase58():
                case programs_1.PROGRAM_IDS.METEORA_DAMM_V2.toBase58():
                case programs_1.PROGRAM_IDS.METEORA_DAMM_V1.toBase58():
                    // 暂时跳过，后续实现
                    console.log(`暂不支持解码 ${(0, programs_1.getProgramInfo)(programId)?.name}`);
                    break;
                default:
                    console.warn(`未知程序ID: ${programIdStr}`);
            }
        }
        catch (error) {
            console.error(`解码 ${programIdStr} 池子失败:`, error);
        }
        return null;
    }
    /**
     * 构建 getProgramAccounts 的过滤器
     */
    buildFilters(programId) {
        const programIdStr = programId.toBase58();
        switch (programIdStr) {
            case programs_1.PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58():
                return this.orcaDecoder.getFilters();
            case programs_1.PROGRAM_IDS.RAYDIUM_CLMM.toBase58():
                return this.raydiumDecoder.getFilters();
            default:
                // 默认只按账户大小过滤
                const programInfo = (0, programs_1.getProgramInfo)(programId);
                const filters = [];
                if (programInfo?.poolAccountSize) {
                    filters.push({ dataSize: programInfo.poolAccountSize });
                }
                return filters;
        }
    }
    /**
     * 扫描特定程序的新池子（增量扫描）
     */
    async scanProgramIncremental(programId, sinceSlot) {
        // 这里可以实现基于 slot 的增量扫描
        // 目前先使用全量扫描的简化版本
        const result = await this.scanProgram(programId);
        // 如果指定了 sinceSlot，可以过滤只返回该 slot 之后创建的池子
        // 这需要结合区块时间戳来实现精确过滤
        return [];
    }
    /**
     * 获取扫描进度
     */
    async getScanProgress() {
        // 简化实现，实际可以用状态管理
        return {
            isScanning: false,
            progress: 100,
        };
    }
}
exports.PoolScanner = PoolScanner;
//# sourceMappingURL=pool-scanner.js.map
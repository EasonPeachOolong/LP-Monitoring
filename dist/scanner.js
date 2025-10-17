#!/usr/bin/env node
"use strict";
/**
 * 独立的池子扫描脚本
 * 用法: npm run scan
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const connection_1 = require("./utils/connection");
const database_1 = require("./database");
const pool_scanner_1 = require("./scanner/pool-scanner");
const logger_1 = require("./utils/logger");
dotenv_1.default.config();
async function main() {
    console.log('🚀 Solana LP 池子扫描器启动');
    console.log('================================');
    try {
        // 1. 创建连接
        const connection = (0, connection_1.createConnection)();
        // 2. 测试连接
        const isConnected = await (0, connection_1.testConnection)(connection);
        if (!isConnected) {
            throw new Error('无法连接到 Solana RPC');
        }
        // 3. 初始化数据库
        const database = new database_1.PoolDatabase(process.env.DB_PATH);
        // 4. 创建扫描器
        const scanner = new pool_scanner_1.PoolScanner(connection, database);
        // 5. 执行扫描
        console.log('\n🔍 开始全量扫描...');
        const stats = await scanner.scanAllPrograms();
        // 6. 显示结果
        console.log('\n📈 扫描结果:');
        console.log(`  总池子数: ${stats.totalPools}`);
        console.log(`  新增池子: ${stats.newPools}`);
        console.log(`  错误数量: ${stats.errorCount}`);
        console.log(`  扫描耗时: ${(stats.scanDuration / 1000).toFixed(2)}s`);
        console.log(`  最新 Slot: ${stats.lastScanSlot}`);
        console.log('\n📊 各程序统计:');
        Object.entries(stats.programStats).forEach(([program, stat]) => {
            console.log(`  ${program}: ${stat.poolCount} 个池子 (新增 ${stat.newCount})`);
        });
        // 7. 获取总体统计
        const dbStats = await database.getStats();
        console.log('\n💾 数据库统计:');
        console.log(`  总池子数: ${dbStats.totalPools}`);
        console.log(`  24h新增: ${dbStats.recentActivity}`);
        console.log('\n  各程序分布:');
        Object.entries(dbStats.programBreakdown).forEach(([program, count]) => {
            console.log(`    ${program}: ${count}`);
        });
        // 8. 显示最新池子示例
        const recentPools = await database.getRecentPools(5);
        if (recentPools.length > 0) {
            console.log('\n🆕 最新5个池子:');
            recentPools.forEach((pool, index) => {
                console.log(`  ${index + 1}. ${pool.poolAddress.slice(0, 8)}...`);
                console.log(`     程序: ${pool.programName}`);
                console.log(`     Token: ${pool.tokenA.mint.slice(0, 8)}... / ${pool.tokenB.mint.slice(0, 8)}...`);
                console.log(`     创建时间: ${pool.createdAt.toLocaleString()}`);
            });
        }
        database.close();
        console.log('\n✅ 扫描完成');
    }
    catch (error) {
        logger_1.logger.logError('扫描过程', error);
        process.exit(1);
    }
}
// 处理进程信号
process.on('SIGINT', () => {
    console.log('\n🛑 收到中断信号，正在退出...');
    process.exit(0);
});
process.on('unhandledRejection', (reason, promise) => {
    logger_1.logger.error('未处理的 Promise 拒绝:', { reason, promise });
    process.exit(1);
});
if (require.main === module) {
    main().catch(console.error);
}
//# sourceMappingURL=scanner.js.map
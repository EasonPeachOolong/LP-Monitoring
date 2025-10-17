#!/usr/bin/env node
"use strict";
/**
 * 主程序入口 - 同时运行扫描和监控
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const connection_1 = require("./utils/connection");
const database_1 = require("./database");
const pool_scanner_1 = require("./scanner/pool-scanner");
const realtime_monitor_1 = require("./monitor/realtime-monitor");
const logger_1 = require("./utils/logger");
dotenv_1.default.config();
class LPMonitoringSystem {
    constructor() {
        this.isRunning = false;
        this.connection = (0, connection_1.createConnection)();
        this.database = new database_1.PoolDatabase(process.env.DB_PATH);
        this.scanner = new pool_scanner_1.PoolScanner(this.connection, this.database);
        this.monitor = new realtime_monitor_1.RealtimeMonitor(this.connection, this.database);
        this.setupEventHandlers();
    }
    setupEventHandlers() {
        this.monitor.on('poolEvent', (event) => {
            this.handlePoolEvent(event);
        });
        this.monitor.on('started', () => {
            logger_1.logger.info('实时监控已启动');
        });
        this.monitor.on('stopped', () => {
            logger_1.logger.info('实时监控已停止');
        });
    }
    /**
     * 启动系统
     */
    async start() {
        if (this.isRunning) {
            logger_1.logger.warn('系统已在运行中');
            return;
        }
        console.log('🚀 LP 监控系统启动中...');
        console.log('========================');
        try {
            // 1. 测试连接
            const isConnected = await (0, connection_1.testConnection)(this.connection);
            if (!isConnected) {
                throw new Error('无法连接到 Solana RPC');
            }
            // 2. 执行初始扫描
            console.log('\n🔍 执行初始全量扫描...');
            const scanStats = await this.scanner.scanAllPrograms();
            console.log('\n📈 初始扫描完成:');
            console.log(`  发现 ${scanStats.totalPools} 个池子`);
            console.log(`  新增 ${scanStats.newPools} 个池子`);
            // 3. 启动实时监控
            console.log('\n🎯 启动实时监控...');
            await this.monitor.start();
            this.isRunning = true;
            // 4. 定期重新扫描（可选）
            this.startPeriodicScan();
            // 5. 定期状态报告
            this.startStatusReporting();
            console.log('\n✅ 系统启动完成！');
            console.log('正在监听新池子创建...');
        }
        catch (error) {
            logger_1.logger.logError('系统启动', error);
            throw error;
        }
    }
    /**
     * 停止系统
     */
    async stop() {
        if (!this.isRunning)
            return;
        console.log('\n🛑 正在停止系统...');
        this.isRunning = false;
        await this.monitor.stop();
        this.database.close();
        console.log('✅ 系统已停止');
    }
    /**
     * 启动定期扫描
     */
    startPeriodicScan() {
        const interval = parseInt(process.env.SCAN_INTERVAL_MS || '1800000'); // 默认30分钟
        setInterval(async () => {
            if (!this.isRunning)
                return;
            try {
                logger_1.logger.info('🔄 执行定期扫描...');
                const stats = await this.scanner.scanAllPrograms();
                if (stats.newPools > 0) {
                    logger_1.logger.info(`定期扫描发现 ${stats.newPools} 个新池子`);
                }
            }
            catch (error) {
                logger_1.logger.logError('定期扫描', error);
            }
        }, interval);
        logger_1.logger.info(`⏰ 定期扫描已设置，间隔 ${interval / 1000}s`);
    }
    /**
     * 启动状态报告
     */
    startStatusReporting() {
        setInterval(async () => {
            if (!this.isRunning)
                return;
            try {
                const monitorStatus = this.monitor.getStatus();
                const dbStats = await this.database.getStats();
                logger_1.logger.info('📊 系统状态报告', {
                    monitor: {
                        running: monitorStatus.isRunning,
                        subscriptions: monitorStatus.subscriptionCount,
                    },
                    database: {
                        totalPools: dbStats.totalPools,
                        recentActivity: dbStats.recentActivity,
                    },
                });
            }
            catch (error) {
                logger_1.logger.logError('状态报告', error);
            }
        }, 60000); // 每分钟一次
    }
    /**
     * 处理池子事件
     */
    handlePoolEvent(event) {
        const { type, poolInfo, timestamp, slot, signature } = event;
        // 记录事件
        logger_1.logger.logPoolEvent(type === 'POOL_CREATED' ? 'CREATED' :
            type === 'POOL_UPDATED' ? 'UPDATED' : 'REMOVED', poolInfo.poolAddress, {
            program: poolInfo.programName,
            tokenA: poolInfo.tokenA.mint,
            tokenB: poolInfo.tokenB.mint,
            fee: poolInfo.fee,
            slot,
            signature,
        });
        // 这里可以添加更多业务逻辑：
        // - 风控检查
        // - 价格监控
        // - 套利机会检测
        // - Webhook 通知
        // - 自动做市策略触发
    }
    /**
     * 获取系统状态
     */
    async getSystemStatus() {
        const monitorStatus = this.monitor.getStatus();
        const dbStats = await this.database.getStats();
        return {
            isRunning: this.isRunning,
            monitor: monitorStatus,
            database: dbStats,
            uptime: Date.now(),
        };
    }
}
async function main() {
    const system = new LPMonitoringSystem();
    // 优雅关闭处理
    const gracefulShutdown = async (signal) => {
        console.log(`\n收到 ${signal} 信号，正在优雅退出...`);
        await system.stop();
        process.exit(0);
    };
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('unhandledRejection', (reason, promise) => {
        logger_1.logger.error('未处理的 Promise 拒绝:', { reason, promise });
    });
    // 启动系统
    await system.start();
}
if (require.main === module) {
    main().catch((error) => {
        logger_1.logger.logError('主程序', error);
        process.exit(1);
    });
}
//# sourceMappingURL=index.js.map
#!/usr/bin/env node
"use strict";
/**
 * 独立的实时监控脚本
 * 用法: npm run monitor
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const connection_1 = require("./utils/connection");
const database_1 = require("./database");
const realtime_monitor_1 = require("./monitor/realtime-monitor");
const logger_1 = require("./utils/logger");
dotenv_1.default.config();
async function main() {
    console.log('🎯 Solana LP 实时监控器启动');
    console.log('===============================');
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
        // 4. 创建监控器
        const monitor = new realtime_monitor_1.RealtimeMonitor(connection, database);
        // 5. 设置事件监听
        monitor.on('poolEvent', (event) => {
            handlePoolEvent(event);
        });
        monitor.on('started', () => {
            console.log('✅ 实时监控已启动');
        });
        monitor.on('stopped', () => {
            console.log('🛑 实时监控已停止');
        });
        // 6. 启动监控
        await monitor.start();
        // 7. 定期显示状态
        const statusInterval = setInterval(async () => {
            const status = monitor.getStatus();
            const dbStats = await database.getStats();
            console.log('\n📊 监控状态:');
            console.log(`  运行状态: ${status.isRunning ? '✅ 运行中' : '❌ 已停止'}`);
            console.log(`  订阅数量: ${status.subscriptionCount}`);
            console.log(`  数据库池子总数: ${dbStats.totalPools}`);
            console.log(`  24h新增: ${dbStats.recentActivity}`);
        }, 30000); // 每30秒显示一次状态
        // 8. 优雅关闭处理
        const gracefulShutdown = async () => {
            console.log('\n🛑 收到关闭信号，正在优雅退出...');
            clearInterval(statusInterval);
            await monitor.stop();
            database.close();
            console.log('✅ 已安全退出');
            process.exit(0);
        };
        process.on('SIGINT', gracefulShutdown);
        process.on('SIGTERM', gracefulShutdown);
        // 保持进程运行
        console.log('\n👀 正在监听新池子创建...');
        console.log('按 Ctrl+C 退出');
    }
    catch (error) {
        logger_1.logger.logError('监控启动', error);
        process.exit(1);
    }
}
/**
 * 处理池子事件
 */
function handlePoolEvent(event) {
    const { type, poolInfo, timestamp, slot, signature } = event;
    switch (type) {
        case 'POOL_CREATED':
            console.log('\n🎉 发现新池子!');
            console.log(`  地址: ${poolInfo.poolAddress}`);
            console.log(`  程序: ${poolInfo.programName}`);
            console.log(`  类型: ${poolInfo.poolType}`);
            console.log(`  Token A: ${poolInfo.tokenA.mint}`);
            console.log(`  Token B: ${poolInfo.tokenB.mint}`);
            console.log(`  费率: ${poolInfo.fee} bps`);
            console.log(`  Tick间距: ${poolInfo.tickSpacing}`);
            console.log(`  创建Slot: ${slot}`);
            console.log(`  时间: ${timestamp.toLocaleString()}`);
            if (signature) {
                console.log(`  交易: https://solscan.io/tx/${signature}`);
            }
            break;
        case 'POOL_UPDATED':
            console.log('\n📝 池子更新:');
            console.log(`  地址: ${poolInfo.poolAddress}`);
            console.log(`  流动性: ${poolInfo.liquidity}`);
            console.log(`  价格: ${poolInfo.sqrtPrice}`);
            break;
        case 'POOL_REMOVED':
            console.log('\n❌ 池子移除:');
            console.log(`  地址: ${poolInfo.poolAddress}`);
            break;
    }
    // 这里可以添加更多处理逻辑：
    // - 发送 webhook 通知
    // - 触发交易策略
    // - 更新价格监控
    // - 风控检查等
}
if (require.main === module) {
    main().catch(console.error);
}
//# sourceMappingURL=monitor.js.map
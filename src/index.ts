#!/usr/bin/env node

/**
 * 主程序入口 - 同时运行扫描和监控
 */

import dotenv from 'dotenv';
import { Connection } from '@solana/web3.js';
import { createConnection, testConnection } from './utils/connection';
import { PoolDatabase } from './database';
import { PoolScanner } from './scanner/pool-scanner';
import { RealtimeMonitor } from './monitor/realtime-monitor';
import { PoolEvent } from './types/pool';
import { logger } from './utils/logger';
import { config } from './config';

dotenv.config();

class LPMonitoringSystem {
  private connection: Connection;
  private database: PoolDatabase;
  private scanner: PoolScanner;
  private monitor: RealtimeMonitor;
  private isRunning: boolean = false;

  constructor() {
    this.connection = createConnection();
    this.database = new PoolDatabase(config.mysql);
    this.scanner = new PoolScanner(this.connection, this.database);
    this.monitor = new RealtimeMonitor(this.connection, this.database);
    
    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.monitor.on('poolEvent', (event: PoolEvent) => {
      this.handlePoolEvent(event);
    });

    this.monitor.on('started', () => {
      logger.info('实时监控已启动');
    });

    this.monitor.on('stopped', () => {
      logger.info('实时监控已停止');
    });
  }

  /**
   * 启动系统
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      logger.warn('系统已在运行中');
      return;
    }

    console.log('🚀 LP 监控系统启动中...');
    console.log('========================');

    try {
      // 1. 测试连接
      const isConnected = await testConnection(this.connection);
      if (!isConnected) {
        throw new Error('无法连接到 Solana RPC');
      }

      // 1.5. 初始化数据库
      await this.database.initialize();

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

    } catch (error) {
      logger.logError('系统启动', error);
      throw error;
    }
  }

  /**
   * 停止系统
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;

    console.log('\n🛑 正在停止系统...');
    this.isRunning = false;

    await this.monitor.stop();
    await this.database.close();

    console.log('✅ 系统已停止');
  }

  /**
   * 启动定期扫描
   */
  private startPeriodicScan(): void {
    const interval = parseInt(process.env.SCAN_INTERVAL_MS || '1800000'); // 默认30分钟
    
    setInterval(async () => {
      if (!this.isRunning) return;
      
      try {
        logger.info('🔄 执行定期扫描...');
        const stats = await this.scanner.scanAllPrograms();
        
        if (stats.newPools > 0) {
          logger.info(`定期扫描发现 ${stats.newPools} 个新池子`);
        }
      } catch (error) {
        logger.logError('定期扫描', error);
      }
    }, interval);

    logger.info(`⏰ 定期扫描已设置，间隔 ${interval / 1000}s`);
  }

  /**
   * 启动状态报告
   */
  private startStatusReporting(): void {
    setInterval(async () => {
      if (!this.isRunning) return;

      try {
        const monitorStatus = this.monitor.getStatus();
        const dbStats = await this.database.getStats();

        logger.info('📊 系统状态报告', {
          monitor: {
            running: monitorStatus.isRunning,
            subscriptions: monitorStatus.subscriptionCount,
          },
          database: {
            totalPools: dbStats.totalPools,
            recentActivity: dbStats.recentActivity,
          },
        });
      } catch (error) {
        logger.logError('状态报告', error);
      }
    }, 60000); // 每分钟一次
  }

  /**
   * 处理池子事件
   */
  private handlePoolEvent(event: PoolEvent): void {
    const { type, poolInfo, timestamp, slot, signature } = event;
    
    // 记录事件
    logger.logPoolEvent(
      type === 'POOL_CREATED' ? 'CREATED' : 
      type === 'POOL_UPDATED' ? 'UPDATED' : 'REMOVED',
      poolInfo.poolAddress,
      {
        program: poolInfo.programName,
        tokenA: poolInfo.tokenA.mint,
        tokenB: poolInfo.tokenB.mint,
        fee: poolInfo.fee,
        slot,
        signature,
      }
    );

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
  const gracefulShutdown = async (signal: string) => {
    console.log(`\n收到 ${signal} 信号，正在优雅退出...`);
    await system.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

  process.on('unhandledRejection', (reason, promise) => {
    logger.error('未处理的 Promise 拒绝:', { reason, promise });
  });

  // 启动系统
  await system.start();
}

if (require.main === module) {
  main().catch((error) => {
    logger.logError('主程序', error);
    process.exit(1);
  });
}

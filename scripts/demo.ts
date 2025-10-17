#!/usr/bin/env node

/**
 * 演示脚本 - 展示完整的扫描和监控流程
 */

import dotenv from 'dotenv';
import { createConnection, testConnection } from '../src/utils/connection';
import { PoolDatabase } from '../src/database';
import { PoolScanner } from '../src/scanner/pool-scanner';
import { RealtimeMonitor } from '../src/monitor/realtime-monitor';
import { PoolFilter } from '../src/filters/pool-filter';
import { PoolEvent } from '../src/types/pool';
import { logger } from '../src/utils/logger';
import { PROGRAM_IDS } from '../src/config/programs';
import { EnhancedConnection } from '../src/utils/enhanced-connection';

dotenv.config();

async function demo() {
  console.log('🎯 Solana LP 监控系统演示');
  console.log('==========================\n');

  let connection: EnhancedConnection | undefined;
  let database: PoolDatabase | undefined;
  let scanner: PoolScanner | undefined;
  let monitor: RealtimeMonitor | undefined;
  let filter: PoolFilter | undefined;

  try {
    // 1. 初始化组件
    console.log('1️⃣ 初始化系统组件...');
    connection = createConnection();
    database = new PoolDatabase();
    scanner = new PoolScanner(connection, database);
    monitor = new RealtimeMonitor(connection, database);
    filter = new PoolFilter(connection.getRawConnection());

    // 2. 测试连接
    console.log('\n2️⃣ 测试 Solana 连接...');
    const isConnected = await testConnection(connection);
    if (!isConnected) {
      throw new Error('连接失败');
    }

    // 3. 演示扫描功能（只扫描 Orca，避免太慢）
    console.log('\n3️⃣ 演示池子扫描 (仅 Orca Whirlpools)...');
    const orcaStats = await scanner.scanProgram(PROGRAM_IDS.ORCA_WHIRLPOOLS);
    console.log(`✅ 扫描完成: 发现 ${orcaStats.poolCount} 个 Orca 池子`);

    // 4. 演示过滤功能
    console.log('\n4️⃣ 演示池子过滤...');
    const recentPools = await database.getRecentPools(5);
    if (recentPools.length > 0) {
      console.log(`检查最新 ${recentPools.length} 个池子...`);
      
      for (const pool of recentPools) {
        const filterResult = await filter.filterPool(pool);
        console.log(`  ${pool.poolAddress.slice(0, 8)}... - ${filterResult.passed ? '✅ 通过' : '❌ 拒绝'} (风险分数: ${filterResult.riskScore})`);
        if (!filterResult.passed) {
          console.log(`    拒绝原因: ${filterResult.reasons.join(', ')}`);
        }
      }
    }

    // 5. 演示实时监控（运行30秒）
    console.log('\n5️⃣ 演示实时监控 (30秒)...');
    
    monitor.on('poolEvent', (event: PoolEvent) => {
      console.log(`🔔 实时事件: ${event.type} - ${event.poolInfo.poolAddress.slice(0, 8)}...`);
    });

    await monitor.start();
    
    console.log('⏱️ 监听30秒新池子创建...');
    await new Promise(resolve => setTimeout(resolve, 30000));
    
    await monitor.stop();

    // 6. 显示最终统计
    console.log('\n6️⃣ 最终统计信息...');
    const finalStats = await database.getStats();
    console.log('📊 数据库统计:');
    console.log(`  总池子数: ${finalStats.totalPools}`);
    console.log(`  24h新增: ${finalStats.recentActivity}`);
    
    Object.entries(finalStats.programBreakdown).forEach(([program, count]) => {
      console.log(`  ${program}: ${count} 个池子`);
    });

    const filterStats = filter.getFilterStats();
    console.log('\n🛡️ 过滤器统计:');
    console.log(`  验证 Token: ${filterStats.verifiedTokensCount}`);
    console.log(`  黑名单 Token: ${filterStats.blacklistedTokensCount}`);
    console.log(`  可疑模式: ${filterStats.suspiciousPatternsCount}`);

    console.log('\n✨ 演示完成！');
    console.log('\n🚀 要开始正式使用，请运行:');
    console.log('  npm run scan    # 全量扫描');
    console.log('  npm run monitor # 实时监控');
    console.log('  npm start       # 完整系统');

  } catch (error) {
    logger.logError('演示过程', error);
  } finally {
    // 清理资源
    if (monitor) await monitor.stop();
    if (database) database.close();
    
    // 删除演示数据库
    try {
      const fs = require('fs');
      if (fs.existsSync('./demo_pools.db')) {
        fs.unlinkSync('./demo_pools.db');
        console.log('🗑️ 已清理演示数据库');
      }
    } catch (e) {
      // 忽略清理错误
    }
  }
}

if (require.main === module) {
  demo().catch(console.error);
}

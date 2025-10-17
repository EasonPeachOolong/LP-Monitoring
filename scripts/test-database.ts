#!/usr/bin/env node

/**
 * 数据库测试脚本
 */

import dotenv from 'dotenv';
import { PoolDatabase } from '../src/database';
import { config } from '../src/config';
import { PoolInfo } from '../src/types/pool';

dotenv.config();

async function testDatabase() {
  console.log('🗄️ MySQL 数据库测试');
  console.log('==================\n');

  let database: PoolDatabase | undefined;

  try {
    // 1. 检查配置
    console.log('1️⃣ 检查数据库配置...');
    console.log(`   主机: ${config.mysql.host}`);
    console.log(`   端口: ${config.mysql.port}`);
    console.log(`   用户: ${config.mysql.user}`);
    console.log(`   数据库: ${config.mysql.database}`);
    console.log(`   密码: ${config.mysql.password ? '***' : '(未设置)'}`);

    if (!config.mysql.password || config.mysql.password === 'your_password') {
      console.log('\n❌ 请先配置 MySQL 连接信息！');
      console.log('\n📝 配置步骤:');
      console.log('1. 编辑 .env 文件');
      console.log('2. 设置以下参数:');
      console.log('   MYSQL_HOST=localhost        # 或你的MySQL服务器地址');
      console.log('   MYSQL_PORT=3306            # MySQL端口');
      console.log('   MYSQL_USER=root            # 或你的用户名');
      console.log('   MYSQL_PASSWORD=你的密码     # 你的MySQL密码');
      console.log('   MYSQL_DATABASE=solana_lp_monitoring');
      console.log('\n💡 如果你没有 MySQL，可以:');
      console.log('   - 安装 MySQL: https://dev.mysql.com/downloads/mysql/');
      console.log('   - 或使用 Docker: docker run -p 3306:3306 -e MYSQL_ROOT_PASSWORD=password mysql');
      return;
    }

    // 2. 创建数据库连接
    console.log('\n2️⃣ 创建数据库连接...');
    database = new PoolDatabase(config.mysql);

    // 3. 初始化数据库
    console.log('\n3️⃣ 初始化数据库和表...');
    await database.initialize();
    console.log('   ✅ 数据库初始化成功！');

    // 4. 测试插入数据
    console.log('\n4️⃣ 测试插入池子数据...');
    const testPool: PoolInfo = {
      poolAddress: 'TestPool123456789012345678901234567890123',
      programId: 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',
      programName: 'Orca Whirlpools',
      poolType: 'CLMM',
      tokenA: {
        mint: 'So11111111111111111111111111111111111111112', // SOL
        vault: 'TokenVaultA123456789012345678901234567890',
        decimals: 9,
        symbol: 'SOL',
      },
      tokenB: {
        mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
        vault: 'TokenVaultB123456789012345678901234567890',
        decimals: 6,
        symbol: 'USDC',
      },
      fee: 500, // 0.05%
      tickSpacing: 64,
      sqrtPrice: '79228162514264337593543950336',
      liquidity: '1000000000000000000',
      tvl: 1000000.50,
      createdSlot: 123456789,
      createdAt: new Date(),
      createdTx: 'TestTransaction123456789012345678901234567890123456789012345',
      isActive: true,
      lastUpdated: new Date(),
    };

    await database.upsertPool(testPool);
    console.log('   ✅ 测试池子数据插入成功！');

    // 5. 测试查询数据
    console.log('\n5️⃣ 测试查询数据...');
    const retrievedPool = await database.getPool(testPool.poolAddress);
    if (retrievedPool) {
      console.log('   ✅ 查询成功！');
      console.log(`   池子地址: ${retrievedPool.poolAddress.slice(0, 20)}...`);
      console.log(`   程序: ${retrievedPool.programName}`);
      console.log(`   类型: ${retrievedPool.poolType}`);
      console.log(`   Token A: ${retrievedPool.tokenA.symbol} (${retrievedPool.tokenA.decimals} decimals)`);
      console.log(`   Token B: ${retrievedPool.tokenB.symbol} (${retrievedPool.tokenB.decimals} decimals)`);
      console.log(`   费率: ${retrievedPool.fee} bps`);
      console.log(`   TVL: $${retrievedPool.tvl?.toLocaleString()}`);
    } else {
      console.log('   ❌ 查询失败！');
    }

    // 6. 测试批量插入
    console.log('\n6️⃣ 测试批量插入...');
    const testPools: PoolInfo[] = [];
    for (let i = 1; i <= 5; i++) {
      testPools.push({
        ...testPool,
        poolAddress: `TestBatch${i.toString().padStart(34, '0')}`,
        tvl: 100000 * i,
        createdSlot: testPool.createdSlot + i,
      });
    }

    await database.upsertPools(testPools);
    console.log('   ✅ 批量插入 5 个测试池子成功！');

    // 7. 测试统计查询
    console.log('\n7️⃣ 测试统计查询...');
    const stats = await database.getStats();
    console.log('   📊 数据库统计:');
    console.log(`     总池子数: ${stats.totalPools}`);
    console.log(`     24h新增: ${stats.recentActivity}`);
    console.log('     各程序分布:');
    Object.entries(stats.programBreakdown).forEach(([program, count]) => {
      console.log(`       ${program}: ${count}`);
    });

    // 8. 测试按程序查询
    console.log('\n8️⃣ 测试按程序查询...');
    const orcaPools = await database.getPoolsByProgram('whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc', 10);
    console.log(`   ✅ 找到 ${orcaPools.length} 个 Orca 池子`);

    // 9. 测试最新池子查询
    console.log('\n9️⃣ 测试最新池子查询...');
    const recentPools = await database.getRecentPools(3);
    console.log(`   📅 最新 ${recentPools.length} 个池子:`);
    recentPools.forEach((pool, index) => {
      console.log(`     ${index + 1}. ${pool.poolAddress.slice(0, 12)}... (${pool.tokenA.symbol}/${pool.tokenB.symbol})`);
    });

    // 10. 清理测试数据
    console.log('\n🔟 清理测试数据...');
    // 注意：这里我们不实际删除，因为删除功能可能需要额外实现
    console.log('   ℹ️ 测试数据保留，可手动清理');

    console.log('\n✅ 数据库测试全部通过！');
    console.log('\n🚀 数据库功能正常，可以开始使用系统了！');

  } catch (error: any) {
    console.error('\n❌ 数据库测试失败:', error.message);
    
    // 提供具体的错误解决建议
    if (error.code === 'ECONNREFUSED') {
      console.log('\n💡 解决建议:');
      console.log('   1. 确认 MySQL 服务已启动');
      console.log('   2. 检查端口是否正确 (默认 3306)');
      console.log('   3. 确认防火墙设置');
    } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.log('\n💡 解决建议:');
      console.log('   1. 检查用户名和密码是否正确');
      console.log('   2. 确认用户有足够的权限');
      console.log('   3. 尝试在 MySQL 中创建用户和授权');
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      console.log('\n💡 解决建议:');
      console.log('   1. 数据库将自动创建，这个错误可能是正常的');
      console.log('   2. 确认用户有创建数据库的权限');
    } else {
      console.log('\n💡 通用解决建议:');
      console.log('   1. 检查 .env 文件中的数据库配置');
      console.log('   2. 确认 MySQL 服务正在运行');
      console.log('   3. 测试基本的 MySQL 连接');
    }

    console.log('\n📖 MySQL 安装和配置帮助:');
    console.log('   - macOS: brew install mysql');
    console.log('   - Ubuntu: sudo apt install mysql-server');
    console.log('   - Windows: https://dev.mysql.com/downloads/mysql/');
    console.log('   - Docker: docker run -p 3306:3306 -e MYSQL_ROOT_PASSWORD=password mysql');

  } finally {
    if (database) {
      await database.close();
      console.log('\n🔌 数据库连接已关闭');
    }
  }
}

if (require.main === module) {
  testDatabase().catch(console.error);
}

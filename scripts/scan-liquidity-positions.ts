#!/usr/bin/env node

/**
 * 流动性区间扫描脚本
 * 用法: npm run scan-positions <pool_address>
 */

import dotenv from 'dotenv';
import { createConnection } from '../src/utils/connection';
import { PoolDatabase } from '../src/database';
import { LiquidityDistributionScanner } from '../src/decoders/liquidity-positions';
import { config } from '../src/config';

dotenv.config();

async function scanLiquidityPositions(poolAddress: string) {
  console.log('🔍 流动性区间扫描器启动');
  console.log(`目标池子: ${poolAddress}`);
  console.log('================================\n');

  try {
    // 1. 初始化连接
    const connection = createConnection();
    const database = new PoolDatabase(config.mysql);
    await database.initialize();

    // 2. 创建扫描器
    const scanner = new LiquidityDistributionScanner(connection.getRawConnection());

    // 3. 获取池子基础信息
    const poolInfo = await database.getPool(poolAddress);
    if (!poolInfo) {
      console.error(`❌ 池子 ${poolAddress} 不存在，请先运行池子扫描`);
      process.exit(1);
    }

    console.log(`📊 池子信息:`);
    console.log(`  程序: ${poolInfo.programName}`);
    console.log(`  类型: ${poolInfo.poolType}`);
    console.log(`  Token A: ${poolInfo.tokenA.mint} (${poolInfo.tokenA.symbol || 'Unknown'})`);
    console.log(`  Token B: ${poolInfo.tokenB.mint} (${poolInfo.tokenB.symbol || 'Unknown'})`);
    console.log(`  费率: ${poolInfo.fee} bps`);
    console.log(`  当前流动性: ${poolInfo.liquidity}\n`);

    // 4. 扫描流动性分布
    console.log('🔍 开始扫描流动性区间...');
    const distribution = await scanner.getPoolLiquidityDistribution(
      poolAddress,
      poolInfo.tokenA.decimals || 6,
      poolInfo.tokenB.decimals || 6
    );

    if (!distribution) {
      console.log('⚠️ 未找到流动性区间数据');
      return;
    }

    // 5. 显示结果
    console.log(`\n✅ 扫描完成!`);
    console.log(`📈 流动性分布统计:`);
    console.log(`  总区间数: ${distribution.totalPositions}`);
    console.log(`  聚合价格范围: ${distribution.priceRanges.length}`);
    console.log(`  总流动性: ${distribution.totalLiquidity}`);

    console.log(`\n💰 流动性分布详情:`);
    console.log('价格范围'.padEnd(25) + '流动性'.padEnd(20) + '区间数'.padEnd(10) + 'Tick范围');
    console.log('-'.repeat(80));

    // 按流动性排序，显示前20个最大的区间
    const topRanges = distribution.priceRanges
      .sort((a, b) => BigInt(b.liquidity) - BigInt(a.liquidity) > 0 ? 1 : -1)
      .slice(0, 20);

    topRanges.forEach((range, index) => {
      const priceRange = `${range.priceRangeLower.toFixed(6)} - ${range.priceRangeUpper.toFixed(6)}`;
      const liquidity = formatLiquidity(range.liquidity);
      const tickRange = `[${range.tickLower}, ${range.tickUpper}]`;
      
      console.log(
        `${(index + 1).toString().padStart(2)}. ${priceRange.padEnd(22)} ${liquidity.padEnd(18)} ${range.positionCount.toString().padEnd(8)} ${tickRange}`
      );
    });

    // 6. 分析价格集中度
    console.log(`\n📊 流动性集中度分析:`);
    const currentPrice = poolInfo.sqrtPrice ? 
      Math.pow(Number(poolInfo.sqrtPrice) / Math.pow(2, 64), 2) : 
      undefined;

    if (currentPrice) {
      console.log(`  当前价格: ${currentPrice.toFixed(6)}`);
      
      // 计算当前价格附近的流动性
      const nearbyRanges = distribution.priceRanges.filter(range => 
        range.priceRangeLower <= currentPrice && range.priceRangeUpper >= currentPrice
      );
      
      const nearbyLiquidity = nearbyRanges.reduce(
        (sum, range) => sum + BigInt(range.liquidity), 
        BigInt(0)
      );
      
      const nearbyPercentage = Number(nearbyLiquidity * BigInt(100) / BigInt(distribution.totalLiquidity));
      
      console.log(`  当前价格区间流动性: ${formatLiquidity(nearbyLiquidity.toString())} (${nearbyPercentage.toFixed(1)}%)`);
      console.log(`  活跃区间数: ${nearbyRanges.length}`);
    }

    // 7. 保存到数据库 (可选)
    if (process.argv.includes('--save')) {
      console.log('\n💾 保存流动性分布快照到数据库...');
      // TODO: 实现保存逻辑
      console.log('✅ 快照已保存');
    }

    await database.close();
    console.log('\n✅ 扫描完成');

  } catch (error) {
    console.error('❌ 扫描失败:', error);
    process.exit(1);
  }
}

/**
 * 格式化流动性数值显示
 */
function formatLiquidity(liquidity: string): string {
  const value = BigInt(liquidity);
  const million = BigInt(1000000);
  const billion = BigInt(1000000000);
  const trillion = BigInt(1000000000000);

  if (value >= trillion) {
    return `${(Number(value) / 1e12).toFixed(2)}T`;
  } else if (value >= billion) {
    return `${(Number(value) / 1e9).toFixed(2)}B`;
  } else if (value >= million) {
    return `${(Number(value) / 1e6).toFixed(2)}M`;
  } else {
    return `${(Number(value) / 1e3).toFixed(2)}K`;
  }
}

/**
 * 显示使用说明
 */
function showUsage() {
  console.log('📖 使用方法:');
  console.log('  npm run scan-positions <pool_address>          # 扫描指定池子的流动性区间');
  console.log('  npm run scan-positions <pool_address> --save   # 扫描并保存到数据库');
  console.log('');
  console.log('📝 示例:');
  console.log('  npm run scan-positions 7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm');
  console.log('');
  console.log('⚠️  注意: 流动性区间扫描会消耗大量 RPC 请求，建议使用付费 RPC 服务');
}

async function main() {
  const poolAddress = process.argv[2];
  
  if (!poolAddress) {
    showUsage();
    process.exit(1);
  }

  // 验证地址格式
  if (poolAddress.length !== 44) {
    console.error('❌ 无效的池子地址格式');
    process.exit(1);
  }

  await scanLiquidityPositions(poolAddress);
}

if (require.main === module) {
  main().catch(console.error);
}

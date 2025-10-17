#!/usr/bin/env node

/**
 * 简单演示脚本 - 不依赖数据库，只测试核心功能
 */

import dotenv from 'dotenv';
import { createConnection, testConnection } from '../src/utils/connection';
import { PROGRAM_IDS } from '../src/config/programs';
import { OrcaDecoder } from '../src/decoders/orca';

dotenv.config();

async function simpleDemo() {
  console.log('🎯 Solana LP 监控系统 - 简单演示');
  console.log('==============================\n');

  try {
    // 1. 测试连接
    console.log('1️⃣ 测试 Solana 连接...');
    const connection = createConnection();
    const isConnected = await testConnection(connection);
    
    if (!isConnected) {
      throw new Error('无法连接到 Solana RPC');
    }

    // 2. 显示频率限制状态
    console.log('\n2️⃣ 频率限制状态...');
    const status = connection.getStatus();
    console.log(`   RPC URL: ${status.rpcUrl}`);
    console.log(`   健康状态: ${status.isHealthy ? '✅ 良好' : '⚠️ 接近限制'}`);
    console.log(`   当前请求数: ${status.rateLimiter.totalRequests}/${status.rateLimiter.limits.maxRequestsPer10s}`);
    console.log(`   活跃连接数: ${status.rateLimiter.activeConnections}/${status.rateLimiter.limits.maxConcurrentConnections}`);
    console.log(`   数据使用量: ${status.rateLimiter.dataUsageMB}MB/${status.rateLimiter.limits.maxDataPer30s}MB`);

    // 3. 测试获取单个程序的账户（小规模测试）
    console.log('\n3️⃣ 测试获取 Orca Whirlpools 账户...');
    console.log('   (限制获取前5个账户以节省 RPC 调用)');
    
    const orcaProgramId = PROGRAM_IDS.ORCA_WHIRLPOOLS;
    console.log(`   程序ID: ${orcaProgramId.toBase58()}`);
    
    // 获取账户，但限制数量
    const accounts = await connection.getProgramAccounts(orcaProgramId, {
      filters: [
        { dataSize: 653 }, // Whirlpool 账户大小
      ],
      encoding: 'base64',
    });

    console.log(`   ✅ 找到 ${accounts.length} 个 Orca Whirlpool 账户`);

    // 4. 解码前几个账户
    if (accounts.length > 0) {
      console.log('\n4️⃣ 解码池子信息...');
      const decoder = new OrcaDecoder();
      let decodedCount = 0;
      
      for (let i = 0; i < Math.min(3, accounts.length); i++) {
        const { pubkey, account } = accounts[i];
        
        try {
          const whirlpoolData = decoder.decodeWhirlpool(account);
          if (whirlpoolData) {
            decodedCount++;
            console.log(`   池子 ${i + 1}: ${pubkey.toBase58().slice(0, 8)}...`);
            console.log(`     Token A: ${whirlpoolData.tokenMintA.slice(0, 8)}...`);
            console.log(`     Token B: ${whirlpoolData.tokenMintB.slice(0, 8)}...`);
            console.log(`     费率: ${whirlpoolData.feeRate} bps`);
            console.log(`     刻度间距: ${whirlpoolData.tickSpacing}`);
            console.log(`     当前流动性: ${whirlpoolData.liquidity}`);
          }
        } catch (error) {
          console.log(`   ⚠️ 解码池子 ${i + 1} 失败: ${error}`);
        }
      }
      
      console.log(`   ✅ 成功解码 ${decodedCount} 个池子`);
    }

    // 5. 显示最终状态
    console.log('\n5️⃣ 最终状态检查...');
    const finalStatus = connection.getStatus();
    console.log(`   总请求数: ${finalStatus.rateLimiter.totalRequests}`);
    console.log(`   队列长度: ${finalStatus.rateLimiter.queueLength}`);
    console.log(`   数据使用: ${finalStatus.rateLimiter.dataUsageMB.toFixed(2)}MB`);

    if (finalStatus.rateLimiter.totalRequests > finalStatus.rateLimiter.limits.maxRequestsPer10s * 0.8) {
      console.log('   ⚠️ 接近频率限制，建议升级到付费 RPC');
    } else {
      console.log('   ✅ 频率使用正常');
    }

    console.log('\n✨ 简单演示完成！');
    console.log('\n🚀 下一步建议:');
    console.log('   1. 配置 MySQL 数据库连接');
    console.log('   2. 运行完整扫描: npm run scan');
    console.log('   3. 查看频率限制配置: cat RATE_LIMITS.md');

  } catch (error: any) {
    console.error('\n❌ 演示过程中出现错误:', error.message);
    console.log('\n💡 可能的解决方案:');
    console.log('   1. 检查网络连接');
    console.log('   2. 确认 RPC URL 是否正确');
    console.log('   3. 检查是否被频率限制');
  }
}

if (require.main === module) {
  simpleDemo().catch(console.error);
}

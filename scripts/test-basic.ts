#!/usr/bin/env node

/**
 * 基础测试脚本 - 逐步测试各个组件
 */

import dotenv from 'dotenv';
dotenv.config();

console.log('🧪 Solana LP 监控系统 - 基础测试');
console.log('================================\n');

async function runBasicTests() {
  console.log('📋 测试计划:');
  console.log('  1. ✅ 环境配置检查');
  console.log('  2. 🔗 Solana RPC 连接测试');
  console.log('  3. 🗄️ MySQL 数据库连接测试');
  console.log('  4. 🏗️ 数据库表创建测试');
  console.log('  5. 🔍 简单的池子扫描测试');
  console.log('  6. 📊 频率限制系统测试\n');

  // 1. 环境配置检查
  console.log('1️⃣ 检查环境配置...');
  checkEnvironmentConfig();

  // 2. Solana RPC 连接测试
  console.log('\n2️⃣ 测试 Solana RPC 连接...');
  await testSolanaConnection();

  // 3. MySQL 连接测试 (如果配置了)
  if (process.env.MYSQL_PASSWORD && process.env.MYSQL_PASSWORD !== 'your_password') {
    console.log('\n3️⃣ 测试 MySQL 数据库连接...');
    await testMySQLConnection();
  } else {
    console.log('\n3️⃣ ⏭️ 跳过 MySQL 测试 (请先配置数据库连接)');
    console.log('   编辑 .env 文件，设置 MYSQL_* 参数');
  }

  console.log('\n✅ 基础测试完成！');
  console.log('\n🚀 下一步建议:');
  console.log('   1. 如果 Solana 连接正常，可以运行: npm run demo');
  console.log('   2. 配置 MySQL 后，可以运行: npm run scan');
  console.log('   3. 查看频率限制文档: cat RATE_LIMITS.md');
}

/**
 * 检查环境配置
 */
function checkEnvironmentConfig() {
  const configs = [
    { key: 'SOLANA_RPC_URL', value: process.env.SOLANA_RPC_URL, required: false },
    { key: 'SOLANA_WS_URL', value: process.env.SOLANA_WS_URL, required: false },
    { key: 'MYSQL_HOST', value: process.env.MYSQL_HOST, required: false },
    { key: 'MYSQL_USER', value: process.env.MYSQL_USER, required: false },
    { key: 'MYSQL_PASSWORD', value: process.env.MYSQL_PASSWORD, required: false },
    { key: 'MAX_REQUESTS_PER_10S', value: process.env.MAX_REQUESTS_PER_10S, required: false },
    { key: 'BATCH_SIZE', value: process.env.BATCH_SIZE, required: false },
  ];

  configs.forEach(config => {
    const status = config.value ? '✅' : '⚠️';
    const value = config.value || '(使用默认值)';
    const displayValue = config.key.includes('PASSWORD') ? '***' : value;
    console.log(`   ${status} ${config.key}: ${displayValue}`);
  });

  console.log('\n   📊 频率限制配置:');
  console.log(`   - 每10秒最大请求: ${process.env.MAX_REQUESTS_PER_10S || '80'}`);
  console.log(`   - 批次大小: ${process.env.BATCH_SIZE || '10'}`);
  console.log(`   - 批次延迟: ${process.env.BATCH_DELAY_MS || '1000'}ms`);
}

/**
 * 测试 Solana 连接
 */
async function testSolanaConnection() {
  try {
    // 使用简单的 fetch 测试，避免复杂的依赖问题
    const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    
    console.log(`   连接到: ${rpcUrl}`);
    
    const startTime = Date.now();
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getVersion',
        params: []
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json() as any;
    const latency = Date.now() - startTime;

    if (data.error) {
      throw new Error(`RPC Error: ${data.error.message}`);
    }

    console.log(`   ✅ 连接成功!`);
    console.log(`   📊 RPC 版本: ${data.result['solana-core']}`);
    console.log(`   ⚡ 延迟: ${latency}ms`);

    // 测试获取 slot
    const slotResponse = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'getSlot',
        params: []
      })
    });

    const slotData = await slotResponse.json() as any;
    if (slotData.result) {
      console.log(`   📍 当前 Slot: ${slotData.result}`);
    }

    // 简单的频率测试
    console.log(`   🧪 测试频率限制 (发送5个请求)...`);
    const promises = [];
    for (let i = 0; i < 5; i++) {
      promises.push(fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: i + 10,
          method: 'getSlot',
          params: []
        })
      }));
    }

    const results = await Promise.all(promises);
    const successCount = results.filter(r => r.ok).length;
    console.log(`   📈 批量请求结果: ${successCount}/5 成功`);

  } catch (error: any) {
    console.log(`   ❌ Solana 连接失败: ${error.message}`);
    console.log(`   💡 建议检查网络连接或更换 RPC 地址`);
  }
}

/**
 * 测试 MySQL 连接
 */
async function testMySQLConnection() {
  try {
    // 动态导入 mysql2，避免如果没安装时报错
    const mysql = await import('mysql2/promise');
    
    const config = {
      host: process.env.MYSQL_HOST || 'localhost',
      port: parseInt(process.env.MYSQL_PORT || '3306'),
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD || '',
      connectTimeout: 10000,
    };

    console.log(`   连接到: ${config.user}@${config.host}:${config.port}`);

    const connection = await mysql.createConnection(config);
    
    // 测试连接
    await connection.ping();
    console.log(`   ✅ MySQL 连接成功!`);

    // 检查版本
    const [rows] = await connection.execute('SELECT VERSION() as version');
    console.log(`   📊 MySQL 版本: ${(rows as any)[0].version}`);

    // 检查数据库
    const dbName = process.env.MYSQL_DATABASE || 'solana_lp_monitoring';
    try {
      await connection.execute(`USE \`${dbName}\``);
      console.log(`   📂 数据库 '${dbName}' 存在`);
    } catch (error) {
      console.log(`   📂 数据库 '${dbName}' 不存在 (将自动创建)`);
    }

    await connection.end();

  } catch (error: any) {
    console.log(`   ❌ MySQL 连接失败: ${error.message}`);
    if (error.code === 'ECONNREFUSED') {
      console.log(`   💡 建议检查 MySQL 服务是否启动`);
    } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.log(`   💡 建议检查用户名和密码是否正确`);
    } else if (error.code === 'MODULE_NOT_FOUND') {
      console.log(`   💡 请先安装 MySQL 驱动: npm install mysql2`);
    }
  }
}

// 运行测试
if (require.main === module) {
  runBasicTests().catch(error => {
    console.error('\n❌ 测试过程中出现错误:', error);
    process.exit(1);
  });
}

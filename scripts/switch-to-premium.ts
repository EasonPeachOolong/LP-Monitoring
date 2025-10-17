#!/usr/bin/env node

/**
 * 切换到付费 RPC 配置的脚本
 * 使用方法: npm run switch-premium
 */

import fs from 'fs';
import path from 'path';

const ENV_PATH = path.join(__dirname, '../.env');

/**
 * 付费 RPC 推荐配置
 */
const PREMIUM_CONFIG = {
  // Alchemy 配置示例
  ALCHEMY: {
    MAX_REQUESTS_PER_10S: '300',
    MAX_RPC_METHOD_PER_10S: '150',
    MAX_CONCURRENT_CONNECTIONS: '80',
    MAX_CONNECTIONS_PER_10S: '80',
    MAX_DATA_PER_30S_MB: '300',
    BATCH_SIZE: '30',
    BATCH_DELAY_MS: '300',
    RETRY_ATTEMPTS: '5',
    RETRY_DELAY_MS: '1000',
    BACKOFF_MULTIPLIER: '1.5',
  },
  
  // QuickNode 配置示例
  QUICKNODE: {
    MAX_REQUESTS_PER_10S: '800',
    MAX_RPC_METHOD_PER_10S: '300',
    MAX_CONCURRENT_CONNECTIONS: '100',
    MAX_CONNECTIONS_PER_10S: '100',
    MAX_DATA_PER_30S_MB: '500',
    BATCH_SIZE: '50',
    BATCH_DELAY_MS: '200',
    RETRY_ATTEMPTS: '5',
    RETRY_DELAY_MS: '800',
    BACKOFF_MULTIPLIER: '1.3',
  },
  
  // Helius 配置示例
  HELIUS: {
    MAX_REQUESTS_PER_10S: '400',
    MAX_RPC_METHOD_PER_10S: '180',
    MAX_CONCURRENT_CONNECTIONS: '90',
    MAX_CONNECTIONS_PER_10S: '90',
    MAX_DATA_PER_30S_MB: '400',
    BATCH_SIZE: '40',
    BATCH_DELAY_MS: '250',
    RETRY_ATTEMPTS: '5',
    RETRY_DELAY_MS: '1200',
    BACKOFF_MULTIPLIER: '1.4',
  },
};

function updateEnvFile(provider: keyof typeof PREMIUM_CONFIG): void {
  try {
    // 读取现有 .env 文件
    let envContent = '';
    if (fs.existsSync(ENV_PATH)) {
      envContent = fs.readFileSync(ENV_PATH, 'utf8');
    }

    const config = PREMIUM_CONFIG[provider];
    
    // 更新或添加配置项
    Object.entries(config).forEach(([key, value]) => {
      const regex = new RegExp(`^${key}=.*$`, 'm');
      if (regex.test(envContent)) {
        // 更新现有配置
        envContent = envContent.replace(regex, `${key}=${value}`);
      } else {
        // 添加新配置
        envContent += `\n${key}=${value}`;
      }
    });

    // 写回文件
    fs.writeFileSync(ENV_PATH, envContent);
    
    console.log(`✅ 已切换到 ${provider} 付费配置:`);
    Object.entries(config).forEach(([key, value]) => {
      console.log(`  ${key}=${value}`);
    });
    
    console.log('\n🔄 请重启应用以应用新配置');
    
  } catch (error) {
    console.error('❌ 更新配置失败:', error);
    process.exit(1);
  }
}

function showUsage(): void {
  console.log('📖 使用方法:');
  console.log('  npm run switch-premium alchemy   # 切换到 Alchemy 配置');
  console.log('  npm run switch-premium quicknode # 切换到 QuickNode 配置');
  console.log('  npm run switch-premium helius    # 切换到 Helius 配置');
  console.log('\n📊 各服务商配置对比:');
  
  console.log('\n🔹 Alchemy (平衡型):');
  console.log('  - 300 请求/10s');
  console.log('  - 80 并发连接');
  console.log('  - 300MB/30s');
  
  console.log('\n🔹 QuickNode (高性能):');
  console.log('  - 800 请求/10s');
  console.log('  - 100 并发连接');
  console.log('  - 500MB/30s');
  
  console.log('\n🔹 Helius (中等):');
  console.log('  - 400 请求/10s');
  console.log('  - 90 并发连接');
  console.log('  - 400MB/30s');
}

function main(): void {
  const provider = process.argv[2]?.toLowerCase();
  
  if (!provider || !Object.keys(PREMIUM_CONFIG).map(k => k.toLowerCase()).includes(provider)) {
    showUsage();
    process.exit(1);
  }
  
  const providerKey = provider.toUpperCase() as keyof typeof PREMIUM_CONFIG;
  updateEnvFile(providerKey);
}

if (require.main === module) {
  main();
}

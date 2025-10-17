import { Connection, clusterApiUrl } from '@solana/web3.js';
import { EnhancedConnection } from './enhanced-connection';
import dotenv from 'dotenv';

dotenv.config();

/**
 * 创建增强的 Solana 连接 (带频率限制)
 */
export function createConnection(): EnhancedConnection {
  const rpcUrl = process.env.SOLANA_RPC_URL || clusterApiUrl('mainnet-beta');
  const wsUrl = process.env.SOLANA_WS_URL;
  
  return new EnhancedConnection(rpcUrl, wsUrl);
}

/**
 * 创建原始连接 (不推荐，仅用于特殊情况)
 */
export function createRawConnection(): Connection {
  const rpcUrl = process.env.SOLANA_RPC_URL || clusterApiUrl('mainnet-beta');
  
  const connection = new Connection(rpcUrl, {
    commitment: 'confirmed',
    wsEndpoint: process.env.SOLANA_WS_URL,
    confirmTransactionInitialTimeout: 60000,
  });

  return connection;
}

/**
 * 测试连接
 */
export async function testConnection(connection: EnhancedConnection | Connection): Promise<boolean> {
  try {
    const version = await connection.getVersion();
    const slot = await connection.getSlot();
    
    console.log('🔗 Solana 连接测试成功:');
    console.log(`  RPC 版本: ${version['solana-core']}`);
    console.log(`  当前 Slot: ${slot}`);
    const rpcUrl = 'getRawConnection' in connection ? 
      connection.getRawConnection().rpcEndpoint : 
      (connection as Connection).rpcEndpoint;
    console.log(`  RPC URL: ${rpcUrl}`);
    
    return true;
  } catch (error) {
    console.error('❌ Solana 连接测试失败:', error);
    return false;
  }
}

/**
 * 获取连接健康状态
 */
export async function getConnectionHealth(connection: Connection): Promise<{
  isHealthy: boolean;
  latency: number;
  slot: number;
  blockHeight: number;
}> {
  const startTime = Date.now();
  
  try {
    const [slot, blockHeight] = await Promise.all([
      connection.getSlot(),
      connection.getBlockHeight(),
    ]);
    
    const latency = Date.now() - startTime;
    
    return {
      isHealthy: true,
      latency,
      slot,
      blockHeight,
    };
  } catch (error) {
    return {
      isHealthy: false,
      latency: Date.now() - startTime,
      slot: 0,
      blockHeight: 0,
    };
  }
}

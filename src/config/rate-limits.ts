/**
 * RPC 频率限制配置
 * 根据不同 RPC 服务商的限制进行配置
 */

export interface RateLimitConfig {
  // 每个 IP 限制
  maxRequestsPer10s: number;        // 10秒内最多请求数
  maxRpcMethodPer10s: number;       // 同一RPC方法10秒内最多请求数
  maxConcurrentConnections: number;  // 最大并发连接数
  maxConnectionsPer10s: number;      // 10秒内最多创建连接数
  maxDataPer30s: number;            // 30秒内最大数据量 (MB)
  
  // 批量处理配置
  batchSize: number;                // 批次大小
  batchDelayMs: number;             // 批次间延迟
  retryAttempts: number;            // 重试次数
  retryDelayMs: number;             // 重试延迟
  backoffMultiplier: number;        // 退避倍数
}

/**
 * 免费 RPC 限制 (保守配置)
 */
export const FREE_RPC_LIMITS: RateLimitConfig = {
  maxRequestsPer10s: 80,           // 留20%缓冲
  maxRpcMethodPer10s: 30,          // 留25%缓冲
  maxConcurrentConnections: 30,     // 留25%缓冲
  maxConnectionsPer10s: 30,        // 留25%缓冲
  maxDataPer30s: 80,               // 80MB，留20%缓冲
  
  batchSize: 10,                   // 小批次
  batchDelayMs: 1000,              // 1秒间隔
  retryAttempts: 3,
  retryDelayMs: 2000,              // 2秒重试延迟
  backoffMultiplier: 2,
};

/**
 * 付费 RPC 限制 (可根据具体服务商调整)
 */
export const PREMIUM_RPC_LIMITS: RateLimitConfig = {
  maxRequestsPer10s: 500,          // 付费通常更高
  maxRpcMethodPer10s: 200,
  maxConcurrentConnections: 100,
  maxConnectionsPer10s: 100,
  maxDataPer30s: 500,              // 500MB
  
  batchSize: 50,                   // 更大批次
  batchDelayMs: 200,               // 更短间隔
  retryAttempts: 5,
  retryDelayMs: 1000,
  backoffMultiplier: 1.5,
};

/**
 * 各服务商的具体限制
 */
export const RPC_PROVIDER_LIMITS: Record<string, RateLimitConfig> = {
  // Solana 官方免费 RPC
  'api.mainnet-beta.solana.com': FREE_RPC_LIMITS,
  
  // Alchemy
  'solana-mainnet.g.alchemy.com': {
    ...PREMIUM_RPC_LIMITS,
    maxRequestsPer10s: 300,
    maxRpcMethodPer10s: 150,
  },
  
  // QuickNode
  'api.quicknode.com': {
    ...PREMIUM_RPC_LIMITS,
    maxRequestsPer10s: 1000,
    maxRpcMethodPer10s: 400,
  },
  
  // Helius
  'rpc.helius.xyz': {
    ...PREMIUM_RPC_LIMITS,
    maxRequestsPer10s: 500,
    maxRpcMethodPer10s: 200,
  },
};

/**
 * 根据 RPC URL 获取对应的限制配置
 */
export function getRateLimitConfig(rpcUrl: string): RateLimitConfig {
  // 从 URL 中提取域名
  try {
    const url = new URL(rpcUrl);
    const hostname = url.hostname;
    
    // 查找匹配的配置
    for (const [domain, config] of Object.entries(RPC_PROVIDER_LIMITS)) {
      if (hostname.includes(domain)) {
        return config;
      }
    }
  } catch (error) {
    console.warn('解析 RPC URL 失败，使用默认配置:', error);
  }
  
  // 默认使用免费 RPC 限制
  return FREE_RPC_LIMITS;
}

/**
 * 全局频率限制配置 (可通过环境变量覆盖)
 */
export const GLOBAL_RATE_LIMITS: RateLimitConfig = {
  maxRequestsPer10s: parseInt(process.env.MAX_REQUESTS_PER_10S || '80'),
  maxRpcMethodPer10s: parseInt(process.env.MAX_RPC_METHOD_PER_10S || '30'),
  maxConcurrentConnections: parseInt(process.env.MAX_CONCURRENT_CONNECTIONS || '30'),
  maxConnectionsPer10s: parseInt(process.env.MAX_CONNECTIONS_PER_10S || '30'),
  maxDataPer30s: parseInt(process.env.MAX_DATA_PER_30S_MB || '80'),
  
  batchSize: parseInt(process.env.BATCH_SIZE || '10'),
  batchDelayMs: parseInt(process.env.BATCH_DELAY_MS || '1000'),
  retryAttempts: parseInt(process.env.RETRY_ATTEMPTS || '3'),
  retryDelayMs: parseInt(process.env.RETRY_DELAY_MS || '2000'),
  backoffMultiplier: parseFloat(process.env.BACKOFF_MULTIPLIER || '2'),
};

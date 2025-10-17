import dotenv from 'dotenv';
import { RateLimitConfig, getRateLimitConfig, GLOBAL_RATE_LIMITS } from './rate-limits';

dotenv.config();

/**
 * 全局配置管理器
 */
export class ConfigManager {
  // RPC 连接配置
  public readonly rpcUrl: string;
  public readonly wsUrl: string;
  
  // MySQL 数据库配置
  public readonly mysql: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  };
  
  // 频率限制配置
  public readonly rateLimits: RateLimitConfig;
  
  // 监控配置
  public readonly monitoring: {
    scanIntervalMs: number;
    logLevel: string;
  };

  constructor() {
    // RPC 配置
    this.rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    this.wsUrl = process.env.SOLANA_WS_URL || 'wss://api.mainnet-beta.solana.com';
    
    // MySQL 配置
    this.mysql = {
      host: process.env.MYSQL_HOST || 'localhost',
      port: parseInt(process.env.MYSQL_PORT || '3306'),
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD || '',
      database: process.env.MYSQL_DATABASE || 'solana_lp_monitoring',
    };
    
    // 频率限制配置 (优先级: 环境变量 > RPC服务商配置 > 默认配置)
    this.rateLimits = this.buildRateLimitConfig();
    
    // 监控配置
    this.monitoring = {
      scanIntervalMs: parseInt(process.env.SCAN_INTERVAL_MS || '1800000'),
      logLevel: process.env.LOG_LEVEL || 'info',
    };
    
    this.validateConfig();
    this.logConfig();
  }

  /**
   * 构建频率限制配置
   */
  private buildRateLimitConfig(): RateLimitConfig {
    // 如果设置了环境变量，使用全局配置
    if (process.env.MAX_REQUESTS_PER_10S) {
      return GLOBAL_RATE_LIMITS;
    }
    
    // 否则根据 RPC URL 自动选择
    return getRateLimitConfig(this.rpcUrl);
  }

  /**
   * 验证配置
   */
  private validateConfig(): void {
    const errors: string[] = [];
    
    // 验证 MySQL 配置
    if (!this.mysql.host) errors.push('MySQL host 未配置');
    if (!this.mysql.user) errors.push('MySQL user 未配置');
    if (!this.mysql.database) errors.push('MySQL database 未配置');
    
    // 验证频率限制配置
    if (this.rateLimits.maxRequestsPer10s <= 0) {
      errors.push('maxRequestsPer10s 必须大于 0');
    }
    if (this.rateLimits.maxConcurrentConnections <= 0) {
      errors.push('maxConcurrentConnections 必须大于 0');
    }
    
    if (errors.length > 0) {
      throw new Error(`配置验证失败:\n${errors.join('\n')}`);
    }
  }

  /**
   * 记录配置信息
   */
  private logConfig(): void {
    console.log('📋 系统配置:');
    console.log(`  RPC URL: ${this.rpcUrl}`);
    console.log(`  WebSocket URL: ${this.wsUrl}`);
    console.log(`  MySQL: ${this.mysql.user}@${this.mysql.host}:${this.mysql.port}/${this.mysql.database}`);
    console.log(`  频率限制: ${this.rateLimits.maxRequestsPer10s} req/10s, ${this.rateLimits.maxConcurrentConnections} 并发`);
    console.log(`  批量处理: ${this.rateLimits.batchSize} 大小, ${this.rateLimits.batchDelayMs}ms 延迟`);
    console.log(`  数据限制: ${this.rateLimits.maxDataPer30s}MB/30s`);
  }

  /**
   * 运行时更新频率限制 (购买付费服务后调用)
   */
  updateRateLimits(newLimits: Partial<RateLimitConfig>): void {
    Object.assign(this.rateLimits, newLimits);
    console.log('🔄 频率限制已更新:', newLimits);
  }

  /**
   * 获取付费 RPC 推荐配置
   */
  getPremiumRpcConfig(): RateLimitConfig {
    return {
      maxRequestsPer10s: 500,
      maxRpcMethodPer10s: 200,
      maxConcurrentConnections: 100,
      maxConnectionsPer10s: 100,
      maxDataPer30s: 500,
      batchSize: 50,
      batchDelayMs: 200,
      retryAttempts: 5,
      retryDelayMs: 1000,
      backoffMultiplier: 1.5,
    };
  }

  /**
   * 一键切换到付费 RPC 配置
   */
  enablePremiumMode(): void {
    const premiumConfig = this.getPremiumRpcConfig();
    this.updateRateLimits(premiumConfig);
    console.log('🚀 已切换到付费 RPC 模式');
  }
}

// 导出全局配置实例
export const config = new ConfigManager();

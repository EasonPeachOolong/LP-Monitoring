import { Connection, clusterApiUrl, GetProgramAccountsConfig, PublicKey } from '@solana/web3.js';
import { RateLimiter } from './rate-limiter';
import { getRateLimitConfig, GLOBAL_RATE_LIMITS } from '../config/rate-limits';
import { logger } from './logger';
import dotenv from 'dotenv';

dotenv.config();

/**
 * 增强的 Solana 连接类
 * 集成频率限制、重试机制和错误处理
 */
export class EnhancedConnection {
  private connection: Connection;
  private rateLimiter: RateLimiter;
  private rpcUrl: string;

  constructor(rpcUrl?: string, wsUrl?: string) {
    this.rpcUrl = rpcUrl || process.env.SOLANA_RPC_URL || clusterApiUrl('mainnet-beta');
    
    // 根据 RPC URL 选择合适的限制配置
    const config = getRateLimitConfig(this.rpcUrl);
    
    // 如果设置了全局配置，使用全局配置
    const finalConfig = process.env.MAX_REQUESTS_PER_10S ? GLOBAL_RATE_LIMITS : config;
    
    this.rateLimiter = new RateLimiter(finalConfig);
    
    this.connection = new Connection(this.rpcUrl, {
      commitment: 'confirmed',
      wsEndpoint: wsUrl || process.env.SOLANA_WS_URL,
      confirmTransactionInitialTimeout: 60000,
      disableRetryOnRateLimit: true, // 我们自己处理重试
    });

    logger.info('增强连接已创建', {
      rpcUrl: this.rpcUrl,
      limits: finalConfig,
    });
  }

  /**
   * 带频率限制的 getProgramAccounts
   */
  async getProgramAccounts(
    programId: PublicKey,
    config?: GetProgramAccountsConfig
  ): Promise<Array<{ pubkey: PublicKey; account: any }>> {
    const method = 'getProgramAccounts';
    const estimatedSize = this.rateLimiter.estimateRequestSize(method, config);
    
    return this.rateLimiter.executeWithRetry(async () => {
      logger.debug(`执行 ${method}`, { programId: programId.toBase58() });
      
      const startTime = Date.now();
      const result = await this.connection.getProgramAccounts(programId, config);
      const duration = Date.now() - startTime;
      
      // 记录实际数据大小
      const actualSize = JSON.stringify(result).length;
      logger.debug(`${method} 完成`, {
        duration: `${duration}ms`,
        resultCount: result.length,
        dataSize: `${Math.round(actualSize / 1024)}KB`,
      });
      
      return [...result]; // 创建可变副本
    }, method, estimatedSize);
  }

  /**
   * 带频率限制的 getAccountInfo
   */
  async getAccountInfo(publicKey: PublicKey, commitment?: any) {
    const method = 'getAccountInfo';
    const estimatedSize = this.rateLimiter.estimateRequestSize(method);
    
    return this.rateLimiter.executeWithRetry(async () => {
      return await this.connection.getAccountInfo(publicKey, commitment);
    }, method, estimatedSize);
  }

  /**
   * 带频率限制的 getTransaction
   */
  async getTransaction(signature: string, options?: any) {
    const method = 'getTransaction';
    const estimatedSize = this.rateLimiter.estimateRequestSize(method);
    
    return this.rateLimiter.executeWithRetry(async () => {
      return await this.connection.getTransaction(signature, options);
    }, method, estimatedSize);
  }

  /**
   * 带频率限制的 getParsedAccountInfo
   */
  async getParsedAccountInfo(publicKey: PublicKey, commitment?: any) {
    const method = 'getParsedAccountInfo';
    const estimatedSize = this.rateLimiter.estimateRequestSize(method);
    
    return this.rateLimiter.executeWithRetry(async () => {
      return await this.connection.getParsedAccountInfo(publicKey, commitment);
    }, method, estimatedSize);
  }

  /**
   * 基础方法 (不需要频率限制)
   */
  async getSlot(): Promise<number> {
    return this.connection.getSlot();
  }

  async getBlockHeight(): Promise<number> {
    return this.connection.getBlockHeight();
  }

  async getVersion(): Promise<any> {
    return this.connection.getVersion();
  }

  /**
   * WebSocket 订阅 (连接管理)
   */
  onProgramAccountChange(
    programId: PublicKey,
    callback: (accountInfo: any, context: any) => void,
    commitment?: any,
    filters?: any[]
  ): number {
    this.rateLimiter.recordConnectionCreated();
    
    const subscriptionId = this.connection.onProgramAccountChange(
      programId,
      callback,
      commitment,
      filters
    );
    
    logger.debug('WebSocket 订阅已创建', {
      type: 'programAccountChange',
      programId: programId.toBase58(),
      subscriptionId,
    });
    
    return subscriptionId;
  }

  onLogs(
    filter: PublicKey,
    callback: (logs: any, context: any) => void,
    commitment?: any
  ): number {
    this.rateLimiter.recordConnectionCreated();
    
    const subscriptionId = this.connection.onLogs(filter, callback, commitment);
    
    logger.debug('WebSocket 订阅已创建', {
      type: 'logs',
      filter: filter.toBase58(),
      subscriptionId,
    });
    
    return subscriptionId;
  }

  /**
   * 移除订阅
   */
  async removeAccountChangeListener(subscriptionId: number): Promise<void> {
    await this.connection.removeAccountChangeListener(subscriptionId);
    this.rateLimiter.recordConnectionClosed();
    
    logger.debug('WebSocket 订阅已移除', { subscriptionId });
  }

  /**
   * 批量扫描程序账户 (智能分批)
   */
  async scanProgramAccountsBatch(
    programIds: PublicKey[],
    configFactory: (programId: PublicKey) => GetProgramAccountsConfig
  ): Promise<Map<string, Array<{ pubkey: PublicKey; account: any }>>> {
    const results = new Map<string, Array<{ pubkey: PublicKey; account: any }>>();
    
    logger.info(`开始批量扫描 ${programIds.length} 个程序`);
    
    // 使用频率限制器的批量执行
    const scanResults = await this.rateLimiter.executeBatch(
      programIds,
      async (programId: PublicKey) => {
        const config = configFactory(programId);
        const accounts = await this.getProgramAccounts(programId, config);
        return { programId: programId.toBase58(), accounts };
      },
      'getProgramAccounts'
    );
    
    // 整理结果
    scanResults.forEach(result => {
      if (result) {
        results.set(result.programId, result.accounts);
      }
    });
    
    return results;
  }

  /**
   * 获取连接状态
   */
  getStatus(): {
    rpcUrl: string;
    rateLimiter: any;
    isHealthy: boolean;
  } {
    return {
      rpcUrl: this.rpcUrl,
      rateLimiter: this.rateLimiter.getStatus(),
      isHealthy: !this.rateLimiter.isNearLimit(),
    };
  }

  /**
   * 测试连接健康状态
   */
  async testHealth(): Promise<{
    isHealthy: boolean;
    latency: number;
    slot: number;
    blockHeight: number;
    rateLimiterStatus: any;
  }> {
    const startTime = Date.now();
    
    try {
      const [slot, blockHeight] = await Promise.all([
        this.getSlot(),
        this.getBlockHeight(),
      ]);
      
      const latency = Date.now() - startTime;
      
      return {
        isHealthy: true,
        latency,
        slot,
        blockHeight,
        rateLimiterStatus: this.rateLimiter.getStatus(),
      };
    } catch (error) {
      return {
        isHealthy: false,
        latency: Date.now() - startTime,
        slot: 0,
        blockHeight: 0,
        rateLimiterStatus: this.rateLimiter.getStatus(),
      };
    }
  }

  /**
   * 更新频率限制配置
   */
  updateRateLimits(newConfig: Partial<any>): void {
    this.rateLimiter.updateConfig(newConfig);
  }

  /**
   * 获取原始连接 (谨慎使用)
   */
  getRawConnection(): Connection {
    logger.warn('获取原始连接，请注意频率限制');
    return this.connection;
  }
}

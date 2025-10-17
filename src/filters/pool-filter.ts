import { Connection, PublicKey } from '@solana/web3.js';
import { PoolInfo } from '../types/pool';
import { logger } from '../utils/logger';

/**
 * 池子过滤器 - 实现反垃圾和风控机制
 */
export class PoolFilter {
  private connection: Connection;
  private verifiedTokens: Set<string> = new Set();
  private blacklistedTokens: Set<string> = new Set();
  private suspiciousPatterns: RegExp[] = [];

  constructor(connection: Connection) {
    this.connection = connection;
    this.initializeFilters();
  }

  /**
   * 初始化过滤器规则
   */
  private initializeFilters(): void {
    // 常见的垃圾/诈骗 token 名称模式
    this.suspiciousPatterns = [
      /test/i,
      /fake/i,
      /scam/i,
      /rug/i,
      /honeypot/i,
      /\$\$\$/,
      /🚀/,
      /💎/,
      /🔥/,
      /pump/i,
      /moon/i,
      /100x/i,
      /1000x/i,
    ];

    // 一些已知的垃圾 token mint (示例)
    this.blacklistedTokens.add('11111111111111111111111111111112'); // 系统程序
    
    // 主流稳定币和蓝筹 token (示例)
    this.verifiedTokens.add('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'); // USDC
    this.verifiedTokens.add('Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'); // USDT
    this.verifiedTokens.add('So11111111111111111111111111111111111111112'); // SOL
    this.verifiedTokens.add('mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So'); // mSOL
    this.verifiedTokens.add('7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj'); // stSOL
  }

  /**
   * 检查池子是否通过所有过滤器
   */
  async filterPool(pool: PoolInfo): Promise<{
    passed: boolean;
    reasons: string[];
    riskScore: number; // 0-100, 越高越危险
  }> {
    const reasons: string[] = [];
    let riskScore = 0;

    try {
      // 1. 程序白名单检查
      if (!this.isWhitelistedProgram(pool.programId)) {
        reasons.push('程序不在白名单中');
        riskScore += 50;
      }

      // 2. Token 基础检查
      const tokenACheck = await this.checkToken(pool.tokenA.mint);
      const tokenBCheck = await this.checkToken(pool.tokenB.mint);

      if (tokenACheck.isBlacklisted || tokenBCheck.isBlacklisted) {
        reasons.push('包含黑名单 token');
        riskScore += 80;
      }

      if (tokenACheck.isSuspicious || tokenBCheck.isSuspicious) {
        reasons.push('Token 名称可疑');
        riskScore += 30;
      }

      // 3. 流动性检查
      if (pool.liquidity && BigInt(pool.liquidity) < BigInt('1000000')) {
        reasons.push('流动性过低');
        riskScore += 20;
      }

      // 4. 费率检查
      if (pool.fee && (pool.fee > 10000 || pool.fee < 1)) {
        reasons.push('费率异常');
        riskScore += 25;
      }

      // 5. Token 元数据检查
      const tokenAMeta = await this.getTokenMetadata(pool.tokenA.mint);
      const tokenBMeta = await this.getTokenMetadata(pool.tokenB.mint);

      if (tokenAMeta?.freezeAuthority || tokenBMeta?.freezeAuthority) {
        reasons.push('Token 有冻结权限');
        riskScore += 40;
      }

      if (tokenAMeta?.mintAuthority || tokenBMeta?.mintAuthority) {
        reasons.push('Token 有增发权限');
        riskScore += 20;
      }

      // 6. 供应量检查
      if (tokenAMeta && tokenAMeta.supply > BigInt('1000000000000000000')) {
        reasons.push('Token A 供应量过大');
        riskScore += 15;
      }

      if (tokenBMeta && tokenBMeta.supply > BigInt('1000000000000000000')) {
        reasons.push('Token B 供应量过大');
        riskScore += 15;
      }

      // 7. 至少一侧是验证过的 token
      const hasVerifiedToken = this.verifiedTokens.has(pool.tokenA.mint) || 
                              this.verifiedTokens.has(pool.tokenB.mint);
      
      if (!hasVerifiedToken) {
        reasons.push('两侧 token 都未验证');
        riskScore += 30;
      }

      // 8. 创建时间检查（太新的池子可能有风险）
      const ageMinutes = (Date.now() - pool.createdAt.getTime()) / (1000 * 60);
      if (ageMinutes < 5) {
        reasons.push('池子创建时间过短');
        riskScore += 10;
      }

    } catch (error) {
      logger.logError('池子过滤检查', error, { poolAddress: pool.poolAddress });
      reasons.push('检查过程中出现错误');
      riskScore += 50;
    }

    const passed = riskScore < 50 && reasons.length === 0;

    return {
      passed,
      reasons,
      riskScore: Math.min(riskScore, 100),
    };
  }

  /**
   * 检查程序是否在白名单中
   */
  private isWhitelistedProgram(programId: string): boolean {
    const whitelistedPrograms = [
      'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc', // Orca Whirlpools
      'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK', // Raydium CLMM
      'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C', // Raydium CPMM
      '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', // Raydium AMM V4
      'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo', // Meteora DLMM
      'cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG', // Meteora DAMM V2
      'Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB', // Meteora DAMM V1
    ];
    
    return whitelistedPrograms.includes(programId);
  }

  /**
   * 检查单个 token
   */
  private async checkToken(mint: string): Promise<{
    isBlacklisted: boolean;
    isSuspicious: boolean;
    isVerified: boolean;
  }> {
    const isBlacklisted = this.blacklistedTokens.has(mint);
    const isVerified = this.verifiedTokens.has(mint);
    
    // 检查 token 元数据中的名称/符号是否可疑
    let isSuspicious = false;
    try {
      const metadata = await this.getTokenMetadata(mint);
      if (metadata?.name || metadata?.symbol) {
        const text = `${metadata.name || ''} ${metadata.symbol || ''}`.toLowerCase();
        isSuspicious = this.suspiciousPatterns.some(pattern => pattern.test(text));
      }
    } catch {
      // 获取元数据失败不算可疑
    }

    return {
      isBlacklisted,
      isSuspicious,
      isVerified,
    };
  }

  /**
   * 获取 Token 元数据
   */
  private async getTokenMetadata(mint: string): Promise<{
    name?: string;
    symbol?: string;
    decimals: number;
    supply: bigint;
    freezeAuthority?: string;
    mintAuthority?: string;
  } | null> {
    try {
      const mintInfo = await this.connection.getParsedAccountInfo(new PublicKey(mint));
      
      if (mintInfo.value?.data && 'parsed' in mintInfo.value.data) {
        const parsedData = mintInfo.value.data.parsed;
        
        return {
          decimals: parsedData.info.decimals,
          supply: BigInt(parsedData.info.supply),
          freezeAuthority: parsedData.info.freezeAuthority,
          mintAuthority: parsedData.info.mintAuthority,
        };
      }
    } catch (error) {
      logger.debug(`获取 token 元数据失败: ${mint}`, error);
    }

    return null;
  }

  /**
   * 批量过滤池子
   */
  async filterPools(pools: PoolInfo[]): Promise<{
    passed: PoolInfo[];
    rejected: Array<{ pool: PoolInfo; reasons: string[]; riskScore: number }>;
  }> {
    const passed: PoolInfo[] = [];
    const rejected: Array<{ pool: PoolInfo; reasons: string[]; riskScore: number }> = [];

    for (const pool of pools) {
      const result = await this.filterPool(pool);
      
      if (result.passed) {
        passed.push(pool);
      } else {
        rejected.push({
          pool,
          reasons: result.reasons,
          riskScore: result.riskScore,
        });
      }
    }

    logger.info(`过滤结果: ${passed.length} 个通过，${rejected.length} 个被拒绝`);
    
    return { passed, rejected };
  }

  /**
   * 添加到黑名单
   */
  addToBlacklist(mint: string): void {
    this.blacklistedTokens.add(mint);
    logger.info(`已添加到黑名单: ${mint}`);
  }

  /**
   * 添加到验证列表
   */
  addToVerified(mint: string): void {
    this.verifiedTokens.add(mint);
    logger.info(`已添加到验证列表: ${mint}`);
  }

  /**
   * 获取过滤统计
   */
  getFilterStats(): {
    verifiedTokensCount: number;
    blacklistedTokensCount: number;
    suspiciousPatternsCount: number;
  } {
    return {
      verifiedTokensCount: this.verifiedTokens.size,
      blacklistedTokensCount: this.blacklistedTokens.size,
      suspiciousPatternsCount: this.suspiciousPatterns.length,
    };
  }
}

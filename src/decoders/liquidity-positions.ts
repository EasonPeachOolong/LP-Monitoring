import { Connection, PublicKey, AccountInfo } from '@solana/web3.js';
import { BorshAccountsCoder } from '@coral-xyz/anchor';

/**
 * 流动性区间信息
 */
export interface LiquidityPosition {
  positionAddress: string;
  poolAddress: string;
  owner: string;
  tickLowerIndex: number;
  tickUpperIndex: number;
  liquidity: string;
  feeGrowthCheckpointA: string;
  feeGrowthCheckpointB: string;
  tokensOwedA: string;
  tokensOwedB: string;
  rewardInfos: Array<{
    growthInsideCheckpoint: string;
    amountOwed: string;
  }>;
}

/**
 * 池子流动性分布
 */
export interface PoolLiquidityDistribution {
  poolAddress: string;
  totalPositions: number;
  totalLiquidity: string;
  priceRanges: Array<{
    tickLower: number;
    tickUpper: number;
    liquidity: string;
    positionCount: number;
    priceRangeLower: number; // 实际价格
    priceRangeUpper: number; // 实际价格
  }>;
}

/**
 * Orca Position IDL (简化版)
 */
const POSITION_IDL = {
  "version": "0.1.0",
  "name": "position",
  "accounts": [
    {
      "name": "position",
      "type": {
        "kind": "struct",
        "fields": [
          {"name": "whirlpool", "type": "publicKey"},
          {"name": "positionMint", "type": "publicKey"},
          {"name": "liquidity", "type": "u128"},
          {"name": "tickLowerIndex", "type": "i32"},
          {"name": "tickUpperIndex", "type": "i32"},
          {"name": "feeGrowthCheckpointA", "type": "u128"},
          {"name": "feeGrowthCheckpointB", "type": "u128"},
          {"name": "feeOwedA", "type": "u64"},
          {"name": "feeOwedB", "type": "u64"},
          {"name": "rewardInfos", "type": {"array": [
            {"defined": "PositionRewardInfo"}, 3
          ]}}
        ]
      }
    }
  ],
  "types": [
    {
      "name": "PositionRewardInfo",
      "type": {
        "kind": "struct",
        "fields": [
          {"name": "growthInsideCheckpoint", "type": "u128"},
          {"name": "amountOwed", "type": "u64"}
        ]
      }
    }
  ]
};

/**
 * 流动性区间解码器
 */
export class LiquidityPositionDecoder {
  private coder: BorshAccountsCoder;

  constructor() {
    this.coder = new BorshAccountsCoder(POSITION_IDL as any);
  }

  /**
   * 检查是否为 Position 账户
   */
  isPositionAccount(data: Buffer): boolean {
    try {
      if (data.length < 8) return false;
      
      // Position 账户的 discriminator
      const discriminator = data.slice(0, 8);
      const positionDiscriminator = Buffer.from([
        0xaa, 0xbc, 0x8f, 0xe2, 0x79, 0xc8, 0x78, 0x5f
      ]); // "Position" 的 discriminator (需要根据实际IDL确认)
      
      return discriminator.equals(positionDiscriminator);
    } catch {
      return false;
    }
  }

  /**
   * 解码 Position 账户
   */
  decodePosition(
    positionAddress: string,
    accountInfo: AccountInfo<Buffer>
  ): LiquidityPosition | null {
    try {
      if (!this.isPositionAccount(accountInfo.data)) {
        return null;
      }

      const decoded = this.coder.decode('position', accountInfo.data);
      
      return {
        positionAddress,
        poolAddress: decoded.whirlpool.toBase58(),
        owner: accountInfo.owner.toBase58(),
        tickLowerIndex: decoded.tickLowerIndex,
        tickUpperIndex: decoded.tickUpperIndex,
        liquidity: decoded.liquidity.toString(),
        feeGrowthCheckpointA: decoded.feeGrowthCheckpointA.toString(),
        feeGrowthCheckpointB: decoded.feeGrowthCheckpointB.toString(),
        tokensOwedA: decoded.feeOwedA.toString(),
        tokensOwedB: decoded.feeOwedB.toString(),
        rewardInfos: decoded.rewardInfos.map((info: any) => ({
          growthInsideCheckpoint: info.growthInsideCheckpoint.toString(),
          amountOwed: info.amountOwed.toString(),
        })),
      };
    } catch (error) {
      console.error('解码 Position 失败:', error);
      return null;
    }
  }

  /**
   * Tick 转换为实际价格
   */
  tickToPrice(tick: number, decimalsA: number, decimalsB: number): number {
    // 使用 Orca 的价格计算公式
    const price = Math.pow(1.0001, tick);
    const adjustedPrice = price * Math.pow(10, decimalsA - decimalsB);
    return adjustedPrice;
  }
}

/**
 * 流动性分布扫描器
 */
export class LiquidityDistributionScanner {
  private connection: Connection;
  private decoder: LiquidityPositionDecoder;

  constructor(connection: Connection) {
    this.connection = connection;
    this.decoder = new LiquidityPositionDecoder();
  }

  /**
   * 获取池子的所有流动性区间
   */
  async getPoolLiquidityDistribution(
    poolAddress: string,
    tokenADecimals: number = 6,
    tokenBDecimals: number = 6
  ): Promise<PoolLiquidityDistribution | null> {
    try {
      console.log(`🔍 扫描池子 ${poolAddress} 的流动性分布...`);

      // 获取所有与该池子相关的 Position 账户
      // 注意：这需要大量的 RPC 调用，建议使用频率限制
      const positions = await this.scanPoolPositions(poolAddress);
      
      if (positions.length === 0) {
        console.log(`⚠️ 池子 ${poolAddress} 没有找到流动性区间`);
        return null;
      }

      // 按价格区间聚合流动性
      const rangeMap = new Map<string, {
        tickLower: number;
        tickUpper: number;
        liquidity: bigint;
        positionCount: number;
      }>();

      let totalLiquidity = BigInt(0);

      positions.forEach(position => {
        const rangeKey = `${position.tickLowerIndex}-${position.tickUpperIndex}`;
        const liquidity = BigInt(position.liquidity);
        totalLiquidity += liquidity;

        if (rangeMap.has(rangeKey)) {
          const existing = rangeMap.get(rangeKey)!;
          existing.liquidity += liquidity;
          existing.positionCount += 1;
        } else {
          rangeMap.set(rangeKey, {
            tickLower: position.tickLowerIndex,
            tickUpper: position.tickUpperIndex,
            liquidity,
            positionCount: 1,
          });
        }
      });

      // 转换为最终格式
      const priceRanges = Array.from(rangeMap.values())
        .map(range => ({
          tickLower: range.tickLower,
          tickUpper: range.tickUpper,
          liquidity: range.liquidity.toString(),
          positionCount: range.positionCount,
          priceRangeLower: this.decoder.tickToPrice(range.tickLower, tokenADecimals, tokenBDecimals),
          priceRangeUpper: this.decoder.tickToPrice(range.tickUpper, tokenADecimals, tokenBDecimals),
        }))
        .sort((a, b) => a.tickLower - b.tickLower); // 按价格排序

      console.log(`✅ 找到 ${positions.length} 个流动性区间，聚合为 ${priceRanges.length} 个价格范围`);

      return {
        poolAddress,
        totalPositions: positions.length,
        totalLiquidity: totalLiquidity.toString(),
        priceRanges,
      };

    } catch (error) {
      console.error(`扫描池子流动性分布失败:`, error);
      return null;
    }
  }

  /**
   * 扫描池子的所有 Position 账户
   * 注意：这是一个昂贵的操作，需要大量 RPC 调用
   */
  private async scanPoolPositions(poolAddress: string): Promise<LiquidityPosition[]> {
    // 方法1: 通过 getProgramAccounts 扫描所有 Position 账户，然后过滤
    // 这个方法比较慢但更全面
    
    const POSITION_PROGRAM_ID = new PublicKey('PoseidonProgramId'); // 需要替换为实际的Position程序ID
    
    try {
      const accounts = await this.connection.getProgramAccounts(POSITION_PROGRAM_ID, {
        filters: [
          {
            memcmp: {
              offset: 8, // 跳过discriminator
              bytes: poolAddress, // 过滤特定池子的Position
            },
          },
        ],
      });

      const positions: LiquidityPosition[] = [];

      for (const { pubkey, account } of accounts) {
        const position = this.decoder.decodePosition(pubkey.toBase58(), account);
        if (position && position.poolAddress === poolAddress) {
          positions.push(position);
        }
      }

      return positions;

    } catch (error) {
      console.error('扫描 Position 账户失败:', error);
      return [];
    }
  }

  /**
   * 获取指定价格范围内的流动性
   */
  async getLiquidityInPriceRange(
    poolAddress: string,
    minPrice: number,
    maxPrice: number,
    tokenADecimals: number = 6,
    tokenBDecimals: number = 6
  ): Promise<{
    totalLiquidity: string;
    positionCount: number;
    positions: LiquidityPosition[];
  }> {
    const distribution = await this.getPoolLiquidityDistribution(poolAddress, tokenADecimals, tokenBDecimals);
    
    if (!distribution) {
      return { totalLiquidity: '0', positionCount: 0, positions: [] };
    }

    // 过滤指定价格范围内的区间
    const filteredRanges = distribution.priceRanges.filter(range => 
      range.priceRangeLower <= maxPrice && range.priceRangeUpper >= minPrice
    );

    const totalLiquidity = filteredRanges.reduce(
      (sum, range) => sum + BigInt(range.liquidity), 
      BigInt(0)
    );

    const positionCount = filteredRanges.reduce(
      (sum, range) => sum + range.positionCount, 
      0
    );

    return {
      totalLiquidity: totalLiquidity.toString(),
      positionCount,
      positions: [], // 需要额外查询获取具体的Position详情
    };
  }
}

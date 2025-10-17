import { PublicKey } from '@solana/web3.js';

/**
 * 通用池子信息接口
 */
export interface PoolInfo {
  // 基础信息
  poolAddress: string;
  programId: string;
  programName: string;
  poolType: 'CLMM' | 'CPMM' | 'AMM' | 'STABLE' | 'DLMM' | 'DAMM';
  
  // Token 信息
  tokenA: {
    mint: string;
    vault?: string;
    decimals?: number;
    symbol?: string;
  };
  tokenB: {
    mint: string;
    vault?: string;
    decimals?: number;
    symbol?: string;
  };
  
  // 池子参数
  fee?: number; // 费率 (basis points)
  tickSpacing?: number; // CLMM 刻度间距
  sqrtPrice?: string; // CLMM 当前价格平方根
  
  // 流动性信息
  liquidity?: string;
  tvl?: number; // USD value
  
  // 创建信息
  createdSlot: number;
  createdAt: Date;
  createdTx?: string;
  
  // 状态
  isActive: boolean;
  lastUpdated: Date;
}

/**
 * Orca Whirlpool 特定数据结构
 */
export interface OrcaWhirlpoolData {
  whirlpoolsConfig: string;
  whirlpoolBump: number;
  tickSpacing: number;
  tickSpacingSeed: number[];
  feeRate: number;
  protocolFeeRate: number;
  liquidity: string;
  sqrtPrice: string;
  tickCurrentIndex: number;
  protocolFeeOwedA: string;
  protocolFeeOwedB: string;
  tokenMintA: string;
  tokenVaultA: string;
  feeGrowthGlobalA: string;
  tokenMintB: string;
  tokenVaultB: string;
  feeGrowthGlobalB: string;
  rewardLastUpdatedTimestamp: string;
  rewardInfos: Array<{
    mint: string;
    vault: string;
    authority: string;
    emissionsPerSecondX64: string;
    growthGlobalX64: string;
  }>;
}

/**
 * Raydium CLMM 特定数据结构
 */
export interface RaydiumClmmData {
  ammConfig: string;
  poolCreator: string;
  tokenMint0: string;
  tokenMint1: string;
  tokenVault0: string;
  tokenVault1: string;
  observationKey: string;
  mintDecimals0: number;
  mintDecimals1: number;
  tickSpacing: number;
  liquidity: string;
  sqrtPriceX64: string;
  tickCurrent: number;
  observationIndex: number;
  observationUpdateDuration: number;
  feeGrowthGlobal0X64: string;
  feeGrowthGlobal1X64: string;
  protocolFeesToken0: string;
  protocolFeesToken1: string;
  swapInAmountToken0: string;
  swapOutAmountToken1: string;
  swapInAmountToken1: string;
  swapOutAmountToken0: string;
  status: number;
}

/**
 * 监听事件类型
 */
export interface PoolEvent {
  type: 'POOL_CREATED' | 'POOL_UPDATED' | 'POOL_REMOVED';
  poolInfo: PoolInfo;
  timestamp: Date;
  slot: number;
  signature?: string;
}

/**
 * 扫描统计信息
 */
export interface ScanStats {
  totalPools: number;
  newPools: number;
  updatedPools: number;
  errorCount: number;
  scanDuration: number;
  lastScanSlot: number;
  programStats: Record<string, {
    poolCount: number;
    newCount: number;
  }>;
}

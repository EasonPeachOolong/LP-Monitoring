import { PublicKey } from '@solana/web3.js';

/**
 * 主流 AMM/LP 程序的官方 Program ID
 * 仅接受这些白名单程序的池子，防止垃圾池
 */
export const PROGRAM_IDS = {
  // Orca Whirlpools (CLMM)
  ORCA_WHIRLPOOLS: new PublicKey('whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc'),
  
  // Raydium
  RAYDIUM_CLMM: new PublicKey('CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK'),
  RAYDIUM_CPMM: new PublicKey('CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C'),
  RAYDIUM_AMM_V4: new PublicKey('675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8'),
  RAYDIUM_STABLE: new PublicKey('5quBtoiQqxF9Jv6KYKctB59NT3gtJD2Y65kdnB1Uev3h'),
  
  // Meteora
  METEORA_DLMM: new PublicKey('LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo'),
  METEORA_DAMM_V2: new PublicKey('cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG'),
  METEORA_DAMM_V1: new PublicKey('Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB'),
} as const;

/**
 * 程序信息映射
 */
export interface ProgramInfo {
  name: string;
  type: 'CLMM' | 'CPMM' | 'AMM' | 'STABLE' | 'DLMM' | 'DAMM';
  discriminator: string; // 8字节账户类型判别器 (base58)
  poolAccountSize?: number; // 池账户大小（用于过滤）
}

export const PROGRAM_INFO: Record<string, ProgramInfo> = {
  [PROGRAM_IDS.ORCA_WHIRLPOOLS.toBase58()]: {
    name: 'Orca Whirlpools',
    type: 'CLMM',
    discriminator: '63ZKpTB3aDhR', // Whirlpool账户的discriminator
    poolAccountSize: 653,
  },
  [PROGRAM_IDS.RAYDIUM_CLMM.toBase58()]: {
    name: 'Raydium CLMM',
    type: 'CLMM',
    discriminator: 'PoolState', // 需要转换为base58
    poolAccountSize: 1544,
  },
  [PROGRAM_IDS.RAYDIUM_CPMM.toBase58()]: {
    name: 'Raydium CPMM',
    type: 'CPMM',
    discriminator: 'CpmmPool',
  },
  [PROGRAM_IDS.RAYDIUM_AMM_V4.toBase58()]: {
    name: 'Raydium AMM V4',
    type: 'AMM',
    discriminator: 'AmmInfo',
  },
  [PROGRAM_IDS.METEORA_DLMM.toBase58()]: {
    name: 'Meteora DLMM',
    type: 'DLMM',
    discriminator: 'LbPair',
  },
  [PROGRAM_IDS.METEORA_DAMM_V2.toBase58()]: {
    name: 'Meteora DAMM V2',
    type: 'DAMM',
    discriminator: 'Pool',
  },
  [PROGRAM_IDS.METEORA_DAMM_V1.toBase58()]: {
    name: 'Meteora DAMM V1',
    type: 'DAMM',
    discriminator: 'Pool',
  },
};

/**
 * 获取所有支持的程序ID列表
 */
export function getAllProgramIds(): PublicKey[] {
  return Object.values(PROGRAM_IDS);
}

/**
 * 检查是否为白名单程序
 */
export function isWhitelistedProgram(programId: string | PublicKey): boolean {
  const programIdStr = typeof programId === 'string' ? programId : programId.toBase58();
  return programIdStr in PROGRAM_INFO;
}

/**
 * 获取程序信息
 */
export function getProgramInfo(programId: string | PublicKey): ProgramInfo | null {
  const programIdStr = typeof programId === 'string' ? programId : programId.toBase58();
  return PROGRAM_INFO[programIdStr] || null;
}

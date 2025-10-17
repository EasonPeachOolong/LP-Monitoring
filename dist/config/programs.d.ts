import { PublicKey } from '@solana/web3.js';
/**
 * 主流 AMM/LP 程序的官方 Program ID
 * 仅接受这些白名单程序的池子，防止垃圾池
 */
export declare const PROGRAM_IDS: {
    readonly ORCA_WHIRLPOOLS: PublicKey;
    readonly RAYDIUM_CLMM: PublicKey;
    readonly RAYDIUM_CPMM: PublicKey;
    readonly RAYDIUM_AMM_V4: PublicKey;
    readonly RAYDIUM_STABLE: PublicKey;
    readonly METEORA_DLMM: PublicKey;
    readonly METEORA_DAMM_V2: PublicKey;
    readonly METEORA_DAMM_V1: PublicKey;
};
/**
 * 程序信息映射
 */
export interface ProgramInfo {
    name: string;
    type: 'CLMM' | 'CPMM' | 'AMM' | 'STABLE' | 'DLMM' | 'DAMM';
    discriminator: string;
    poolAccountSize?: number;
}
export declare const PROGRAM_INFO: Record<string, ProgramInfo>;
/**
 * 获取所有支持的程序ID列表
 */
export declare function getAllProgramIds(): PublicKey[];
/**
 * 检查是否为白名单程序
 */
export declare function isWhitelistedProgram(programId: string | PublicKey): boolean;
/**
 * 获取程序信息
 */
export declare function getProgramInfo(programId: string | PublicKey): ProgramInfo | null;
//# sourceMappingURL=programs.d.ts.map
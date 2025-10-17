import { AccountInfo } from '@solana/web3.js';
import { PoolInfo, RaydiumClmmData } from '../types/pool';
/**
 * Raydium CLMM 解码器
 */
export declare class RaydiumDecoder {
    /**
     * 检查是否为 Raydium CLMM Pool 账户
     */
    isPoolAccount(data: Buffer): boolean;
    /**
     * 解码 Raydium CLMM Pool 数据
     * 注意：这是简化版解码，生产环境建议使用 Raydium SDK
     */
    decodePool(accountInfo: AccountInfo<Buffer>): RaydiumClmmData | null;
    /**
     * 转换为通用 PoolInfo 格式
     */
    toPoolInfo(poolAddress: string, poolData: RaydiumClmmData, slot: number, blockTime?: number): PoolInfo;
    /**
     * 读取 128 位无符号整数
     */
    private readU128;
    /**
     * 根据 tick spacing 推算费率
     */
    private tickSpacingToFeeRate;
    /**
     * 获取用于 getProgramAccounts 的过滤器
     */
    getFilters(): {
        dataSize: number;
    }[];
}
//# sourceMappingURL=raydium.d.ts.map
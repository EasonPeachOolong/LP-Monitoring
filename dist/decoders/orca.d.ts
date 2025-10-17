import { AccountInfo } from '@solana/web3.js';
import { PoolInfo, OrcaWhirlpoolData } from '../types/pool';
/**
 * Orca Whirlpool 解码器
 */
export declare class OrcaDecoder {
    private coder;
    constructor();
    /**
     * 检查是否为 Whirlpool 账户
     */
    isWhirlpoolAccount(data: Buffer): boolean;
    /**
     * 解码 Whirlpool 账户数据
     */
    decodeWhirlpool(accountInfo: AccountInfo<Buffer>): OrcaWhirlpoolData | null;
    /**
     * 转换为通用 PoolInfo 格式
     */
    toPoolInfo(poolAddress: string, whirlpoolData: OrcaWhirlpoolData, slot: number, blockTime?: number): PoolInfo;
    /**
     * 获取用于 getProgramAccounts 的过滤器
     */
    getFilters(): ({
        dataSize: number;
        memcmp?: undefined;
    } | {
        memcmp: {
            offset: number;
            bytes: string;
        };
        dataSize?: undefined;
    })[];
}
//# sourceMappingURL=orca.d.ts.map
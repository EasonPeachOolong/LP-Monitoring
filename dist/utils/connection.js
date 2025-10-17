"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createConnection = createConnection;
exports.testConnection = testConnection;
exports.getConnectionHealth = getConnectionHealth;
const web3_js_1 = require("@solana/web3.js");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
/**
 * 创建 Solana 连接
 */
function createConnection() {
    const rpcUrl = process.env.SOLANA_RPC_URL || (0, web3_js_1.clusterApiUrl)('mainnet-beta');
    const connection = new web3_js_1.Connection(rpcUrl, {
        commitment: 'confirmed',
        wsEndpoint: process.env.SOLANA_WS_URL,
        confirmTransactionInitialTimeout: 60000,
    });
    return connection;
}
/**
 * 测试连接
 */
async function testConnection(connection) {
    try {
        const version = await connection.getVersion();
        const slot = await connection.getSlot();
        console.log('🔗 Solana 连接测试成功:');
        console.log(`  RPC 版本: ${version['solana-core']}`);
        console.log(`  当前 Slot: ${slot}`);
        console.log(`  RPC URL: ${connection.rpcEndpoint}`);
        return true;
    }
    catch (error) {
        console.error('❌ Solana 连接测试失败:', error);
        return false;
    }
}
/**
 * 获取连接健康状态
 */
async function getConnectionHealth(connection) {
    const startTime = Date.now();
    try {
        const [slot, blockHeight] = await Promise.all([
            connection.getSlot(),
            connection.getBlockHeight(),
        ]);
        const latency = Date.now() - startTime;
        return {
            isHealthy: true,
            latency,
            slot,
            blockHeight,
        };
    }
    catch (error) {
        return {
            isHealthy: false,
            latency: Date.now() - startTime,
            slot: 0,
            blockHeight: 0,
        };
    }
}
//# sourceMappingURL=connection.js.map
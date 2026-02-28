// Pinata API configuration
const PINATA_API_KEY = process.env.PINATA_API_KEY || "";
const PINATA_SECRET_API_KEY = process.env.PINATA_SECRET_API_KEY || "";

// 验证 API 密钥是否配置
const isPinataConfigured = () => {
  if (!PINATA_API_KEY || !PINATA_SECRET_API_KEY) {
    throw new Error("Pinata API keys are not configured. Please set PINATA_API_KEY and PINATA_SECRET_API_KEY in .env.local");
  }
  // 这里的占位符检查非常重要
  if (PINATA_API_KEY.includes("your_pinata") || PINATA_SECRET_API_KEY.includes("your_pinata")) {
    throw new Error("Please replace placeholder Pinata API keys with actual values in .env.local");
  }
};

// Pinata API client for uploading to IPFS
export const ipfsClient = {
  async add(content: string, retries = 3) {
    isPinataConfigured();
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        console.log(`[Pinata Upload] 尝试 ${attempt}/${retries}...`);
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

        const response = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            pinata_api_key: PINATA_API_KEY,
            pinata_secret_api_key: PINATA_SECRET_API_KEY,
          },
          body: JSON.stringify({
            pinataContent: typeof content === 'string' ? JSON.parse(content) : content,
            pinataMetadata: { name: `NFT_Metadata_${Date.now()}` },
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Pinata API 错误: ${response.status} - ${errorText}`);
        }

        const result = await response.json();
        console.log(`[Pinata Upload] ✅ 成功! Hash: ${result.IpfsHash}`);
        return { path: result.IpfsHash };

      } catch (error: any) {
        lastError = error;
        console.error(`[Pinata Upload] ❌ 第 ${attempt} 次尝试失败:`, error.message);
        if (attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
        }
      }
    }
    throw new Error(`上传失败: ${lastError?.message}`);
  },
};

/**
 * 从 IPFS 获取元数据
 * 增加了 Hash 清洗逻辑，防止传入带域名的 URL 导致 400 错误
 */
export async function getNFTMetadataFromIPFS(ipfsHash: string) {
  try {
    if (!ipfsHash) return undefined;

    // 🚨 核心修复：清洗 Hash
    // 如果传入的是 "indigo-xxx.mypinata.cloud/ipfs/Qm..."，提取出最后的 Qm...
    let cleanHash = ipfsHash;
    if (ipfsHash.includes("ipfs/")) {
      const parts = ipfsHash.split("ipfs/");
      cleanHash = parts[parts.length - 1]; // 取最后一部分
    }
    // 去除末尾可能的斜杠或参数
    cleanHash = cleanHash.split('?')[0].split('/')[0].trim();

    console.log(`[IPFS Fetch] 原始输入: ${ipfsHash} -> 清洗后 Hash: ${cleanHash}`);

    // 使用多个网关进行轮询，应对 429 频率限制
    const gateways = [
      `https://indigo-advanced-squirrel-766.mypinata.cloud/ipfs/${cleanHash}`,
    
    ];

    for (const url of gateways) {
      try {
        console.log(`[IPFS Fetch] 正在尝试网关: ${url}`);
        const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
        
        if (response.ok) {
          const jsonObject = await response.json();
          return jsonObject;
        }
        
        if (response.status === 429) {
          console.warn(`[IPFS Fetch] 网关 ${url} 频率限制 (429)，尝试下一个...`);
        }
      } catch (e: any) {
        console.warn(`[IPFS Fetch] 网关 ${url} 连接失败: ${e.message}`);
        continue;
      }
    }

    throw new Error("所有可用的 IPFS 网关都无法获取数据");
  } catch (error: any) {
    console.error("[IPFS Fetch] ❌ 彻底失败:", error.message);
    return undefined;
  }
}
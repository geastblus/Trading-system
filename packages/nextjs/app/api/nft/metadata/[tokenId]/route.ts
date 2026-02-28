import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { hardhat } from "viem/chains";

// 创建公共客户端来读取合约
const publicClient = createPublicClient({
  chain: hardhat,
  // 确认你的本地 Hardhat 端口是 8888 还是 8545 (默认是 8545)
  transport: http("http://127.0.0.1:8888"), 
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tokenId: string }> }
) {
  try {
    const resolvedParams = await params;
    const tokenId = resolvedParams.tokenId;

    if (!tokenId) {
      return NextResponse.json({ error: "Token ID is required" }, { status: 400 });
    }

    // 从合约获取 tokenURI
    const tokenURI = await publicClient.readContract({
      address: process.env.NEXT_PUBLIC_YOUR_COLLECTIBLE_ADDRESS as `0x${string}`,
      abi: [
        {
          inputs: [{ name: "tokenId", type: "uint256" }],
          name: "tokenURI",
          outputs: [{ name: "", type: "string" }],
          stateMutability: "view",
          type: "function",
        },
      ],
      functionName: "tokenURI",
      args: [BigInt(tokenId)],
    });

    if (!tokenURI) {
      return NextResponse.json({ error: "Token URI not found" }, { status: 404 });
    }

    // --- URL 处理逻辑开始 ---
    let metadataUrl = tokenURI as string;

    // 1. 处理 ipfs:// 协议
    if (metadataUrl.startsWith("ipfs://")) {
      metadataUrl = metadataUrl.replace("ipfs://", "https://indigo-advanced-squirrel-766.mypinata.cloud/ipfs/");
    } 
    // 2. 如果地址不包含 http，说明可能只是纯域名路径，需要补齐协议头
    else if (!metadataUrl.startsWith("http")) {
      // 移除可能存在的开头斜杠并补齐 https://
      metadataUrl = `https://${metadataUrl.replace(/^\/+/, "")}`;
    }
    // --- URL 处理逻辑结束 ---

    console.log("Fetching metadata from:", metadataUrl);

    // 获取元数据
    const metadataResponse = await fetch(metadataUrl);
    if (!metadataResponse.ok) {
      const errorText = await metadataResponse.text();
      console.error("IPFS Fetch Error:", errorText);
      return NextResponse.json({ error: "Failed to fetch metadata from IPFS gateway" }, { status: 500 });
    }

    const metadata = await metadataResponse.json();

    // 同样处理元数据中的图片地址
    if (metadata.image && typeof metadata.image === "string") {
      if (metadata.image.startsWith("ipfs://")) {
        metadata.image = metadata.image.replace("ipfs://", "https://indigo-advanced-squirrel-766.mypinata.cloud/ipfs/");
      } else if (!metadata.image.startsWith("http")) {
        metadata.image = `https://${metadata.image.replace(/^\/+/, "")}`;
      }
    }

    return NextResponse.json(metadata);
  } catch (error: any) {
    console.error("Error fetching NFT metadata:", error);
    
    if (error.message.includes("ECONNREFUSED")) {
      return NextResponse.json(
        { error: "Local blockchain node is not running at 127.0.0.1:8888" },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: "Internal server error", details: error.message },
      { status: 500 }
    );
  }
}
"use server";

// 💡 不再需要引入 ipfsClient，因为我们要改用标准的 fetch 调用 Pinata
export async function POST(request: Request) {
  try {
    const { imageUrl, name, description, attributes } = await request.json();
    
    if (!imageUrl || !name) {
      return Response.json({ error: "Image URL and name are required" }, { status: 400 });
    }

    // 1. 构建 NFT 元数据
    const metadata = {
      name,
      description: description || `Custom NFT: ${name}`,
      image: imageUrl,
      external_url: "https://scaffoldeth.io", // 建议改为你的项目地址
      attributes: attributes || [
        {
          trait_type: "Type",
          value: "Custom Upload",
        },
        {
          trait_type: "Created",
          value: new Date().toISOString().split('T')[0],
        },
      ],
    };

    // 2. 将元数据上传到 Pinata (使用 HTTPS，比 Infura 稳定得多)
    const pinataResponse = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // 🚨 请务必确认你的 .env.local 中变量名是这两个
        pinata_api_key: process.env.PINATA_API_KEY as string,
        pinata_secret_api_key: process.env.PINATA_SECRET_API_KEY as string,
      },
      body: JSON.stringify({
        pinataContent: metadata,
        pinataMetadata: {
          name: `${name}_metadata.json`,
        },
      }),
    });

    if (!pinataResponse.ok) {
      const errorText = await pinataResponse.text();
      console.error("Pinata Metadata Error:", errorText);
      throw new Error(`Pinata error: ${pinataResponse.status}`);
    }

    const result = await pinataResponse.json();
    
    // 3. 返回结果 (Pinata 返回的是 IpfsHash，对应你原来的 result.path)
    return Response.json({ 
      success: true, 
      metadataHash: result.IpfsHash, 
      metadata 
    });

  } catch (error) {
    console.error("Error creating NFT metadata:", error);
    return Response.json({ error: "Error creating NFT metadata" }, { status: 500 });
  }
}
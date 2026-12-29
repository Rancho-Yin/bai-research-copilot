import { isCloudBlobConfigured } from "@/lib/storage";

export async function GET() {
  return Response.json({
    ok: true,
    service: "bai-research-copilot",
    storageMode: isCloudBlobConfigured() ? "vercel-private-blob" : "local-disk",
    region: process.env.VERCEL_REGION || "local",
    timestamp: new Date().toISOString(),
  });
}

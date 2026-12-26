import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  Inject,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, createHmac, randomUUID } from "node:crypto";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function awsEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    "%" + character.charCodeAt(0).toString(16).toUpperCase(),
  );
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value).digest();
}

type R2Config = {
  accountId: string; accessKeyId: string; secretAccessKey: string;
  bucket: string; publicBaseUrl: string;
};

@Injectable()
export class R2UploadService {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  private getConfig(): R2Config {
    const accountId = this.config.get<string>("R2_ACCOUNT_ID");
    const accessKeyId = this.config.get<string>("R2_ACCESS_KEY_ID");
    const secretAccessKey = this.config.get<string>("R2_SECRET_ACCESS_KEY");
    const bucket = this.config.get<string>("R2_BUCKET_NAME");
    const publicBaseUrl = this.config.get<string>("R2_PUBLIC_BASE_URL");
    if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) {
      throw new ServiceUnavailableException("Cloudflare R2 upload is not configured for this environment.");
    }
    return { accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl };
  }

  private presign(method: "PUT" | "HEAD" | "DELETE", objectKey: string, contentType?: string, expires = 600) {
    const cfg = this.getConfig();
    const host = cfg.accountId + ".r2.cloudflarestorage.com";
    const canonicalUri = "/" + awsEncode(cfg.bucket) + "/" + objectKey.split("/").map(awsEncode).join("/");
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const scope = dateStamp + "/auto/s3/aws4_request";
    const query: Record<string, string> = {
      "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
      "X-Amz-Credential": cfg.accessKeyId + "/" + scope,
      "X-Amz-Date": amzDate,
      "X-Amz-Expires": String(expires),
      "X-Amz-SignedHeaders": contentType ? "content-type;host" : "host",
    };
    const canonicalQuery = Object.entries(query)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => awsEncode(key) + "=" + awsEncode(value))
      .join("&");
    const canonicalHeaders = contentType
      ? "content-type:" + contentType + "\nhost:" + host + "\n"
      : "host:" + host + "\n";
    const signedHeaders = contentType ? "content-type;host" : "host";
    const canonicalRequest = [
      method, canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD",
    ].join("\n");
    const stringToSign = [
      "AWS4-HMAC-SHA256", amzDate, scope,
      createHash("sha256").update(canonicalRequest).digest("hex"),
    ].join("\n");
    const dateKey = hmac("AWS4" + cfg.secretAccessKey, dateStamp);
    const regionKey = hmac(dateKey, "auto");
    const serviceKey = hmac(regionKey, "s3");
    const signingKey = hmac(serviceKey, "aws4_request");
    const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
    return {
      url: "https://" + host + canonicalUri + "?" + canonicalQuery + "&X-Amz-Signature=" + signature,
      publicUrl: cfg.publicBaseUrl.replace(/\/+$/, "") + "/" + objectKey.split("/").map(awsEncode).join("/"),
    };
  }

  createUpload(input: { organizationId: string; contentType: string; sizeBytes: number; purpose: string }) {
    const extension = MIME_EXTENSIONS[input.contentType];
    if (!extension) throw new BadRequestException("Only JPEG, PNG and WebP images are supported.");
    if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 1 || input.sizeBytes > MAX_UPLOAD_BYTES) {
      throw new BadRequestException("Image uploads must be between 1 byte and 5 MB.");
    }
    const objectKey = "business/" + input.organizationId + "/" + input.purpose + "/" + randomUUID() + "." + extension;
    const signed = this.presign("PUT", objectKey, input.contentType);
    return {
      method: "PUT",
      uploadUrl: signed.url,
      publicUrl: signed.publicUrl,
      objectKey,
      expiresInSeconds: 600,
      headers: { "Content-Type": input.contentType },
      maxBytes: MAX_UPLOAD_BYTES,
    };
  }

  async confirmUpload(organizationId: string, objectKey: string) {
    const prefix = "business/" + organizationId + "/";
    if (!objectKey.startsWith(prefix) || !/^business\/[0-9a-f-]{36}\/(logo|cover|staff|gallery)\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(objectKey)) {
      throw new BadRequestException("Upload key does not belong to this business workspace.");
    }
    const headUrl = this.presign("HEAD", objectKey, undefined, 60);
    const response = await fetch(headUrl.url, { method: "HEAD" });
    if (response.status === 404) throw new NotFoundException("Uploaded file was not found in R2.");
    if (!response.ok) throw new BadRequestException("Unable to verify the uploaded file in R2.");

    const sizeBytes = Number(response.headers.get("content-length") || "0");
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || "";
    if (!Number.isFinite(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_UPLOAD_BYTES || !MIME_EXTENSIONS[contentType]) {
      const deleteUrl = this.presign("DELETE", objectKey, undefined, 60);
      await fetch(deleteUrl.url, { method: "DELETE" }).catch(() => undefined);
      throw new BadRequestException("The uploaded image failed the 5 MB or supported image-type check and was rejected.");
    }
    const cfg = this.getConfig();
    return {
      objectKey,
      publicUrl: cfg.publicBaseUrl.replace(/\/+$/, "") + "/" + objectKey.split("/").map(awsEncode).join("/"),
      sizeBytes,
      contentType,
    };
  }
}

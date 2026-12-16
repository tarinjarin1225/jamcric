import { createClient } from "@/lib/supabase/client";

const ASSET_BUCKET = "jamcric-assets";

export async function uploadImage(file: File, folder = "team-logos", fileNamePrefix?: string): Promise<string> {
  const supabase = createClient();
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "image";
  const fileName = fileNamePrefix
    ? `${fileNamePrefix}-${Date.now()}.${extension}`
    : `${crypto.randomUUID()}.${extension}`;
  const filePath = `${folder}/${fileName}`;

  const { error } = await supabase.storage
    .from(ASSET_BUCKET)
    .upload(filePath, file, { contentType: file.type || undefined, upsert: false });

  if (error) {
    throw new Error(`Could not upload the image: ${error.message}`);
  }

  const { data } = supabase.storage.from(ASSET_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

/** Minimal typings for the Cloudinary Upload Widget global (loaded from a script tag). */

interface CloudinaryUploadInfo {
  public_id: string;
  secure_url: string;
  width: number;
  height: number;
  format: string;
}

interface CloudinaryWidgetResult {
  event: string;
  info: CloudinaryUploadInfo | Record<string, unknown> | string;
}

interface CloudinaryUploadWidget {
  open(): void;
  close(): void;
  destroy(): Promise<void>;
}

interface CloudinaryWidgetApi {
  createUploadWidget(
    options: Record<string, unknown>,
    callback: (error: unknown, result: CloudinaryWidgetResult) => void,
  ): CloudinaryUploadWidget;
}

interface Window {
  cloudinary?: CloudinaryWidgetApi;
}

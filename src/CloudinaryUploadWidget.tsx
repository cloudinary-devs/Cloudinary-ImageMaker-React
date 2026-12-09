import { useEffect, useRef, useState } from "react";
import { CLOUD_NAME, UPLOAD_FOLDER, UPLOAD_PRESET } from "./lib/cloudinary";

// "latest" tracks the current widget release; the unversioned /global/ path is legacy.
const WIDGET_SRC = "https://upload-widget.cloudinary.com/latest/global/all.js";

let scriptPromise: Promise<CloudinaryWidgetApi> | null = null;

function loadWidgetScript(): Promise<CloudinaryWidgetApi> {
  if (window.cloudinary) return Promise.resolve(window.cloudinary);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = WIDGET_SRC;
    script.async = true;
    script.onload = () =>
      window.cloudinary ? resolve(window.cloudinary) : reject(new Error("Upload Widget failed to initialise"));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load the Cloudinary Upload Widget"));
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

interface Props {
  onUploaded: (publicId: string) => void;
}

export default function CloudinaryUploadWidget({ onUploaded }: Props) {
  const widgetRef = useRef<CloudinaryUploadWidget | null>(null);
  const onUploadedRef = useRef(onUploaded);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onUploadedRef.current = onUploaded;
  }, [onUploaded]);

  useEffect(() => {
    let live = true;
    loadWidgetScript()
      .then((api) => {
        if (!live) return;
        widgetRef.current = api.createUploadWidget(
          {
            cloudName: CLOUD_NAME,
            uploadPreset: UPLOAD_PRESET,
            folder: UPLOAD_FOLDER,
            sources: ["local", "url"],
            multiple: true,
            clientAllowedFormats: ["png", "jpg", "jpeg", "webp", "avif"],
            maxImageFileSize: 20_000_000,
          },
          (err, result) => {
            if (err) {
              setError("Upload failed. Check the upload preset is unsigned.");
              return;
            }
            // One "success" event per file; "queues-end" fired once for the batch
            // and its file list didn't include the real public ID.
            if (result.event === "success" && typeof result.info === "object") {
              const id = (result.info as CloudinaryUploadInfo).public_id;
              if (id) onUploadedRef.current(id);
            }
          },
        );
        setReady(true);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
      widgetRef.current?.destroy().catch(() => {});
      widgetRef.current = null;
    };
  }, []);

  return (
    <div className="mt-2">
      <button
        type="button"
        disabled={!ready}
        onClick={() => widgetRef.current?.open()}
        className="w-full h-10 rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-wait"
      >
        Upload flyer
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

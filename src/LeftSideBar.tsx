import { memo, useCallback, useState } from "react";
import type { CloudinaryImage } from "@cloudinary/url-gen";
import { AdvancedImage, lazyload, placeholder } from "@cloudinary/react";
import CloudinaryUploadWidget from "./CloudinaryUploadWidget";
import { thumbnail } from "./lib/cloudinary";
import { useInvite } from "./state/InviteContext";

const TEMPLATES = ["1", "2", "3", "4", "5", "6"].map((n) => `templates/${n}`);
const SEED_FLYERS = ["f7", "f8", "f9", "f10", "f11", "f12"].map((n) => `flyers/${n}`);
const STORAGE_KEY = "invitemaker:uploaded-flyers";

function loadUploaded(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function saveUploaded(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Private mode / storage disabled: uploads still show for this session.
  }
}

const plugins = [lazyload(), placeholder({ mode: "blur" })];
const thumbCache = new Map<string, CloudinaryImage>();

/**
 * AdvancedImage cancels and re-runs its plugins on every re-render, which
 * would flash the blur placeholder while sliders are dragged. Memoise the
 * tile and reuse one CloudinaryImage per public ID so it renders once.
 */
const Thumb = memo(function Thumb({ publicId, alt }: { publicId: string; alt: string }) {
  let img = thumbCache.get(publicId);
  if (!img) {
    img = thumbnail(publicId);
    thumbCache.set(publicId, img);
  }
  return (
    <AdvancedImage
      cldImg={img}
      plugins={plugins}
      alt={alt}
      width={240}
      height={320}
      className="w-full h-auto object-cover hover:opacity-80"
    />
  );
});

function TemplateGrid({ ids, title }: { ids: string[]; title: string }) {
  const { state, dispatch } = useInvite();
  const locked = state.status === "generating";
  return (
    <section className="flex-1 overflow-y-auto">
      <h2 className="text-lg font-semibold mb-3 sticky top-0 bg-gray-100 p-2 z-10">{title}</h2>
      <div className="grid grid-cols-2 gap-3">
        {ids.map((id, i) => {
          const selected = state.templateId === id;
          return (
            <button
              type="button"
              key={id}
              disabled={locked}
              aria-pressed={selected}
              onClick={() => dispatch({ type: "SELECT_TEMPLATE", templateId: id })}
              className={`rounded-md overflow-hidden border-2 transition-all hover:shadow-lg disabled:cursor-not-allowed ${
                selected ? "border-blue-500" : "border-transparent"
              }`}
            >
              <Thumb publicId={id} alt={`${title} ${i + 1}`} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function LeftSideBar() {
  const [uploaded, setUploaded] = useState<string[]>(loadUploaded);

  const onUploaded = useCallback((publicId: string) => {
    setUploaded((prev) => {
      if (prev.includes(publicId)) return prev;
      const next = [...prev, publicId];
      saveUploaded(next);
      return next;
    });
  }, []);

  return (
    <aside className="w-72 shrink-0 bg-gray-100 p-4 shadow-lg h-screen flex flex-col gap-2">
      <h1 className="text-xl font-semibold">InviteMaker</h1>
      <TemplateGrid ids={TEMPLATES} title="Templates" />
      <div className="border-t border-gray-300" />
      <TemplateGrid ids={[...SEED_FLYERS, ...uploaded]} title="My flyers" />
      <CloudinaryUploadWidget onUploaded={onUploaded} />
    </aside>
  );
}

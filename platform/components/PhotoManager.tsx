"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function PhotoManager({ hostelId, photos }: { hostelId: string; photos: { id: string; caption: string | null }[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const selectedPhoto = data.get("photo");
    if (!(selectedPhoto instanceof File) || !selectedPhoto.name) {
      setError("Choose a photograph.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/hostels/${hostelId}/photos`, { method: "POST", body: data });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Upload failed.");
        setPending(false);
        return;
      }
      form.reset();
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setPending(false);
    }
  }

  async function editPhoto(event: React.FormEvent<HTMLFormElement>, photoId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/hostels/${hostelId}/photos?photo=${encodeURIComponent(photoId)}`, {
        method: "PATCH",
        body: new FormData(form),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not save the photograph.");
        return;
      }
      form.reset();
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setPending(false);
    }
  }

  async function remove(photoId: string) {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/hostels/${hostelId}/photos?photo=${encodeURIComponent(photoId)}`, {
        method: "DELETE",
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not remove the photograph.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={ui.card}>
      <h2 className={ui.h3}>Photographs</h2>
      <p className={`${ui.body} mt-1`}>JPEG, PNG or WebP up to 4 MB. Up to 8 photographs, taken at the hostel.</p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}

      {photos.length > 0 && (
        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {photos.map((photo, index) => (
            <li key={photo.id} className="overflow-hidden border border-line">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/hostels/photo/${photo.id}?v=2`}
                  alt={photo.caption ?? `Photograph ${index + 1}`}
                  className="aspect-[4/3] w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => remove(photo.id)}
                  disabled={pending}
                  className="absolute right-1 top-1 rounded-sm bg-surface/90 px-1.5 py-0.5 text-[11px] font-medium text-danger-ink hover:bg-surface"
                  aria-label={`Remove photograph ${index + 1}`}
                >
                  Remove
                </button>
              </div>
              <form onSubmit={(event) => editPhoto(event, photo.id)} className="space-y-2 border-t border-line p-2">
                <div>
                  <label htmlFor={`replacement-${photo.id}`} className="label">Replace image</label>
                  <input
                    id={`replacement-${photo.id}`}
                    type="file"
                    name="photo"
                    accept="image/jpeg,image/png,image/webp"
                    className="block w-full text-[11px] text-ink-700 file:mr-2 file:border file:border-line-strong file:bg-surface file:px-2 file:py-1 file:text-[11px]"
                  />
                </div>
                <div>
                  <label htmlFor={`caption-${photo.id}`} className="label">Caption</label>
                  <input
                    id={`caption-${photo.id}`}
                    name="caption"
                    defaultValue={photo.caption ?? ""}
                    placeholder="Describe this view"
                    className={ui.input}
                    maxLength={160}
                  />
                </div>
                <button type="submit" className={`${ui.btnSmall} w-full`} disabled={pending}>
                  {pending ? "Saving…" : "Save photo changes"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={upload} className="mt-3 space-y-2 border-t border-line pt-3">
        <label htmlFor={`new-photo-${hostelId}`} className="label">Add another photo</label>
        <input
          id={`new-photo-${hostelId}`}
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          className="block w-full text-xs text-ink-700 file:mr-2 file:border file:border-line-strong file:bg-surface file:px-2 file:py-1 file:text-xs"
        />
        <input name="caption" placeholder="Caption (optional)" className={ui.input} maxLength={160} />
        <button type="submit" className={`${ui.btnSecondary} w-full`} disabled={pending}>
          {pending ? "Uploading…" : "Upload photograph"}
        </button>
      </form>
    </section>
  );
}

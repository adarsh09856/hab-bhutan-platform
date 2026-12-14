import { outletImages } from '@/lib/reference-images';
import { cleanOutletGalleryMarker, displayOutletGallery, hasOutletGalleryMarker, readOutletGallery } from '@/lib/outlet-gallery';

export function unpackPublicOutlet(outlet: any) {
  if (!outlet) return outlet;
  let note = outlet.note || '';
  let imageUrl = outlet.imageUrl || null;
  const match = note.match(/<!--\s*HAB_IMAGE:\s*(.*?)\s*-->/);
  if (match) {
    imageUrl = match[1].trim();
    note = note.replace(/<!--\s*HAB_IMAGE:\s*[\s\S]*?-->/g, '').trim();
  }
  return {
    ...outlet,
    note: cleanOutletGalleryMarker(note) || null,
    imageUrl: imageUrl || outletImages[outlet.key] || null,
    galleryImages: displayOutletGallery(outlet.key, readOutletGallery(outlet.note), hasOutletGalleryMarker(outlet.note)),
  };
}

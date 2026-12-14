import { clusterImages } from '@/lib/reference-images';

export function unpackPublicCluster(cluster: any) {
  if (!cluster) return cluster;
  let visitorNote = cluster.visitorNote || cluster.visitor_note || '';
  let imageUrl = cluster.imageUrl || null;
  const match = visitorNote.match(/<!--\s*HAB_IMAGE:\s*(.*?)\s*-->/);
  if (match) {
    imageUrl = match[1].trim();
    visitorNote = visitorNote.replace(/<!--\s*HAB_IMAGE:\s*[\s\S]*?-->/g, '').trim();
  }
  return {
    ...cluster,
    visitorNote: visitorNote || null,
    visitor_note: visitorNote || null,
    imageUrl: imageUrl || clusterImages[cluster.key] || null,
  };
}

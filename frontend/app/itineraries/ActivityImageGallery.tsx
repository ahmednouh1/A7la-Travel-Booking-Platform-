'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { ActivityImage } from '@/lib/itinerary-types';
import { itineraryImageUrl } from '@/lib/itinerary-image-url';

export function ActivityImageGallery({
  activityTitle,
  images,
}: {
  activityTitle: string;
  images: ActivityImage[];
}) {
  // An image whose file is missing is hidden instead of leaving an empty box.
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const visible = images.filter((image) => !broken.has(image._id));
  if (visible.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-3" aria-label={`Images for ${activityTitle}`}>
      {visible.map((image, index) => {
        const src = itineraryImageUrl(image.url);
        const alt = `${activityTitle} image ${index + 1}`;
        return (
          <li key={image._id}>
            <a href={src} target="_blank" rel="noreferrer" aria-label={`Open ${alt}`}>
              <Image
                src={src}
                alt={alt}
                width={320}
                height={240}
                unoptimized
                onError={() => setBroken((prev) => new Set(prev).add(image._id))}
                className="h-40 w-56 rounded-xl object-cover shadow-sm ring-1 ring-black/5 transition hover:opacity-90"
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

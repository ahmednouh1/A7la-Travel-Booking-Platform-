import Image from 'next/image';
import type { ActivityImage } from '@/lib/itinerary-types';
import { itineraryImageUrl } from '@/lib/itinerary-image-url';

export function ActivityImageGallery({
  activityTitle,
  images,
}: {
  activityTitle: string;
  images: ActivityImage[];
}) {
  if (images.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-3" aria-label={`Images for ${activityTitle}`}>
      {images.map((image, index) => {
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
                className="h-40 w-56 rounded-md object-cover"
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

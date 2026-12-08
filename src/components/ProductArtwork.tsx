import React, { useState } from 'react';
import { Package } from 'lucide-react';
import { ArtworkType } from '../types/store';

interface ProductArtworkProps {
  artworkType: ArtworkType;
  imageUrl?: string;
  alt: string;
  className?: string;
  theme?: 'obsidian' | 'indigo';
}

export const ARTWORK_IMAGE_MAP: Record<ArtworkType, string> = {
  image: '/src/assets/images/prod_headphones_luxe_1796679022861.jpg',
  'plant-pot': '/src/assets/images/prod_plant_pot_1796684382955.jpg',
  sunglasses: '/src/assets/images/prod_sunglasses_1796684383372.jpg',
  'speaker-rgb': '/src/assets/images/prod_speaker_pulse_1796684383554.jpg',
  smartphone: '/src/assets/images/prod_smartphone_pro_1796684383182.jpg',
  tablet: '/src/assets/images/prod_tablet_pro_1796684383869.jpg',
  homepod: '/src/assets/images/prod_homepod_speaker_1796684397252.jpg',
  earbuds: '/src/assets/images/prod_earbuds_wireless_1796684383964.jpg',
  mouse: '/src/assets/images/prod_magic_mouse_1796684397671.jpg',
  camera: '/src/assets/images/prod_camera_eos_1796684397291.jpg',
  sneaker: '/src/assets/images/prod_sneaker_knit_1796684396680.jpg',
  jacket: '/src/assets/images/prod_jacket_overshirt_1796684396847.jpg',
  powerbank: '/src/assets/images/prod_powerbank_pack_1796684397680.jpg',
  backpack: '/src/assets/images/prod_tech_backpack_1796684397916.jpg',
};

export const ProductArtwork: React.FC<ProductArtworkProps> = ({
  artworkType,
  imageUrl,
  alt,
  className = '',
  theme = 'obsidian',
}) => {
  const [imgError, setImgError] = useState(false);

  const bgClass =
    theme === 'indigo'
      ? 'bg-gradient-to-b from-[#0f2766] to-[#08173e]'
      : 'bg-gradient-to-b from-[#0d2259] to-[#071438]';

  const resolvedSrc = imageUrl || ARTWORK_IMAGE_MAP[artworkType];

  if (resolvedSrc && !imgError) {
    return (
      <div className={`relative overflow-hidden ${bgClass} ${className}`}>
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${bgClass} ${className}`}
      aria-label={alt}
    >
      <Package className="h-10 w-10 text-slate-400" />
    </div>
  );
};

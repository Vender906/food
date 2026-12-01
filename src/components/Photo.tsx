import { useState } from 'react';
import { CakeSlice, CupSoda, Droplet, EggFried, Salad, Sandwich, Soup, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { CATEGORIES, type Category } from '../types';
import { usePhoto } from '../photos';

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  breakfast: EggFried,
  soup: Soup,
  main: UtensilsCrossed,
  salad: Salad,
  snack: Sandwich,
  dessert: CakeSlice,
  sauce: Droplet,
  drink: CupSoda,
};

interface Props {
  photo?: string;
  category: Category;
  alt: string;
  className?: string;
}

/** Фото страви, а якщо його немає — витончена заглушка в кольорі категорії. */
export function Photo({ photo, category, alt, className = '' }: Props) {
  const src = usePhoto(photo);
  const [failed, setFailed] = useState<string | null>(null);
  const Icon = CATEGORY_ICONS[category];
  const hue = CATEGORIES[category].hue;

  if (src && failed !== src) {
    return <img className={'photo ' + className} src={src} alt={alt} loading="lazy" onError={() => setFailed(src)} />;
  }
  return (
    <div className={'photo photo-fallback ' + className} style={{ ['--hue' as string]: hue }} aria-label={alt}>
      <Icon strokeWidth={1.2} />
    </div>
  );
}

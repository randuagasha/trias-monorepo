import Image from "next/image";
import mark from "../public/brand/triase-mark.png";

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 28, className = "" }: BrandMarkProps) {
  return (
    <Image
      src={mark}
      alt=""
      width={size}
      height={size}
      unoptimized
      className={`block shrink-0 object-contain ${className}`}
    />
  );
}

import { useEffect, useState } from "react";
import { initials, isSafeHttpUrl } from "../utils/format";

interface SafeImageProps {
  url: string | null | undefined;
  alt: string;
  className?: string;
}

export function SafeImage({ url, alt, className }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!isSafeHttpUrl(url) || failed) {
    return (
      <div className={className ? `${className} thumb-fallback` : "thumb-fallback"}>
        {initials(alt)}
      </div>
    );
  }

  return (
    <img
      src={url!.trim()}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

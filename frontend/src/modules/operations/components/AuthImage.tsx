import { useEffect, useState } from "react";
import { HardHat } from "lucide-react";
import { api } from "@/services/api";

function toApiPath(src: string) {
  if (!src) return "";
  if (src.startsWith("/")) return src;
  try {
    const url = new URL(src);
    return `${url.pathname}${url.search}`;
  } catch {
    return src;
  }
}

export function AuthImage({
  src,
  alt,
  className,
  fallbackClassName,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const [blobUrl, setBlobUrl] = useState("");

  useEffect(() => {
    const path = toApiPath(src ?? "");
    if (!path) {
      setBlobUrl("");
      return;
    }
    setBlobUrl("");
    let revoked = "";
    let cancelled = false;
    api
      .get<Blob>(path, { responseType: "blob" })
      .then((response) => {
        if (cancelled) return;
        if (
          !response.data ||
          !response.data.type.toLowerCase().startsWith("image/")
        ) {
          setBlobUrl("");
          return;
        }
        revoked = URL.createObjectURL(response.data);
        setBlobUrl(revoked);
      })
      .catch(() => {
        if (!cancelled) setBlobUrl("");
      });
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [src]);

  if (!blobUrl) {
    return (
      <div
        className={
          fallbackClassName ??
          "flex h-full w-full items-center justify-center bg-slate-100"
        }
      >
        <HardHat size={36} className="text-slate-300" />
      </div>
    );
  }

  return <img src={blobUrl} alt={alt} className={className} />;
}

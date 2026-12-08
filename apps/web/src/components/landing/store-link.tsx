import { headers } from "next/headers";
import { Suspense } from "react";

import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

type StoreLinkProps = Omit<React.ComponentProps<"a">, "href"> & {
  slug: string;
};

async function HostStoreLink({ slug, ...props }: StoreLinkProps) {
  const host = (await headers()).get("host") ?? "";
  return <a href={getStoreUrl({ slug }, host, getRootDomain())} {...props} />;
}

export function StoreLink(props: StoreLinkProps) {
  const { slug, ...rest } = props;
  return (
    <Suspense fallback={<a href={`/s/${slug}`} {...rest} />}>
      <HostStoreLink {...props} />
    </Suspense>
  );
}

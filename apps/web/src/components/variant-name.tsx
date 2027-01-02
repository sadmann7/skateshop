import { Fragment } from "react";

import { getNameDirection } from "@/lib/locales";

export function VariantName({ name }: { name: string }) {
  return (
    <span dir={getNameDirection(name)}>
      {name.split(" / ").map((value, index) => (
        <Fragment key={index}>
          {index > 0 ? " / " : null}
          <span dir={getNameDirection(value)}>{value}</span>
        </Fragment>
      ))}
    </span>
  );
}

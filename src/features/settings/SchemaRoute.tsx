"use client";

import { SchemaPage } from "./SchemaPage";

interface SchemaRouteProps {
  schema: { domain: string; section: string; title: string; desc: string };
}

export default function SchemaRoute({ schema }: SchemaRouteProps) {
  return (
    <SchemaPage
      domain={schema.domain}
      section={schema.section}
      title={schema.title}
      description={schema.desc}
    />
  );
}

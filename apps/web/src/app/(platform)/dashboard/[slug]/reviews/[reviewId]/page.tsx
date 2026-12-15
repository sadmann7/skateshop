import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { PageHeader } from "../../page-header";
import { ReviewsSkeleton } from "../reviews-skeleton";
import { ReviewsView } from "../reviews-view";

export const metadata: Metadata = { title: "Review" };

type ReviewPageProps = PageProps<"/dashboard/[slug]/reviews/[reviewId]">;

export default function ReviewPage({ params }: ReviewPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-6xl flex-col gap-6 md:gap-8">
      <PageHeader
        title="Reviews"
        description="What buyers say about your products. Hide a review to take it off your store."
      />
      <Suspense fallback={<ReviewsSkeleton isEditing />}>
        <ReviewLoader params={params} />
      </Suspense>
    </Main>
  );
}

async function ReviewLoader({ params }: Pick<ReviewPageProps, "params">) {
  const { slug, reviewId } = await params;
  return <ReviewsView slug={slug} reviewId={reviewId} />;
}

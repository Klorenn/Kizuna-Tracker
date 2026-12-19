import {
  SkeletonContentCard,
  SkeletonLabel,
  SkeletonListCard,
  SkeletonPage,
  SkeletonTitle,
} from "@/components/ui/Skeleton";

/** Hoy-shaped placeholder, used when leaving the camera so the destination is not a blank wait. */
export function HoyLoading() {
  return (
    <SkeletonPage>
      <SkeletonTitle />
      <SkeletonLabel />
      <SkeletonContentCard progress />
      <SkeletonContentCard />
      <SkeletonListCard rows={2} />
    </SkeletonPage>
  );
}

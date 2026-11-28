import { LoadingSpinner } from "@/components/shared/loading-spinner";

export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <LoadingSpinner label="Loading Soulmate..." />
    </div>
  );
}
